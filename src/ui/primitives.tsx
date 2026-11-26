import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'brand' | 'accent' | 'secondary' | 'outline' | 'ghost';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-ink text-white hover:bg-black disabled:bg-mist disabled:text-sub/60',
  brand: 'bg-brand text-white hover:bg-brand-dark disabled:bg-mist disabled:text-sub/60',
  accent: 'bg-dog text-ink hover:brightness-95 disabled:bg-mist disabled:text-sub/60',
  secondary: 'bg-mist text-ink hover:bg-line',
  outline: 'border border-ink/80 text-ink bg-transparent hover:bg-mist',
  ghost: 'text-ink underline underline-offset-4 hover:text-sub',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) {
  const sizes = { sm: 'h-9 px-4 text-sm', md: 'h-12 px-5 text-[15px]', lg: 'h-14 px-6 text-[17px]' };
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-bold transition-colors disabled:cursor-not-allowed ${sizes[size]} ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

/** Selectable gray chip; selected = dark fill, white text. */
export function Chip({ selected, children, onClick, className = '' }: { selected: boolean; children: ReactNode; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${selected ? 'bg-ink text-white' : 'bg-mist text-ink hover:bg-line'} ${className}`}
    >
      {children}
    </button>
  );
}

export function Badge({ className = '', children }: { className?: string; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap ${className}`}>{children}</span>;
}

export function Panel({ title, subtitle, children, className = '', action }: { title: string; subtitle?: string; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={`rounded-[var(--radius-card)] bg-paper p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-extrabold leading-tight">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-sub">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Original line-art watchdog mark: black outline, yellow fill. */
export function DogMark({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <path d="M10 8 L18 16 L14 26 Z" fill="#111" stroke="#111" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M38 8 L30 16 L34 26 Z" fill="#111" stroke="#111" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M24 12c8.5 0 13 6 13 14 0 9-5.8 15-13 15s-13-6-13-15c0-8 4.5-14 13-14z" fill="#FFE11B" stroke="#111" strokeWidth="2.5" />
      <circle cx="19" cy="25" r="2.2" fill="#111" />
      <circle cx="29" cy="25" r="2.2" fill="#111" />
      <path d="M21 31.5h6l-3 3z" fill="#111" stroke="#111" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M24 34.5v2.5M20.5 37.5c1 1 2.2 1.3 3.5 0 1.3 1.3 2.5 1 3.5 0" fill="none" stroke="#111" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-sub">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-sub">{hint}</span>}
    </label>
  );
}

export const inputCls =
  'h-12 w-full rounded-[10px] border border-line bg-paper px-3 text-[16px] text-ink placeholder:text-sub/60 focus:border-ink focus:outline-none';

/** Simple on/off switch. */
export function Toggle({ checked, onChange, label, description, large = false }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; large?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`flex w-full items-center justify-between gap-3 border border-line px-3 py-3 text-left ${large ? 'min-h-14 rounded-[16px] px-4' : 'rounded-[12px]'}`}
    >
      <span>
        <span className={`block font-bold ${large ? 'text-[17px]' : 'text-sm'}`}>{label}</span>
        {description && <span className={`block text-sub ${large ? 'text-[15px]' : 'text-xs'}`}>{description}</span>}
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? 'bg-ink' : 'bg-line'}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full transition-all ${checked ? 'left-6 bg-dog' : 'left-1 bg-paper'}`} />
      </span>
    </button>
  );
}

const AVATAR_TONES = [
  'bg-brand-soft text-brand',
  'bg-[#e7f6ec] text-[#15803d]',
  'bg-[#f1e8fd] text-[#6d28d9]',
  'bg-[#fdeee4] text-[#c2410c]',
  'bg-[#e0f2f1] text-[#0f766e]',
];

export function initialsOf(name: string): string {
  return name.replace(/[^A-Za-z\s]/g, '').split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase()).join('').slice(0, 2) || '?';
}

/** Round avatar with initials. The tint is picked from the name, so the same person always gets the same color. */
export function Avatar({ name, size = 44, className = '' }: { name: string; size?: number; className?: string }) {
  const hash = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full font-bold ${AVATAR_TONES[hash % AVATAR_TONES.length]} ${className}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
    >
      {initialsOf(name)}
    </span>
  );
}

/** "Protected by Scamdog": one of the few places Scamdog's yellow appears inside the bank app. */
export function ScamdogBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-dog py-1 pr-3.5 pl-1 text-[16px] font-bold text-ink">
      <DogMark size={22} /> Protected by Scamdog
    </span>
  );
}

/** Fictional Lakeside Credit Union mark: a blue rounded square with a simple wave. */
export function LakesideMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#1A73E8" />
      <path d="M7 19c3 0 3-3 6-3s3 3 6 3 3-3 6-3" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M7 24c3 0 3-3 6-3s3 3 6 3 3-3 6-3" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="21.5" cy="10" r="3" fill="#fff" />
    </svg>
  );
}

export function Chevron({ className = '' }: { className?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}
