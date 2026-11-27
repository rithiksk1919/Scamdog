import { useEffect, useRef } from 'react';
import { CALLER_ID, CALLER_INSTRUCTIONS } from '../demo/mockCall';
import { useCall, useDemo } from './DemoContext';
import { METHOD_LABEL, money } from './format';
import { DogMark } from './primitives';

/** Seconds between lines of the scam script while the call auto-plays. */
const LINE_DELAY_MS = 3500;

/**
 * The mock call, split in two:
 *  left  = what is said on the call (only the audience sees this),
 *  right = what Scamdog actually receives (one yes/no, nothing else).
 */
/**
 * Runs the call's timing once for the whole page (the panel itself may be
 * drawn twice: beside the phones on desktop, on top on mobile).
 */
export function CallDirector() {
  const { bank } = useDemo();
  const call = useCall();
  const transcript = call.transcript;

  // Auto-play the script, one line at a time.
  useEffect(() => {
    if (call.state !== 'connected' || call.scriptFinished) return;
    const t = setTimeout(() => call.nextLine(), LINE_DELAY_MS);
    return () => clearTimeout(t);
  }, [call, call.state, transcript.length, call.scriptFinished]);

  const latest = latestCallPayment(bank);
  // If the payment got paused while the scammer is still on the line, they push back.
  useEffect(() => {
    if (call.isActive() && latest?.status === 'on_hold') call.reactToHold();
  }, [call, latest?.status, call.state]);

  return null;
}

/** The newest payment Margaret sent while a call was active (if any). */
function latestCallPayment(bank: ReturnType<typeof useDemo>['bank']) {
  return bank.getPayments().find((p) => p.assessment && p.activeCall);
}

export function MockCallPanel({ onFollowCaller }: { onFollowCaller: () => void }) {
  const { bank } = useDemo();
  const call = useCall();
  const transcript = call.transcript;
  const latest = latestCallPayment(bank);
  const request = latest ? bank.scamdogRequestFor(latest.id) : null;
  const listRef = useRef<HTMLOListElement>(null);

  // Keep the newest line in view.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [transcript.length]);

  if (call.state === 'idle') return null;

  const status = {
    ringing: { text: 'Ringing', cls: 'bg-med-soft text-med' },
    connected: { text: 'On the call', cls: 'bg-low-soft text-low' },
    ended: { text: 'Call ended', cls: 'bg-mist text-sub' },
    idle: { text: '', cls: '' },
  }[call.state];

  return (
    <section aria-label="Mock phone call" className="grid gap-4 rounded-[24px] bg-paper p-5">
      {/* ---- The call itself ---- */}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-extrabold">Mock scam call</h2>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${status.cls}`}>{status.text}</span>
          <span className="text-xs text-sub">Only you, the audience, can see this.</span>
        </div>
        <p className="mt-1 text-sm text-sub">
          Caller ID shows <strong className="text-ink">{CALLER_ID.name}</strong> {CALLER_ID.number}. {CALLER_ID.note}
        </p>

        {call.state === 'ringing' && <p className="mt-4 text-sm">Answer the call on Margaret's phone to start.</p>}

        <ol ref={listRef} className="mt-4 max-h-[260px] space-y-2 overflow-y-auto" aria-live="polite">
          {transcript.map((line, i) => (
            <li key={i} className={`flex ${line.who === 'margaret' ? 'justify-end' : ''}`}>
              <span className={`max-w-[85%] rounded-[16px] px-3.5 py-2 text-sm ${line.who === 'caller' ? 'bg-high-soft text-ink' : 'bg-mist'}`}>
                <span className="block text-[11px] font-extrabold uppercase tracking-wide text-sub">{line.who === 'caller' ? 'Caller' : 'Margaret'}</span>
                {line.text}
              </span>
            </li>
          ))}
        </ol>

        <div className="mt-4 flex flex-wrap gap-2">
          {call.state === 'connected' && !call.scriptFinished && (
            <button type="button" onClick={() => call.showAll()} className="h-9 rounded-full border border-line px-3.5 text-sm font-bold hover:bg-mist">
              Skip to the end
            </button>
          )}
          {call.state === 'connected' && call.scriptFinished && !latest && (
            <button type="button" onClick={onFollowCaller} className="h-9 rounded-full bg-ink px-3.5 text-sm font-bold text-white hover:bg-black">
              Do what the caller says: wire {money(CALLER_INSTRUCTIONS.amount)}
            </button>
          )}
          {call.state === 'ended' && (
            <button type="button" onClick={() => call.ring()} className="h-9 rounded-full border border-line px-3.5 text-sm font-bold hover:bg-mist">
              Call again
            </button>
          )}
        </div>
      </div>

      {/* ---- What Scamdog receives ---- */}
      <div className="min-w-0 rounded-[18px] bg-dog-soft p-4">
        <div className="flex items-center gap-2">
          <DogMark size={28} />
          <h3 className="text-base font-extrabold">What Scamdog receives</h3>
        </div>

        {request ? (
          <>
            <p className="mt-2 text-sm">When Margaret pressed Send, the bank passed Scamdog exactly this:</p>
            <pre className="tabular mt-2 overflow-x-auto rounded-[12px] bg-paper p-3 text-[13px] leading-relaxed">
{`payee:      ${request.payeeName}
amount:     ${money(request.amount)}
type:       ${METHOD_LABEL[request.method]}
`}<strong className={request.activeCall ? 'text-high' : ''}>{`activeCall: ${request.activeCall}`}</strong>
            </pre>
          </>
        ) : (
          <p className="mt-2 text-sm">
            Nothing yet. Scamdog hears from the bank only when Margaret presses Send, and then the call shows up as one yes/no:{' '}
            <code className="rounded bg-paper px-1.5 py-0.5 text-[13px] font-bold">activeCall: {String(call.isActive())}</code>
          </p>
        )}

        <p className="mt-4 text-xs font-extrabold uppercase tracking-wide text-sub">Never sent to Scamdog</p>
        <ul className="mt-1.5 space-y-1 text-sm">
          {['Who is calling', 'The phone number', 'Anything said on the call', 'A recording or transcript'].map((x) => (
            <li key={x} className="flex items-center gap-2">
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-paper text-xs font-extrabold text-high" aria-hidden="true">✕</span>
              {x}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-sub">Call detection is opt-in. Scamdog doesn't listen: it only knows a call is happening while money is being sent.</p>
      </div>
    </section>
  );
}
