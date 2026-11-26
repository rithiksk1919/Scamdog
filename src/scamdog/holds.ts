import { hoursToMs, type SimClock } from './clock';
import { HOLD_EXPIRY_HOURS } from './config';
import type { TrustedContactRegistry } from './contacts';
import type { SessionRegistry } from './sessions';
import type { PaymentMethod, PaymentRequest, RedFlag, RiskAssessment } from './types';

export type HoldState = 'waiting_for_contact' | 'released' | 'cancelled' | 'expired';

/**
 * A paused payment. Only what's needed to show the approval card and the
 * Why panel. No account numbers, no balances.
 */
export interface Hold {
  id: string;
  paymentRef: string;
  customerId: string;
  payeeName: string;
  amount: number;
  method: PaymentMethod;
  score: number;
  flags: RedFlag[];
  state: HoldState;
  /** The trusted contact asked to decide (null if the customer had no active contact). */
  contactUserId: string | null;
  createdAt: number;
  expiresAt: number;
  resolvedAt: number | null;
  resolvedByUserId: string | null;
  /** True when the trusted contact said "No, this isn't real". */
  flaggedToFraudTeam: boolean;
}

export type DecisionError =
  | 'HOLD_NOT_FOUND'
  | 'NOT_SIGNED_IN'
  | 'SELF_APPROVAL_BLOCKED'
  | 'NOT_TRUSTED_CONTACT'
  | 'CONTACT_COOLING_OFF'
  | 'HOLD_EXPIRED'
  | 'ALREADY_DECIDED';

export type DecisionResult =
  | { ok: true; hold: Hold }
  | { ok: false; error: DecisionError; message: string };

/** A record of every attempt to decide a hold, including blocked ones. */
export interface AuditEntry {
  at: number;
  holdId: string;
  actorUserId: string | null;
  attempted: 'approve' | 'reject';
  outcome: 'allowed' | DecisionError;
}

export type HoldListener = (hold: Hold) => void;

const MESSAGES: Record<DecisionError, string> = {
  HOLD_NOT_FOUND: 'That hold does not exist.',
  NOT_SIGNED_IN: 'You must be signed in to answer this.',
  SELF_APPROVAL_BLOCKED: 'The account holder cannot approve or reject their own held payment. Only the trusted contact can.',
  NOT_TRUSTED_CONTACT: 'Only the trusted contact for this account can answer this.',
  CONTACT_COOLING_OFF: 'This trusted contact was added recently and cannot approve payments until the 72-hour cooling-off period ends.',
  HOLD_EXPIRED: 'This hold expired after 48 hours with no answer. The payment was not sent.',
  ALREADY_DECIDED: 'This hold has already been decided.',
};

/** Holds are handed out as frozen copies so outside code can't just set `state = 'released'`. */
function snapshot(hold: Hold): Hold {
  return Object.freeze({ ...hold, flags: hold.flags.map((f) => Object.freeze({ ...f })) }) as Hold;
}

/**
 * The hold workflow:
 *
 *   waiting_for_contact --(contact says Yes)--> released
 *                       --(contact says No)---> cancelled  (+ flagged to fraud team)
 *                       --(48h, no answer)----> expired    (payment not sent)
 *
 * Scamdog never moves money. It only records the decision; the bank listens
 * (`onChange`) and sends or drops the payment itself.
 */
export class HoldService {
  private holds = new Map<string, Hold>();
  private audit: AuditEntry[] = [];
  private listeners: HoldListener[] = [];
  private counter = 0;

  constructor(
    private clock: SimClock,
    private sessions: SessionRegistry,
    private contacts: TrustedContactRegistry,
  ) {}

  /** Pause a high-risk payment and ask the trusted contact. */
  createHold(payment: PaymentRequest, assessment: RiskAssessment): Hold {
    if (assessment.nextStep !== 'hold_for_contact') {
      throw new Error('Only payments Scamdog marked "hold_for_contact" can be held.');
    }
    const now = this.clock.now();
    this.counter += 1;
    const contact = this.contacts.getActiveContact(payment.customerId);

    // Copy fields one by one, so nothing extra (like an account number the
    // bank accidentally passed) can sneak into Scamdog's records.
    const hold: Hold = {
      id: `hold-${this.counter}`,
      paymentRef: payment.paymentRef,
      customerId: payment.customerId,
      payeeName: payment.payeeName,
      amount: payment.amount,
      method: payment.method,
      score: assessment.score,
      flags: assessment.flags.map((f) => ({ ...f })),
      state: 'waiting_for_contact',
      contactUserId: contact?.userId ?? null,
      createdAt: now,
      expiresAt: now + hoursToMs(HOLD_EXPIRY_HOURS),
      resolvedAt: null,
      resolvedByUserId: null,
      flaggedToFraudTeam: false,
    };
    this.holds.set(hold.id, hold);
    this.emit(hold);
    return snapshot(hold);
  }

  /** The trusted contact taps "Yes, it's real". */
  approve(holdId: string, sessionToken: string): DecisionResult {
    return this.decide(holdId, sessionToken, 'approve');
  }

  /** The trusted contact taps "No, stop it". */
  reject(holdId: string, sessionToken: string): DecisionResult {
    return this.decide(holdId, sessionToken, 'reject');
  }

  getHold(holdId: string): Hold | null {
    this.expireOverdue();
    const hold = this.holds.get(holdId);
    return hold ? snapshot(hold) : null;
  }

  listHolds(): Hold[] {
    this.expireOverdue();
    return [...this.holds.values()].map(snapshot);
  }

  /** Holds a given contact should see on their phone right now. */
  listWaitingForContact(contactUserId: string): Hold[] {
    return this.listHolds().filter((h) => h.state === 'waiting_for_contact' && h.contactUserId === contactUserId);
  }

  auditLog(): AuditEntry[] {
    return this.audit.map((e) => ({ ...e }));
  }

  /** The bank subscribes here to learn when to send or drop a payment. Returns an unsubscribe function. */
  onChange(listener: HoldListener): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  /** Any hold past its 48 hours with no answer becomes expired. */
  expireOverdue(): void {
    const now = this.clock.now();
    for (const hold of this.holds.values()) {
      if (hold.state === 'waiting_for_contact' && now >= hold.expiresAt) {
        hold.state = 'expired';
        hold.resolvedAt = hold.expiresAt;
        this.emit(hold);
      }
    }
  }

  private decide(holdId: string, sessionToken: string, attempted: 'approve' | 'reject'): DecisionResult {
    this.expireOverdue();
    const actor = this.sessions.whoIs(sessionToken);
    const fail = (error: DecisionError): DecisionResult => {
      this.audit.push({ at: this.clock.now(), holdId, actorUserId: actor, attempted, outcome: error });
      return { ok: false, error, message: MESSAGES[error] };
    };

    const hold = this.holds.get(holdId);
    if (!hold) return fail('HOLD_NOT_FOUND');

    // --- Who is asking? (checked before anything about the hold is revealed) ---
    if (!actor) return fail('NOT_SIGNED_IN');
    // Rule: the account holder can NEVER decide their own high-risk hold.
    // This also stops a scammer who has stolen the customer's login.
    if (actor === hold.customerId) return fail('SELF_APPROVAL_BLOCKED');

    const active = this.contacts.getActiveContact(hold.customerId);
    if (!active || active.userId !== actor) {
      const pending = this.contacts.getPendingContact(hold.customerId);
      if (pending && pending.userId === actor) return fail('CONTACT_COOLING_OFF');
      return fail('NOT_TRUSTED_CONTACT');
    }
    // The contact must also be the one this hold was sent to.
    if (hold.contactUserId !== actor) return fail('NOT_TRUSTED_CONTACT');

    // --- Is the hold still open? ---
    if (hold.state === 'expired') return fail('HOLD_EXPIRED');
    if (hold.state !== 'waiting_for_contact') return fail('ALREADY_DECIDED');

    hold.state = attempted === 'approve' ? 'released' : 'cancelled';
    hold.flaggedToFraudTeam = attempted === 'reject';
    hold.resolvedAt = this.clock.now();
    hold.resolvedByUserId = actor;
    this.audit.push({ at: hold.resolvedAt, holdId, actorUserId: actor, attempted, outcome: 'allowed' });
    this.emit(hold);
    return { ok: true, hold: snapshot(hold) };
  }

  private emit(hold: Hold): void {
    const copy = snapshot(hold);
    for (const listener of this.listeners) listener(copy);
  }
}
