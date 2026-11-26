import { beforeEach, describe, expect, it } from 'vitest';
import { createDemo, type Demo } from '../demo/createDemo';
import { SCENARIOS } from '../demo/scenarios';
import { KNOWN_PAYEES, LISA, MARGARET, PAYMENT_HISTORY } from './data';

let demo: Demo;
beforeEach(() => {
  demo = createDemo();
});

describe('fake bank data', () => {
  it('Margaret is 74 and her normal payments are electric, pharmacy, groceries, phone, all under $150', () => {
    expect(MARGARET.age).toBe(74);
    expect(KNOWN_PAYEES.map((p) => p.category).sort()).toEqual(['Electric', 'Groceries', 'Pharmacy', 'Phone']);
    for (const p of PAYMENT_HISTORY) expect(p.amount).toBeLessThan(150);
  });

  it('Lisa is her daughter and is the active trusted contact from the start', () => {
    expect(LISA.relationship).toBe('Daughter');
    expect(demo.scamdog.contacts.getActiveContact(MARGARET.id)?.userId).toBe(LISA.id);
  });

  it('the account label shows only fake masked digits', () => {
    expect(MARGARET.accountLabel).toMatch(/••\d{4}$/);
  });

  it("Margaret's usual payment is the median of her history ($83.05), not her latest payment ($96.40)", () => {
    const latest = demo.bank.getPayments()[0];
    expect(latest.amount).toBe(96.4); // groceries, 2 days ago
    const out = SCENARIOS[2].run(demo);
    const label = out.payment!.assessment!.flags.find((f) => f.code === 'large_amount')!.label;
    expect(label).toContain('usual: $83.05');
    expect(label).not.toContain('96.40');
  });

  it('the context the bank gives Scamdog contains no balance or account info', () => {
    const ctx = demo.bank.buildContext();
    expect(Object.keys(ctx).sort()).toEqual(['knownPayeeIds', 'pastPayments']);
    expect(JSON.stringify(ctx)).not.toContain(String(MARGARET.startingBalance));
  });
});

describe('bank + Scamdog working together (the 4 scenarios end to end)', () => {
  it('1. $84 electric bill is sent and the balance goes down', () => {
    const out = SCENARIOS[0].run(demo);
    expect(out.payment?.status).toBe('sent');
    expect(demo.bank.getBalance()).toBeCloseTo(MARGARET.startingBalance - 84, 2);
  });

  it('2. $600 to a new payee waits for the quick-check; "No" sends it', () => {
    const out = SCENARIOS[1].run(demo);
    expect(out.payment?.status).toBe('needs_quick_check');
    expect(demo.bank.getBalance()).toBe(MARGARET.startingBalance);
    const after = demo.bank.answerQuickCheck(out.payment!.id, false);
    expect(after?.status).toBe('sent');
  });

  it('2b. answering "Yes, a stranger asked me" puts it on hold for Lisa', () => {
    const out = SCENARIOS[1].run(demo);
    const after = demo.bank.answerQuickCheck(out.payment!.id, true);
    expect(after?.status).toBe('on_hold');
    expect(demo.scamdog.holds.listWaitingForContact(LISA.id)).toHaveLength(1);
  });

  it('3. $9,500 wire is held, no money moves, and Lisa sees it', () => {
    const out = SCENARIOS[2].run(demo);
    expect(out.payment?.status).toBe('on_hold');
    expect(demo.bank.getBalance()).toBe(MARGARET.startingBalance);
    expect(demo.scamdog.holds.listWaitingForContact(LISA.id)[0].amount).toBe(9500);
  });

  it('3 then Lisa says No: payment cancelled, fraud team flagged, money stays', () => {
    const out = SCENARIOS[2].run(demo);
    const hold = demo.scamdog.holds.listWaitingForContact(LISA.id)[0];
    demo.scamdog.holds.reject(hold.id, demo.lisaSession);
    expect(demo.bank.getPayment(out.payment!.id)?.status).toBe('cancelled');
    expect(demo.scamdog.holds.getHold(hold.id)?.flaggedToFraudTeam).toBe(true);
    expect(demo.bank.getBalance()).toBe(MARGARET.startingBalance);
  });

  it('3 then Lisa says Yes: the bank sends the money', () => {
    const out = SCENARIOS[2].run(demo);
    const hold = demo.scamdog.holds.listWaitingForContact(LISA.id)[0];
    demo.scamdog.holds.approve(hold.id, demo.lisaSession);
    expect(demo.bank.getPayment(out.payment!.id)?.status).toBe('sent');
    expect(demo.bank.getBalance()).toBeCloseTo(MARGARET.startingBalance - 9500, 2);
  });

  it('3 then 48 hours pass: expired and not sent', () => {
    const out = SCENARIOS[2].run(demo);
    demo.bank.advanceClock(48);
    expect(demo.bank.getPayment(out.payment!.id)?.status).toBe('expired');
    expect(demo.bank.getBalance()).toBe(MARGARET.startingBalance);
  });

  it('4. scammer signed in as Margaret tries to approve: blocked, hold still waiting', () => {
    const out = SCENARIOS[3].run(demo);
    expect(out.title).toBe('Blocked');
    expect(out.payment?.status).toBe('on_hold');
    expect(demo.scamdog.holds.auditLog().at(-1)?.outcome).toBe('SELF_APPROVAL_BLOCKED');
  });
});

describe('bank rules', () => {
  it('rejects zero, negative, and over-balance amounts', () => {
    expect(demo.bank.startPayment({ payeeId: 'payee-electric', amount: 0, method: 'bill_pay', activeCall: false }).ok).toBe(false);
    expect(demo.bank.startPayment({ payeeId: 'payee-electric', amount: -5, method: 'bill_pay', activeCall: false }).ok).toBe(false);
    expect(demo.bank.startPayment({ payeeId: 'payee-electric', amount: 1e9, method: 'bill_pay', activeCall: false }).ok).toBe(false);
  });

  it('typing an existing payee name reuses that payee (no fake "new payee" flag)', () => {
    const r = demo.bank.startPayment({ newPayeeName: 'bluebird mobile', amount: 65, method: 'bill_pay', activeCall: false });
    expect(r.ok && r.payment.payeeId).toBe('payee-phone');
    expect(r.ok && r.payment.status).toBe('sent');
  });

  it('a cancelled quick-check payment is not sent', () => {
    const out = SCENARIOS[1].run(demo);
    demo.bank.cancelBeforeSending(out.payment!.id);
    expect(demo.bank.getPayment(out.payment!.id)?.status).toBe('cancelled');
    expect(demo.bank.getBalance()).toBe(MARGARET.startingBalance);
  });
});
