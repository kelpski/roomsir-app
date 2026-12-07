import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { addDays, format } from 'date-fns';
import { AlertTriangle, ArrowRight, CreditCard, PackagePlus } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FULFILLMENT_LABELS, type FulfillmentStatus } from '@roomsir/validation';
import { api } from '@/lib/api';
import { dateTime, money, toIso } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import { Notice, PageTitle, Panel, Skeleton } from '@/components/ui/misc';
import { Stat, useVendor } from './shared';

type O = {
  vendor: { name: string; status: string; commissionBps: number; payoutsEnabled: boolean; stripeConnected: boolean; paymentsMode: string };
  currency: string;
  metrics: { gross: number; commission: number; refunds: number; netEarnings: number; pending: number; upcoming: number; active: number; completed: number; disputed: number; totalProducts: number; activeProducts: number; outstandingPayouts: number };
  inventoryAlerts: { productId: string; name: string; available: number; total: number }[];
  series: { date: string; bookings: number; gross: number }[];
  topProducts: { id: string; name: string; rentals: number; revenue: number; views: number }[];
  activity: { id: string; status: string | null; kind: string; note: string | null; at: string; orderNumber: string; orderId: string }[];
};
const RANGES = [[7, '7 days'], [30, '30 days'], [90, '90 days']] as const;

export default function Overview() {
  useDocumentTitle('Vendor overview');
  const v = useVendor();
  const [days, setDays] = useState<number>(30);
  const to = toIso(new Date());
  const from = toIso(addDays(new Date(), -(days - 1)));
  const o = useQuery({ queryKey: ['v:overview', v.id, days], queryFn: () => api<O>(`/vendor/overview?from=${from}&to=${to}`), placeholderData: (p) => p });
  const d = o.data;
  const cur = d?.currency ?? 'EUR';
  return (
    <div className="max-w-6xl">
      <PageTitle title={v.name} action={
        <div className="flex rounded-xl border bg-surface p-1" role="group" aria-label="Period">
          {RANGES.map(([n, l]) => <button key={n} onClick={() => setDays(n)} aria-pressed={days === n} className={cn('rounded-lg px-3 py-1.5 text-sm font-semibold', days === n ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>{l}</button>)}
        </div>
      } />
      {!d ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : (
        <>
          <div className="mb-6 space-y-3">
            {d.metrics.pending > 0 && <Notice tone="warning" title={`${d.metrics.pending} order${d.metrics.pending > 1 ? 's' : ''} waiting for you`} action={<Link to="/vendor/orders?bucket=pending" className="mt-1 inline-block text-sm font-semibold text-primary">Review now</Link>}>Unconfirmed orders are cancelled and refunded automatically if not accepted before the start date.</Notice>}
            {d.vendor.paymentsMode === 'stripe' && !d.vendor.payoutsEnabled && <Notice title="Connect Stripe to get paid" action={<Link to="/vendor/finances" className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-primary"><CreditCard className="size-4" /> Set up payouts</Link>}>Earnings are held until your payout account is ready.</Notice>}
            {d.metrics.totalProducts === 0 && <Notice title="Add your first product" action={<Link to="/vendor/products/new" className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-primary"><PackagePlus className="size-4" /> New product</Link>}>Products appear to travellers once they’re published.</Notice>}
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Bookings value" value={money(d.metrics.gross, cur)} hint={`Rental + delivery, last ${days} days`} />
            <Stat label="Your earnings" value={money(d.metrics.netEarnings, cur)} hint={`After ${d.vendor.commissionBps / 100}% commission`} />
            <Stat label="Awaiting payout" value={money(d.metrics.outstandingPayouts, cur)} hint="Released after completion" />
            <Stat label="Refunds" value={money(d.metrics.refunds, cur)} />
            <Stat label="Pending confirmation" value={d.metrics.pending} tone={d.metrics.pending ? 'warning' : undefined} />
            <Stat label="Upcoming deliveries" value={d.metrics.upcoming} />
            <Stat label="Out with customers" value={d.metrics.active} />
            <Stat label="Live products" value={`${d.metrics.activeProducts} / ${d.metrics.totalProducts}`} hint={d.metrics.disputed ? `${d.metrics.disputed} in dispute` : undefined} />
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Panel className="p-5">
              <h2 className="font-bold">Bookings value per day</h2>
              {d.series.some((x) => x.gross > 0) ? (
                <div className="mt-4 h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={d.series.map((x) => ({ ...x, value: x.gross / 100 }))} margin={{ left: -12, right: 8, top: 4 }}>
                      <defs>
                        <linearGradient id="g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="hsl(var(--primary))" stopOpacity={0.25} /><stop offset="1" stopColor="hsl(var(--primary))" stopOpacity={0} /></linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                      <XAxis dataKey="date" tickFormatter={(x) => format(new Date(x), 'd MMM')} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} minTickGap={24} />
                      <YAxis tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} tickFormatter={(x) => `€${x}`} width={56} />
                      <Tooltip formatter={(x: number) => [`€${x.toFixed(2)}`, 'Value']} labelFormatter={(x) => format(new Date(x), 'EEE d MMM')} contentStyle={{ borderRadius: 12, border: '1px solid hsl(var(--border))', background: 'hsl(var(--surface))' }} />
                      <Area isAnimationActive={!window.matchMedia("(prefers-reduced-motion: reduce)").matches} type="monotone" dataKey="value" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#g)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="mt-10 pb-10 text-center text-sm text-muted-foreground">No paid bookings in this period yet.</p>
              )}
            </Panel>
            <Panel className="p-5">
              <h2 className="font-bold">Top products</h2>
              <ul className="mt-3 divide-y text-sm">
                {d.topProducts.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                    <Link to={`/vendor/products/${p.id}`} className="min-w-0 truncate font-medium hover:underline">{p.name}</Link>
                    <span className="shrink-0 text-right tabular"><span className="font-semibold">{money(p.revenue, cur)}</span><span className="block text-[12px] text-muted-foreground">{p.rentals} rentals</span></span>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Panel className="p-5">
              <h2 className="font-bold">Low stock today</h2>
              {d.inventoryAlerts.length ? (
                <ul className="mt-3 divide-y text-sm">
                  {d.inventoryAlerts.map((a) => (
                    <li key={a.productId} className="flex items-center justify-between py-2.5">
                      <span className="flex items-center gap-2"><AlertTriangle className="size-4 text-amber" /> {a.name}</span>
                      <span className="tabular text-muted-foreground">{a.available} of {a.total} free</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-2 text-sm text-muted-foreground">Everything has free units today.</p>}
              <Link to="/vendor/inventory" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary">Inventory <ArrowRight className="size-4" /></Link>
            </Panel>
            <Panel className="p-5">
              <h2 className="font-bold">Recent activity</h2>
              {d.activity.length ? (
                <ul className="mt-3 space-y-3 text-sm">
                  {d.activity.map((a) => (
                    <li key={a.id}>
                      <Link to={`/vendor/orders/${a.orderId}`} className="font-semibold hover:underline">{a.orderNumber}</Link>{' '}
                      {a.status ? FULFILLMENT_LABELS[a.status as FulfillmentStatus] : a.note ?? a.kind}
                      <span className="block text-[12px] text-muted-foreground">{dateTime(a.at)}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-2 text-sm text-muted-foreground">Orders and status changes will show here.</p>}
            </Panel>
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link to="/vendor/products/new" className={buttonVariants()}>Add product</Link>
            <Link to="/vendor/calendar" className={buttonVariants({ variant: 'secondary' })}>Open calendar</Link>
          </div>
        </>
      )}
      {o.isError && <Notice tone="danger">{(o.error as Error).message}</Notice>}
    </div>
  );
}
