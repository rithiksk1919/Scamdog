import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import type { Demo } from '../demo/createDemo';

const DemoCtx = createContext<Demo | null>(null);

export function DemoProvider({ demo, children }: { demo: Demo; children: ReactNode }) {
  return <DemoCtx.Provider value={demo}>{children}</DemoCtx.Provider>;
}

/** Gives a component the demo AND redraws it whenever the bank or a hold changes. */
export function useDemo(): Demo {
  const demo = useContext(DemoCtx);
  if (!demo) throw new Error('useDemo must be used inside <DemoProvider>');
  const snapshot = () => demo.bank.version;
  useSyncExternalStore(demo.bank.subscribe, snapshot, snapshot);
  return demo;
}
