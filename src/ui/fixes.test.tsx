// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createDemo, type Demo } from '../demo/createDemo';
import { SCENARIOS, runScenarioOnFreshDemo } from '../demo/scenarios';
import { DemoProvider } from './DemoContext';
import { LisaPhone, lisaScreenState } from './LisaPhone';

afterEach(cleanup);

function renderLisa(demo: Demo) {
  return render(
    <DemoProvider demo={demo}>
      <LisaPhone />
    </DemoProvider>,
  );
}

function newScamHold(demo: Demo, amount: number) {
  act(() => {
    demo.bank.startPayment({ newPayeeName: `Scam Co ${amount}`, amount, method: 'wire', activeCall: true });
  });
}

describe("Fix 1: Lisa's phone shows one state at a time", () => {
  it('picks exactly one state', () => {
    expect(lisaScreenState(1, true)).toBe('pending'); // a pending hold always wins
    expect(lisaScreenState(1, false)).toBe('pending');
    expect(lisaScreenState(0, true)).toBe('answered');
    expect(lisaScreenState(0, false)).toBe('quiet');
  });

  it('after Lisa says No, a NEW hold clears the old "Payment stopped" confirmation', () => {
    const demo = createDemo();
    newScamHold(demo, 3000);
    const { container } = renderLisa(demo);

    fireEvent.click(screen.getByRole('button', { name: 'No, cancel it' }));
    expect(screen.getByText('Payment stopped')).toBeTruthy();
    expect(container.querySelector('[data-lisa-state]')?.getAttribute('data-lisa-state')).toBe('answered');

    // A new risky payment arrives.
    newScamHold(demo, 4000);

    expect(screen.queryByText('Payment stopped')).toBeNull();
    expect(screen.getByText('Is this payment real?')).toBeTruthy();
    expect(screen.getByText('$4,000.00')).toBeTruthy();
    expect(container.querySelector('[data-lisa-state]')?.getAttribute('data-lisa-state')).toBe('pending');
    // History is hidden while a decision is pending, so only one thing is on screen.
    expect(screen.queryByText('Your past answers')).toBeNull();
  });

  it('the cleared confirmation does not come back after the new hold is answered', () => {
    const demo = createDemo();
    newScamHold(demo, 3000);
    renderLisa(demo);
    fireEvent.click(screen.getByRole('button', { name: 'No, cancel it' }));
    newScamHold(demo, 4000);
    fireEvent.click(screen.getByRole('button', { name: 'Yes, release it' }));

    expect(screen.getByText('Payment released')).toBeTruthy();
    expect(screen.queryByText('Payment stopped')).toBeNull();
  });

  it('if the new hold then expires, the stale "Payment stopped" message does NOT reappear', () => {
    const demo = createDemo();
    newScamHold(demo, 3000);
    renderLisa(demo);
    fireEvent.click(screen.getByRole('button', { name: 'No, cancel it' }));
    newScamHold(demo, 4000);
    act(() => demo.bank.advanceClock(48)); // nobody answers the $4,000 hold

    expect(screen.queryByText('Payment stopped')).toBeNull();
    expect(screen.getByText('All quiet')).toBeTruthy();
  });
});

describe('Fix 2: each scenario button starts from a fresh demo', () => {
  it('running scenario 3 three times gives one hold each time, not three piled up', () => {
    for (let i = 0; i < 3; i++) {
      const { demo, outcome } = runScenarioOnFreshDemo(SCENARIOS[2]);
      expect(outcome.payment?.status).toBe('on_hold');
      expect(demo.scamdog.holds.listHolds()).toHaveLength(1);
    }
  });

  it('every scenario gets a brand-new demo with the original balance', () => {
    const a = runScenarioOnFreshDemo(SCENARIOS[0]).demo;
    const b = runScenarioOnFreshDemo(SCENARIOS[0]).demo;
    expect(a).not.toBe(b);
    expect(b.bank.getBalance()).toBeCloseTo(18_240.55 - 84, 2); // only ONE $84 payment, not two
  });

  it('scenario 4 still works on a fresh demo (creates the hold, then blocks the scammer)', () => {
    const { demo, outcome } = runScenarioOnFreshDemo(SCENARIOS[3]);
    expect(outcome.title).toBe('Blocked');
    expect(demo.scamdog.holds.listHolds()).toHaveLength(1);
    expect(demo.scamdog.holds.listHolds()[0].state).toBe('waiting_for_contact');
  });
});

describe("Fix 3: Lisa's Yes/No buttons stick to the bottom", () => {
  it('the question and both buttons sit in one sticky bar', () => {
    const demo = createDemo();
    newScamHold(demo, 3000);
    const { container } = renderLisa(demo);
    const bar = container.querySelector('[data-sticky-actions]') as HTMLElement;
    expect(bar.className).toContain('sticky');
    expect(bar.className).toContain('lg:bottom-0');
    expect(bar.textContent).toContain('Is this payment real?');
    expect(bar.querySelectorAll('button')).toHaveLength(2);
  });
});
