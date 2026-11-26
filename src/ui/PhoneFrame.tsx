import type { ReactNode } from 'react';
import { clockTime } from './format';
import { useDemo } from './DemoContext';

/**
 * On desktop: a phone-shaped frame, 390px wide.
 * On a real phone: no frame; the screen simply fills the width.
 */
export function PhoneFrame({ owner, children }: { owner: string; children: ReactNode }) {
  const { clock } = useDemo();
  return (
    <div className="w-full lg:w-[390px] lg:shrink-0">
      <p className="mb-2 hidden text-center text-xs font-bold uppercase tracking-[0.14em] text-white/60 lg:block">{owner}</p>
      <div className="bg-paper lg:h-[clamp(560px,calc(100dvh-290px),780px)] lg:overflow-hidden lg:rounded-[44px] lg:border-[10px] lg:border-[#262626]">
        <div className="hidden h-9 items-center justify-between px-6 pt-1 text-[13px] font-bold lg:flex">
          <span className="tabular">{clockTime(clock.now())}</span>
          <span className="flex items-center gap-1" aria-hidden="true">
            <span className="h-2.5 w-4 rounded-[2px] bg-ink" />
          </span>
        </div>
        <div className="phone-screen flex min-h-[calc(100dvh-140px)] flex-col text-[17px] lg:h-[calc(100%-36px)] lg:min-h-0 lg:overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
