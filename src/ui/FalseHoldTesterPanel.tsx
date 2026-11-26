import { useState } from 'react';
import { runFalseHoldTest, type TesterReport } from '../tester/falseHoldTester';
import { Button, Panel } from './primitives';

function pct(n: number, total: number) {
  return `${Math.round((n / total) * 100)}%`;
}

/** Stacked bar: held / asked / passed. */
function SplitBar({ parts }: { parts: { n: number; cls: string; label: string }[] }) {
  const total = parts.reduce((s, p) => s + p.n, 0);
  return (
    <div className="flex h-3 overflow-hidden rounded-full bg-mist" role="img" aria-label={parts.map((p) => `${p.label} ${p.n}`).join(', ')}>
      {parts.map((p) => p.n > 0 && <div key={p.label} className={p.cls} style={{ width: `${(p.n / total) * 100}%` }} />)}
    </div>
  );
}

export function FalseHoldTesterPanel() {
  const [report, setReport] = useState<TesterReport | null>(null);
  const [seed, setSeed] = useState(1);
  const [showGroups, setShowGroups] = useState(false);

  function run() {
    setReport(runFalseHoldTest(seed));
    setSeed((s) => s + 1);
  }

  return (
    <Panel
      title="False-hold tester"
      subtitle="A batch of fictional normal and scam payments, scored by Scamdog"
      action={<Button size="sm" variant="accent" onClick={run}>{report ? 'Run new batch' : 'Run test'}</Button>}
    >
      {!report ? (
        <p className="rounded-[12px] bg-mist p-4 text-sm text-sub">
          Press <strong className="text-ink">Run test</strong> to score 143 made-up payments: 100 from normal life and 43 scams.
        </p>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-[16px] bg-ink p-4 text-white">
              <p className="text-xs font-bold uppercase tracking-wide text-white/60">Scams caught</p>
              <p className="tabular mt-1 text-[34px] font-extrabold leading-none text-dog">
                {report.scam.held + report.scam.askedQuestion}<span className="text-lg text-white/60">/{report.scam.total}</span>
              </p>
              <p className="mt-2 text-sm text-white/80">
                {report.scam.held} held for Lisa · {report.scam.askedQuestion} asked the safety question · {report.scam.missed} missed
              </p>
              <div className="mt-3">
                <SplitBar parts={[
                  { n: report.scam.held, cls: 'bg-dog', label: 'held' },
                  { n: report.scam.askedQuestion, cls: 'bg-white/60', label: 'asked' },
                  { n: report.scam.missed, cls: 'bg-high', label: 'missed' },
                ]} />
              </div>
            </div>
            <div className="rounded-[16px] border border-line p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-sub">Normal payments wrongly held</p>
              <p className="tabular mt-1 text-[34px] font-extrabold leading-none">
                {report.normal.wronglyHeld}<span className="text-lg text-sub">/{report.normal.total}</span>
                <span className="ml-2 text-lg text-sub">({pct(report.normal.wronglyHeld, report.normal.total)})</span>
              </p>
              <p className="mt-2 text-sm text-sub">
                {report.normal.passed} went straight through · {report.normal.askedQuestion} asked one question
              </p>
              <div className="mt-3">
                <SplitBar parts={[
                  { n: report.normal.passed, cls: 'bg-low', label: 'passed' },
                  { n: report.normal.askedQuestion, cls: 'bg-med', label: 'asked' },
                  { n: report.normal.wronglyHeld, cls: 'bg-ink', label: 'held' },
                ]} />
              </div>
            </div>
          </div>

          <p className="text-sm text-sub">
            "Asked the safety question" only stops a scam if the customer answers honestly. Scammers sometimes coach victims to lie, so the trusted-contact hold is the stronger protection.
          </p>

          <button type="button" className="text-sm font-bold underline underline-offset-4" onClick={() => setShowGroups((v) => !v)}>
            {showGroups ? 'Hide' : 'Show'} results by situation
          </button>

          {showGroups && (
            <div className="-mx-1 overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs uppercase tracking-wide text-sub">
                    <th className="px-1 py-2 font-bold">Situation</th>
                    <th className="px-1 py-2 text-right font-bold">Held</th>
                    <th className="px-1 py-2 text-right font-bold">Asked</th>
                    <th className="px-1 py-2 text-right font-bold">Passed</th>
                  </tr>
                </thead>
                <tbody>
                  {report.groups.map((g) => (
                    <tr key={g.group} className="border-b border-line last:border-0">
                      <td className="px-1 py-2">
                        <span className={`mr-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${g.kind === 'scam' ? 'bg-high-soft text-high' : 'bg-low-soft text-low'}`}>{g.kind === 'scam' ? 'Scam' : 'Normal'}</span>
                        {g.group}
                      </td>
                      <td className="tabular px-1 py-2 text-right font-bold">{g.high}</td>
                      <td className="tabular px-1 py-2 text-right">{g.medium}</td>
                      <td className={`tabular px-1 py-2 text-right ${g.kind === 'scam' && g.low > 0 ? 'font-bold text-high' : ''}`}>{g.low}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-sub">Batch #{report.seed}. All payments are fictional; amounts are randomized per batch.</p>
        </div>
      )}
    </Panel>
  );
}
