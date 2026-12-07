import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Package } from 'lucide-react';
import { api } from '@/lib/api';
import { useMe } from '@/state/auth';
import { range, plural } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import type { Order } from '@/lib/types';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import { Empty, PageTitle, Panel, Skeleton } from '@/components/ui/misc';
import { FulfillmentBadge } from '@/components/StatusBadge';
import { SignInPrompt } from './auth/SignIn';

const TABS = [
  ['upcoming', 'Upcoming'],
  ['active', 'Active'],
  ['completed', 'Past'],
  ['cancelled', 'Cancelled'],
] as const;

export default function Rentals() {
  useDocumentTitle('My rentals');
  const { user, loading } = useMe();
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') ?? '') as (typeof TABS)[number][0] | '';
  const r = useQuery({ queryKey: ['rentals'], queryFn: () => api<{ rentals: Order[] }>('/rentals').then((x) => x.rentals), enabled: !!user });
  if (loading) return null;
  if (!user) return <SignInPrompt title="My rentals" next="/rentals">Sign in to see your bookings, extend a rental or report a problem.</SignInPrompt>;
  const all = r.data ?? [];
  const counts = Object.fromEntries(TABS.map(([k]) => [k, all.filter((o) => o.bucket === k).length]));
  const current = tab || (counts.active ? 'active' : 'upcoming');
  const list = all.filter((o) => o.bucket === current);
  return (
    <div className="container max-w-4xl pt-8">
      <PageTitle title="My rentals" />
      <div className="scrollbar-none mb-6 flex gap-1 overflow-x-auto border-b" role="tablist">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={current === k} onClick={() => setSp({ tab: k }, { replace: true })} className={cn('-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold', current === k ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>
            {l}
            {counts[k] > 0 && <span className="ml-1.5 text-muted-foreground tabular">{counts[k]}</span>}
          </button>
        ))}
      </div>
      {r.isLoading ? (
        <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-28" />)}</div>
      ) : list.length === 0 ? (
        <Empty icon={Package} title={current === 'upcoming' ? 'No upcoming rentals' : current === 'active' ? 'Nothing rented right now' : current === 'completed' ? 'No past rentals yet' : 'No cancelled rentals'} action={current !== 'cancelled' ? <Link to="/search" className={buttonVariants()}>Find something for your trip</Link> : undefined} />
      ) : (
        <ul className="space-y-3">
          {list.map((o) => {
            const items = o.fulfillments.flatMap((f) => f.items);
            return (
              <li key={o.id}>
                <Link to={`/rentals/${o.id}`} className="block">
                  <Panel className="flex items-center gap-4 p-4 transition-colors hover:border-primary/40">
                    <div className="flex -space-x-3">
                      {items.slice(0, 3).map((i) => (
                        <span key={i.id} className="size-14 overflow-hidden rounded-xl border-2 border-surface bg-surface-2">{i.image && <img src={i.image} alt="" className="size-full object-cover" />}</span>
                      ))}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{items.map((i) => i.name).join(', ')}</p>
                      <p className="mt-0.5 text-[13px] text-muted-foreground tabular">{range(o.startDate, o.endDate)} · {o.delivery.hotelName ?? o.delivery.accommodationName ?? o.delivery.areaName} · {plural(items.length, 'item')}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">{[...new Set(o.fulfillments.map((f) => f.status))].map((s) => <FulfillmentBadge key={s} status={s} />)}</div>
                    </div>
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                  </Panel>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
