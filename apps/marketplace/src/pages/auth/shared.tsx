import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { ZodTypeAny } from 'zod';
import { useMe } from '@/state/auth';
import { Mark } from '@/components/Brand';

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="container flex min-h-[70vh] max-w-md flex-col justify-center py-10">
      <Mark className="size-11" />
      <h1 className="display mt-5 text-3xl font-semibold">{title}</h1>
      {subtitle && <p className="mt-2 text-muted-foreground">{subtitle}</p>}
      <div className="mt-7">{children}</div>
      {footer && <div className="mt-6 text-sm text-muted-foreground">{footer}</div>}
    </div>
  );
}

/** Validates with the same zod schema the backend uses. */
export function useForm<T extends Record<string, any>>(schema: ZodTypeAny, initial: T) {
  const [values, setValues] = useState<T>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof T) => (e: { target: { value: string } } | string | boolean) => {
    const v = typeof e === 'object' ? e.target.value : e;
    setValues((s) => ({ ...s, [k]: v }));
    setErrors((x) => ({ ...x, [k as string]: '' }));
  };
  const validate = () => {
    const r = schema.safeParse(values);
    if (r.success) return r.data;
    const e: Record<string, string> = {};
    for (const i of r.error.issues) e[String(i.path[0])] ??= i.message;
    setErrors(e);
    return null;
  };
  return { values, errors, set, setErrors, validate };
}

export function OAuthButtons({ next }: { next: string }) {
  const { integrations } = useMe();
  if (!integrations?.googleAuth) return null; // never show sign-in options that aren't configured
  return (
    <>
      <a href={`/api/auth/google/start?redirect=${encodeURIComponent(next)}`} className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border bg-surface text-[15px] font-semibold hover:bg-muted">
        <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden>
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
          <path fill="#FBBC05" d="M5.84 14.09A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.43.34-2.09V7.07H2.18A11 11 0 0 0 1 12c0 1.77.43 3.45 1.18 4.93l3.66-2.84z" />
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
        </svg>
        Continue with Google
      </a>
      <div className="my-5 flex items-center gap-3 text-[13px] text-muted-foreground"><span className="h-px flex-1 bg-border" />or with email<span className="h-px flex-1 bg-border" /></div>
    </>
  );
}

export const safeNext = (n: string | null) => (n && n.startsWith('/') && !n.startsWith('//') ? n : '/');
export const AuthLink = ({ to, children }: { to: string; children: ReactNode }) => <Link to={to} className="font-semibold text-primary hover:underline">{children}</Link>;
