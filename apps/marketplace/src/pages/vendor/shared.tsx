import { createContext, useContext, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

export type VendorCtx = { id: string; name: string; slug: string; status: string; role: string };
export const VendorContext = createContext<VendorCtx | null>(null);
export const useVendor = () => {
  const v = useContext(VendorContext);
  if (!v) throw new Error('VendorContext missing');
  return v;
};
export const canManage = (role: string) => role === 'owner' || role === 'manager';

export async function upload(file: File, kind: 'product_image' | 'document' | 'logo') {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('kind', kind);
  return api<{ file: { id: string; url?: string; srcset?: string | null; mime?: string } }>('/uploads', { body: fd, vendor: kind !== 'document' }).then((r) => r.file);
}

/** € input that stores integer minor units. */
export function MoneyInput({ value, onChange, id, placeholder, invalid, allowEmpty }: { value: number | null | undefined; onChange: (v: number | null) => void; id?: string; placeholder?: string; invalid?: boolean; allowEmpty?: boolean }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground">€</span>
      <input
        id={id}
        inputMode="decimal"
        aria-invalid={invalid}
        placeholder={placeholder ?? (allowEmpty ? 'Not set' : '0.00')}
        defaultValue={value == null ? '' : (value / 100).toFixed(2)}
        onBlur={(e) => {
          const raw = e.target.value.replace(',', '.').trim();
          if (!raw) return onChange(allowEmpty ? null : 0);
          const n = Math.round(Number(raw) * 100);
          if (Number.isFinite(n) && n >= 0) {
            onChange(n);
            e.target.value = (n / 100).toFixed(2);
          }
        }}
        className="h-11 w-full rounded-xl border border-input bg-surface pl-8 pr-3 text-[15px] tabular focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-0 aria-[invalid=true]:border-danger"
      />
    </div>
  );
}

export function Stat({ label, value, hint, tone, className }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'warning' | 'danger'; className?: string }) {
  return (
    <div className={cn('rounded-2xl border bg-surface p-4', className)}>
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p className={cn('mt-1 text-2xl font-bold tabular', tone === 'warning' && 'text-warning', tone === 'danger' && 'text-danger')}>{value}</p>
      {hint && <p className="mt-0.5 text-[12px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function ChipToggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cn('inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-semibold transition-colors', on ? 'border-primary bg-primary text-primary-foreground' : 'bg-surface hover:border-primary/40')}>
      {children}
    </button>
  );
}
