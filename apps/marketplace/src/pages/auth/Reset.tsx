import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { password as passwordSchema } from '@roomsir/validation';
import { z } from 'zod';
import { api, errorMessage } from '@/lib/api';
import { useDocumentTitle } from '@/lib/hooks';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/misc';
import { AuthLink, AuthShell, useForm } from './shared';

const schema = z.object({ password: passwordSchema, confirm: z.string() }).refine((v) => v.password === v.confirm, { message: 'Passwords don’t match', path: ['confirm'] });

export default function Reset() {
  useDocumentTitle('Choose a new password');
  const [sp] = useSearchParams();
  const token = sp.get('token') ?? '';
  const navigate = useNavigate();
  const f = useForm(schema, { password: '', confirm: '' });
  const [err, setErr] = useState<string | null>(token ? null : 'This link is incomplete. Request a new reset email.');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = f.validate();
    if (!data) return;
    setBusy(true);
    try {
      await api('/auth/reset-password', { body: { token, password: data.password } });
      navigate('/sign-in', { replace: true, state: { reset: true } });
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthShell title="Choose a new password" subtitle="You’ll be signed out on other devices." footer={<AuthLink to="/forgot-password">Request a new link</AuthLink>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="New password" error={f.errors.password} hint="At least 10 characters, with letters and a number.">{(id, d) => <Input id={id} aria-describedby={d} type="password" autoComplete="new-password" value={f.values.password} onChange={f.set('password')} />}</Field>
        <Field label="Repeat password" error={f.errors.confirm}>{(id, d) => <Input id={id} aria-describedby={d} type="password" autoComplete="new-password" value={f.values.confirm} onChange={f.set('confirm')} />}</Field>
        {err && <Notice tone="danger">{err}</Notice>}
        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!token}>Save new password</Button>
      </form>
    </AuthShell>
  );
}
