/**
 * The fake bank's own logic. The BANK owns balances and moves money.
 * It asks Scamdog (through src/scamdog/index.ts only) whether a payment is risky.
 */
import {
  type CustomerContext,
  type Hold,
  type PaymentMethod,
  type PaymentRequest,
  type RiskAssessment,
  type Scamdog,
} from '../scamdog';
import { KNOWN_PAYEES, MARGARET, PAYMENT_HISTORY, seedPaymentTime, type Customer, type Payee } from './data';

export type BankPaymentStatus =
  | 'sent' // money left the account
  | 'needs_quick_check' // waiting for Margaret to answer the quick-check question
  | 'on_hold' // Scamdog paused it; waiting for Lisa
  | 'cancelled' // Lisa said No (or Margaret backed out)
  | 'expired' // nobody answered in 48 hours; not sent
  | 'failed'; // e.g. not enough money when it was released

export interface BankPayment {
  id: string;
  payeeId: string;
  payeeName: string;
  amount: number;
  method: PaymentMethod;
  activeCall: boolean;
  createdAt: number;
  status: BankPaymentStatus;
  /** Scamdog's verdict (missing for old history payments). */
  assessment?: RiskAssessment;
  /** True when Margaret answered "yes, a stranger asked me" to the quick-check. */
  quickCheckAnswer?: 'yes' | 'no';
  holdId?: string;
  sentAt?: number;
  note?: string;
}

export interface NewPaymentInput {
  /** Pick an existing payee... */
  payeeId?: string;
  /** ...or type a new name. */
  newPayeeName?: string;
  amount: number;
  method: PaymentMethod;
  activeCall: boolean;
}

export type StartPaymentResult = { ok: true; payment: BankPayment } | { ok: false; error: string };

export class LakesideBank {
  readonly customer: Customer = MARGARET;
  private balance: number;
  private payees: Payee[] = KNOWN_PAYEES.map((p) => ({ ...p }));
  private payments: BankPayment[] = [];
  private listeners = new Set<() => void>();
  private counter = 0;
  /** Bumps on every change so React knows to redraw. */
  version = 0;

  constructor(private scamdog: Scamdog) {
    this.balance = MARGARET.startingBalance;
    PAYMENT_HISTORY.forEach((seed) => {
      const payee = this.payees.find((p) => p.id === seed.payeeId)!;
      const at = seedPaymentTime(seed.daysAgo);
      this.payments.push({
        id: this.nextId(),
        payeeId: payee.id,
        payeeName: payee.name,
        amount: seed.amount,
        method: seed.method,
        activeCall: false,
        createdAt: at,
        sentAt: at,
        status: 'sent',
      });
    });
    // The bank listens to Scamdog and moves money only when a hold is released.
    scamdog.holds.onChange((hold) => this.onHoldChanged(hold));
  }

  // ---------- reading ----------

  getBalance(): number {
    return this.balance;
  }

  getPayees(): Payee[] {
    return this.payees.map((p) => ({ ...p }));
  }

  /** Newest first. */
  getPayments(): BankPayment[] {
    return [...this.payments].sort((a, b) => b.createdAt - a.createdAt).map((p) => ({ ...p }));
  }

  getPayment(id: string): BankPayment | null {
    const p = this.payments.find((x) => x.id === id);
    return p ? { ...p } : null;
  }

  /** What Scamdog needs to know. No account number, no balance. */
  buildContext(): CustomerContext {
    const sent = this.payments.filter((p) => p.status === 'sent');
    return {
      knownPayeeIds: [...new Set(sent.map((p) => p.payeeId))],
      pastPayments: sent.map((p) => ({ payeeId: p.payeeId, amount: p.amount, at: p.sentAt ?? p.createdAt })),
    };
  }

  // ---------- doing ----------

  /** Margaret presses "Send". Scamdog decides if it's safe, risky, or needs a check. */
  startPayment(input: NewPaymentInput): StartPaymentResult {
    const amount = Math.round(input.amount * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: 'Enter an amount above $0.' };
    if (amount > this.balance) return { ok: false, error: 'Not enough money in this account.' };

    const payee = this.resolvePayee(input);
    if (!payee) return { ok: false, error: 'Choose who to pay.' };

    const payment: BankPayment = {
      id: this.nextId(),
      payeeId: payee.id,
      payeeName: payee.name,
      amount,
      method: input.method,
      activeCall: input.activeCall,
      createdAt: this.scamdog.clock.now(),
      status: 'needs_quick_check',
    };
    const request = this.toScamdogRequest(payment);
    const assessment = this.scamdog.assess(request, this.buildContext());
    payment.assessment = assessment;
    this.payments.push(payment);

    if (assessment.nextStep === 'allow') {
      this.send(payment);
    } else if (assessment.nextStep === 'hold_for_contact') {
      this.hold(payment, request, assessment);
    }
    this.emit();
    return { ok: true, payment: { ...payment } };
  }

  /** Margaret answers "Did anyone you don't know ask you to send this?" */
  answerQuickCheck(paymentId: string, strangerAsked: boolean): BankPayment | null {
    const payment = this.payments.find((p) => p.id === paymentId);
    if (!payment || payment.status !== 'needs_quick_check' || !payment.assessment) return null;

    const updated = this.scamdog.answerQuickCheck(payment.assessment, strangerAsked);
    payment.assessment = updated;
    payment.quickCheckAnswer = strangerAsked ? 'yes' : 'no';
    if (updated.nextStep === 'allow') this.send(payment);
    else this.hold(payment, this.toScamdogRequest(payment), updated);
    this.emit();
    return { ...payment };
  }

  /** Margaret changes her mind before answering the quick-check. */
  cancelBeforeSending(paymentId: string): void {
    const payment = this.payments.find((p) => p.id === paymentId);
    if (payment && payment.status === 'needs_quick_check') {
      payment.status = 'cancelled';
      payment.note = 'Cancelled by customer';
      this.emit();
    }
  }

  /** Demo control: move the pretend clock forward and let holds expire. */
  advanceClock(hours: number): void {
    this.scamdog.clock.advanceHours(hours);
    this.scamdog.holds.expireOverdue();
    this.emit();
  }

  /** Redraw the screens (e.g. after a blocked approval attempt was logged). */
  refresh(): void {
    this.emit();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  // ---------- private ----------

  private resolvePayee(input: NewPaymentInput): Payee | null {
    if (input.payeeId) return this.payees.find((p) => p.id === input.payeeId) ?? null;
    const name = input.newPayeeName?.trim();
    if (!name) return null;
    const existing = this.payees.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (existing) return existing;
    const initials = name.split(/\s+/).map((w) => w[0]?.toUpperCase() ?? '').join('').slice(0, 2) || '?';
    const payee: Payee = { id: `payee-new-${this.payees.length + 1}`, name, category: 'New payee', initials };
    this.payees.push(payee);
    return payee;
  }

  /** Exactly what the bank sent Scamdog for this payment (for the demo's "what Scamdog sees" box). */
  scamdogRequestFor(paymentId: string): PaymentRequest | null {
    const p = this.payments.find((x) => x.id === paymentId);
    return p && p.assessment ? this.toScamdogRequest(p) : null;
  }

  private toScamdogRequest(p: BankPayment): PaymentRequest {
    return {
      paymentRef: p.id,
      customerId: this.customer.id,
      payeeId: p.payeeId,
      payeeName: p.payeeName,
      amount: p.amount,
      method: p.method,
      activeCall: p.activeCall,
    };
  }

  private hold(payment: BankPayment, request: PaymentRequest, assessment: RiskAssessment): void {
    const hold = this.scamdog.holds.createHold(request, assessment);
    payment.status = 'on_hold';
    payment.holdId = hold.id;
  }

  private send(payment: BankPayment): void {
    if (payment.amount > this.balance) {
      payment.status = 'failed';
      payment.note = 'Not enough money when the payment was released';
      return;
    }
    this.balance = Math.round((this.balance - payment.amount) * 100) / 100;
    payment.status = 'sent';
    payment.sentAt = this.scamdog.clock.now();
  }

  private onHoldChanged(hold: Hold): void {
    const payment = this.payments.find((p) => p.id === hold.paymentRef);
    if (!payment || payment.status !== 'on_hold') return;
    if (hold.state === 'released') this.send(payment);
    else if (hold.state === 'cancelled') {
      payment.status = 'cancelled';
      payment.note = 'Stopped by trusted contact, reported to fraud team';
    } else if (hold.state === 'expired') {
      payment.status = 'expired';
      payment.note = 'No answer in 48 hours, so it was not sent';
    }
    this.emit();
  }

  private nextId(): string {
    this.counter += 1;
    return `pmt-${String(this.counter).padStart(3, '0')}`;
  }

  private emit(): void {
    this.version += 1;
    this.listeners.forEach((l) => l());
  }
}
