import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Copy, Eye, MoreHorizontal, Package, Pause, Play, Plus, Archive, Search } from 'lucide-react';
import { api, errorMessage, qs } from '@/lib/api';
import { money } from '@/lib/format';
import { useDebounced, useDocumentTitle } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { Button, buttonVariants } from '@/components/ui/button';
import { Badge, Empty, PageTitle, Panel, Skeleton } from '@/components/ui/misc';
import { Checkbox, Dialog, Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/overlay';
import { Input } from '@/components/ui/input';
import { canManage, useVendor } from './shared';

type P = { id: string; slug: string; name: string; status: string; currency: string; dailyPrice: number; firstDayPrice: number | null; totalQuantity: number; ratingAvg: number | null; ratingCount: number; bookingCount: number; viewCount: number; image: string | null; areas: string | null };
const STATUS_TONE: Record<string, 'success' | 'neutral' | 'warning' | 'danger'> = { active: 'success', draft: 'neutral', paused: 'warning', pending_review: 'warning', rejected: 'danger', archived: 'neutral' };
const STATUS_LABEL: Record<string, string> = { active: 'Live', draft: 'Draft', paused: 'Paused', pending_review: 'In review', rejected: 'Rejected', archived: 'Archived' };
const FILTERS = ['all', 'active', 'draft', 'paused', 'pending_review', 'archived'];

export default function Products() {
  useDocumentTitle('Products');
  const v = useVendor();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [status, setStatus] = useState('all');
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 250);
  const [sel, setSel] = useState<string[]>([]);
  const [priceOpen, setPriceOpen] = useState(false);
  const [percent, setPercent] = useState('10');
  const list = useQuery({ queryKey: ['v:products', v.id, status, q], queryFn: () => api<{ products: P[] }>(`/vendor/products${qs({ status, q })}`).then((r) => r.products), placeholderData: (p) => p });
  const manage = canManage(v.role);
  const refresh = () => {
    setSel([]);
    qc.invalidateQueries({ queryKey: ['v:products'] });
  };
  const act = async (id: string, action: 'pause' | 'activate' | 'archive') => {
    try {
      await api(`/vendor/products/${id}/status`, { body: { action } });
      toast.success(action === 'pause' ? 'Paused — hidden from customers' : action === 'activate' ? 'Product is live' : 'Archived');
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const bulk = async (action: string, extra: object = {}) => {
    try {
      const r = await api<{ updated: number }>('/vendor/products/bulk', { body: { ids: sel, action, ...extra } });
      toast.success(`${r.updated} product${r.updated === 1 ? '' : 's'} updated`);
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const dup = async (id: string) => {
    const r = await api<{ product: { id: string } }>(`/vendor/products/${id}/duplicate`, { method: 'POST' }).catch((e) => { toast.error(errorMessage(e)); return null; });
    if (r) navigate(`/vendor/products/${r.product.id}`);
  };
  const rows = list.data ?? [];
  return (
    <div className="max-w-6xl">
      <PageTitle title="Products" action={manage && <Link to="/vendor/products/new" className={buttonVariants()}><Plus /> Add product</Link>} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="scrollbar-none flex gap-1.5 overflow-x-auto">
          {FILTERS.map((s) => <button key={s} onClick={() => setStatus(s)} className={cn('h-8 shrink-0 rounded-full border px-3 text-sm font-semibold', status === s ? 'border-primary bg-primary text-primary-foreground' : 'bg-surface')}>{s === 'all' ? 'All' : STATUS_LABEL[s]}</button>)}
        </div>
        <label className="relative sm:w-64">
          <span className="sr-only">Search products</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search products" className="h-10 w-full rounded-xl border border-input bg-surface pl-9 pr-3 text-sm" />
        </label>
      </div>
      {sel.length > 0 && manage && (
        <div className="sticky top-16 z-20 mb-3 flex flex-wrap items-center gap-2 rounded-xl border bg-surface p-2.5 shadow-lift">
          <span className="px-2 text-sm font-semibold">{sel.length} selected</span>
          <Button size="sm" variant="secondary" onClick={() => bulk('activate')}><Play /> Publish</Button>
          <Button size="sm" variant="secondary" onClick={() => bulk('pause')}><Pause /> Pause</Button>
          <Button size="sm" variant="secondary" onClick={() => setPriceOpen(true)}>Adjust prices</Button>
          <Button size="sm" variant="ghost" onClick={() => bulk('archive')}><Archive /> Archive</Button>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSel([])}>Clear</Button>
        </div>
      )}
      {list.isLoading ? (
        <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : !rows.length ? (
        <Empty icon={Package} title={status === 'all' && !q ? 'No products yet' : 'Nothing matches'} action={manage && status === 'all' && !q ? <Link to="/vendor/products/new" className={buttonVariants()}>Add your first product</Link> : undefined}>Each product is one type of item. Set the quantity you own and Roomsir tracks availability per day.</Empty>
      ) : (
        <Panel className="divide-y">
          {rows.map((p) => (
            <div key={p.id} className="flex items-center gap-3 px-3 py-3 sm:px-4">
              {manage && <Checkbox checked={sel.includes(p.id)} onCheckedChange={(c) => setSel((s) => (c ? [...s, p.id] : s.filter((x) => x !== p.id)))} aria-label={`Select ${p.name}`} />}
              <Link to={`/vendor/products/${p.id}`} className="size-12 shrink-0 overflow-hidden rounded-lg bg-surface-2">{p.image && <img src={p.image} alt="" className="size-full object-cover" />}</Link>
              <div className="min-w-0 flex-1">
                <Link to={`/vendor/products/${p.id}`} className="block truncate font-semibold hover:underline">{p.name}</Link>
                <p className="truncate text-[13px] text-muted-foreground tabular">{money(p.firstDayPrice ?? p.dailyPrice, p.currency)}/day · {p.totalQuantity} units · {p.areas ?? 'No city'}</p>
              </div>
              <div className="hidden text-right text-[13px] text-muted-foreground tabular sm:block">
                <p>{p.bookingCount} bookings</p>
                <p>{p.viewCount} views</p>
              </div>
              <Badge tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status] ?? p.status}</Badge>
              <Menu>
                <MenuTrigger className="grid size-9 place-items-center rounded-full hover:bg-muted" aria-label={`Actions for ${p.name}`}><MoreHorizontal className="size-4" /></MenuTrigger>
                <MenuContent>
                  {p.status === 'active' && <MenuItem onSelect={() => window.open(`${import.meta.env.BASE_URL}p/${p.slug}`, '_blank')}><Eye /> View as customer</MenuItem>}
                  {manage && p.status === 'active' && <MenuItem onSelect={() => act(p.id, 'pause')}><Pause /> Pause</MenuItem>}
                  {manage && ['paused', 'draft', 'archived'].includes(p.status) && <MenuItem onSelect={() => act(p.id, 'activate')}><Play /> Publish</MenuItem>}
                  {manage && <MenuItem onSelect={() => dup(p.id)}><Copy /> Duplicate</MenuItem>}
                  {manage && p.status !== 'archived' && <MenuItem onSelect={() => act(p.id, 'archive')}><Archive /> Archive</MenuItem>}
                </MenuContent>
              </Menu>
            </div>
          ))}
        </Panel>
      )}
      <Dialog open={priceOpen} onOpenChange={setPriceOpen} title="Adjust prices" description="Changes all price fields of the selected products by a percentage. Existing bookings keep their price." footer={<Button onClick={() => { bulk('adjust_price', { percent: Number(percent) }); setPriceOpen(false); }}>Apply {Number(percent) > 0 ? '+' : ''}{percent}%</Button>}>
        <label className="flex items-center gap-2"><Input type="number" value={percent} onChange={(e) => setPercent(e.target.value)} className="w-28" min={-90} max={500} /> %</label>
      </Dialog>
    </div>
  );
}
