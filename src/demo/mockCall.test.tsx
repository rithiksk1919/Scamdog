import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DemoProvider } from '../ui/DemoContext';
import { MargaretPhone } from '../ui/MargaretPhone';
import { MockCallPanel } from '../ui/MockCallPanel';
import { createDemo } from './createDemo';
import { CALLER_INSTRUCTIONS, MockCall, SCAM_SCRIPT } from './mockCall';
import { SCENARIOS, runScenarioOnFreshDemo } from './scenarios';

describe('MockCall', () => {
  it('rings, answers, plays the script, and hangs up', () => {
    const call = new MockCall();
    expect(call.isActive()).toBe(false);
    call.ring();
    expect(call.state).toBe('ringing');
    expect(call.isActive()).toBe(false); // ringing is not an active call
    call.answer();
    expect(call.isActive()).toBe(true);
    expect(call.transcript).toHaveLength(1);
    while (call.nextLine());
    expect(call.transcript).toHaveLength(SCAM_SCRIPT.length);
    expect(call.scriptFinished).toBe(true);
    call.hangUp();
    expect(call.isActive()).toBe(false);
    expect(call.state).toBe('ended');
  });

  it('declining never makes the call active', () => {
    const call = new MockCall();
    call.ring();
    call.decline();
    expect(call.state).toBe('ended');
    expect(call.isActive()).toBe(false);
  });

  it('the caller only pushes back about the hold while still on the line', () => {
    const call = new MockCall();
    call.ring();
    call.answer();
    call.showAll();
    call.hangUp();
    call.reactToHold();
    expect(call.transcript).toHaveLength(SCAM_SCRIPT.length);
  });
});

describe('Scenario 5: live scam call', () => {
  it('rings Margaret on a fresh demo without making a payment', () => {
    const { demo, outcome } = runScenarioOnFreshDemo(SCENARIOS[4]);
    expect(demo.call.state).toBe('ringing');
    expect(outcome.payment).toBeUndefined();
    expect(demo.bank.getBalance()).toBeCloseTo(18_240.55, 2);
  });

  it("following the caller's instructions while on the call gets the wire held", () => {
    const demo = createDemo();
    demo.call.ring();
    demo.call.answer();
    const r = demo.bank.startPayment({ newPayeeName: CALLER_INSTRUCTIONS.payeeName, amount: CALLER_INSTRUCTIONS.amount, method: CALLER_INSTRUCTIONS.method, activeCall: demo.call.isActive() });
    expect(r.ok && r.payment.status).toBe('on_hold');
    expect(r.ok && r.payment.assessment?.flags.map((f) => f.code)).toContain('active_call');
  });

  it('Scamdog receives only the activeCall boolean, never call details', () => {
    const demo = createDemo();
    demo.call.ring();
    demo.call.answer();
    demo.call.showAll();
    const r = demo.bank.startPayment({ newPayeeName: CALLER_INSTRUCTIONS.payeeName, amount: CALLER_INSTRUCTIONS.amount, method: CALLER_INSTRUCTIONS.method, activeCall: demo.call.isActive() });
    const req = demo.bank.scamdogRequestFor(r.ok ? r.payment.id : '')!;
    expect(Object.keys(req).sort()).toEqual(['activeCall', 'amount', 'customerId', 'method', 'payeeId', 'payeeName', 'paymentRef']);
    expect(req.activeCall).toBe(true);
    const sent = JSON.stringify(req);
    for (const line of SCAM_SCRIPT) expect(sent).not.toContain(line.text);
    expect(sent).not.toContain('555');
  });
});

describe('call screens render', () => {
  const render = (demo: ReturnType<typeof createDemo>, node: React.ReactNode) =>
    renderToString(<DemoProvider demo={demo}>{node}</DemoProvider>).replaceAll('<!-- -->', '');

  it("shows the incoming call on Margaret's phone, then the in-call banner", () => {
    const demo = createDemo();
    demo.call.ring();
    const phone = () => render(demo, <MargaretPhone view={{ screen: 'home' }} setView={() => {}} onPaymentStarted={() => {}} />);
    expect(phone()).toContain('Incoming call');
    demo.call.answer();
    const html = phone();
    expect(html).toContain('Hang up');
    expect(html).toContain('Hello, Margaret');
  });

  it('the send screen shows the real call instead of the demo toggle', () => {
    const demo = createDemo();
    demo.call.ring();
    demo.call.answer();
    const html = render(demo, <MargaretPhone view={{ screen: 'send', payee: { newName: 'Secure Account Services' }, method: 'wire', amount: 9500 }} setView={() => {}} onPaymentStarted={() => {}} />);
    expect(html).toContain('on a phone call');
    expect(html).not.toContain('Simulate: on a phone call');
    expect(html).toContain('value="9500"');
  });

  it('the call panel hides when idle and lists what Scamdog never gets', () => {
    const demo = createDemo();
    expect(render(demo, <MockCallPanel onFollowCaller={() => {}} />)).toBe('');
    demo.call.ring();
    demo.call.answer();
    const html = render(demo, <MockCallPanel onFollowCaller={() => {}} />);
    expect(html).toContain('What Scamdog receives');
    expect(html).toContain('Anything said on the call');
    expect(html).toContain('activeCall: true');
  });
});
