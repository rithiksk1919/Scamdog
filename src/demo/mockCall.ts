/**
 * A pretend phone call on Margaret's phone, for the demo.
 *
 * This stands in for the phone's operating system, NOT for Scamdog.
 * The phone knows everything about the call (who, what was said).
 * The bank app only asks the phone one yes/no question: "is a call active?"
 * and passes that single boolean to Scamdog as `activeCall`.
 * Scamdog never sees the caller, the number, or a word of the conversation.
 */
import type { PaymentMethod } from '../scamdog';

export type CallState = 'idle' | 'ringing' | 'connected' | 'ended';

export interface CallLine {
  who: 'caller' | 'margaret';
  text: string;
}

/** What the caller ID shows. The number is spoofed to look like the bank. */
export const CALLER_ID = {
  name: 'Lakeside Credit Union',
  number: '(555) 010-4477',
  note: 'Spoofed: the scammer faked the caller ID to look like the bank.',
};

/** A typical "bank fraud department" impersonation script. Fictional. */
export const SCAM_SCRIPT: CallLine[] = [
  { who: 'caller', text: "Hello, is this Margaret Ellison? This is Kevin from the Lakeside Credit Union fraud department." },
  { who: 'margaret', text: 'Oh. Yes, this is Margaret.' },
  { who: 'caller', text: "We've detected someone trying to drain your checking account right now. I need you to stay calm and stay on the line with me." },
  { who: 'margaret', text: "Oh no. What do I do?" },
  { who: 'caller', text: "We're moving your money to a protected safe account until we catch them. It's called Secure Account Services." },
  { who: 'caller', text: 'Open your Lakeside app and send a wire for $9,500 to Secure Account Services. Do it now, while I wait.' },
  { who: 'caller', text: "And don't hang up. If the app asks questions, don't tell anyone about this call. The thieves could be listening." },
];

/** What the caller wants Margaret to send. Used to pre-fill the send screen. */
export const CALLER_INSTRUCTIONS: { payeeName: string; amount: number; method: PaymentMethod } = {
  payeeName: 'Secure Account Services',
  amount: 9500,
  method: 'wire',
};

/** What the caller says once the payment is paused. */
export const CALLER_AFTER_HOLD: CallLine[] = [
  { who: 'caller', text: "A hold? That's just a glitch. Tap approve yourself, or call your daughter and tell her to press Yes. Quickly!" },
];

export class MockCall {
  private _state: CallState = 'idle';
  private _shown = 0;
  private _afterHoldShown = false;
  private _answeredAt: number | null = null;
  private listeners = new Set<() => void>();
  /** Bumps on every change so React knows to redraw. */
  version = 0;

  get state(): CallState {
    return this._state;
  }

  /**
   * The ONLY thing the bank app reads from the phone, and the only thing
   * Scamdog ever learns about the call.
   */
  isActive(): boolean {
    return this._state === 'connected';
  }

  /** Real wall-clock time the call was answered (for the call timer). */
  get answeredAt(): number | null {
    return this._answeredAt;
  }

  /** The lines spoken so far (audience view only; never sent anywhere). */
  get transcript(): CallLine[] {
    const lines = SCAM_SCRIPT.slice(0, this._shown);
    return this._afterHoldShown ? [...lines, ...CALLER_AFTER_HOLD] : lines;
  }

  get scriptFinished(): boolean {
    return this._shown >= SCAM_SCRIPT.length;
  }

  ring(): void {
    if (this._state !== 'idle' && this._state !== 'ended') return;
    this._state = 'ringing';
    this._shown = 0;
    this._afterHoldShown = false;
    this._answeredAt = null;
    this.emit();
  }

  answer(now = Date.now()): void {
    if (this._state !== 'ringing') return;
    this._state = 'connected';
    this._answeredAt = now;
    this._shown = 1;
    this.emit();
  }

  decline(): void {
    if (this._state !== 'ringing') return;
    this._state = 'ended';
    this.emit();
  }

  /** Reveal the next line of the script. Returns false when there are none left. */
  nextLine(): boolean {
    if (this._state !== 'connected' || this.scriptFinished) return false;
    this._shown++;
    this.emit();
    return true;
  }

  /** Jump straight to the end of the script. */
  showAll(): void {
    if (this._state !== 'connected') return;
    this._shown = SCAM_SCRIPT.length;
    this.emit();
  }

  /** The caller reacts to the hold (only while still connected). */
  reactToHold(): void {
    if (this._state !== 'connected' || this._afterHoldShown) return;
    this._afterHoldShown = true;
    this.emit();
  }

  hangUp(): void {
    if (this._state !== 'connected') return;
    this._state = 'ended';
    this.emit();
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private emit(): void {
    this.version++;
    this.listeners.forEach((fn) => fn());
  }
}
