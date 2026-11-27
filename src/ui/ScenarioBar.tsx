import { SCENARIOS, type Scenario, type ScenarioOutcome } from '../demo/scenarios';

/** Each button resets the demo, then runs its scenario (see runScenarioOnFreshDemo). */
export function ScenarioBar({ onRun }: { onRun: (scenario: Scenario) => void }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0">
      <div className="flex gap-2.5 lg:grid lg:grid-cols-5">
        {SCENARIOS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onRun(s)}
            className="group flex w-[220px] shrink-0 items-center gap-3 rounded-full border border-white/25 py-2 pr-4 pl-2 text-left text-white transition-colors hover:border-dog hover:bg-white/5 lg:w-auto"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-dog text-[15px] font-extrabold text-ink">{s.id}</span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold">{s.label}</span>
              <span className="block truncate text-xs text-white/60">{s.short}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function OutcomeToast({ outcome, onClose }: { outcome: ScenarioOutcome; onClose: () => void }) {
  const tone = { good: 'bg-low-soft text-low', warn: 'bg-med-soft text-med', bad: 'bg-dog text-ink' }[outcome.tone];
  return (
    <div role="status" className="relative flex flex-col items-start gap-2 rounded-[16px] bg-paper p-4 pr-10 sm:flex-row sm:gap-3">
      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${tone}`}>{outcome.title}</span>
      <p className="min-w-0 flex-1 text-sm">{outcome.message}</p>
      <button type="button" onClick={onClose} aria-label="Dismiss" className="absolute top-2.5 right-3 px-1 text-lg text-sub hover:text-ink">×</button>
    </div>
  );
}
