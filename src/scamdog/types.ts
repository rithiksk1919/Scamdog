import type { RISKY_METHODS } from './config';

/** How the money is being sent. */
export type PaymentMethod = 'bill_pay' | 'transfer' | 'card' | (typeof RISKY_METHODS)[number];

/**
 * What the bank tells Scamdog about a payment it is ABOUT to make.
 * Notice what is missing: no account numbers, no balances. Scamdog
 * only needs a payee id/name and an amount to judge risk.
 */
export interface PaymentRequest {
  /** The bank's own reference for this payment (opaque to Scamdog). */
  paymentRef: string;
  customerId: string;
  payeeId: string;
  payeeName: string;
  amount: number;
  method: PaymentMethod;
  /** True if the customer's phone reports an active call right now. */
  activeCall: boolean;
}

/** One earlier payment, used only to spot patterns. Passed in, never stored. */
export interface PastPayment {
  payeeId: string;
  amount: number;
  /** When it was sent, in milliseconds since 1970 (same unit as Date.now()). */
  at: number;
}

/**
 * Background the bank passes in with each payment. Scamdog reads it
 * for this one decision and does not keep it.
 */
export interface CustomerContext {
  /** Payees the customer has paid before. */
  knownPayeeIds: string[];
  /**
   * The customer's past payments (any order). Scamdog works out the "usual
   * payment" from these itself (the median), and uses them to spot
   * escalating transfers. The bank never hands Scamdog a ready-made average.
   */
  pastPayments: PastPayment[];
}

export type RiskTier = 'low' | 'medium' | 'high';

export type RedFlagCode =
  | 'new_payee'
  | 'large_amount'
  | 'risky_method'
  | 'active_call'
  | 'escalating_transfers'
  | 'quick_check_yes';

/** One reason the score went up. This is what the "Why" panel shows. */
export interface RedFlag {
  code: RedFlagCode;
  label: string;
  points: number;
}

/** What Scamdog tells the bank to do next. */
export type NextStep =
  | 'allow' // low risk: let it go through
  | 'ask_quick_check' // medium risk: ask the customer the quick-check question
  | 'hold_for_contact'; // high risk: pause and ask the trusted contact

export interface RiskAssessment {
  score: number;
  tier: RiskTier;
  flags: RedFlag[];
  nextStep: NextStep;
}
