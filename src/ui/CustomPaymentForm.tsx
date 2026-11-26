import { useState } from 'react';
import type { BankPayment } from '../bank/bank';
import type { PaymentMethod } from '../scamdog';
import { useDemo } from './DemoContext';
import { METHOD_LABEL } from './format';
import { Button, Chip, Field, Panel, Toggle, inputCls } from './primitives';

const METHODS: PaymentMethod[] = ['bill_pay', 'transfer', 'card', 'wire', 'crypto', 'gift_card'];
const QUICK_AMOUNTS = [45, 150, 600, 2500, 9500];

/** Lets a judge try any payment and watch Scamdog score it live. */
export function CustomPaymentForm({ onStarted }: { onStarted: (p: BankPayment) => void }) {
  const { bank } = useDemo();
  const payees = bank.getPayees();
  const [amount, setAmount] = useState('250');
  const [payee, setPayee] = useState<string>('new');
  const [newName, setNewName] = useState('Prize Claims Office');
  const [method, setMethod] = useState<PaymentMethod>('gift_card');
  const [onCall, setOnCall] = useState(false);
  const [error, setError] = useState('');

  function submit() {
    setError('');
    const r = bank.startPayment({
      payeeId: payee === 'new' ? undefined : payee,
      newPayeeName: payee === 'new' ? newName : undefined,
      amount: Number(amount),
      method,
      activeCall: onCall,
    });
    if (!r.ok) return setError(r.error);
    onStarted(r.payment);
  }

  return (
    <Panel title="Custom payment" subtitle="Try anything. It runs as Margaret.">
      <div className="space-y-4">
        <Field label="Amount">
          <input className={`${inputCls} tabular font-bold`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK_AMOUNTS.map((a) => (
              <Chip key={a} selected={Number(amount) === a} onClick={() => setAmount(String(a))} className="!px-2.5 !py-1 text-xs">${a.toLocaleString()}</Chip>
            ))}
          </div>
        </Field>

        <Field label="Payee">
          <select className={inputCls} value={payee} onChange={(e) => setPayee(e.target.value)}>
            {payees.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            <option value="new">+ New payee…</option>
          </select>
          {payee === 'new' && <input className={`${inputCls} mt-2`} value={newName} onChange={(e) => setNewName(e.target.value)} aria-label="New payee name" placeholder="New payee name" />}
        </Field>

        <Field label="Type">
          <div className="flex flex-wrap gap-1.5">
            {METHODS.map((m) => <Chip key={m} selected={method === m} onClick={() => setMethod(m)}>{METHOD_LABEL[m]}</Chip>)}
          </div>
        </Field>

        <Toggle checked={onCall} onChange={setOnCall} label="Active phone call" description="Margaret is on a call while paying" />

        {error && <p role="alert" className="text-sm font-semibold text-high">{error}</p>}
        <Button className="w-full" onClick={submit} disabled={!amount || (payee === 'new' && !newName.trim())}>Send as Margaret</Button>
      </div>
    </Panel>
  );
}
