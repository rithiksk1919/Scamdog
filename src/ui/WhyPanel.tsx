import { scamdogConfig } from '../scamdog';
import { useDemo } from './DemoContext';
import { METHOD_LABEL, PAYMENT_STATUS, TIER_STYLE, money } from './format';
import { Badge, Panel } from './primitives';

const { TIER_THRESHOLDS } = scamdogConfig;
const SCALE_MAX = 115; // every flag at once: 25*4 + 15

/** Shows exactly which red flags fired, and how many points each added. */
export function WhyPanel({ paymentId }: { paymentId: string | null }) {
  const { bank } = useDemo();
  const p = paymentId ? bank.getPayment(paymentId) : null;
  const a = p?.assessment;

  if (!p || !a) {
    return (
      <Panel title="Why?" subtitle="Each red flag and its points">
        <p className="rounded-[12px] bg-mist p-4 text-sm text-sub">Run a scenario or send a payment to see how Scamdog scored it.</p>
      </Panel>
    );
  }

  const tier = TIER_STYLE[a.tier];
  const pct = (n: number) => `${Math.min(100, (n / SCALE_MAX) * 100)}%`;

  return (
    <Panel
      title="Why?"
      subtitle={`${money(p.amount)} to ${p.payeeName} · ${METHOD_LABEL[p.method]}`}
      action={<Badge className={PAYMENT_STATUS[p.status].cls}>{PAYMENT_STATUS[p.status].label}</Badge>}
    >
      <div className="flex items-end justify-between">
        <p>
          <span className="tabular text-[44px] font-extrabold leading-none">{a.score}</span>
          <span className="ml-1 text-sm font-semibold text-sub">points</span>
        </p>
        <Badge className={`${tier.bg} ${tier.text} text-sm`}>{tier.label}</Badge>
      </div>

      {/* Score bar with the 30 and 60 cut-offs marked. */}
      <div className="relative mt-4 mb-6">
        <div className="h-3 overflow-hidden rounded-full bg-mist">
          <div className={`h-full rounded-full ${tier.bar} transition-[width] duration-500`} style={{ width: pct(a.score) }} />
        </div>
        {[TIER_THRESHOLDS.medium, TIER_THRESHOLDS.high].map((t) => (
          <div key={t} className="absolute top-0 h-3 w-0.5 bg-ink/60" style={{ left: pct(t) }}>
            <span className="absolute top-4 -translate-x-1/2 text-[11px] font-bold text-sub">{t}</span>
          </div>
        ))}
      </div>

      {a.flags.length === 0 ? (
        <p className="rounded-[12px] bg-low-soft p-4 text-sm font-semibold text-low">No red flags. Known payee, normal amount, normal payment type.</p>
      ) : (
        <ul className="divide-y divide-line rounded-[14px] border border-line">
          {a.flags.map((f) => (
            <li key={f.code} className="flex items-center justify-between gap-3 px-4 py-3 text-[15px]">
              <span>{f.label}</span>
              <span className="tabular shrink-0 font-extrabold">{f.points > 0 ? `+${f.points}` : 'High'}</span>
            </li>
          ))}
          <li className="flex items-center justify-between bg-mist px-4 py-3 text-[15px] font-extrabold">
            <span>Total</span>
            <span className="tabular">{a.score}</span>
          </li>
        </ul>
      )}

      <p className="mt-4 text-sm text-sub">
        {a.nextStep === 'allow' && (p.quickCheckAnswer === 'no' ? 'Customer said no one asked them, so it was sent.' : 'Under 30 points: sent straight away.')}
        {a.nextStep === 'ask_quick_check' && '30–59 points: ask the quick-check question first.'}
        {a.nextStep === 'hold_for_contact' && (p.quickCheckAnswer === 'yes' ? 'Customer said a stranger asked them, so it was treated as high risk and held.' : '60+ points: paused until the trusted contact confirms.')}
      </p>
    </Panel>
  );
}
