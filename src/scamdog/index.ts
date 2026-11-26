/**
 * Scamdog's front door. The bank app may import ONLY from this file.
 * Scamdog itself never imports anything from the bank.
 */
import { SimClock } from './clock';
import { QUICK_CHECK_QUESTION } from './config';
import { TrustedContactRegistry } from './contacts';
import { HoldService } from './holds';
import { applyQuickCheckAnswer, assessPayment } from './scoring';
import { SessionRegistry } from './sessions';
import type { CustomerContext, PaymentRequest, RiskAssessment } from './types';

export { SimClock } from './clock';
export * as scamdogConfig from './config';
export { typicalPaymentAmount, tierForScore } from './scoring';
export type { TrustedContact, ContactResult } from './contacts';
export type { Hold, HoldState, DecisionResult, DecisionError, AuditEntry, HoldListener } from './holds';
export type * from './types';

/** Creates one Scamdog instance with its own clock, sessions, contacts and holds. */
export function createScamdog(clock: SimClock = new SimClock()) {
  const sessions = new SessionRegistry();
  const contacts = new TrustedContactRegistry(clock);
  const holds = new HoldService(clock, sessions, contacts);

  return {
    clock,
    sessions,
    contacts,
    holds,
    quickCheckQuestion: QUICK_CHECK_QUESTION,
    /** Score a payment using the simulated clock's current time. */
    assess(payment: PaymentRequest, context: CustomerContext): RiskAssessment {
      return assessPayment(payment, context, clock.now());
    },
    answerQuickCheck: applyQuickCheckAnswer,
  };
}

export type Scamdog = ReturnType<typeof createScamdog>;
