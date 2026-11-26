import type { BankPaymentStatus } from '../bank/bank';
import type { HoldState, PaymentMethod, RiskTier } from '../scamdog';

export function money(n: number): string {
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

/** All demo times are shown in UTC so the video looks the same on any computer. */
export function dateTime(ms: number): string {
  return new Date(ms).toLocaleString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC',
  });
}

export function shortDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function clockTime(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
}

export function hoursLeft(untilMs: number, nowMs: number): string {
  const h = Math.max(0, (untilMs - nowMs) / 3_600_000);
  if (h >= 1) return `${Math.floor(h)}h ${Math.round((h % 1) * 60)}m`;
  return `${Math.round(h * 60)}m`;
}

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  bill_pay: 'Bill pay',
  transfer: 'Bank transfer',
  card: 'Card',
  wire: 'Wire',
  crypto: 'Crypto',
  gift_card: 'Gift card',
};

export const TIER_STYLE: Record<RiskTier, { label: string; text: string; bg: string; bar: string }> = {
  low: { label: 'Low risk', text: 'text-low', bg: 'bg-low-soft', bar: 'bg-low' },
  medium: { label: 'Medium risk', text: 'text-med', bg: 'bg-med-soft', bar: 'bg-med' },
  high: { label: 'High risk', text: 'text-high', bg: 'bg-high-soft', bar: 'bg-high' },
};

export const PAYMENT_STATUS: Record<BankPaymentStatus, { label: string; cls: string }> = {
  sent: { label: 'Sent', cls: 'bg-mist text-sub' },
  needs_quick_check: { label: 'Needs answer', cls: 'bg-med-soft text-med' },
  on_hold: { label: 'On hold', cls: 'bg-dog text-ink' },
  cancelled: { label: 'Stopped', cls: 'bg-high-soft text-high' },
  expired: { label: 'Expired', cls: 'bg-mist text-sub' },
  failed: { label: 'Failed', cls: 'bg-high-soft text-high' },
};

export const HOLD_STATE: Record<HoldState, { label: string; cls: string }> = {
  waiting_for_contact: { label: 'Held', cls: 'bg-dog text-ink' },
  released: { label: 'Released', cls: 'bg-low-soft text-low' },
  cancelled: { label: 'Cancelled', cls: 'bg-high-soft text-high' },
  expired: { label: 'Expired', cls: 'bg-mist text-sub' },
};
