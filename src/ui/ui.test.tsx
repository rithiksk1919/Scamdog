import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createDemo } from '../demo/createDemo';
import { SCENARIOS } from '../demo/scenarios';
import { DemoProvider } from './DemoContext';
import { MargaretPhone, type MargaretView } from './MargaretPhone';

function renderMargaret(view: MargaretView, demo = createDemo()) {
  return renderToString(
    <DemoProvider demo={demo}>
      <MargaretPhone view={view} setView={() => {}} onPaymentStarted={() => {}} />
    </DemoProvider>,
  ).replaceAll("<!-- -->", "");
}

describe("Margaret's screens render", () => {
  it('home shows balance and recent payments', () => {
    const html = renderMargaret({ screen: 'home' });
    expect(html).toContain('Hello, Margaret');
    expect(html).toContain('$18,240.55');
    expect(html).toContain('Fresh Harvest Market');
  });

  it('send money screen', () => {
    expect(renderMargaret({ screen: 'send' })).toContain('Who are you paying?');
  });

  it('quick-check question screen (scenario 2)', () => {
    const demo = createDemo();
    const p = SCENARIOS[1].run(demo).payment!;
    // React escapes the apostrophe in "don't".
    expect(renderMargaret({ screen: 'payment', paymentId: p.id }, demo)).toMatch(/Did anyone you don(&#x27;|')t know ask you to send this\?/);
  });

  it('payment on hold screen (scenario 3)', () => {
    const demo = createDemo();
    const p = SCENARIOS[2].run(demo).payment!;
    const html = renderMargaret({ screen: 'payment', paymentId: p.id }, demo);
    expect(html).toContain('paused this payment');
    expect(html).toContain('No money has left your account');
  });
});

import { LisaPhone } from './LisaPhone';

function renderLisa(demo: ReturnType<typeof createDemo>) {
  return renderToString(
    <DemoProvider demo={demo}>
      <LisaPhone />
    </DemoProvider>,
  ).replaceAll('<!-- -->', '');
}

describe("Lisa's screen", () => {
  it('shows "All quiet" when nothing is held', () => {
    expect(renderLisa(createDemo())).toContain('All quiet');
  });

  it('shows the approval card with payee, amount, Yes and No after scenario 3', () => {
    const demo = createDemo();
    SCENARIOS[2].run(demo);
    const html = renderLisa(demo);
    expect(html).toContain('Is this payment real?');
    expect(html).toContain('Secure Account Services');
    expect(html).toContain('$9,500.00');
    expect(html).toContain('No, cancel it');
    expect(html).toContain('Yes, release it');
  });

  it('moves the hold to "past answers" after Lisa decides', () => {
    const demo = createDemo();
    SCENARIOS[2].run(demo);
    const hold = demo.scamdog.holds.listWaitingForContact('lisa')[0];
    demo.scamdog.holds.reject(hold.id, demo.lisaSession);
    const html = renderLisa(demo);
    expect(html).toContain('Your past answers');
    expect(html).toContain('Cancelled');
  });
});

import { WhyPanel } from './WhyPanel';

function renderWhy(demo: ReturnType<typeof createDemo>, paymentId: string | null) {
  return renderToString(
    <DemoProvider demo={demo}>
      <WhyPanel paymentId={paymentId} />
    </DemoProvider>,
  ).replaceAll('<!-- -->', '');
}

describe('Why panel', () => {
  it('lists every red flag with its points for scenario 3', () => {
    const demo = createDemo();
    const p = SCENARIOS[2].run(demo).payment!;
    const html = renderWhy(demo, p.id);
    expect(html).toContain('First payment to this payee');
    expect(html).toContain('more than 3x the usual payment');
    expect(html).toContain('Hard-to-reverse payment type (wire)');
    expect(html).toContain('on a phone call');
    expect(html.match(/\+25/g)).toHaveLength(4);
    expect(html).toContain('High risk');
  });

  it('says "No red flags" for the $84 electric bill', () => {
    const demo = createDemo();
    const p = SCENARIOS[0].run(demo).payment!;
    expect(renderWhy(demo, p.id)).toContain('No red flags');
  });

  it('shows the empty hint before anything runs', () => {
    expect(renderWhy(createDemo(), null)).toContain('Run a scenario');
  });
});

import { BankDashboard } from './BankDashboard';
import { CustomPaymentForm } from './CustomPaymentForm';

describe('custom form + bank dashboard', () => {
  it('custom form renders amount, payee, type and active-call controls', () => {
    const html = renderToString(
      <DemoProvider demo={createDemo()}>
        <CustomPaymentForm onStarted={() => {}} />
      </DemoProvider>,
    );
    for (const text of ['Amount', 'Payee', 'Type', 'Active phone call']) expect(html).toContain(text);
  });

  it('dashboard counts held, released, cancelled and expired payments and lists blocked attempts', () => {
    const demo = createDemo();
    const lisa = demo.lisaSession;
    // one released, one cancelled, one expired, one still held + a blocked attempt
    demo.bank.startPayment({ newPayeeName: 'Quick Cash Kiosk', amount: 2000, method: 'crypto', activeCall: true });
    demo.scamdog.holds.approve(demo.scamdog.holds.listWaitingForContact('lisa')[0].id, lisa);
    SCENARIOS[2].run(demo);
    demo.scamdog.holds.reject(demo.scamdog.holds.listWaitingForContact('lisa')[0].id, lisa);
    SCENARIOS[2].run(demo);
    demo.bank.advanceClock(48);
    SCENARIOS[3].run(demo);

    const states = demo.scamdog.holds.listHolds().map((h) => h.state).sort();
    expect(states).toEqual(['cancelled', 'expired', 'released', 'waiting_for_contact']);

    const html = renderToString(
      <DemoProvider demo={demo}>
        <BankDashboard onSelect={() => {}} />
      </DemoProvider>,
    ).replaceAll('<!-- -->', '');
    expect(html).toContain('Fraud flag');
    expect(html).toContain('Account holder tried to decide own hold');
  });
});

import { runScenario } from '../demo/scenarios';

describe('scenario safety', () => {
  it('running scenario 3 after the money is gone shows a message instead of crashing', () => {
    const demo = createDemo();
    SCENARIOS[2].run(demo);
    demo.scamdog.holds.approve(demo.scamdog.holds.listWaitingForContact('lisa')[0].id, demo.lisaSession);
    const out = runScenario(SCENARIOS[2], demo);
    expect(out.title).toBe("Couldn't run");
    expect(out.message).toContain('Not enough money');
  });
});
