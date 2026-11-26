import { beforeEach, describe, expect, it } from 'vitest';
import { createScamdog, SimClock, type CustomerContext, type PaymentRequest, type Scamdog } from './index';

// Test-only fictional data.
const DAY_MS = 24 * 60 * 60 * 1000;
const MARGARET = 'margaret';
const LISA = 'lisa';

const margaretContext: CustomerContext = {
  knownPayeeIds: ['payee-electric', 'payee-pharmacy', 'payee-grocer', 'payee-phone'],
  // Median of these = 72.
  pastPayments: [84, 32.5, 118, 65, 79, 41, 126, 65].map((amount, i) => ({ payeeId: 'payee-grocer', amount, at: Date.UTC(2026, 0, 1) - i * DAY_MS })),
};

const scamWire: PaymentRequest = {
  paymentRef: 'pay-9500',
  customerId: MARGARET,
  payeeId: 'payee-scam',
  payeeName: 'Secure Account Services',
  amount: 9500,
  method: 'wire',
  activeCall: true,
};

let sd: Scamdog;
let lisaToken: string;
let margaretToken: string;

/** Scenario 3: create the $9,500 hold. */
function holdTheWire() {
  const assessment = sd.assess(scamWire, margaretContext);
  expect(assessment.nextStep).toBe('hold_for_contact');
  return sd.holds.createHold(scamWire, assessment);
}

beforeEach(() => {
  const clock = new SimClock(Date.UTC(2026, 0, 15, 9, 0, 0));
  sd = createScamdog(clock);
  // Lisa was set up as Margaret's trusted contact 30 days ago.
  sd.contacts.loadExistingContact(MARGARET, LISA, 'Lisa', clock.now() - 30 * DAY_MS);
  lisaToken = sd.sessions.signIn(LISA);
  margaretToken = sd.sessions.signIn(MARGARET);
});

describe('hold workflow', () => {
  it('a high-risk payment starts as waiting_for_contact and is sent to Lisa', () => {
    const hold = holdTheWire();
    expect(hold.state).toBe('waiting_for_contact');
    expect(hold.contactUserId).toBe(LISA);
    expect(sd.holds.listWaitingForContact(LISA).map((h) => h.id)).toEqual([hold.id]);
  });

  it('Lisa says YES -> released', () => {
    const hold = holdTheWire();
    const result = sd.holds.approve(hold.id, lisaToken);
    expect(result.ok).toBe(true);
    expect(sd.holds.getHold(hold.id)?.state).toBe('released');
    expect(sd.holds.getHold(hold.id)?.flaggedToFraudTeam).toBe(false);
  });

  it('Lisa says NO -> cancelled and flagged to the fraud team', () => {
    const hold = holdTheWire();
    const result = sd.holds.reject(hold.id, lisaToken);
    expect(result.ok).toBe(true);
    const after = sd.holds.getHold(hold.id)!;
    expect(after.state).toBe('cancelled');
    expect(after.flaggedToFraudTeam).toBe(true);
    expect(after.resolvedByUserId).toBe(LISA);
  });

  it('no answer for 48 hours -> expired, and it can no longer be approved', () => {
    const hold = holdTheWire();
    sd.clock.advanceHours(47.9);
    expect(sd.holds.getHold(hold.id)?.state).toBe('waiting_for_contact');
    sd.clock.advanceHours(0.1);
    expect(sd.holds.getHold(hold.id)?.state).toBe('expired');

    const late = sd.holds.approve(hold.id, lisaToken);
    expect(late).toMatchObject({ ok: false, error: 'HOLD_EXPIRED' });
  });

  it('a decided hold cannot be decided again', () => {
    const hold = holdTheWire();
    sd.holds.reject(hold.id, lisaToken);
    expect(sd.holds.approve(hold.id, lisaToken)).toMatchObject({ ok: false, error: 'ALREADY_DECIDED' });
    expect(sd.holds.getHold(hold.id)?.state).toBe('cancelled');
  });

  it('tells the bank about every state change, so the bank (not Scamdog) moves the money', () => {
    const seen: string[] = [];
    sd.holds.onChange((h) => seen.push(h.state));
    const hold = holdTheWire();
    sd.holds.approve(hold.id, lisaToken);
    expect(seen).toEqual(['waiting_for_contact', 'released']);
  });

  it('only high-risk payments can be held', () => {
    const lowPayment = { ...scamWire, payeeId: 'payee-electric', amount: 84, method: 'bill_pay' as const, activeCall: false };
    const low = sd.assess(lowPayment, margaretContext);
    expect(() => sd.holds.createHold(lowPayment, low)).toThrow();
  });

  it('a medium payment where the customer answers YES to the quick-check gets held', () => {
    const p = { ...scamWire, amount: 600, method: 'transfer' as const, activeCall: false };
    const medium = sd.assess(p, margaretContext);
    expect(medium.tier).toBe('medium');
    const hold = sd.holds.createHold(p, sd.answerQuickCheck(medium, true));
    expect(hold.state).toBe('waiting_for_contact');
  });
});

describe('SECURITY: account holder can never release their own hold', () => {
  it('Scenario 4: a scammer signed in as Margaret tries to approve -> BLOCKED', () => {
    const hold = holdTheWire();
    const result = sd.holds.approve(hold.id, margaretToken);
    expect(result).toMatchObject({ ok: false, error: 'SELF_APPROVAL_BLOCKED' });
    expect(sd.holds.getHold(hold.id)?.state).toBe('waiting_for_contact');
  });

  it('Margaret cannot reject her own hold either (only the trusted contact decides)', () => {
    const hold = holdTheWire();
    expect(sd.holds.reject(hold.id, margaretToken)).toMatchObject({ ok: false, error: 'SELF_APPROVAL_BLOCKED' });
  });

  it('blocked attempts are written to the audit log for the bank fraud team', () => {
    const hold = holdTheWire();
    sd.holds.approve(hold.id, margaretToken);
    expect(sd.holds.auditLog()).toEqual([
      expect.objectContaining({ holdId: hold.id, actorUserId: MARGARET, attempted: 'approve', outcome: 'SELF_APPROVAL_BLOCKED' }),
    ]);
  });

  it('a customer cannot make themselves their own trusted contact', () => {
    const result = sd.contacts.setContact(MARGARET, MARGARET, 'Margaret');
    expect(result.ok).toBe(false);
  });

  it('outside code cannot flip a hold to released by editing the object', () => {
    const hold = holdTheWire();
    expect(() => {
      (hold as { state: string }).state = 'released';
    }).toThrow();
    expect(sd.holds.getHold(hold.id)?.state).toBe('waiting_for_contact');
  });
});

describe('SECURITY: only the signed-in trusted contact can approve or reject', () => {
  it('a fake or made-up session token is rejected', () => {
    const hold = holdTheWire();
    expect(sd.holds.approve(hold.id, 'lisa')).toMatchObject({ ok: false, error: 'NOT_SIGNED_IN' });
    expect(sd.holds.approve(hold.id, 'session-1-fake')).toMatchObject({ ok: false, error: 'NOT_SIGNED_IN' });
  });

  it('Lisa is blocked after she signs out', () => {
    const hold = holdTheWire();
    sd.sessions.signOut(lisaToken);
    expect(sd.holds.approve(hold.id, lisaToken)).toMatchObject({ ok: false, error: 'NOT_SIGNED_IN' });
  });

  it('a stranger who is signed in is blocked', () => {
    const hold = holdTheWire();
    const strangerToken = sd.sessions.signIn('random-person');
    expect(sd.holds.approve(hold.id, strangerToken)).toMatchObject({ ok: false, error: 'NOT_TRUSTED_CONTACT' });
    expect(sd.holds.reject(hold.id, strangerToken)).toMatchObject({ ok: false, error: 'NOT_TRUSTED_CONTACT' });
  });
});

describe('SECURITY: 72-hour cooling-off for a new or changed trusted contact', () => {
  it('a brand-new contact cannot approve for 72 hours', () => {
    sd = createScamdog(new SimClock(Date.UTC(2026, 0, 15)));
    sd.contacts.setContact(MARGARET, LISA, 'Lisa');
    const token = sd.sessions.signIn(LISA);

    // A hold created during cooling-off has nobody who can approve it.
    const hold = holdTheWire();
    expect(hold.contactUserId).toBeNull();
    expect(sd.holds.approve(hold.id, token)).toMatchObject({ ok: false, error: 'CONTACT_COOLING_OFF' });

    sd.clock.advanceHours(71.9);
    expect(sd.contacts.getActiveContact(MARGARET)).toBeNull();
    sd.clock.advanceHours(0.1);
    expect(sd.contacts.getActiveContact(MARGARET)?.userId).toBe(LISA);
  });

  it('a scammer who swaps in their own number cannot approve, and Lisa keeps the job meanwhile', () => {
    sd.contacts.setContact(MARGARET, 'scammer', 'Mike (helpful tech support)');
    const scammerToken = sd.sessions.signIn('scammer');

    const hold = holdTheWire();
    expect(hold.contactUserId).toBe(LISA);
    expect(sd.holds.approve(hold.id, scammerToken)).toMatchObject({ ok: false, error: 'CONTACT_COOLING_OFF' });

    // Lisa (still the active contact) sees the hold and stops it.
    expect(sd.holds.reject(hold.id, lisaToken).ok).toBe(true);
  });

  it('after cooling-off ends, the new contact takes over and the old one loses access', () => {
    sd.contacts.setContact(MARGARET, 'tom', 'Tom');
    sd.clock.advanceHours(72);
    expect(sd.contacts.getActiveContact(MARGARET)?.userId).toBe('tom');

    const hold = holdTheWire();
    expect(sd.holds.approve(hold.id, lisaToken)).toMatchObject({ ok: false, error: 'NOT_TRUSTED_CONTACT' });
    expect(sd.holds.approve(hold.id, sd.sessions.signIn('tom')).ok).toBe(true);
  });

  it('changing the contact again restarts the 72 hours', () => {
    sd.contacts.setContact(MARGARET, 'tom', 'Tom');
    sd.clock.advanceHours(70);
    sd.contacts.setContact(MARGARET, 'tom', 'Tom');
    sd.clock.advanceHours(5);
    expect(sd.contacts.getActiveContact(MARGARET)?.userId).toBe(LISA);
  });
});

describe('PRIVACY: Scamdog stores no account numbers or balances', () => {
  it('ignores extra sensitive fields even if the bank passes them by mistake', () => {
    const leaky = { ...scamWire, accountNumber: '000-FAKE-1234', balance: 12000 } as PaymentRequest;
    const hold = sd.holds.createHold(leaky, sd.assess(leaky, margaretContext));
    const stored = JSON.stringify(sd.holds.listHolds());
    expect(stored).not.toContain('accountNumber');
    expect(stored).not.toContain('000-FAKE-1234');
    expect(stored).not.toContain('balance');
    expect(Object.keys(hold).sort()).toEqual(
      [
        'amount', 'contactUserId', 'createdAt', 'customerId', 'expiresAt', 'flaggedToFraudTeam',
        'flags', 'id', 'method', 'payeeName', 'paymentRef', 'resolvedAt', 'resolvedByUserId', 'score', 'state',
      ].sort(),
    );
  });
});
