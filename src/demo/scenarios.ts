import type { BankPayment } from '../bank/bank';
import { createDemo, type Demo } from './createDemo';

export interface ScenarioOutcome {
  title: string;
  message: string;
  tone: 'good' | 'warn' | 'bad';
  payment?: BankPayment;
}

export interface Scenario {
  id: number;
  label: string;
  short: string;
  run: (demo: Demo) => ScenarioOutcome;
}

function pay(demo: Demo, input: Parameters<Demo['bank']['startPayment']>[0]): BankPayment {
  const result = demo.bank.startPayment(input);
  if (!result.ok) throw new Error(result.error);
  return result.payment;
}

/** Runs a scenario, turning a bank refusal (e.g. not enough money) into a friendly message instead of a crash. */
export function runScenario(scenario: Scenario, demo: Demo): ScenarioOutcome {
  try {
    return scenario.run(demo);
  } catch (err) {
    return { title: "Couldn't run", message: `${(err as Error).message} Press "Reset demo" to start fresh.`, tone: 'warn' };
  }
}

/**
 * What the scenario buttons use: throw away the old demo and run the scenario
 * on a brand-new one, so each button always tells one clean story
 * (no duplicate holds piling up on the dashboard).
 */
export function runScenarioOnFreshDemo(scenario: Scenario): { demo: Demo; outcome: ScenarioOutcome } {
  const demo = createDemo();
  return { demo, outcome: runScenario(scenario, demo) };
}

export const SCENARIOS: Scenario[] = [
  {
    id: 1,
    label: '$84 electric bill',
    short: 'Known payee, normal amount',
    run(demo) {
      const p = pay(demo, { payeeId: 'payee-electric', amount: 84, method: 'bill_pay', activeCall: false });
      return { title: 'Low risk: sent', message: `Score ${p.assessment?.score}. Nothing unusual, so the payment went straight through.`, tone: 'good', payment: p };
    },
  },
  {
    id: 2,
    label: '$600 to new payee',
    short: 'Medium: quick-check question',
    run(demo) {
      const p = pay(demo, { newPayeeName: 'R. Thompson Roofing', amount: 600, method: 'transfer', activeCall: false });
      return { title: 'Medium risk: quick check', message: `Score ${p.assessment?.score}. Margaret's phone now asks one question before sending.`, tone: 'warn', payment: p };
    },
  },
  {
    id: 3,
    label: '$9,500 wire during a call',
    short: 'High: paused, Lisa asked',
    run(demo) {
      const p = pay(demo, { newPayeeName: 'Secure Account Services', amount: 9500, method: 'wire', activeCall: true });
      return { title: 'High risk: on hold', message: `Score ${p.assessment?.score}. Payment paused. Lisa has been asked "Is this payment real?"`, tone: 'bad', payment: p };
    },
  },
  {
    id: 4,
    label: 'Scammer tries to approve',
    short: "Signed in as Margaret: blocked",
    run(demo) {
      // Use a waiting hold if there is one; otherwise create the $9,500 scam first.
      let hold = demo.scamdog.holds.listHolds().filter((h) => h.state === 'waiting_for_contact').at(-1);
      let payment: BankPayment | undefined;
      if (!hold) {
        payment = pay(demo, { newPayeeName: 'Secure Account Services', amount: 9500, method: 'wire', activeCall: true });
        hold = demo.scamdog.holds.getHold(payment.holdId!)!;
      } else {
        payment = demo.bank.getPayment(hold.paymentRef) ?? undefined;
      }
      const attempt = demo.scamdog.holds.approve(hold.id, demo.margaretSession);
      demo.bank.refresh();
      if (attempt.ok) {
        return { title: 'SECURITY FAILURE', message: 'The account holder released their own hold. This should never happen.', tone: 'bad', payment };
      }
      return {
        title: 'Blocked',
        message: `Someone signed in as Margaret tried to approve the $${hold.amount.toLocaleString()} hold. Scamdog refused: ${attempt.message}`,
        tone: 'good',
        payment,
      };
    },
  },
  {
    id: 5,
    label: 'Live scam call',
    short: 'Scamdog only sees "on a call"',
    run(demo) {
      demo.call.ring();
      return {
        title: 'Incoming call',
        message: "Margaret's phone is ringing. Answer it and watch the call panel: you hear everything, Scamdog only learns that a call is active.",
        tone: 'warn',
      };
    },
  },
];
