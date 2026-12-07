import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { LogIn } from 'lucide-react';
import { signInSchema } from '@roomsir/validation';
import { api, ApiError } from '@/lib/api';
import { useDocumentTitle } from '@/lib/hooks';
import { Button, buttonVariants } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Empty, Notice } from '@/components/ui/misc';
import { AuthLink, AuthShell, OAuthButtons, safeNext, useForm } from './shared';

export default function SignIn() {
  useDocumentTitle('Sign in');
  const [sp] = useSearchParams();
  const next = safeNext(sp.get('next'));
  const navigate = useNavigate();
  const qc = useQueryClient();
  const f = useForm(signInSchema, { email: '', password: '' });
  const [err, setErr] = useState<string | null>(sp.get('error') ? 'Google sign-in didn’t complete. Try again or use your email.' : null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = f.validate();
    if (!data) return;
    setBusy(true);
    setErr(null);
    try {
      await api('/auth/sign-in', { body: data });
      await qc.invalidateQueries();
      navigate(next, { replace: true });
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Sign-in failed. Check your connection.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to manage rentals, favorites and your vendor account." footer={<>New to Roomsir? <AuthLink to={`/sign-up?next=${encodeURIComponent(next)}`}>Create an account</AuthLink></>}>
      <OAuthButtons next={next} />
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Email" error={f.errors.email}>{(id, d) => <Input id={id} aria-describedby={d} aria-invalid={!!f.errors.email} type="email" autoComplete="email" value={f.values.email} onChange={f.set('email')} autoFocus />}</Field>
        <Field label="Password" error={f.errors.password}>{(id, d) => <Input id={id} aria-describedby={d} aria-invalid={!!f.errors.password} type="password" autoComplete="current-password" value={f.values.password} onChange={f.set('password')} />}</Field>
        <div className="text-right text-sm"><AuthLink to="/forgot-password">Forgot password?</AuthLink></div>
        {err && <Notice tone="danger">{err}</Notice>}
        <Button type="submit" size="lg" className="w-full" loading={busy}>Sign in</Button>
      </form>
    </AuthShell>
  );
}

export function SignInPrompt({ title, next, children }: { title: string; next: string; children: ReactNode }) {
  return (
    <div className="container">
      <Empty icon={LogIn} title={title} action={<div className="flex gap-2"><Link to={`/sign-in?next=${encodeURIComponent(next)}`} className={buttonVariants()}>Sign in</Link><Link to={`/sign-up?next=${encodeURIComponent(next)}`} className={buttonVariants({ variant: 'secondary' })}>Create account</Link></div>}>
        {children}
      </Empty>
    </div>
  );
}
