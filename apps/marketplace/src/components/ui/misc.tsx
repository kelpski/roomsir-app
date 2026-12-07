import type { HTMLAttributes, ReactNode } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export const badgeVariants = cva('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap [&_svg]:size-3', {
  variants: {
    tone: {
      neutral: 'bg-muted text-muted-foreground',
      primary: 'bg-accent/40 text-accent-foreground dark:bg-accent',
      success: 'bg-success-soft text-success',
      warning: 'bg-warning-soft text-warning',
      danger: 'bg-danger-soft text-danger',
      amber: 'bg-amber-soft text-amber',
      outline: 'border text-muted-foreground',
    },
  },
  defaultVariants: { tone: 'neutral' },
});
export function Badge({ className, tone, ...p }: HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...p} />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('relative overflow-hidden rounded-xl bg-muted before:absolute before:inset-0 before:-translate-x-full before:animate-shimmer before:bg-gradient-to-r before:from-transparent before:via-surface/50 before:to-transparent', className)} />;
}

export function Panel({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-2xl border bg-surface', className)} {...p} />;
}

const NOTE = {
  info: { icon: Info, cls: 'bg-surface-2 border-border text-foreground' },
  success: { icon: CheckCircle2, cls: 'bg-success-soft border-success/20 text-foreground' },
  warning: { icon: AlertTriangle, cls: 'bg-warning-soft border-warning/25 text-foreground' },
  danger: { icon: XCircle, cls: 'bg-danger-soft border-danger/25 text-foreground' },
};
export function Notice({ tone = 'info', title, children, className, action }: { tone?: keyof typeof NOTE; title?: ReactNode; children?: ReactNode; className?: string; action?: ReactNode }) {
  const { icon: Icon, cls } = NOTE[tone];
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-xl border p-3.5 text-sm', cls, className)}>
      <Icon className={cn('mt-0.5 size-4 shrink-0', tone === 'info' ? 'text-muted-foreground' : tone === 'success' ? 'text-success' : tone === 'warning' ? 'text-warning' : 'text-danger')} aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="leading-relaxed text-foreground/85">{children}</div>}
        {action}
      </div>
    </div>
  );
}

export function Empty({ icon: Icon, title, children, action, className }: { icon?: any; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-14 text-center', className)}>
      {Icon && (
        <div className="mb-4 grid size-14 place-items-center rounded-2xl border bg-surface text-primary">
          <Icon className="size-6" aria-hidden />
        </div>
      )}
      <h2 className="text-lg font-bold">{title}</h2>
      {children && <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span role="status" aria-label="Loading" className={cn('inline-block size-5 animate-spin rounded-full border-2 border-current border-r-transparent text-primary', className)} />;
}

export function PageTitle({ title, children, action, className }: { title: ReactNode; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-6 flex flex-wrap items-end justify-between gap-3', className)}>
      <div>
        <h1 className="display text-[28px] font-semibold leading-tight md:text-4xl">{title}</h1>
        {children && <p className="mt-1.5 text-muted-foreground">{children}</p>}
      </div>
      {action}
    </div>
  );
}
