import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { addDays } from 'date-fns';
import { Boxes, MapPin, Plus, Trash2, Wrench } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { longDate, plural, range, toIso } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { Empty, PageTitle, Panel, Skeleton, Badge } from '@/components/ui/misc';
import { Dialog, Sheet } from '@/components/ui/overlay';
import { DateRangePicker } from '@/components/DateRange';
import { canManage, useVendor } from './shared';

type Item = { productId: string; name: string; status: string; image: string | null; location: string | null; total: number; rented: number; reserved: number; damaged: number; maintenance: number; available: number; upcomingReservations: number; scheduledReturns: number };
type Block = { id: string; productId: string; productName: string; quantity: number; startDate: string; endDate: string; reason: string; note: string | null };
const REASONS: Record<string, string> = { maintenance: 'Maintenance', damaged: 'Damaged', unavailable: 'Unavailable', lost: 'Lost' };

export default function Inventory() {
  useDocumentTitle('Inventory');
  const v = useVendor();
  const qc = useQueryClient();
  const inv = useQuery({ queryKey: ['v:inventory', v.id], queryFn: () => api<{ today: string; items: Item[]; blocks: Block[] }>('/vendor/inventory') });
  const [block, setBlock] = useState<Item | null>(null);
  const [cal, setCal] = useState<Item | null>(null);
  const [locOpen, setLocOpen] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ['v:inventory'] });
  const manage = canManage(v.role);
  const setTotal = async (it: Item, total: number) => {
    try {
      await api(`/vendor/inventory/${it.productId}`, { method: 'PATCH', body: { totalQuantity: total } });
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
      refresh();
    }
  };
  return (
    <div className="max-w-6xl">
      <PageTitle title="Inventory" action={manage && <Button variant="secondary" onClick={() => setLocOpen(true)}><MapPin /> Storage locations</Button>}>Units per product today. Reservations are tracked per day automatically.</PageTitle>
      {inv.isLoading ? <Skeleton className="h-64" /> : !inv.data?.items.length ? (
        <Empty icon={Boxes} title="No products yet" action={<Link to="/vendor/products/new" className="font-semibold text-primary">Add a product</Link>} />
      ) : (
        <Panel className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-surface-2 text-left text-[13px] text-muted-foreground">
              <tr>{['Product', 'Total', 'Free today', 'Out now', 'Reserved', 'Blocked', 'Next 7 days', ''].map((h) => <th key={h} className="whitespace-nowrap px-4 py-2.5 font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y tabular">
              {inv.data.items.map((it) => (
                <tr key={it.productId}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="size-10 shrink-0 overflow-hidden rounded-lg bg-surface-2">{it.image && <img src={it.image} alt="" className="size-full object-cover" />}</span>
                      <span className="min-w-0"><Link to={`/vendor/products/${it.productId}`} className="block truncate font-semibold hover:underline">{it.name}</Link>{it.location && <span className="text-[12px] text-muted-foreground">{it.location}</span>}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {manage ? <Input type="number" min={0} defaultValue={it.total} key={it.total} onBlur={(e) => Number(e.target.value) !== it.total && setTotal(it, Number(e.target.value))} className="h-9 w-20" aria-label={`Total units of ${it.name}`} /> : it.total}
                  </td>
                  <td className={cn('px-4 py-3 font-bold', it.available === 0 ? 'text-danger' : it.available <= 1 ? 'text-amber' : 'text-success')}>{it.available}</td>
                  <td className="px-4 py-3">{it.rented}</td>
                  <td className="px-4 py-3">{it.reserved}</td>
                  <td className="px-4 py-3">{it.damaged + it.maintenance || '—'}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-[13px] text-muted-foreground">{it.upcomingReservations || it.scheduledReturns ? `${plural(it.upcomingReservations, 'booking')}, ${plural(it.scheduledReturns, 'return')}` : 'Quiet'}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setCal(it)}>Calendar</Button>
                      {manage && <Button size="sm" variant="ghost" onClick={() => setBlock(it)}><Wrench /> Block</Button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
      {!!inv.data?.blocks.length && (
        <section className="mt-8">
          <h2 className="mb-3 font-bold">Blocked units</h2>
          <Panel className="divide-y">
            {inv.data.blocks.map((b) => (
              <div key={b.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <Badge tone={b.reason === 'damaged' || b.reason === 'lost' ? 'danger' : 'warning'}>{REASONS[b.reason]}</Badge>
                <span className="min-w-0 flex-1"><span className="font-semibold">{b.quantity} × {b.productName}</span> <span className="text-muted-foreground">· {range(b.startDate, b.endDate)}{b.note ? ` · ${b.note}` : ''}</span></span>
                {manage && <Button size="sm" variant="ghost" aria-label="Remove block" onClick={() => api(`/vendor/inventory/blocks/${b.id}`, { method: 'DELETE' }).then(refresh).catch((e) => toast.error(errorMessage(e)))}><Trash2 /></Button>}
              </div>
            ))}
          </Panel>
        </section>
      )}
      <BlockSheet item={block} onClose={() => setBlock(null)} onDone={refresh} />
      <CalendarSheet item={cal} onClose={() => setCal(null)} />
      <Locations open={locOpen} onOpenChange={setLocOpen} />
    </div>
  );
}

function BlockSheet({ item, onClose, onDone }: { item: Item | null; onClose: () => void; onDone: () => void }) {
  const [s, setS] = useState<string | null>(null);
  const [e, setE] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [reason, setReason] = useState('maintenance');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await api('/vendor/inventory/blocks', { body: { productId: item!.productId, quantity: qty, startDate: s, endDate: e ?? s, reason, note: note || undefined } });
      toast.success('Units blocked');
      onClose();
      onDone();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={!!item} onOpenChange={(o) => !o && onClose()} wide title={`Block units of ${item?.name ?? ''}`} description="Blocked units can’t be booked. Existing bookings aren’t affected — you can’t block units that are already reserved."
      footer={<Button loading={busy} disabled={!s} onClick={go}>Block {qty} unit{qty > 1 ? 's' : ''}</Button>}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Units">{(id) => <Input id={id} type="number" min={1} max={item?.total} value={qty} onChange={(x) => setQty(Number(x.target.value))} />}</Field>
        <Field label="Reason">{(id) => <Select id={id} value={reason} onChange={(x) => setReason(x.target.value)}>{Object.entries(REASONS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
        <Field label="Note" optional>{(id) => <Input id={id} value={note} onChange={(x) => setNote(x.target.value)} />}</Field>
      </div>
      <div className="mt-4 flex justify-center"><DateRangePicker start={s} end={e} onChange={(a, b) => { setS(a); setE(b); }} /></div>
    </Sheet>
  );
}

function CalendarSheet({ item, onClose }: { item: Item | null; onClose: () => void }) {
  const from = toIso(new Date());
  const to = toIso(addDays(new Date(), 41));
  const c = useQuery({ queryKey: ['v:invcal', item?.productId], queryFn: () => api<{ total: number; days: { date: string; reserved: number; blocked: number; available: number }[] }>(`/vendor/inventory/${item!.productId}/calendar?from=${from}&to=${to}`), enabled: !!item });
  return (
    <Sheet open={!!item} onOpenChange={(o) => !o && onClose()} wide title={item?.name ?? ''} description="Free units per day for the next six weeks.">
      {c.data ? (
        <div className="grid grid-cols-7 gap-1.5">
          {c.data.days.map((d) => (
            <div key={d.date} title={`${longDate(d.date)}: ${d.reserved} reserved, ${d.blocked} blocked`} className={cn('rounded-lg p-1.5 text-center', d.available === 0 ? 'bg-danger-soft' : d.available < c.data.total ? 'bg-amber-soft' : 'bg-success-soft')}>
              <p className="text-[11px] text-muted-foreground">{d.date.slice(8)}.{d.date.slice(5, 7)}</p>
              <p className="font-bold tabular">{d.available}</p>
            </div>
          ))}
        </div>
      ) : <Skeleton className="h-64" />}
    </Sheet>
  );
}

function Locations({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const v = useVendor();
  const l = useQuery({ queryKey: ['v:locations', v.id], queryFn: () => api<{ locations: { id: string; name: string; kind: string; address: string | null }[] }>('/vendor/locations').then((r) => r.locations), enabled: open });
  const [name, setName] = useState('');
  const [kind, setKind] = useState('warehouse');
  const [address, setAddress] = useState('');
  const add = async () => {
    await api('/vendor/locations', { body: { name, kind, address: address || null } }).catch((e) => toast.error(errorMessage(e)));
    setName('');
    setAddress('');
    l.refetch();
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Storage locations" description="Where your items are kept — a warehouse, your shop or a partner hotel.">
      <ul className="divide-y rounded-xl border text-sm">
        {l.data?.map((x) => (
          <li key={x.id} className="flex items-center justify-between px-3 py-2.5">
            <span><span className="font-semibold">{x.name}</span> <span className="text-muted-foreground">· {x.kind.replace('_', ' ')}</span></span>
            <button className="text-muted-foreground hover:text-danger" aria-label={`Delete ${x.name}`} onClick={() => api(`/vendor/locations/${x.id}`, { method: 'DELETE' }).then(() => l.refetch()).catch((e) => toast.error(errorMessage(e)))}><Trash2 className="size-4" /></button>
          </li>
        ))}
        {!l.data?.length && <li className="px-3 py-2.5 text-muted-foreground">No locations yet.</li>}
      </ul>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="Type">{(id) => <Select id={id} value={kind} onChange={(e) => setKind(e.target.value)}><option value="warehouse">Warehouse</option><option value="vendor_location">Shop or office</option><option value="hotel">Hotel</option><option value="other">Other</option></Select>}</Field>
        <Field label="Address" optional className="sm:col-span-2">{(id) => <Textarea id={id} value={address} onChange={(e) => setAddress(e.target.value)} className="min-h-14" />}</Field>
      </div>
      <Button className="mt-3" size="sm" disabled={name.trim().length < 2} onClick={add}><Plus /> Add location</Button>
    </Dialog>
  );
}
