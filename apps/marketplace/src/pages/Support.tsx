import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supportTicketSchema } from '@roomsir/validation';
import { api, ApiError } from '@/lib/api';
import { useMe } from '@/state/auth';
import { useDocumentTitle } from '@/lib/hooks';
import { dateTime } from '@/lib/format';
import type { Order } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { Badge, PageTitle, Panel } from '@/components/ui/misc';
import { SignInPrompt } from './auth/SignIn';
import { useForm } from './auth/shared';

const FAQ = [
  ['When will my item arrive?', 'On the first day of your rental, usually between 09:00 and 20:00. The vendor contacts you on the phone number you gave at checkout.'],
  ['How does the deposit work?', 'The deposit is charged with your booking and refunded automatically after the vendor collects and checks the item — normally within a few days.'],
  ['Can I cancel?', 'Yes — for free until 48 hours before the start date, from My rentals. After that, contact us and we’ll check with the vendor.'],
  ['Something is broken or missing', 'Open the rental in My rentals and choose “Report a problem” — we’ll get involved right away.'],
];

export default function Support() {
  useDocumentTitle('Help & support');
  const { user } = useMe();
  const [sp] = useSearchParams();
  const qc = useQueryClient();
  const f = useForm(supportTicketSchema, { subject: '', message: '', kind: 'question', orderId: sp.get('order') ?? '' });
  const [busy, setBusy] = useState(false);
  const tickets = useQuery({ queryKey: ['tickets'], queryFn: () => api<{ tickets: { id: string; subject: string; status: string; createdAt: string }[] }>('/rentals/support/tickets').then((r) => r.tickets), enabled: !!user });
  const rentals = useQuery({ queryKey: ['rentals'], queryFn: () => api<{ rentals: Order[] }>('/rentals').then((x) => x.rentals), enabled: !!user });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = f.validate();
    if (!data) return;
    setBusy(true);
    try {
      await api('/rentals/support/tickets', { body: { ...data, orderId: data.orderId || null } });
      toast.success('Message sent. We reply by email, usually within one business day.');
      f.set('subject')('');
      f.set('message')('');
      qc.invalidateQueries({ queryKey: ['tickets'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not send. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="container max-w-4xl pt-8">
      <PageTitle title="Help & support">Answers to common questions, or send us a message.</PageTitle>
      <div className="grid gap-8 md:grid-cols-[1fr_1fr]">
        <section className="space-y-2">
          {FAQ.map(([q, a]) => (
            <details key={q} className="rounded-2xl border bg-surface px-4 open:pb-4">
              <summary className="cursor-pointer list-none py-3.5 font-semibold">{q}</summary>
              <p className="text-sm leading-relaxed text-muted-foreground">{a}</p>
            </details>
          ))}
          <p className="pt-2 text-sm text-muted-foreground">See also the <Link to="/legal/cancellation" className="font-semibold text-primary">cancellation policy</Link> and <Link to="/legal/delivery-returns" className="font-semibold text-primary">delivery & returns</Link>.</p>
        </section>
        <section>
          {!user ? (
            <SignInPrompt title="Contact support" next="/support">Sign in so we can link your message to your rentals.</SignInPrompt>
          ) : (
            <Panel className="p-5">
              <h2 className="font-bold">Send a message</h2>
              <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
                <Field label="Topic">{(id) => (
                  <Select id={id} value={f.values.kind} onChange={f.set('kind')}>
                    <option value="question">Question</option>
                    <option value="problem">Problem with a rental</option>
                    <option value="missing_item">Missing item</option>
                    <option value="damage">Damage</option>
                    <option value="privacy">Privacy or my data</option>
                  </Select>
                )}</Field>
                <Field label="Rental" optional>{(id) => (
                  <Select id={id} value={f.values.orderId ?? ''} onChange={f.set('orderId')}>
                    <option value="">Not about a specific rental</option>
                    {rentals.data?.map((o) => <option key={o.id} value={o.id}>{o.number} · {o.fulfillments.flatMap((x) => x.items).map((i) => i.name).join(', ').slice(0, 50)}</option>)}
                  </Select>
                )}</Field>
                <Field label="Subject" error={f.errors.subject}>{(id, d) => <Input id={id} aria-describedby={d} value={f.values.subject} onChange={f.set('subject')} />}</Field>
                <Field label="Message" error={f.errors.message}>{(id, d) => <Textarea id={id} aria-describedby={d} value={f.values.message} onChange={f.set('message')} className="min-h-32" />}</Field>
                <Button type="submit" loading={busy}>Send message</Button>
              </form>
            </Panel>
          )}
          {!!tickets.data?.length && (
            <div className="mt-6">
              <h2 className="mb-2 text-sm font-semibold text-muted-foreground">Your messages</h2>
              <ul className="divide-y rounded-2xl border bg-surface">
                {tickets.data.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <span className="min-w-0"><span className="block truncate font-semibold">{t.subject}</span><span className="text-[12px] text-muted-foreground">{dateTime(t.createdAt)}</span></span>
                    <Badge tone={t.status === 'open' ? 'warning' : 'neutral'}>{t.status}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
