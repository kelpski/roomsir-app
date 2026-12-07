import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { addDays } from 'date-fns';
import { Download, ExternalLink, Wallet } from 'lucide-react';
import { api, errorMessage, getActiveVendor } from '@/lib/api';
import { money, range, shortDate, toIso } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge, Empty, Notice, PageTitle, Panel, Skeleton } from '@/components/ui/misc';
import { Stat, canManage, useVendor } from './shared';

type Fin = {
  range: { from: string; to: string };
  currency: string;
  summary: { gross: number; commission: number; processingFees: number; refunds: number; netEarnings: number; commissionBps: number };
  pendingPayouts: number;
  completedPayouts: number;
  payouts: { id: string; orderNumber: string; amount: number; currency: string; status: string; availableOn: string | null; paidAt: string | null; transferId: string | null; failureReason: string | null }[];
  stripe: { mode: string; connected: boolean; chargesEnabled: boolean; payoutsEnabled: boolean; detailsSubmitted: boolean };
};
type Tx = { fulfillmentId: string; orderNumber: string; paidAt: string; startDate: string; endDate: string; status: string; currency: string; gross: number; commission: number; commissionBps: number; refunds: number; earnings: number; expectedPayout: number; payoutStatus: string | null; payoutPaidAt: string | null };
const PAYOUT_TONE: Record<string, 'success' | 'warning' | 'danger' | 'neutral'> = { paid: 'success', scheduled: 'neutral', pending: 'neutral', processing: 'warning', failed: 'danger', cancelled: 'neutral', on_hold: 'warning' };

export default function Finances() {
  useDocumentTitle('Finances');
  const v = useVendor();
  const [from, setFrom] = useState(() => toIso(addDays(new Date(), -29)));
  const [to, setTo] = useState(() => toIso(new Date()));
  const q = `?from=${from}&to=${to}`;
  const fin = useQuery({ queryKey: ['v:finances', v.id, from, to], queryFn: () => api<Fin>(`/vendor/finances${q}`), enabled: canManage(v.role), placeholderData: (p) => p });
  const tx = useQuery({ queryKey: ['v:transactions', v.id, from, to], queryFn: () => api<{ transactions: Tx[] }>(`/vendor/finances/transactions${q}`).then((r) => r.transactions), enabled: canManage(v.role), placeholderData: (p) => p });
  const [busy, setBusy] = useState<string | null>(null);

  if (!canManage(v.role)) return <Empty icon={Wallet} title="Finances are visible to owners and managers" />;

  const stripeLink = async (kind: 'onboarding' | 'dashboard') => {
    setBusy(kind);
    try {
      const r = await api<{ url: string }>(`/vendor/finances/connect/${kind}`, { method: 'POST' });
      window.location.assign(r.url);
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(null);
    }
  };
  const exportCsv = async () => {
    setBusy('csv');
    try {
      const res = await fetch(`/api/vendor/finances/export.csv${q}`, { credentials: 'include', headers: { 'x-requested-with': 'roomsir', 'x-vendor-id': getActiveVendor() ?? '' } });
      if (!res.ok) throw new Error('The statement could not be exported. Try again.');
      const url = URL.createObjectURL(await res.blob());
      const a = Object.assign(document.createElement('a'), { href: url, download: `roomsir-statement-${from}-${to}.csv` });
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const f = fin.data;
  const s = f?.stripe;

  return (
    <div className="max-w-6xl">
      <PageTitle title="Finances" action={<Button variant="secondary" loading={busy === 'csv'} onClick={exportCsv}><Download /> Export CSV</Button>}>
        Earnings are your rental and delivery revenue minus the Roomsir commission and refunds. Deposits are held separately and never count as earnings.
      </PageTitle>

      {s && s.mode !== 'stripe' && (
        <Notice tone="warning" className="mb-5" title="Payments are in test mode">Stripe isn’t configured on this server, so no real money moves and payouts are simulated.</Notice>
      )}
      {s && s.mode === 'stripe' && !(s.connected && s.payoutsEnabled) && (
        <Notice tone="warning" className="mb-5" title={s.connected ? 'Finish your Stripe setup' : 'Connect Stripe to get paid'}
          action={v.role === 'owner' && <Button size="sm" loading={busy === 'onboarding'} onClick={() => stripeLink('onboarding')}>{s.connected ? 'Continue setup' : 'Connect Stripe'}</Button>}>
          {s.connected ? 'Stripe still needs some details before it can send payouts to your bank.' : 'Payouts go to your bank through Stripe Connect. Only the owner can connect an account.'}
        </Notice>
      )}

      <div className="mb-4 flex flex-wrap items-end gap-2">
        <label className="text-sm"><span className="mb-1 block text-[13px] text-muted-foreground">From</span><Input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className="h-9 w-40" /></label>
        <label className="text-sm"><span className="mb-1 block text-[13px] text-muted-foreground">To</span><Input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} className="h-9 w-40" /></label>
        {s?.connected && <Button size="sm" variant="ghost" className="ml-auto" loading={busy === 'dashboard'} onClick={() => stripeLink('dashboard')}>Stripe dashboard <ExternalLink /></Button>}
      </div>

      {!f ? <Skeleton className="h-28" /> : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Gross sales" value={money(f.summary.gross)} hint="Rental + delivery" />
          <Stat label="Roomsir commission" value={money(f.summary.commission)} hint={`${(f.summary.commissionBps / 100).toFixed(1)}% of gross`} />
          <Stat label="Refunds" value={money(f.summary.refunds)} />
          <Stat label="Net earnings" value={money(f.summary.netEarnings)} className="border-primary/30 bg-accent/15" />
          <Stat label="Awaiting payout" value={money(f.pendingPayouts)} hint="Released after the rental ends" />
          <Stat label="Paid out" value={money(f.completedPayouts)} hint="All time" />
        </div>
      )}

      <section className="mt-8">
        <h2 className="mb-3 font-bold">Transactions</h2>
        {tx.isLoading ? <Skeleton className="h-40" /> : !tx.data?.length ? (
          <Panel className="p-6 text-sm text-muted-foreground">No paid orders between {shortDate(from)} and {shortDate(to)}.</Panel>
        ) : (
          <Panel className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm tabular">
              <thead className="bg-surface-2 text-left text-[13px] text-muted-foreground">
                <tr>{['Order', 'Paid', 'Rental', 'Gross', 'Commission', 'Refunds', 'Earnings', 'Payout'].map((h, i) => <th key={h} className={`px-4 py-2.5 font-semibold ${i >= 3 && i <= 6 ? 'text-right' : ''}`}>{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y">
                {tx.data.map((t) => (
                  <tr key={t.fulfillmentId}>
                    <td className="px-4 py-2.5"><Link to={`/vendor/orders/${t.fulfillmentId}`} className="font-semibold hover:underline">#{t.orderNumber}</Link>{t.status === 'cancelled' && <Badge tone="neutral" className="ml-2">Cancelled</Badge>}</td>
                    <td className="px-4 py-2.5">{shortDate(t.paidAt)}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{range(t.startDate, t.endDate)}</td>
                    <td className="px-4 py-2.5 text-right">{money(t.gross, t.currency)}</td>
                    <td className="px-4 py-2.5 text-right text-muted-foreground">−{money(t.commission, t.currency)}</td>
                    <td className="px-4 py-2.5 text-right text-muted-foreground">{t.refunds ? `−${money(t.refunds, t.currency)}` : '—'}</td>
                    <td className="px-4 py-2.5 text-right font-semibold">{money(t.earnings, t.currency)}</td>
                    <td className="px-4 py-2.5"><Badge tone={PAYOUT_TONE[t.payoutStatus ?? ''] ?? 'neutral'}>{t.payoutStatus ? t.payoutStatus.replace('_', ' ') : 'Not scheduled'}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}
      </section>

      {!!f?.payouts.length && (
        <section className="mt-8">
          <h2 className="mb-3 font-bold">Payouts</h2>
          <Panel className="divide-y">
            {f.payouts.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <span className="font-semibold tabular">{money(p.amount, p.currency)}</span>
                <span className="text-muted-foreground">#{p.orderNumber}</span>
                <span className="text-muted-foreground">{p.paidAt ? `Paid ${shortDate(p.paidAt)}` : p.availableOn ? `Available ${shortDate(p.availableOn)}` : ''}</span>
                {p.failureReason && <span className="text-danger">{p.failureReason}</span>}
                <Badge className="ml-auto" tone={PAYOUT_TONE[p.status] ?? 'neutral'}>{p.status.replace('_', ' ')}</Badge>
              </div>
            ))}
          </Panel>
        </section>
      )}
    </div>
  );
}
