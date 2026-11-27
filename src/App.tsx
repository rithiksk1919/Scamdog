import { useState, type ReactNode } from 'react';
import type { BankPayment } from './bank/bank';
import { createDemo, type Demo } from './demo/createDemo';
import { runScenarioOnFreshDemo, type Scenario, type ScenarioOutcome } from './demo/scenarios';
import { BankDashboard, ClockControls } from './ui/BankDashboard';
import { CustomPaymentForm } from './ui/CustomPaymentForm';
import { DemoProvider } from './ui/DemoContext';
import { FalseHoldTesterPanel } from './ui/FalseHoldTesterPanel';
import { LisaPhone } from './ui/LisaPhone';
import { MargaretPhone, type MargaretView } from './ui/MargaretPhone';
import { CallDirector, MockCallPanel } from './ui/MockCallPanel';
import { CALLER_INSTRUCTIONS } from './demo/mockCall';
import { DogMark } from './ui/primitives';
import { OutcomeToast, ScenarioBar } from './ui/ScenarioBar';
import { WhyPanel } from './ui/WhyPanel';

type Tab = 'margaret' | 'lisa' | 'why' | 'bank' | 'tools';

export function App() {
  const [demo, setDemo] = useState(createDemo);
  const [margaretView, setMargaretView] = useState<MargaretView>({ screen: 'home' });
  const [whyId, setWhyId] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<ScenarioOutcome | null>(null);
  const [tab, setTab] = useState<Tab>('margaret');
  const [resetCount, setResetCount] = useState(0);

  /** Swap in a fresh demo and clear every screen (Margaret, Lisa, Why, dashboard). */
  function loadDemo(fresh: Demo) {
    setDemo(fresh);
    setMargaretView({ screen: 'home' });
    setWhyId(null);
    setOutcome(null);
    setTab('margaret');
    setResetCount((n) => n + 1);
  }

  function reset() {
    loadDemo(createDemo());
  }

  function showPayment(p: BankPayment) {
    setWhyId(p.id);
    setMargaretView({ screen: 'payment', paymentId: p.id });
  }

  /** The scam caller's instructions, typed into Margaret's send screen for her. */
  function followCaller() {
    setMargaretView({ screen: 'send', payee: { newName: CALLER_INSTRUCTIONS.payeeName }, method: CALLER_INSTRUCTIONS.method, amount: CALLER_INSTRUCTIONS.amount });
    setTab('margaret');
  }

  function onScenario(s: Scenario) {
    const { demo: fresh, outcome: out } = runScenarioOnFreshDemo(s);
    loadDemo(fresh);
    setOutcome(out);
    if (out.payment) showPayment(out.payment);
    setTab(s.id === 4 ? 'bank' : 'margaret');
  }

  const show = (t: Tab) => (tab === t ? 'block' : 'hidden');

  return (
    <DemoProvider demo={demo} key={resetCount}>
      <div className="mx-auto max-w-[1360px] px-4 pt-4 pb-28 lg:px-8 lg:pt-6 lg:pb-12">
        <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex items-center gap-3">
            <DogMark size={40} />
            <div>
              <h1 className="text-[22px] font-extrabold leading-none text-white">Scamdog</h1>
              <p className="mt-1 hidden text-xs font-semibold text-white/60 sm:block">A pause-and-confirm safety layer for banks · fictional prototype</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <ClockControls />
            <button type="button" onClick={reset} className="h-8 rounded-full bg-white/10 px-3.5 text-sm font-bold text-white hover:bg-white/20">
              Reset demo
            </button>
          </div>
        </header>

        <section className="mt-5" aria-label="Scenarios">
          <ScenarioBar onRun={onScenario} />
          {outcome && (
            <div className="mt-3">
              <OutcomeToast outcome={outcome} onClose={() => setOutcome(null)} />
            </div>
          )}
        </section>

        <CallDirector />
        {/* Phones and small screens: the call panel sits on top. */}
        <div className="mt-6 empty:hidden lg:hidden">
          <MockCallPanel onFollowCaller={followCaller} />
        </div>

        {/* Live demo: two phones + Why panel */}
        <section className="mt-6 flex flex-wrap items-start justify-center gap-6 xl:flex-nowrap">
          <div className={`${show('margaret')} w-full lg:block lg:w-auto`}>
            <MargaretPhone view={margaretView} setView={setMargaretView} onPaymentStarted={showPayment} />
          </div>
          <div className={`${show('lisa')} w-full lg:block lg:w-auto`}>
            <LisaPhone onSelectHold={(ref) => { setWhyId(ref); setTab('why'); }} />
          </div>
          <div className="w-full space-y-6 xl:mt-6 xl:min-w-0 xl:flex-1">
            {/* Desktop: the call panel sits beside the phones, above Why. */}
            <div className="hidden empty:hidden lg:block">
              <MockCallPanel onFollowCaller={followCaller} />
            </div>
            <div className={`${show('why')} lg:block`}>
              <WhyPanel paymentId={whyId} />
            </div>
          </div>
        </section>

        {/* Bank side + tools */}
        <section className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(320px,380px)_1fr]">
          <div className={`${show('tools')} lg:block`}>
            <CustomPaymentForm onStarted={(p) => { showPayment(p); setTab('margaret'); }} />
          </div>
          <div className={`${show('bank')} lg:block`}>
            <BankDashboard onSelect={(ref) => { setWhyId(ref); setTab('why'); }} />
          </div>
          <div className={`${show('tools')} lg:col-span-2 lg:block`}>
            <FalseHoldTesterPanel />
          </div>
        </section>

        <p className="mt-8 text-center text-xs text-white/40">
          Lakeside Credit Union, Margaret, Lisa and every payment here are fictional. No real money or accounts.
        </p>
      </div>

      <MobileTabBar tab={tab} setTab={setTab} />
    </DemoProvider>
  );
}

const TABS: { key: Tab; label: string; icon: ReactNode }[] = [
  { key: 'margaret', label: 'Margaret', icon: <path d="M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2" /> },
  { key: 'lisa', label: 'Lisa', icon: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0" /> },
  { key: 'why', label: 'Why', icon: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01" /> },
  { key: 'bank', label: 'Bank', icon: <path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18" /> },
  { key: 'tools', label: 'Tools', icon: <path d="M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4" /> },
];

/** Phone-only view switcher: thin line icons, active tab filled black. */
function MobileTabBar({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Switch view">
      <div className="mx-auto grid max-w-[520px] grid-cols-5">
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <button key={t.key} type="button" onClick={() => { setTab(t.key); window.scrollTo({ top: 0 }); }} aria-current={active ? 'page' : undefined} className="flex flex-col items-center gap-1 py-2.5">
              <span className={`grid h-8 w-12 place-items-center rounded-full ${active ? 'bg-ink text-white' : 'text-ink'}`}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {t.icon}
                </svg>
              </span>
              <span className={`text-[11px] ${active ? 'font-extrabold' : 'font-semibold text-sub'}`}>{t.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
