import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, ShoppingBag } from 'lucide-react';
import { api, qs } from '@/lib/api';
import { money, range } from '@/lib/format';
import { useDebounced, useDocumentTitle } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { Empty, PageTitle, Panel, Skeleton, Badge } from '@/components/ui/misc';
import { FulfillmentBadge } from '@/components/StatusBadge';
import { useVendor } from './shared';

type Row = { fulfillmentId: string; orderId: string; number: string; status: string; startDate: string; endDate: string; customerName: string; currency: string; rentalNet: number; deliveryFee: number; vendorEarnings: number; accommodation: string | null; address: string; roomNumber: string | null; areaName: string; items: { name: string; quantity: number }[]; pendingExtensions: number };
const BUCKETS = [['all', 'All'], ['pending', 'Pending'], ['upcoming', 'Upcoming'], ['active', 'Active'], ['completed', 'Completed'], ['cancelled', 'Cancelled'], ['extensions', 'Extension requests']] as const;

export default function Orders() {
  useDocumentTitle('Orders');
  const v = useVendor();
  const [sp, setSp] = useSearchParams();
  const bucket = sp.get('bucket') ?? 'all';
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 300);
  const r = useQuery({ queryKey: ['v:orders', v.id, bucket, q], queryFn: () => api<{ orders: Row[]; counts: Record<string, number> }>(`/vendor/orders${qs({ bucket, q })}`), placeholderData: (p) => p });
  return (
    <div className="max-w-6xl">
      <PageTitle title="Orders" action={
        <label className="relative w-full sm:w-72">
          <span className="sr-only">Search orders</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Order number, customer, item" className="h-10 w-full rounded-xl border border-input bg-surface pl-9 pr-3 text-sm" />
        </label>
      } />
      <div className="scrollbar-none mb-5 flex gap-1 overflow-x-auto border-b" role="tablist">
        {BUCKETS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={bucket === k} onClick={() => setSp({ bucket: k }, { replace: true })} className={cn('-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold', bucket === k ? 'border-primary' : 'border-transparent text-muted-foreground hover:text-foreground')}>
            {l}{k !== 'all' && r.data?.counts[k] ? <span className={cn('ml-1.5 tabular', (k === 'pending' || k === 'extensions') ? 'text-warning' : 'text-muted-foreground')}>{r.data.counts[k]}</span> : null}
          </button>
        ))}
      </div>
      {r.isLoading ? (
        <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : !r.data?.orders.length ? (
        <Empty icon={ShoppingBag} title={q ? 'No orders match your search' : 'No orders here'}>{bucket === 'pending' ? 'You’re all caught up.' : 'Paid orders appear here as soon as customers book.'}</Empty>
      ) : (
        <>
          <Panel className="hidden overflow-hidden md:block">
            <table className="w-full text-sm">
              <thead className="bg-surface-2 text-left text-[13px] text-muted-foreground">
                <tr><th className="px-4 py-2.5 font-semibold">Order</th><th className="px-4 py-2.5 font-semibold">Dates</th><th className="px-4 py-2.5 font-semibold">Items</th><th className="px-4 py-2.5 font-semibold">Deliver to</th><th className="px-4 py-2.5 font-semibold">Status</th><th className="px-4 py-2.5 text-right font-semibold">Your earnings</th></tr>
              </thead>
              <tbody className="divide-y">
                {r.data.orders.map((o) => (
                  <tr key={o.fulfillmentId} className="hover:bg-surface-2">
                    <td className="px-4 py-3"><Link to={`/vendor/orders/${o.orderId}`} className="font-semibold text-primary hover:underline">{o.number}</Link><span className="block text-[12px] text-muted-foreground">{o.customerName}</span></td>
                    <td className="px-4 py-3 tabular">{range(o.startDate, o.endDate)}</td>
                    <td className="max-w-56 px-4 py-3"><span className="line-clamp-2">{o.items.map((i) => `${i.quantity > 1 ? `${i.quantity}× ` : ''}${i.name}`).join(', ')}</span></td>
                    <td className="max-w-48 px-4 py-3"><span className="line-clamp-2">{o.accommodation ?? o.address}{o.roomNumber ? `, ${o.roomNumber}` : ''}</span></td>
                    <td className="px-4 py-3"><FulfillmentBadge status={o.status} />{o.pendingExtensions > 0 && <Badge tone="warning" className="ml-1">Extension</Badge>}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular">{money(o.vendorEarnings, o.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
          <ul className="space-y-2 md:hidden">
            {r.data.orders.map((o) => (
              <li key={o.fulfillmentId}>
                <Link to={`/vendor/orders/${o.orderId}`}>
                  <Panel className="p-4">
                    <div className="flex items-center justify-between"><span className="font-semibold">{o.number}</span><FulfillmentBadge status={o.status} /></div>
                    <p className="mt-1 text-sm tabular">{range(o.startDate, o.endDate)} · {o.customerName}</p>
                    <p className="mt-0.5 truncate text-[13px] text-muted-foreground">{o.items.map((i) => i.name).join(', ')}</p>
                    {o.pendingExtensions > 0 && <Badge tone="warning" className="mt-2">Extension requested</Badge>}
                  </Panel>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
