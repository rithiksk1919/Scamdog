import { useState } from 'react';
import type { HoldState } from '../scamdog';
import { useDemo } from './DemoContext';
import { HOLD_STATE, METHOD_LABEL, dateTime, hoursLeft, money } from './format';
import { Badge, Button, Panel } from './primitives';

type Filter = 'all' | HoldState;
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'waiting_for_contact', label: 'Held' },
  { key: 'released', label: 'Released' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'expired', label: 'Expired' },
];

const BLOCK_REASON: Record<string, string> = {
  SELF_APPROVAL_BLOCKED: 'Account holder tried to decide own hold',
  NOT_SIGNED_IN: 'Not signed in',
  NOT_TRUSTED_CONTACT: 'Not the trusted contact',
  CONTACT_COOLING_OFF: 'Contact still in 72h cooling-off',
  HOLD_EXPIRED: 'Hold had expired',
  ALREADY_DECIDED: 'Already decided',
  HOLD_NOT_FOUND: 'Unknown hold',
};

/** What the bank's fraud team sees. */
export function BankDashboard({ onSelect }: { onSelect: (paymentRef: string) => void }) {
  const { scamdog, clock } = useDemo();
  const [filter, setFilter] = useState<Filter>('all');
  const holds = scamdog.holds.listHolds().sort((a, b) => b.createdAt - a.createdAt);
  const shown = filter === 'all' ? holds : holds.filter((h) => h.state === filter);
  const count = (s: HoldState) => holds.filter((h) => h.state === s).length;
  const blocked = scamdog.holds.auditLog().filter((e) => e.outcome !== 'allowed').reverse();

  return (
    <Panel title="Lakeside fraud dashboard" subtitle="Every payment Scamdog has paused">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {FILTERS.slice(1).map((f) => (
          <div key={f.key} className="rounded-[14px] bg-mist p-3">
            <p className="tabular text-[26px] font-extrabold leading-none">{count(f.key as HoldState)}</p>
            <p className="mt-1 text-xs font-bold text-sub">{f.label}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1" role="tablist">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-bold ${filter === f.key ? 'bg-ink text-white' : 'bg-mist text-ink hover:bg-line'}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="mt-3 rounded-[12px] bg-mist p-4 text-sm text-sub">No payments here yet. Try scenario 3.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line rounded-[14px] border border-line">
          {shown.map((h) => (
            <li key={h.id}>
              <button type="button" onClick={() => onSelect(h.paymentRef)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-mist/60">
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-bold">{h.payeeName}</span>
                    {h.flaggedToFraudTeam && <Badge className="bg-high text-white">Fraud flag</Badge>}
                  </span>
                  <span className="block text-xs text-sub">
                    {METHOD_LABEL[h.method]} · score {h.score} · {dateTime(h.createdAt)}
                    {h.state === 'waiting_for_contact' && ` · expires in ${hoursLeft(h.expiresAt, clock.now())}`}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="tabular block font-bold">{money(h.amount)}</span>
                  <Badge className={HOLD_STATE[h.state].cls}>{HOLD_STATE[h.state].label}</Badge>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-5 mb-2 text-sm font-extrabold uppercase tracking-wide text-sub">Blocked approval attempts</h3>
      {blocked.length === 0 ? (
        <p className="text-sm text-sub">None yet. Scenario 4 creates one.</p>
      ) : (
        <ul className="space-y-1.5">
          {blocked.map((e, i) => (
            <li key={i} className="flex flex-wrap items-center gap-x-2 rounded-[10px] bg-high-soft px-3 py-2 text-sm">
              <span className="font-bold text-high">Blocked</span>
              <span>{BLOCK_REASON[e.outcome] ?? e.outcome}</span>
              <span className="text-sub">· signed in as {e.actorUserId ?? 'nobody'} · {dateTime(e.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Pretend clock controls, so holds can expire during a demo. */
export function ClockControls() {
  const { bank, clock } = useDemo();
  return (
    <div className="flex flex-wrap items-center gap-2 text-white">
      <span className="hidden text-xs font-bold uppercase tracking-wide text-white/60 sm:inline">Simulated time</span>
      <span className="tabular text-sm font-bold">{dateTime(clock.now())}</span>
      <span className="flex gap-1.5">
        {[1, 24, 48].map((h) => (
          <Button key={h} size="sm" variant="outline" className="!h-8 !border-white/30 !px-3 !text-white hover:!bg-white/10" onClick={() => bank.advanceClock(h)}>
            +{h}h
          </Button>
        ))}
      </span>
    </div>
  );
}
