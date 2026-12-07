import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { addDays, addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, startOfMonth, startOfWeek } from 'date-fns';
import { ChevronLeft, ChevronRight, PackageCheck, Truck, Wrench } from 'lucide-react';
import { api } from '@/lib/api';
import { longDate, toIso } from '@/lib/format';
import { useDocumentTitle, useMediaQuery } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { Panel, PageTitle, Skeleton } from '@/components/ui/misc';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/overlay';
import { FulfillmentBadge as StatusBadge } from '@/components/StatusBadge';
import { useVendor } from './shared';

type Rental = { id: string; productId: string; productName: string; quantity: number; startDate: string; endDate: string; status: string; fulfillmentId: string; orderId: string; orderNumber: string; customerName: string | null };
type Leg = { kind: 'delivery' | 'collection'; date: string; status: string; fulfillmentId: string; orderId: string; orderNumber: string; place: string | null };
type Block = { id: string; productId: string; productName: string; quantity: number; startDate: string; endDate: string; reason: string };
type Data = { rentals: Rental[]; legs: Leg[]; blocks: Block[] };

export default function Calendar() {
  useDocumentTitle('Calendar');
  const v = useVendor();
  const wide = useMediaQuery('(min-width: 768px)');
  const [view, setView] = useState<'month' | 'week'>('month');
  const [anchor, setAnchor] = useState(() => new Date());
  const [productId, setProductId] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState(() => toIso(new Date()));
  const effective = wide ? view : 'week';
  const [from, to] = useMemo(() => {
    if (effective === 'week') return [startOfWeek(anchor, { weekStartsOn: 1 }), endOfWeek(anchor, { weekStartsOn: 1 })];
    return [startOfWeek(startOfMonth(anchor), { weekStartsOn: 1 }), endOfWeek(endOfMonth(anchor), { weekStartsOn: 1 })];
  }, [anchor, effective]);
  const days = eachDayOfInterval({ start: from, end: to });
  const products = useQuery({ queryKey: ['v:products-min', v.id], queryFn: () => api<{ products: { id: string; name: string }[] }>('/vendor/products').then((r) => r.products) });
  const params = new URLSearchParams({ from: toIso(from), to: toIso(to) });
  if (productId) params.set('productId', productId);
  if (status) params.set('status', status);
  const cal = useQuery({ queryKey: ['v:calendar', v.id, params.toString()], queryFn: () => api<Data>(`/vendor/calendar?${params}`), placeholderData: (p) => p });
  const byDay = useMemo(() => {
    const m = new Map<string, { rentals: Rental[]; legs: Leg[]; blocks: Block[] }>();
    for (const d of days) m.set(toIso(d), { rentals: [], legs: [], blocks: [] });
    const d = cal.data;
    if (!d) return m;
    for (const [iso, e] of m) {
      e.rentals = d.rentals.filter((r) => r.startDate <= iso && r.endDate >= iso);
      e.legs = d.legs.filter((l) => l.date === iso);
      e.blocks = d.blocks.filter((b) => b.startDate <= iso && b.endDate >= iso);
    }
    return m;
  }, [cal.data, days.length, from.getTime()]);
  const step = (n: number) => setAnchor((a) => (effective === 'week' ? addDays(a, 7 * n) : addMonths(a, n)));
  const today = toIso(new Date());
  const title = effective === 'week' ? `${format(from, 'd MMM')} – ${format(to, 'd MMM yyyy')}` : format(anchor, 'MMMM yyyy');
  const sel = byDay.get(selected);

  return (
    <div className="max-w-6xl">
      <PageTitle title="Calendar">Rentals, deliveries, collections and blocked units.</PageTitle>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" aria-label="Previous" onClick={() => step(-1)}><ChevronLeft /></Button>
          <h2 className="min-w-44 text-center font-bold tabular" aria-live="polite">{title}</h2>
          <Button size="icon" variant="ghost" aria-label="Next" onClick={() => step(1)}><ChevronRight /></Button>
          <Button size="sm" variant="secondary" onClick={() => { setAnchor(new Date()); setSelected(today); }}>Today</Button>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <Select aria-label="Product" value={productId} onChange={(e) => setProductId(e.target.value)} className="h-9 w-48">
            <option value="">All products</option>
            {products.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
          <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 w-40">
            <option value="">Any status</option>
            {['pending_vendor', 'accepted', 'preparing', 'out_for_delivery', 'delivered', 'active', 'awaiting_collection', 'collected', 'completed'].map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
          </Select>
          {wide && (
            <Tabs value={view} onValueChange={(x) => setView(x as 'month' | 'week')}>
              <TabsList><TabsTrigger value="month">Month</TabsTrigger><TabsTrigger value="week">Week</TabsTrigger></TabsList>
            </Tabs>
          )}
        </div>
      </div>

      {!cal.data ? <Skeleton className="h-[480px]" /> : effective === 'month' ? (
        <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
          <Panel className="overflow-hidden">
            <div className="grid grid-cols-7 border-b bg-surface-2 text-center text-[12px] font-semibold text-muted-foreground">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="py-2">{d}</div>)}
            </div>
            <div className="grid grid-cols-7">
              {days.map((d) => {
                const iso = toIso(d);
                const e = byDay.get(iso)!;
                const deliveries = e.legs.filter((l) => l.kind === 'delivery').length;
                const collections = e.legs.filter((l) => l.kind === 'collection').length;
                const units = e.rentals.reduce((s, r) => s + r.quantity, 0);
                return (
                  <button key={iso} onClick={() => setSelected(iso)} aria-pressed={selected === iso} aria-label={`${longDate(iso)}: ${units} units out, ${deliveries} deliveries, ${collections} collections`}
                    className={cn('flex min-h-24 flex-col items-start justify-start border-b border-r p-1.5 text-left transition-colors hover:bg-surface-2 [&:nth-child(7n)]:border-r-0', !isSameMonth(d, anchor) && 'bg-surface-2/50 text-muted-foreground', selected === iso && 'bg-accent/25 ring-2 ring-inset ring-primary')}>
                    <span className={cn('inline-grid size-6 place-items-center rounded-full text-[12px] font-semibold tabular', iso === today && 'bg-primary text-primary-foreground')}>{d.getDate()}</span>
                    <div className="mt-1 space-y-0.5 text-[11px] leading-tight">
                      {deliveries > 0 && <p className="flex items-center gap-1 font-semibold text-primary"><Truck className="size-3" />{deliveries}</p>}
                      {collections > 0 && <p className="flex items-center gap-1 font-semibold text-warning"><PackageCheck className="size-3" />{collections}</p>}
                      {units > 0 && <p className="text-muted-foreground">{units} out</p>}
                      {e.blocks.length > 0 && <p className="flex items-center gap-1 text-danger"><Wrench className="size-3" />{e.blocks.reduce((s, b) => s + b.quantity, 0)}</p>}
                    </div>
                  </button>
                );
              })}
            </div>
          </Panel>
          <aside>{sel && <DayDetail iso={selected} e={sel} />}</aside>
        </div>
      ) : (
        <div className="space-y-3">
          {days.map((d) => {
            const iso = toIso(d);
            return <DayDetail key={iso} iso={iso} e={byDay.get(iso)!} compact />;
          })}
        </div>
      )}
      <p className="mt-4 flex flex-wrap gap-4 text-[12px] text-muted-foreground">
        <span className="flex items-center gap-1"><Truck className="size-3.5 text-primary" /> Delivery</span>
        <span className="flex items-center gap-1"><PackageCheck className="size-3.5 text-warning" /> Collection</span>
        <span className="flex items-center gap-1"><Wrench className="size-3.5 text-danger" /> Blocked units</span>
      </p>
    </div>
  );
}

function DayDetail({ iso, e, compact }: { iso: string; e: { rentals: Rental[]; legs: Leg[]; blocks: Block[] }; compact?: boolean }) {
  const empty = !e.rentals.length && !e.legs.length && !e.blocks.length;
  return (
    <Panel className={cn('p-4', compact && empty && 'py-3')}>
      <h3 className="font-bold">{longDate(iso)}</h3>
      {empty ? <p className="mt-1 text-sm text-muted-foreground">Nothing scheduled.</p> : (
        <div className="mt-3 space-y-4 text-sm">
          {!!e.legs.length && (
            <ul className="space-y-2">
              {e.legs.map((l, i) => (
                <li key={i}>
                  <Link to={`/vendor/orders/${l.fulfillmentId}`} className="flex items-start gap-2 rounded-lg hover:underline">
                    {l.kind === 'delivery' ? <Truck className="mt-0.5 size-4 shrink-0 text-primary" /> : <PackageCheck className="mt-0.5 size-4 shrink-0 text-warning" />}
                    <span><span className="font-semibold">{l.kind === 'delivery' ? 'Deliver' : 'Collect'} · #{l.orderNumber}</span><br /><span className="text-muted-foreground">{l.place ?? 'Address on order'}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {!!e.rentals.length && (
            <div>
              <p className="mb-1.5 text-[13px] font-semibold text-muted-foreground">Out on rental</p>
              <ul className="space-y-1.5">
                {e.rentals.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2">
                    <Link to={`/vendor/orders/${r.fulfillmentId}`} className="min-w-0 truncate hover:underline">{r.quantity} × {r.productName}</Link>
                    <StatusBadge status={r.status} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!!e.blocks.length && (
            <div>
              <p className="mb-1.5 text-[13px] font-semibold text-muted-foreground">Blocked</p>
              <ul className="space-y-1">{e.blocks.map((b) => <li key={b.id} className="text-danger">{b.quantity} × {b.productName} · {b.reason}</li>)}</ul>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
