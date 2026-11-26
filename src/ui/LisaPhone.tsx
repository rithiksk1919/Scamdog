import { useState } from 'react';
import { LISA, MARGARET } from '../bank/data';
import { scamdogConfig, type Hold } from '../scamdog';
import { useDemo } from './DemoContext';
import { HOLD_STATE, METHOD_LABEL, dateTime, hoursLeft, money } from './format';
import { PhoneFrame } from './PhoneFrame';
import { Avatar, Badge, Button, DogMark, LakesideMark } from './primitives';

/** What Lisa just did. `waitingIds` = holds that were still pending at that moment. */
interface Notice {
  title: string;
  text: string;
  tone: 'released' | 'stopped' | 'error';
  waitingIds: string[];
}

/**
 * Lisa's screen shows exactly ONE of three states:
 *  - pending:  a hold needs her answer (only the approval card is shown)
 *  - answered: confirmation of what she just did
 *  - quiet:    nothing to do
 */
export type LisaScreenState = 'pending' | 'answered' | 'quiet';

export function lisaScreenState(waitingCount: number, hasNotice: boolean): LisaScreenState {
  if (waitingCount > 0) return 'pending';
  return hasNotice ? 'answered' : 'quiet';
}

const MARGARET_NAME = `${MARGARET.firstName} ${MARGARET.lastName}`;
const LISA_NAME = `${LISA.firstName} ${LISA.lastName}`;

export function LisaPhone({ onSelectHold }: { onSelectHold?: (paymentRef: string) => void }) {
  const { scamdog, lisaSession, bank } = useDemo();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [tab, setTab] = useState<'requests' | 'history'>('requests');
  const waiting = scamdog.holds.listWaitingForContact(LISA.id);
  const decided = scamdog.holds
    .listHolds()
    .filter((h) => h.contactUserId === LISA.id && h.state !== 'waiting_for_contact')
    .sort((a, b) => (b.resolvedAt ?? 0) - (a.resolvedAt ?? 0));

  // A NEW hold arrived since Lisa's last answer: the old confirmation is out of date, so drop it.
  // (Updating state during render is React's recommended way to reset state when data changes.)
  if (notice && waiting.some((h) => !notice.waitingIds.includes(h.id))) {
    setNotice(null);
  }

  const state = lisaScreenState(waiting.length, notice !== null);

  function decide(hold: Hold, yes: boolean) {
    const result = yes ? scamdog.holds.approve(hold.id, lisaSession) : scamdog.holds.reject(hold.id, lisaSession);
    const stillWaiting = scamdog.holds.listWaitingForContact(LISA.id).map((h) => h.id);
    if (!result.ok) {
      setNotice({ title: "That didn't work", text: result.message, tone: 'error', waitingIds: stillWaiting });
    } else if (yes) {
      setNotice({ title: 'Payment released', text: `${money(hold.amount)} to ${hold.payeeName} is being sent.`, tone: 'released', waitingIds: stillWaiting });
    } else {
      setNotice({ title: 'Payment stopped', text: `No money was sent to ${hold.payeeName}. The bank's fraud team has been told and will contact ${MARGARET.firstName}.`, tone: 'stopped', waitingIds: stillWaiting });
    }
    bank.refresh();
  }

  const heading = { pending: `${MARGARET.firstName} needs you`, answered: `Thanks, ${LISA.firstName}`, quiet: 'All quiet' }[state];
  const noticeStyle = { released: 'bg-[#e7f6ec] text-low', stopped: 'bg-high-soft text-high', error: 'bg-high-soft text-high' };
  const noticeIcon = { released: '✓', stopped: '✕', error: '!' };

  return (
    <PhoneFrame owner="Lisa's phone · trusted contact">
      <div className="flex h-16 items-center gap-3 px-5">
        <LakesideMark size={34} />
        <span className="flex-1">
          <span className="block text-[18px] font-bold leading-tight">Trusted contact</span>
          <span className="block text-[15px] text-sub">for {MARGARET_NAME}</span>
        </span>
        <Avatar name={LISA_NAME} size={40} />
      </div>

      {/* Tabs with a blue underline on the active one */}
      <div role="tablist" className="flex border-b border-line px-5">
        {(['requests', 'history'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`-mb-px flex min-h-12 items-center gap-2 border-b-[3px] px-1 mr-6 text-[17px] font-bold ${tab === t ? 'border-brand text-ink' : 'border-transparent text-sub'}`}
          >
            {t === 'requests' ? 'Requests' : 'History'}
            {t === 'requests' && waiting.length > 0 && (
              <span className="grid h-6 min-w-6 place-items-center rounded-full bg-brand px-1.5 text-[13px] text-white">{waiting.length}</span>
            )}
          </button>
        ))}
      </div>

      {tab === 'requests' ? (
        <div className="flex-1 px-5 pt-6 pb-6" data-lisa-state={state}>
          <h1 className="text-[28px] font-extrabold leading-tight">{heading}</h1>
          <p className="mt-1 text-[17px] text-sub">You're {MARGARET.firstName}'s trusted contact at Lakeside Credit Union.</p>

          {state === 'pending' && (
            <div className="mt-6 space-y-5">
              {waiting.map((hold) => (
                <ApprovalCard key={hold.id} hold={hold} onDecide={decide} onWhy={onSelectHold} />
              ))}
            </div>
          )}

          {state === 'answered' && notice && (
            <div role="status" className="mt-8 flex flex-col items-center text-center">
              <span className={`grid h-20 w-20 place-items-center rounded-full text-[34px] font-extrabold ${noticeStyle[notice.tone]}`} aria-hidden="true">{noticeIcon[notice.tone]}</span>
              <p className="mt-4 text-[24px] font-extrabold">{notice.title}</p>
              <p className="mt-2 text-[17px] leading-relaxed text-sub">{notice.text}</p>
            </div>
          )}

          {state === 'quiet' && (
            <div className="mt-6 rounded-[20px] bg-mist p-5 text-[17px] leading-relaxed text-sub">
              If the bank pauses a risky payment from {MARGARET.firstName}, a request will appear here asking you to confirm it.
            </div>
          )}

          {state !== 'pending' && decided.length > 0 && (
            <>
              <h2 className="mt-10 mb-1 text-[20px] font-extrabold">Your past answers</h2>
              <AnswerList holds={decided.slice(0, 3)} />
              {decided.length > 3 && (
                <button type="button" onClick={() => setTab('history')} className="min-h-12 text-[17px] font-bold text-brand">See all in History</button>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="flex-1 px-5 pt-6 pb-6">
          <h1 className="text-[28px] font-extrabold leading-tight">History</h1>
          {decided.length === 0 ? (
            <p className="mt-4 rounded-[20px] bg-mist p-5 text-[17px] text-sub">No answers yet.</p>
          ) : (
            <AnswerList holds={decided} />
          )}
        </div>
      )}
    </PhoneFrame>
  );
}

function AnswerList({ holds }: { holds: Hold[] }) {
  return (
    <ul className="divide-y divide-line">
      {holds.map((h) => (
        <li key={h.id} className="flex min-h-[72px] items-center gap-3.5 py-3">
          <Avatar name={h.payeeName} size={44} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[17px] font-semibold">{h.payeeName}</span>
            <span className="block text-[15px] text-sub">{dateTime(h.resolvedAt ?? h.createdAt)}</span>
          </span>
          <span className="text-right">
            <span className="tabular block text-[17px] font-bold">{money(h.amount)}</span>
            <Badge className={`text-[13px] ${HOLD_STATE[h.state].cls}`}>{HOLD_STATE[h.state].label}</Badge>
          </span>
        </li>
      ))}
    </ul>
  );
}

function ApprovalCard({ hold, onDecide, onWhy }: { hold: Hold; onDecide: (h: Hold, yes: boolean) => void; onWhy?: (paymentRef: string) => void }) {
  const { clock } = useDemo();
  const totalMs = scamdogConfig.HOLD_EXPIRY_HOURS * 3_600_000;
  const leftMs = Math.max(0, hold.expiresAt - clock.now());
  const leftPct = Math.round((leftMs / totalMs) * 100);

  return (
    // Scamdog's own moment: soft card with a yellow band. (No overflow-hidden here, or the sticky buttons stop sticking.)
    <article className="rounded-[24px] border border-line bg-paper">
      <div className="flex items-center gap-2 rounded-t-[23px] bg-dog px-5 py-3">
        <DogMark size={26} />
        <span className="text-[17px] font-bold">Paused by Scamdog</span>
      </div>

      <div className="px-5 pt-5">
        <div className="flex items-center gap-3">
          <Avatar name={MARGARET_NAME} size={52} />
          <span>
            <span className="block text-[17px] font-bold">{MARGARET_NAME}</span>
            <span className="block text-[15px] text-sub">is trying to send</span>
          </span>
        </div>

        <p className="tabular mt-4 text-[44px] font-extrabold leading-none">{money(hold.amount)}</p>

        <dl className="mt-5 space-y-2 text-[17px]">
          <div className="flex justify-between gap-3"><dt className="text-sub">To</dt><dd className="text-right font-bold">{hold.payeeName}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-sub">Type</dt><dd className="font-bold">{METHOD_LABEL[hold.method]}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-sub">When</dt><dd className="text-right font-bold">{dateTime(hold.createdAt)}</dd></div>
        </dl>

        <h3 className="mt-6 text-[15px] font-bold uppercase tracking-wide text-sub">Red flags</h3>
        <ul className="mt-2 space-y-2">
          {hold.flags.map((f) => (
            <li key={f.code} className="flex gap-2.5 text-[17px] leading-snug">
              <span className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-high text-[12px] font-extrabold text-white" aria-hidden="true">!</span>
              {f.label}
            </li>
          ))}
        </ul>
        {onWhy && (
          <button type="button" onClick={() => onWhy(hold.paymentRef)} className="mt-2 min-h-12 text-[17px] font-bold text-brand">
            Why was this paused?
          </button>
        )}

        {/* Time left on the hold: yellow bar, outlined so it reads on white. */}
        <div className="mt-4">
          <div className="flex justify-between text-[15px]">
            <span className="text-sub">Time left to answer</span>
            <span className="tabular font-bold">{hoursLeft(hold.expiresAt, clock.now())}</span>
          </div>
          <div
            className="mt-2 h-3.5 overflow-hidden rounded-full border-[1.5px] border-ink bg-paper"
            role="progressbar"
            aria-label="Time left on this hold"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={leftPct}
          >
            <div className="h-full rounded-full bg-dog" style={{ width: `${leftPct}%` }} />
          </div>
        </div>

        <p className="mt-5 text-[17px] leading-relaxed text-sub">Not sure? Call {MARGARET.firstName} on the number you already have before answering.</p>
      </div>

      {/* Pinned to the bottom of the screen so the answer buttons are always visible.
          On phones it sits just above the bottom tab bar; on desktop, at the bottom of the phone frame. */}
      <div
        data-sticky-actions
        className="sticky bottom-[calc(76px+env(safe-area-inset-bottom))] z-10 mt-5 rounded-b-[23px] border-t border-line bg-paper px-5 pt-4 pb-5 lg:bottom-0"
      >
        <h3 className="text-[20px] font-extrabold">Is this payment real?</h3>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Button size="lg" variant="outline" className="!px-3" onClick={() => onDecide(hold, false)}>No, cancel it</Button>
          <Button size="lg" variant="brand" className="!px-3" onClick={() => onDecide(hold, true)}>Yes, release it</Button>
        </div>
      </div>
    </article>
  );
}
