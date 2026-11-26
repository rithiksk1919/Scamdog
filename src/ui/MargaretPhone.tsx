import { useState, type ReactNode } from 'react';
import type { BankPayment } from '../bank/bank';
import { BANK_NAME, LISA } from '../bank/data';
import type { PaymentMethod } from '../scamdog';
import { useDemo } from './DemoContext';
import { METHOD_LABEL, PAYMENT_STATUS, dateTime, hoursLeft, money, shortDate } from './format';
import { PhoneFrame } from './PhoneFrame';
import { Avatar, Badge, Button, Chevron, Chip, DogMark, LakesideMark, ScamdogBadge, Toggle } from './primitives';

/** Who Margaret picked: an existing payee, or a name (new payee, or Lisa). */
type PayeeChoice = { payeeId: string } | { newName: string };

export type MargaretView =
  | { screen: 'home' }
  | { screen: 'send'; payee?: PayeeChoice; method?: PaymentMethod }
  | { screen: 'history' }
  | { screen: 'payment'; paymentId: string };

export function MargaretPhone({ view, setView, onPaymentStarted }: {
  view: MargaretView;
  setView: (v: MargaretView) => void;
  onPaymentStarted: (p: BankPayment) => void;
}) {
  return (
    <PhoneFrame owner="Margaret's phone">
      {view.screen === 'home' && <Home setView={setView} />}
      {view.screen === 'send' && (
        <SendMoney key={JSON.stringify(view)} initialPayee={view.payee} initialMethod={view.method} setView={setView} onPaymentStarted={onPaymentStarted} />
      )}
      {view.screen === 'history' && <History setView={setView} />}
      {view.screen === 'payment' && <PaymentScreen paymentId={view.paymentId} setView={setView} />}
    </PhoneFrame>
  );
}

function TopBar({ onBack, title }: { onBack?: () => void; title?: string }) {
  const { bank } = useDemo();
  return (
    <div className="flex h-16 items-center gap-3 px-5">
      {onBack ? (
        <button type="button" onClick={onBack} aria-label="Back" className="-ml-2 grid h-12 w-12 place-items-center rounded-full hover:bg-mist">
          <Chevron className="rotate-180" />
        </button>
      ) : (
        <LakesideMark size={34} />
      )}
      <span className="flex-1 truncate text-[18px] font-bold">{title ?? BANK_NAME}</span>
      {!onBack && <Avatar name={`${bank.customer.firstName} ${bank.customer.lastName}`} size={40} />}
    </div>
  );
}

// ---------------- Home ----------------

const TILE_ICONS: Record<string, ReactNode> = {
  send: <path d="M5 12h12M13 6l6 6-6 6" />,
  bill: <path d="M7 3h10v18l-2.5-1.5L12 21l-2.5-1.5L7 21zM10 8h4M10 12h4" />,
  scan: <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10" />,
  history: <path d="M12 21a9 9 0 1 0-9-9M3 12V7M3 12h5M12 7v5l3 2" />,
};

function Tile({ icon, label, onClick }: { icon: keyof typeof TILE_ICONS; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-[18px] bg-brand-soft text-brand hover:bg-[#dbe7fd]">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {TILE_ICONS[icon]}
      </svg>
      <span className="text-[15px] font-bold text-ink">{label}</span>
    </button>
  );
}

/** Everyone Margaret can tap to pay: Lisa, then her saved payees. */
function usePeople() {
  const { bank } = useDemo();
  const lisaName = `${LISA.firstName} ${LISA.lastName}`;
  const payees = bank.getPayees();
  const lisaPayee = payees.find((p) => p.name === lisaName);
  return [
    { key: 'lisa', name: lisaName, short: LISA.firstName, choice: lisaPayee ? { payeeId: lisaPayee.id } : { newName: lisaName } },
    ...payees.filter((p) => p.name !== lisaName).map((p) => ({ key: p.id, name: p.name, short: p.name.split(' ')[0], choice: { payeeId: p.id } as PayeeChoice })),
  ];
}

function Home({ setView }: { setView: (v: MargaretView) => void }) {
  const { bank } = useDemo();
  const people = usePeople();
  const payments = bank.getPayments().slice(0, 6);
  const [scanNote, setScanNote] = useState(false);

  return (
    <div className="flex flex-1 flex-col pb-8">
      <TopBar />
      <div className="px-5">
        <h1 className="mt-2 text-[30px] font-extrabold leading-tight">Hello, {bank.customer.firstName}</h1>

        <div className="mt-5 rounded-[24px] bg-brand p-6 text-white">
          <p className="text-[17px] text-white/85">{bank.customer.accountLabel}</p>
          <p className="tabular mt-1 text-[40px] font-extrabold leading-tight">{money(bank.getBalance())}</p>
          <p className="text-[15px] text-white/85">Available balance</p>
          <div className="mt-5"><ScamdogBadge /></div>
        </div>

        <div className="mt-6 grid grid-cols-4 gap-2.5">
          <Tile icon="send" label="Send" onClick={() => setView({ screen: 'send' })} />
          <Tile icon="bill" label="Pay bill" onClick={() => setView({ screen: 'send', method: 'bill_pay' })} />
          <Tile icon="scan" label="Scan" onClick={() => setScanNote((v) => !v)} />
          <Tile icon="history" label="History" onClick={() => setView({ screen: 'history' })} />
        </div>
        {scanNote && <p role="status" className="mt-3 rounded-[14px] bg-mist px-4 py-3 text-[16px] text-sub">Check scanning isn't part of this demo.</p>}

        <h2 className="mt-9 text-[20px] font-extrabold">People</h2>
        <div className="mt-4 grid grid-cols-4 gap-y-5">
          {people.slice(0, 7).map((p) => (
            <button key={p.key} type="button" onClick={() => setView({ screen: 'send', payee: p.choice })} className="flex min-h-12 flex-col items-center gap-2">
              <Avatar name={p.name} size={56} />
              <span className="w-full truncate px-1 text-center text-[15px] font-semibold">{p.short}</span>
            </button>
          ))}
          <button type="button" onClick={() => setView({ screen: 'send' })} className="flex min-h-12 flex-col items-center gap-2">
            <span className="grid h-14 w-14 place-items-center rounded-full border-2 border-dashed border-line text-[26px] text-sub" aria-hidden="true">+</span>
            <span className="text-[15px] font-semibold">New</span>
          </button>
        </div>

        <div className="mt-9 flex items-baseline justify-between">
          <h2 className="text-[20px] font-extrabold">Recent payments</h2>
          <button type="button" className="min-h-12 text-[17px] font-bold text-brand" onClick={() => setView({ screen: 'history' })}>See all</button>
        </div>
        <PaymentList payments={payments} setView={setView} />
      </div>
    </div>
  );
}

function PaymentList({ payments, setView }: { payments: BankPayment[]; setView: (v: MargaretView) => void }) {
  return (
    <ul className="mt-1 divide-y divide-line">
      {payments.map((p) => {
        const tappable = p.status !== 'sent' || !!p.assessment;
        return (
          <li key={p.id}>
            <button
              type="button"
              disabled={!tappable}
              onClick={() => setView({ screen: 'payment', paymentId: p.id })}
              className="flex min-h-[72px] w-full items-center gap-3.5 py-3 text-left disabled:cursor-default"
            >
              <Avatar name={p.payeeName} size={48} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[17px] font-semibold">{p.payeeName}</span>
                <span className="block text-[15px] text-sub">{shortDate(p.createdAt)} · {METHOD_LABEL[p.method]}</span>
              </span>
              <span className="text-right">
                <span className="tabular block text-[17px] font-bold">−{money(p.amount)}</span>
                {p.status !== 'sent' && <Badge className={`text-[13px] ${PAYMENT_STATUS[p.status].cls}`}>{PAYMENT_STATUS[p.status].label}</Badge>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function History({ setView }: { setView: (v: MargaretView) => void }) {
  const { bank } = useDemo();
  return (
    <div className="flex flex-1 flex-col pb-8">
      <TopBar onBack={() => setView({ screen: 'home' })} title="History" />
      <div className="px-5">
        <PaymentList payments={bank.getPayments()} setView={setView} />
      </div>
    </div>
  );
}

// ---------------- Send money (2 steps: who, then how much) ----------------

const METHODS: PaymentMethod[] = ['bill_pay', 'transfer', 'wire', 'crypto', 'gift_card'];

function SendMoney({ initialPayee, initialMethod, setView, onPaymentStarted }: {
  initialPayee?: PayeeChoice;
  initialMethod?: PaymentMethod;
  setView: (v: MargaretView) => void;
  onPaymentStarted: (p: BankPayment) => void;
}) {
  const { bank } = useDemo();
  const people = usePeople();
  const [payee, setPayee] = useState<PayeeChoice | null>(initialPayee ?? null);
  const [typingNew, setTypingNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod | null>(initialMethod ?? null);
  const [showMethods, setShowMethods] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [onCall, setOnCall] = useState(false);
  const [error, setError] = useState('');

  // ----- Step 1: who? -----
  if (!payee) {
    return (
      <div className="flex flex-1 flex-col pb-8">
        <TopBar onBack={() => setView({ screen: 'home' })} title={initialMethod === 'bill_pay' ? 'Pay a bill' : 'Send money'} />
        <div className="px-5">
          <h1 className="mt-2 text-[28px] font-extrabold leading-tight">Who are you paying?</h1>
          <ul className="mt-4 divide-y divide-line">
            {people.map((p) => (
              <li key={p.key}>
                <button type="button" onClick={() => setPayee(p.choice)} className="flex min-h-[72px] w-full items-center gap-3.5 py-2 text-left">
                  <Avatar name={p.name} size={48} />
                  <span className="flex-1 text-[17px] font-semibold">{p.name}</span>
                  <Chevron className="text-sub" />
                </button>
              </li>
            ))}
            <li>
              <button type="button" onClick={() => setTypingNew(true)} className="flex min-h-[72px] w-full items-center gap-3.5 py-2 text-left">
                <span className="grid h-12 w-12 place-items-center rounded-full border-2 border-dashed border-line text-[22px] text-sub" aria-hidden="true">+</span>
                <span className="flex-1 text-[17px] font-semibold">Someone new</span>
              </button>
            </li>
          </ul>
          {typingNew && (
            <div className="mt-2 space-y-3">
              <input
                autoFocus
                className="h-14 w-full rounded-[14px] border border-line px-4 text-[17px] focus:border-brand focus:outline-none"
                placeholder="Name of person or company"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                aria-label="New payee name"
              />
              <Button variant="brand" size="lg" className="w-full" disabled={!newName.trim()} onClick={() => setPayee({ newName: newName.trim() })}>
                Continue
              </Button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ----- Step 2: how much? -----
  const known = 'payeeId' in payee ? bank.getPayees().find((p) => p.id === payee.payeeId) : undefined;
  const payeeName = known?.name ?? ('newName' in payee ? payee.newName : '');
  const subtitle = known ? (known.category === 'New payee' ? 'Paid once before' : known.category) : 'New payee';
  const chosenMethod: PaymentMethod = method ?? (known && known.category !== 'New payee' ? 'bill_pay' : 'transfer');

  function submit() {
    const result = bank.startPayment({
      payeeId: 'payeeId' in payee! ? payee.payeeId : undefined,
      newPayeeName: 'newName' in payee! ? payee.newName : undefined,
      amount: Number(amount),
      method: chosenMethod,
      activeCall: onCall,
    });
    if (!result.ok) return setError(result.error);
    onPaymentStarted(result.payment);
    setView({ screen: 'payment', paymentId: result.payment.id });
  }

  return (
    <div className="flex flex-1 flex-col">
      <TopBar onBack={() => (initialPayee ? setView({ screen: 'home' }) : setPayee(null))} title="Send money" />
      <div className="flex flex-1 flex-col px-5">
        <div className="mt-4 flex flex-col items-center text-center">
          <Avatar name={payeeName} size={80} />
          <p className="mt-3 text-[20px] font-extrabold">{payeeName}</p>
          <p className="text-[17px] text-sub">{subtitle}</p>
        </div>

        <label className="mt-8 flex items-start justify-center gap-1" aria-label="Amount in dollars">
          <span className="mt-2 text-[28px] font-bold text-sub">$</span>
          {/* The box grows with the number, so the small "$" stays right beside it. */}
          <input
            className="amount-input tabular max-w-[280px] border-b-[3px] border-transparent bg-transparent pb-1 text-center text-[64px] font-extrabold leading-none text-ink placeholder:text-line focus:border-brand"
            style={{ width: `${Math.max(amount.length, 1) + 0.6}ch` }}
            inputMode="decimal"
            placeholder="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
          />
        </label>

        <div className="mt-auto space-y-3 pt-8">
          <div className="rounded-[16px] border border-line">
            <button type="button" onClick={() => setShowMethods((v) => !v)} className="flex min-h-14 w-full items-center gap-3 px-4 text-left" aria-expanded={showMethods}>
              <span className="flex-1">
                <span className="block text-[15px] text-sub">Payment type</span>
                <span className="block text-[17px] font-semibold">{METHOD_LABEL[chosenMethod]}</span>
              </span>
              <Chevron className={`text-sub transition-transform ${showMethods ? 'rotate-90' : ''}`} />
            </button>
            {showMethods && (
              <div className="flex flex-wrap gap-2 border-t border-line p-3">
                {METHODS.map((m) => (
                  <Chip key={m} selected={chosenMethod === m} onClick={() => { setMethod(m); setShowMethods(false); }} className="!min-h-12 !rounded-full !px-4 !text-[16px]">
                    {METHOD_LABEL[m]}
                  </Chip>
                ))}
              </div>
            )}
          </div>

          <button type="button" onClick={() => setShowAccount((v) => !v)} className="flex min-h-14 w-full items-center gap-3 rounded-[16px] border border-line px-4 text-left" aria-expanded={showAccount}>
            <span className="flex-1">
              <span className="block text-[15px] text-sub">Paying from</span>
              <span className="block text-[17px] font-semibold">Everyday Checking</span>
              {showAccount && <span className="block text-[15px] text-sub">{bank.customer.accountLabel} · {money(bank.getBalance())} available</span>}
            </span>
            <Chevron className={`text-sub transition-transform ${showAccount ? 'rotate-90' : ''}`} />
          </button>

          <Toggle large checked={onCall} onChange={setOnCall} label="Simulate: on a phone call" description="Demo only. A real phone would report this." />

          {error && <p role="alert" className="text-[17px] font-semibold text-high">{error}</p>}
        </div>

        <div className="pt-4 pb-6">
          <Button variant="brand" size="lg" className="w-full" disabled={!amount || Number(amount) <= 0} onClick={submit}>
            Send{amount && Number(amount) > 0 ? ` ${money(Number(amount))}` : ''}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ---------------- Payment result screens ----------------

function PaymentScreen({ paymentId, setView }: { paymentId: string; setView: (v: MargaretView) => void }) {
  const { bank, scamdog, clock } = useDemo();
  const p = bank.getPayment(paymentId);
  if (!p) return null;
  const home = () => setView({ screen: 'home' });
  const summary = (
    <div className="flex items-center gap-3.5 rounded-[18px] border border-line p-4">
      <Avatar name={p.payeeName} size={48} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[17px] font-bold">{p.payeeName}</span>
        <span className="block text-[15px] text-sub">{METHOD_LABEL[p.method]} · {dateTime(p.createdAt)}</span>
      </span>
      <span className="tabular text-[20px] font-extrabold">{money(p.amount)}</span>
    </div>
  );

  if (p.status === 'needs_quick_check') {
    return (
      <div className="flex flex-1 flex-col">
        <TopBar onBack={home} title="Quick safety check" />
        <div className="flex-1 px-5">
          <div className="flex items-center gap-2 text-[15px] font-bold text-sub"><DogMark size={26} /> A quick check from Scamdog</div>
          <h1 className="mt-4 text-[28px] font-extrabold leading-tight">{scamdog.quickCheckQuestion}</h1>
          <p className="mt-3 text-[17px] leading-relaxed text-sub">For example, a caller, a text message, or someone you met online. There's no wrong answer.</p>
          <div className="mt-6">{summary}</div>
        </div>
        <div className="space-y-3 px-5 pt-6 pb-6">
          <Button size="lg" variant="outline" className="w-full" onClick={() => bank.answerQuickCheck(p.id, true)}>Yes, someone asked me to</Button>
          <Button size="lg" variant="brand" className="w-full" onClick={() => bank.answerQuickCheck(p.id, false)}>No, this was my own idea</Button>
          <Button size="lg" variant="ghost" className="w-full" onClick={() => { bank.cancelBeforeSending(p.id); home(); }}>Cancel this payment</Button>
        </div>
      </div>
    );
  }

  if (p.status === 'on_hold') {
    const hold = p.holdId ? scamdog.holds.getHold(p.holdId) : null;
    return (
      <div className="flex flex-1 flex-col">
        <TopBar onBack={home} title="Payment on hold" />
        <div className="flex-1 px-5">
          {/* Scamdog's own moment: yellow. */}
          <div className="rounded-[24px] bg-dog p-6">
            <DogMark size={56} />
            <h1 className="mt-3 text-[28px] font-extrabold leading-tight">We've paused this payment</h1>
            <p className="mt-2 text-[17px] leading-relaxed">
              We asked {LISA.firstName}, your trusted contact, to confirm it's real. <strong>No money has left your account.</strong>
            </p>
          </div>
          <div className="mt-4">{summary}</div>
          <div className="mt-4 rounded-[18px] bg-mist p-5 text-[17px] leading-relaxed">
            <p className="font-bold">If someone is on the phone with you right now, hang up.</p>
            <p className="mt-1 text-sub">Real banks and government offices never ask you to move money to keep it safe, or to pay with gift cards or crypto.</p>
          </div>
          {hold && (
            <p className="mt-4 text-[17px] text-sub">
              Waiting for {LISA.firstName}. If there's no answer in {hoursLeft(hold.expiresAt, clock.now())}, the payment is cancelled automatically.
            </p>
          )}
        </div>
        <div className="px-5 pt-6 pb-6">
          <Button size="lg" variant="brand" className="w-full" onClick={home}>Back to home</Button>
        </div>
      </div>
    );
  }

  const results: Record<string, { title: string; body: string; icon: string; tone: string }> = {
    sent: { title: 'Payment sent', body: `${money(p.amount)} is on its way to ${p.payeeName}.`, icon: '✓', tone: 'bg-[#e7f6ec] text-low' },
    cancelled: { title: 'Payment stopped', body: p.note === 'Cancelled by customer' ? 'You cancelled this payment. No money was sent.' : `${LISA.firstName} said this payment wasn't real, so we stopped it. No money was sent. Our fraud team will call you.`, icon: '✕', tone: 'bg-high-soft text-high' },
    expired: { title: 'Payment not sent', body: `${LISA.firstName} didn't answer within 48 hours, so we didn't send it. Your money is safe.`, icon: '–', tone: 'bg-mist text-sub' },
    failed: { title: 'Payment failed', body: p.note ?? 'Something went wrong.', icon: '!', tone: 'bg-high-soft text-high' },
  };
  const r = results[p.status];
  return (
    <div className="flex flex-1 flex-col">
      <TopBar onBack={home} title="Payment" />
      <div className="flex-1 px-5">
        <div className="mt-4 flex flex-col items-center text-center">
          <span className={`grid h-20 w-20 place-items-center rounded-full text-[36px] font-extrabold ${r.tone}`} aria-hidden="true">{r.icon}</span>
          <h1 className="mt-4 text-[28px] font-extrabold leading-tight">{r.title}</h1>
          <p className="mt-2 text-[17px] leading-relaxed text-sub">{r.body}</p>
        </div>
        <div className="mt-8">{summary}</div>
      </div>
      <div className="px-5 pt-6 pb-6">
        <Button size="lg" variant="brand" className="w-full" onClick={home}>Done</Button>
      </div>
    </div>
  );
}
