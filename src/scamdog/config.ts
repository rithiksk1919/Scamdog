/**
 * Every number Scamdog uses lives here, so a bank (or a judge) can see
 * and tune the rules in one place.
 */

/** Points added for each red flag. */
export const RISK_POINTS = {
  newPayee: 25,
  largeAmount: 25,
  riskyMethod: 25,
  activeCall: 25,
  escalatingTransfers: 15,
} as const;

/** A payment is "large" if it is more than this many times the customer's typical payment. */
export const LARGE_AMOUNT_MULTIPLIER = 3;

/** Payment types scammers love because they are hard to undo. */
export const RISKY_METHODS = ['wire', 'crypto', 'gift_card'] as const;

/** Score cut-offs. Below `medium` is low; `medium` up to `high - 1` is medium; `high` and up is high. */
export const TIER_THRESHOLDS = {
  medium: 30,
  high: 60,
} as const;

/**
 * Escalating transfers: the customer already sent at least `minPriorPayments`
 * payments to the same payee in the last `windowDays` days, each bigger than
 * the one before, and this new one is bigger again (e.g. $50, then $200, now $900).
 */
export const ESCALATION = {
  windowDays: 7,
  minPriorPayments: 2,
} as const;

/** How long the trusted contact has to answer before the hold expires. */
export const HOLD_EXPIRY_HOURS = 48;

/** A new or changed trusted contact must wait this long before they can approve anything. */
export const CONTACT_COOLING_OFF_HOURS = 72;

/** The quick-check question shown for medium-risk payments. */
export const QUICK_CHECK_QUESTION = "Did anyone you don't know ask you to send this?";
