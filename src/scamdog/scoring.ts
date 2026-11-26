import {
  ESCALATION,
  LARGE_AMOUNT_MULTIPLIER,
  RISK_POINTS,
  RISKY_METHODS,
  TIER_THRESHOLDS,
} from './config';
import type {
  CustomerContext,
  NextStep,
  PastPayment,
  PaymentRequest,
  RedFlag,
  RiskAssessment,
  RiskTier,
} from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Turns a number score into low / medium / high. */
export function tierForScore(score: number): RiskTier {
  if (score >= TIER_THRESHOLDS.high) return 'high';
  if (score >= TIER_THRESHOLDS.medium) return 'medium';
  return 'low';
}

function nextStepForTier(tier: RiskTier): NextStep {
  if (tier === 'high') return 'hold_for_contact';
  if (tier === 'medium') return 'ask_quick_check';
  return 'allow';
}

/**
 * The customer's "typical" payment = the middle value (median) of their past
 * amounts. We use the median, not the average, so one unusual big payment
 * doesn't make every future big payment look normal.
 */
export function typicalPaymentAmount(amounts: number[]): number {
  if (amounts.length === 0) return 0;
  const sorted = [...amounts].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** True if recent payments to this payee keep growing and this one is bigger still. */
export function isEscalating(
  payeeId: string,
  amount: number,
  pastPayments: PastPayment[],
  now: number,
): boolean {
  const windowStart = now - ESCALATION.windowDays * DAY_MS;
  const toPayee = pastPayments
    .filter((p) => p.payeeId === payeeId && p.at >= windowStart && p.at <= now)
    .sort((a, b) => a.at - b.at);

  if (toPayee.length < ESCALATION.minPriorPayments) return false;

  const amounts = [...toPayee.map((p) => p.amount), amount];
  for (let i = 1; i < amounts.length; i++) {
    if (amounts[i] <= amounts[i - 1]) return false;
  }
  return true;
}

/**
 * Scores one payment. Pure function: same inputs, same answer, nothing saved.
 * `now` is passed in so tests and the simulated clock control time.
 */
export function assessPayment(
  payment: PaymentRequest,
  context: CustomerContext,
  now: number,
): RiskAssessment {
  const flags: RedFlag[] = [];

  if (!context.knownPayeeIds.includes(payment.payeeId)) {
    flags.push({ code: 'new_payee', label: 'First payment to this payee', points: RISK_POINTS.newPayee });
  }

  // Usual payment = MEDIAN of all past payments (not the latest, not the average).
  const typical = typicalPaymentAmount(context.pastPayments.map((p) => p.amount));
  if (typical > 0 && payment.amount > typical * LARGE_AMOUNT_MULTIPLIER) {
    flags.push({
      code: 'large_amount',
      label: `Amount is more than ${LARGE_AMOUNT_MULTIPLIER}x the usual payment (usual: $${typical.toFixed(2)})`,
      points: RISK_POINTS.largeAmount,
    });
  }

  if ((RISKY_METHODS as readonly string[]).includes(payment.method)) {
    flags.push({
      code: 'risky_method',
      label: `Hard-to-reverse payment type (${payment.method.replace('_', ' ')})`,
      points: RISK_POINTS.riskyMethod,
    });
  }

  if (payment.activeCall) {
    flags.push({ code: 'active_call', label: 'Customer is on a phone call right now', points: RISK_POINTS.activeCall });
  }

  if (isEscalating(payment.payeeId, payment.amount, context.pastPayments, now)) {
    flags.push({
      code: 'escalating_transfers',
      label: 'Payments to this payee keep getting bigger',
      points: RISK_POINTS.escalatingTransfers,
    });
  }

  const score = flags.reduce((sum, f) => sum + f.points, 0);
  const tier = tierForScore(score);
  return { score, tier, flags, nextStep: nextStepForTier(tier) };
}

/**
 * Medium-risk payments ask: "Did anyone you don't know ask you to send this?"
 * Answer yes  -> treat as high risk (hold for the trusted contact).
 * Answer no   -> the payment can go through.
 * Score is unchanged; the "yes" is recorded as a flag so the Why panel can show it.
 */
export function applyQuickCheckAnswer(
  assessment: RiskAssessment,
  strangerAskedThem: boolean,
): RiskAssessment {
  if (assessment.tier !== 'medium') {
    throw new Error('The quick-check question only applies to medium-risk payments.');
  }
  if (!strangerAskedThem) {
    return { ...assessment, nextStep: 'allow' };
  }
  return {
    ...assessment,
    tier: 'high',
    nextStep: 'hold_for_contact',
    flags: [
      ...assessment.flags,
      { code: 'quick_check_yes', label: 'Customer said a stranger asked them to send this', points: 0 },
    ],
  };
}
