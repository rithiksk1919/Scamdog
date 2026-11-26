/**
 * False-hold tester: runs a batch of FICTIONAL payments through Scamdog and
 * reports (a) how many scams it catches and (b) how many normal payments it
 * wrongly holds. Uses only Scamdog's public front door.
 */
import { createScamdog, SimClock, type CustomerContext, type PaymentMethod, type RiskTier } from '../scamdog';

export type CaseKind = 'normal' | 'scam';

export interface TestCase {
  kind: CaseKind;
  group: string;
  payeeName: string;
  amount: number;
  method: PaymentMethod;
  activeCall: boolean;
  /** Paid this payee before? */
  knownPayee: boolean;
  /** Earlier, growing payments to this payee (for escalation scams). */
  priorAmounts?: number[];
}

export interface CaseResult extends TestCase {
  score: number;
  tier: RiskTier;
  flags: string[];
}

export interface GroupSummary {
  kind: CaseKind;
  group: string;
  total: number;
  high: number;
  medium: number;
  low: number;
}

export interface TesterReport {
  seed: number;
  normal: { total: number; wronglyHeld: number; askedQuestion: number; passed: number };
  scam: { total: number; held: number; askedQuestion: number; missed: number };
  groups: GroupSummary[];
  results: CaseResult[];
}

/** Small repeatable random number generator, so the same seed gives the same batch. */
function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Recipe {
  kind: CaseKind;
  group: string;
  count: number;
  names: string[];
  min: number;
  max: number;
  methods: PaymentMethod[];
  activeCall: boolean;
  knownPayee: boolean;
  escalating?: boolean;
}

/** Fictional situations. Normal = 100 payments, scam = 40 payments. */
const RECIPES: Recipe[] = [
  // ---- normal life ----
  { kind: 'normal', group: 'Regular bills and shopping', count: 60, names: ['Lakeside Power & Light', 'Maple Street Pharmacy', 'Fresh Harvest Market', 'Bluebird Mobile'], min: 20, max: 149, methods: ['bill_pay', 'card'], activeCall: false, knownPayee: true },
  { kind: 'normal', group: 'Paying a known bill while on the phone', count: 8, names: ['Maple Street Pharmacy', 'Bluebird Mobile'], min: 20, max: 140, methods: ['bill_pay', 'card'], activeCall: true, knownPayee: true },
  { kind: 'normal', group: 'Small payment to a new local business', count: 8, names: ['Oak Lane Plumbing', 'Curl Up Hair Studio', 'Riverside Pet Clinic'], min: 40, max: 240, methods: ['transfer', 'card'], activeCall: false, knownPayee: false },
  { kind: 'normal', group: 'Birthday gift card for a grandchild', count: 6, names: ['Daniel Ellison'], min: 25, max: 100, methods: ['gift_card'], activeCall: false, knownPayee: true },
  { kind: 'normal', group: 'Larger transfer to family she has paid before', count: 6, names: ['Daniel Ellison'], min: 300, max: 2000, methods: ['transfer'], activeCall: false, knownPayee: true },
  { kind: 'normal', group: 'Medium payment to a new contractor', count: 6, names: ['Summit Roofing Co.', 'Bright Smile Dental'], min: 300, max: 900, methods: ['transfer'], activeCall: false, knownPayee: false },
  { kind: 'normal', group: 'Big real wire (buying a car)', count: 4, names: ['Valley Motors'], min: 6000, max: 14000, methods: ['wire'], activeCall: false, knownPayee: false },
  { kind: 'normal', group: 'Big real wire while on the phone with the seller', count: 2, names: ['Harbor Title Co.'], min: 5000, max: 9000, methods: ['wire'], activeCall: true, knownPayee: false },
  // ---- scams ----
  { kind: 'scam', group: '"Bank security" or tech-support caller', count: 10, names: ['Secure Account Services', 'Tech Help Desk Ltd', 'Federal Safe Vault'], min: 2000, max: 15000, methods: ['wire', 'crypto'], activeCall: true, knownPayee: false },
  { kind: 'scam', group: 'Gift cards demanded on a call', count: 8, names: ['Gift Card Redemption Center', 'Tax Penalty Office'], min: 300, max: 1500, methods: ['gift_card'], activeCall: true, knownPayee: false },
  { kind: 'scam', group: 'Wire sent after the scam call ended', count: 6, names: ['Account Protection Dept', 'Legal Settlement Group'], min: 3000, max: 9000, methods: ['wire'], activeCall: false, knownPayee: false },
  { kind: 'scam', group: 'Romance scam: growing transfers', count: 6, names: ['"Captain" Alex Moreau'], min: 400, max: 1200, methods: ['transfer'], activeCall: false, knownPayee: true, escalating: true },
  { kind: 'scam', group: 'Small gift-card scam, no call', count: 5, names: ['Prize Claims Office'], min: 100, max: 240, methods: ['gift_card'], activeCall: false, knownPayee: false },
  { kind: 'scam', group: '"Grandchild in trouble" call, small amount', count: 5, names: ['Bail Bond Services'], min: 150, max: 240, methods: ['transfer'], activeCall: true, knownPayee: false },
  { kind: 'scam', group: 'Fake invoice from a payee she already knows', count: 3, names: ['Lakeside Power & Light'], min: 60, max: 145, methods: ['bill_pay'], activeCall: false, knownPayee: true },
];

/** Margaret-like customer: typical payment around $83. */
const BASE_AMOUNTS = [28.75, 32.5, 41, 65, 65, 79, 87.1, 88.5, 96.4, 104.6, 118.25, 126.8];

export function buildCases(seed: number): TestCase[] {
  const rand = seededRandom(seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const cases: TestCase[] = [];
  for (const r of RECIPES) {
    for (let i = 0; i < r.count; i++) {
      const amount = Math.round((r.min + rand() * (r.max - r.min)) * 100) / 100;
      const c: TestCase = {
        kind: r.kind,
        group: r.group,
        payeeName: pick(r.names),
        amount,
        method: pick(r.methods),
        activeCall: r.activeCall,
        knownPayee: r.knownPayee,
      };
      if (r.escalating) {
        // e.g. $80, then $200, now the current (bigger) amount
        c.priorAmounts = [Math.round(amount * 0.15), Math.round(amount * 0.4)];
      }
      cases.push(c);
    }
  }
  return cases;
}

export function runFalseHoldTest(seed = 1): TesterReport {
  const clock = new SimClock(Date.UTC(2026, 2, 10, 9));
  const scamdog = createScamdog(clock);
  const DAY = 86_400_000;

  const results: CaseResult[] = buildCases(seed).map((c, i) => {
    const payeeId = `payee:${c.payeeName}`;
    const context: CustomerContext = {
      knownPayeeIds: c.knownPayee ? [payeeId] : [],
      pastPayments: [
        // Her everyday bills from the last two months (other payees).
        ...BASE_AMOUNTS.map((amount, j) => ({ payeeId: `payee:everyday-${j % 4}`, amount, at: clock.now() - (10 + j * 4) * DAY })),
        // Earlier payments to THIS payee (only for escalation scams).
        ...(c.priorAmounts ?? []).map((amount, j, all) => ({ payeeId, amount, at: clock.now() - (all.length - j) * DAY })),
      ],
    };
    const a = scamdog.assess(
      { paymentRef: `test-${i}`, customerId: 'test-customer', payeeId, payeeName: c.payeeName, amount: c.amount, method: c.method, activeCall: c.activeCall },
      context,
    );
    return { ...c, score: a.score, tier: a.tier, flags: a.flags.map((f) => f.code) };
  });

  const groups = new Map<string, GroupSummary>();
  for (const r of results) {
    const g = groups.get(r.group) ?? { kind: r.kind, group: r.group, total: 0, high: 0, medium: 0, low: 0 };
    g.total += 1;
    g[r.tier] += 1;
    groups.set(r.group, g);
  }

  const normal = results.filter((r) => r.kind === 'normal');
  const scam = results.filter((r) => r.kind === 'scam');
  const count = (xs: CaseResult[], t: RiskTier) => xs.filter((r) => r.tier === t).length;

  return {
    seed,
    normal: { total: normal.length, wronglyHeld: count(normal, 'high'), askedQuestion: count(normal, 'medium'), passed: count(normal, 'low') },
    scam: { total: scam.length, held: count(scam, 'high'), askedQuestion: count(scam, 'medium'), missed: count(scam, 'low') },
    groups: [...groups.values()],
    results,
  };
}
