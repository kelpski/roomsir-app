import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { signUpSchema } from '@roomsir/validation';
import { api, ApiError } from '@/lib/api';
import { useDocumentTitle } from '@/lib/hooks';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/misc';
import { Checkbox } from '@/components/ui/overlay';
import { AuthLink, AuthShell, OAuthButtons, safeNext, useForm } from './shared';

export default function SignUp() {
  useDocumentTitle('Create account');
  const [sp] = useSearchParams();
  const next = safeNext(sp.get('next'));
  const navigate = useNavigate();
  const qc = useQueryClient();
  const f = useForm(signUpSchema, { fullName: '', email: sp.get('email') ?? '', password: '', marketingOptIn: false });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = f.validate();
    if (!data) return;
    setBusy(true);
    setErr(null);
    try {
      await api('/auth/sign-up', { body: data });
      await qc.invalidateQueries();
      navigate(next, { replace: true });
    } catch (e) {
      if (e instanceof ApiError) {
        f.setErrors(e.fields);
        setErr(e.message);
      } else setErr('Sign-up failed. Check your connection.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthShell title="Create your account" subtitle="Keep your rentals, favorites and receipts in one place." footer={<>Already have an account? <AuthLink to={`/sign-in?next=${encodeURIComponent(next)}`}>Sign in</AuthLink></>}>
      <OAuthButtons next={next} />
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Full name" error={f.errors.fullName}>{(id, d) => <Input id={id} aria-describedby={d} aria-invalid={!!f.errors.fullName} autoComplete="name" value={f.values.fullName} onChange={f.set('fullName')} />}</Field>
        <Field label="Email" error={f.errors.email}>{(id, d) => <Input id={id} aria-describedby={d} aria-invalid={!!f.errors.email} type="email" autoComplete="email" value={f.values.email} onChange={f.set('email')} />}</Field>
        <Field label="Password" error={f.errors.password} hint="At least 10 characters, with letters and a number.">{(id, d) => <Input id={id} aria-describedby={d} aria-invalid={!!f.errors.password} type="password" autoComplete="new-password" value={f.values.password} onChange={f.set('password')} />}</Field>
        <label className="flex items-start gap-3 text-sm">
          <Checkbox checked={f.values.marketingOptIn} onCheckedChange={(v) => f.set('marketingOptIn')(v === true)} className="mt-0.5" />
          <span>Email me occasional offers and new cities. You can unsubscribe anytime.</span>
        </label>
        {err && <Notice tone="danger">{err}</Notice>}
        <Button type="submit" size="lg" className="w-full" loading={busy}>Create account</Button>
        <p className="text-[13px] text-muted-foreground">By creating an account you accept the <AuthLink to="/legal/terms">terms</AuthLink> and <AuthLink to="/legal/privacy">privacy policy</AuthLink>.</p>
      </form>
    </AuthShell>
  );
}
