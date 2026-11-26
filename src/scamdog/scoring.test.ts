import { describe, expect, it } from 'vitest';
import { RISK_POINTS } from './config';
import {
  applyQuickCheckAnswer,
  assessPayment,
  isEscalating,
  tierForScore,
  typicalPaymentAmount,
} from './scoring';
import type { CustomerContext, PaymentRequest } from './types';

// Test-only fictional data. (Scamdog code never imports the bank's data.)
const NOW = Date.UTC(2026, 0, 15, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

const margaretAmounts = [84, 32.5, 118, 65, 79, 41, 126, 65]; // median = 72
const MARGARET_USUAL = 72;

const margaret: CustomerContext = {
  knownPayeeIds: ['payee-electric', 'payee-pharmacy', 'payee-grocer', 'payee-phone'],
  // Old everyday bills (more than 7 days ago, so they never count as escalation).
  pastPayments: margaretAmounts.map((amount, i) => ({ payeeId: 'payee-grocer', amount, at: NOW - (20 + i) * DAY })),
};

function payment(overrides: Partial<PaymentRequest>): PaymentRequest {
  return {
    paymentRef: 'pay-1',
    customerId: 'margaret',
    payeeId: 'payee-electric',
    payeeName: 'Lakeside Power & Light',
    amount: 50,
    method: 'bill_pay',
    activeCall: false,
    ...overrides,
  };
}

describe('the 4 demo scenarios', () => {
  it('1. $84 electric bill to a known payee is LOW and goes through', () => {
    const result = assessPayment(payment({ amount: 84 }), margaret, NOW);
    expect(result.score).toBe(0);
    expect(result.tier).toBe('low');
    expect(result.nextStep).toBe('allow');
    expect(result.flags).toEqual([]);
  });

  it('2. $600 to a new payee is MEDIUM and asks the quick-check question', () => {
    const result = assessPayment(
      payment({ amount: 600, payeeId: 'payee-new', payeeName: 'R. Thompson', method: 'transfer' }),
      margaret,
      NOW,
    );
    expect(result.flags.map((f) => f.code)).toEqual(['new_payee', 'large_amount']);
    expect(result.score).toBe(50);
    expect(result.tier).toBe('medium');
    expect(result.nextStep).toBe('ask_quick_check');
  });

  it('3. $9,500 wire to a new payee during a call is HIGH and goes to the trusted contact', () => {
    const result = assessPayment(
      payment({ amount: 9500, payeeId: 'payee-scam', payeeName: 'Secure Account Services', method: 'wire', activeCall: true }),
      margaret,
      NOW,
    );
    expect(result.flags.map((f) => f.code)).toEqual(['new_payee', 'large_amount', 'risky_method', 'active_call']);
    expect(result.score).toBe(100);
    expect(result.tier).toBe('high');
    expect(result.nextStep).toBe('hold_for_contact');
  });

  // Scenario 4 (scammer signed in as Margaret tries to approve) is a
  // security rule, so it is tested in holds.test.ts.
});

describe('each red flag', () => {
  it('adds the points from config for each flag', () => {
    const r = (o: Partial<PaymentRequest>) => assessPayment(payment(o), margaret, NOW).score;
    expect(r({ payeeId: 'someone-new' })).toBe(RISK_POINTS.newPayee);
    expect(r({ amount: 1000 })).toBe(RISK_POINTS.largeAmount);
    expect(r({ method: 'wire' })).toBe(RISK_POINTS.riskyMethod);
    expect(r({ method: 'crypto' })).toBe(RISK_POINTS.riskyMethod);
    expect(r({ method: 'gift_card' })).toBe(RISK_POINTS.riskyMethod);
    expect(r({ activeCall: true })).toBe(RISK_POINTS.activeCall);
  });

  it('"over 3x" means strictly more than 3x the typical payment', () => {
    const typical = MARGARET_USUAL;
    expect(assessPayment(payment({ amount: typical * 3 }), margaret, NOW).score).toBe(0);
    expect(assessPayment(payment({ amount: typical * 3 + 0.01 }), margaret, NOW).score).toBe(RISK_POINTS.largeAmount);
  });

  it('every flag carries a label and its points, for the Why panel', () => {
    const result = assessPayment(payment({ payeeId: 'x', amount: 5000, method: 'gift_card', activeCall: true }), margaret, NOW);
    for (const flag of result.flags) {
      expect(flag.label.length).toBeGreaterThan(0);
      expect(flag.points).toBeGreaterThan(0);
    }
    expect(result.score).toBe(result.flags.reduce((s, f) => s + f.points, 0));
  });
});

describe('escalating transfers', () => {
  const recent = [
    { payeeId: 'payee-x', amount: 50, at: NOW - 3 * DAY },
    { payeeId: 'payee-x', amount: 200, at: NOW - 1 * DAY },
  ];

  it('flags a third, bigger payment to the same payee within 7 days', () => {
    expect(isEscalating('payee-x', 900, recent, NOW)).toBe(true);
    const ctx = { ...margaret, knownPayeeIds: [...margaret.knownPayeeIds, 'payee-x'], pastPayments: [...margaret.pastPayments, ...recent] };
    const result = assessPayment(payment({ payeeId: 'payee-x', amount: 210 }), ctx, NOW);
    expect(result.flags.map((f) => f.code)).toEqual(['escalating_transfers']);
    expect(result.score).toBe(RISK_POINTS.escalatingTransfers);
  });

  it('does not flag if the new amount is not bigger', () => {
    expect(isEscalating('payee-x', 200, recent, NOW)).toBe(false);
  });

  it('does not flag with only one earlier payment', () => {
    expect(isEscalating('payee-x', 900, recent.slice(1), NOW)).toBe(false);
  });

  it('ignores payments older than 7 days', () => {
    const old = recent.map((p) => ({ ...p, at: p.at - 10 * DAY }));
    expect(isEscalating('payee-x', 900, old, NOW)).toBe(false);
  });

  it('ignores payments to other payees', () => {
    expect(isEscalating('payee-y', 900, recent, NOW)).toBe(false);
  });
});

describe('tiers', () => {
  it('low under 30, medium 30-59, high 60+', () => {
    expect(tierForScore(0)).toBe('low');
    expect(tierForScore(29)).toBe('low');
    expect(tierForScore(30)).toBe('medium');
    expect(tierForScore(59)).toBe('medium');
    expect(tierForScore(60)).toBe('high');
    expect(tierForScore(115)).toBe('high');
  });
});

describe('quick-check question (medium risk)', () => {
  const medium = assessPayment(payment({ amount: 600, payeeId: 'payee-new' }), margaret, NOW);

  it('answer YES (a stranger asked) turns it into high risk', () => {
    const after = applyQuickCheckAnswer(medium, true);
    expect(after.tier).toBe('high');
    expect(after.nextStep).toBe('hold_for_contact');
    expect(after.flags.at(-1)?.code).toBe('quick_check_yes');
  });

  it('answer NO lets the payment go through', () => {
    const after = applyQuickCheckAnswer(medium, false);
    expect(after.tier).toBe('medium');
    expect(after.nextStep).toBe('allow');
  });

  it('cannot be used on low or high payments', () => {
    const low = assessPayment(payment({}), margaret, NOW);
    expect(() => applyQuickCheckAnswer(low, false)).toThrow();
  });
});

describe('typical payment amount', () => {
  it('is the median, so one big outlier does not skew it', () => {
    expect(typicalPaymentAmount([10, 20, 30])).toBe(20);
    expect(typicalPaymentAmount([10, 20, 30, 40])).toBe(25);
    expect(typicalPaymentAmount([50, 60, 70, 5000])).toBe(65);
    expect(typicalPaymentAmount([])).toBe(0);
  });
});

describe('usual payment = MEDIAN of past payments, not the most recent one', () => {
  const ctxWith = (amountsOldestFirst: number[]): CustomerContext => ({
    knownPayeeIds: ['payee-electric'],
    pastPayments: amountsOldestFirst.map((amount, i, all) => ({ payeeId: 'payee-grocer', amount, at: NOW - (all.length - i) * 10 * DAY })),
  });

  it('a big MOST RECENT payment does not hide a large new one', () => {
    // History: $50, $60, $70, then $1,000 most recently. Median = $65, so 3x = $195.
    // If the engine wrongly used the latest payment ($1,000), 3x would be $3,000 and $300 would NOT be flagged.
    const result = assessPayment(payment({ amount: 300 }), ctxWith([50, 60, 70, 1000]), NOW);
    expect(result.flags.map((f) => f.code)).toEqual(['large_amount']);
    expect(result.flags[0].label).toContain('usual: $65.00');
  });

  it('a tiny MOST RECENT payment does not make normal payments look large', () => {
    // History: $100, $110, $120, then $10 most recently. Median = $105, so 3x = $315.
    // If the engine wrongly used the latest payment ($10), 3x would be $30 and $200 WOULD be flagged.
    const result = assessPayment(payment({ amount: 200 }), ctxWith([100, 110, 120, 10]), NOW);
    expect(result.flags).toEqual([]);
  });

  it('the order the bank sends payments in does not change the answer', () => {
    const a = assessPayment(payment({ amount: 300 }), ctxWith([50, 60, 70, 1000]), NOW);
    const b = assessPayment(payment({ amount: 300 }), ctxWith([1000, 70, 50, 60]), NOW);
    expect(a).toEqual(b);
  });

  it('with no past payments, the large-amount flag is skipped (nothing to compare to)', () => {
    const result = assessPayment(payment({ amount: 5000 }), ctxWith([]), NOW);
    expect(result.flags.map((f) => f.code)).not.toContain('large_amount');
  });
});
