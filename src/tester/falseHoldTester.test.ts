import { describe, expect, it } from 'vitest';
import { buildCases, runFalseHoldTest } from './falseHoldTester';

describe('false-hold tester', () => {
  it('builds 100 normal and 43 scam fictional payments', () => {
    const cases = buildCases(1);
    expect(cases.filter((c) => c.kind === 'normal')).toHaveLength(100);
    expect(cases.filter((c) => c.kind === 'scam')).toHaveLength(43);
  });

  it('same seed gives the same results (repeatable for the video)', () => {
    expect(runFalseHoldTest(7)).toEqual(runFalseHoldTest(7));
  });

  it('reports scams caught and normal payments wrongly held', () => {
    const r = runFalseHoldTest(1);
    // Scams: every high-pressure scam is held; smaller ones get the question; fake invoices slip through.
    expect(r.scam).toEqual({ total: 43, held: 24, askedQuestion: 16, missed: 3 });
    // Normal life: only the big real wires to new payees are held.
    expect(r.normal).toEqual({ total: 100, wronglyHeld: 6, askedQuestion: 6, passed: 88 });
  });

  it('results hold for many random batches, not just one lucky seed', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const r = runFalseHoldTest(seed);
      expect(r.normal.wronglyHeld).toBe(6);
      expect(r.scam.held + r.scam.askedQuestion).toBe(40);
    }
  });

  it('no regular bill is ever held', () => {
    const r = runFalseHoldTest(3);
    const bills = r.groups.find((g) => g.group === 'Regular bills and shopping')!;
    expect(bills.low).toBe(bills.total);
  });
});
