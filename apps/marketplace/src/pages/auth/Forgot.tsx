import { useState } from 'react';
import { forgotSchema } from '@roomsir/validation';
import { api, errorMessage } from '@/lib/api';
import { useDocumentTitle } from '@/lib/hooks';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/misc';
import { AuthLink, AuthShell, useForm } from './shared';

export default function Forgot() {
  useDocumentTitle('Reset password');
  const f = useForm(forgotSchema, { email: '' });
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = f.validate();
    if (!data) return;
    setBusy(true);
    try {
      await api('/auth/forgot-password', { body: data });
      setSent(true);
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthShell title="Reset your password" subtitle="We’ll email you a link to choose a new one." footer={<AuthLink to="/sign-in">Back to sign in</AuthLink>}>
      {sent ? (
        <Notice tone="success" title="Check your inbox">If an account exists for {f.values.email}, a reset link is on its way. It’s valid for one hour.</Notice>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Email" error={f.errors.email}>{(id, d) => <Input id={id} aria-describedby={d} type="email" autoComplete="email" value={f.values.email} onChange={f.set('email')} autoFocus />}</Field>
          {err && <Notice tone="danger">{err}</Notice>}
          <Button type="submit" size="lg" className="w-full" loading={busy}>Send reset link</Button>
        </form>
      )}
    </AuthShell>
  );
}
