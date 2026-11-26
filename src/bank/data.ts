/**
 * Lakeside Credit Union: a FICTIONAL bank with FICTIONAL people.
 * None of these names, numbers, or companies are real.
 */
import type { PaymentMethod } from '../scamdog';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The demo starts at this (pretend) moment: Tue 10 March 2026, 9:00 AM UTC. */
export const DEMO_START = Date.UTC(2026, 2, 10, 9, 0, 0);

export const BANK_NAME = 'Lakeside Credit Union';

export interface Customer {
  id: string;
  firstName: string;
  lastName: string;
  age: number;
  /** Masked, fictional. The bank shows only the last 4 digits. */
  accountLabel: string;
  startingBalance: number;
}

export const MARGARET: Customer = {
  id: 'margaret',
  firstName: 'Margaret',
  lastName: 'Ellison',
  age: 74,
  accountLabel: 'Everyday Checking ••0000',
  startingBalance: 18_240.55,
};

export interface TrustedContactPerson {
  id: string;
  firstName: string;
  lastName: string;
  relationship: string;
  /** When Margaret added Lisa (long ago, so cooling-off is long over). */
  addedAt: number;
}

export const LISA: TrustedContactPerson = {
  id: 'lisa',
  firstName: 'Lisa',
  lastName: 'Ellison',
  relationship: 'Daughter',
  addedAt: DEMO_START - 200 * DAY_MS,
};

export interface Payee {
  id: string;
  name: string;
  category: string;
  /** An emoji-free short tag shown in a round badge. */
  initials: string;
}

export const KNOWN_PAYEES: Payee[] = [
  { id: 'payee-electric', name: 'Lakeside Power & Light', category: 'Electric', initials: 'PL' },
  { id: 'payee-pharmacy', name: 'Maple Street Pharmacy', category: 'Pharmacy', initials: 'MP' },
  { id: 'payee-grocer', name: 'Fresh Harvest Market', category: 'Groceries', initials: 'FH' },
  { id: 'payee-phone', name: 'Bluebird Mobile', category: 'Phone', initials: 'BM' },
];

export interface SeedPayment {
  payeeId: string;
  amount: number;
  method: PaymentMethod;
  daysAgo: number;
}

/** Margaret's normal life: small, regular bills, all under $150. */
export const PAYMENT_HISTORY: SeedPayment[] = [
  { payeeId: 'payee-grocer', amount: 96.4, method: 'card', daysAgo: 2 },
  { payeeId: 'payee-pharmacy', amount: 32.5, method: 'card', daysAgo: 5 },
  { payeeId: 'payee-grocer', amount: 118.25, method: 'card', daysAgo: 9 },
  { payeeId: 'payee-phone', amount: 65.0, method: 'bill_pay', daysAgo: 12 },
  { payeeId: 'payee-grocer', amount: 87.1, method: 'card', daysAgo: 16 },
  { payeeId: 'payee-pharmacy', amount: 41.0, method: 'card', daysAgo: 20 },
  { payeeId: 'payee-grocer', amount: 126.8, method: 'card', daysAgo: 23 },
  { payeeId: 'payee-electric', amount: 79.0, method: 'bill_pay', daysAgo: 28 },
  { payeeId: 'payee-grocer', amount: 104.6, method: 'card', daysAgo: 30 },
  { payeeId: 'payee-phone', amount: 65.0, method: 'bill_pay', daysAgo: 42 },
  { payeeId: 'payee-pharmacy', amount: 28.75, method: 'card', daysAgo: 47 },
  { payeeId: 'payee-electric', amount: 88.5, method: 'bill_pay', daysAgo: 58 },
];

export function seedPaymentTime(daysAgo: number): number {
  return DEMO_START - daysAgo * DAY_MS;
}
