import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, Flag, LifeBuoy, Mail, MapPin, Phone } from 'lucide-react';
import { canTransition, FULFILLMENT_LABELS, type FulfillmentStatus } from '@roomsir/validation';
import { api, errorMessage } from '@/lib/api';
import { dateTime, longDate, money } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import type { Fulfillment, Order } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Field, Select, Textarea } from '@/components/ui/input';
import { Empty, Notice, Panel, Skeleton } from '@/components/ui/misc';
import { Dialog } from '@/components/ui/overlay';
import { FulfillmentHeader, ItemList, Schedule } from '@/components/OrderParts';
import { useVendor } from './shared';

const ACTION_LABEL: Partial<Record<FulfillmentStatus, string>> = {
  confirmed: 'Accept order', preparing: 'Start preparing', out_for_delivery: 'Out for delivery', delivered: 'Mark delivered', active: 'Mark rental active',
  awaiting_collection: 'Ready for collection', returned: 'Mark returned', completed: 'Complete rental',
};
const NEXT_ORDER: FulfillmentStatus[] = ['confirmed', 'preparing', 'out_for_delivery', 'delivered', 'awaiting_collection', 'returned', 'completed'];

export default function OrderDetail() {
  const { orderId } = useParams();
  const v = useVendor();
  const qc = useQueryClient();
  const r = useQuery({ queryKey: ['v:order', v.id, orderId], queryFn: () => api<{ order: Order }>(`/vendor/orders/${orderId}`).then((x) => x.order) });
  useDocumentTitle(r.data ? `Order ${r.data.number}` : 'Order');
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['v:order', v.id, orderId] });
    qc.invalidateQueries({ queryKey: ['v:orders'] });
    qc.invalidateQueries({ queryKey: ['v:overview'] });
  };
  if (r.isLoading) return <Skeleton className="h-96 max-w-4xl" />;
  if (!r.data) return <Empty title="Order not found" action={<Link to="/vendor/orders" className="font-semibold text-primary">All orders</Link>} />;
  const o = r.data;
  return (
    <div className="max-w-4xl">
      <Link to="/vendor/orders" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Orders</Link>
      <h1 className="display mt-3 text-3xl font-semibold">Order {o.number}</h1>
      <p className="mt-1 text-sm text-muted-foreground">Paid {dateTime(o.paidAt)}</p>
      <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {o.fulfillments.map((f) => <FulfillmentPanel key={f.id} o={o} f={f} onChange={refresh} />)}
        </div>
        <div className="space-y-4">
          <Panel className="p-5">
            <h2 className="font-bold">Customer</h2>
            {o.customer ? (
              <>
                <p className="mt-2 font-semibold">{o.customer.name}</p>
                {o.customer.phone && <a href={`tel:${o.customer.phone}`} className="mt-1 flex items-center gap-2 text-sm font-semibold text-primary"><Phone className="size-4" /> {o.customer.phone}</a>}
              </>
            ) : <p className="mt-2 text-sm text-muted-foreground">Contact details appear once the order is confirmed.</p>}
          </Panel>
          <Panel className="p-5">
            <h2 className="flex items-center gap-2 font-bold"><MapPin className="size-4 text-primary" /> Deliver to</h2>
            <p className="mt-2 font-semibold">{o.delivery.accommodationName ?? o.delivery.hotelName ?? 'Accommodation'}</p>
            <p className="text-sm">{o.delivery.address}{o.delivery.roomNumber ? `, room ${o.delivery.roomNumber}` : ''}</p>
            <p className="text-sm text-muted-foreground">{o.delivery.areaName}</p>
            {o.delivery.instructions && <p className="mt-2 rounded-lg bg-surface-2 p-2.5 text-sm">“{o.delivery.instructions}”</p>}
            {o.notes && <p className="mt-2 text-sm"><span className="text-muted-foreground">Order note:</span> {o.notes}</p>}
            <a className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.delivery.address)}`}>Open in Maps</a>
          </Panel>
          <Panel className="p-5">
            <h2 className="font-bold">Timeline</h2>
            <ol className="mt-3 space-y-3 border-l pl-4 text-sm">
              {[...o.timeline].reverse().map((e) => (
                <li key={e.id} className="relative">
                  <span className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-primary" />
                  <p className="font-semibold">{e.to ? FULFILLMENT_LABELS[e.to as FulfillmentStatus] ?? e.to : e.note ?? e.kind}</p>
                  {e.to && e.note && <p className="text-muted-foreground">{e.note}</p>}
                  <p className="text-[12px] text-muted-foreground">{dateTime(e.at)} · {e.actor}</p>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function FulfillmentPanel({ o, f, onChange }: { o: Order; f: Fulfillment; onChange: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [cancel, setCancel] = useState(false);
  const [report, setReport] = useState(false);
  const [help, setHelp] = useState(false);
  const status = f.status as FulfillmentStatus;
  const next = NEXT_ORDER.filter((s) => canTransition(status, s, 'vendor'));
  const primary = next[0];
  const secondary = next.slice(1);
  const canCancel = canTransition(status, 'cancelled', 'vendor');
  const exts = o.extensions.filter((e) => e.fulfillmentId === f.id && e.status === 'requested');
  const move = async (to: FulfillmentStatus, note?: string) => {
    setBusy(to);
    try {
      await api(`/vendor/fulfillments/${f.id}/status`, { body: { to, note } });
      toast.success(to === 'confirmed' ? 'Order accepted' : `Marked as ${FULFILLMENT_LABELS[to].toLowerCase()}`);
      onChange();
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    } finally {
      setBusy(null);
    }
  };
  const decide = async (id: string, approve: boolean) => {
    try {
      await api(`/vendor/extensions/${id}/decision`, { body: { approve } });
      toast.success(approve ? 'Extension approved — the customer will be asked to pay.' : 'Extension declined.');
      onChange();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const fin = f.finance;
  return (
    <Panel className="p-5">
      <FulfillmentHeader f={f} />
      {status === 'awaiting_vendor_confirmation' && <Notice tone="warning" className="mt-4">Accept or reject this order. If it isn’t accepted before {longDate(f.startDate)}, it’s cancelled and the customer is refunded automatically.</Notice>}
      <Schedule f={f} />
      <ItemList f={f} currency={o.currency} />
      {exts.map((e) => (
        <div key={e.id} className="mt-4 rounded-xl border border-warning/30 bg-warning-soft p-3.5 text-sm">
          <p className="font-semibold">Extension request: until {longDate(e.newEndDate)} (+{money(e.additionalAmount, o.currency)})</p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" onClick={() => decide(e.id, true)}>Approve</Button>
            <Button size="sm" variant="secondary" onClick={() => decide(e.id, false)}>Decline</Button>
          </div>
        </div>
      ))}
      {fin.vendorEarnings != null && (
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1 rounded-xl bg-surface-2 p-3.5 text-sm tabular sm:grid-cols-4">
          <div><dt className="text-[12px] text-muted-foreground">Rental</dt><dd className="font-semibold">{money(fin.rentalNet, o.currency)}</dd></div>
          <div><dt className="text-[12px] text-muted-foreground">Delivery</dt><dd className="font-semibold">{money(fin.deliveryFee, o.currency)}</dd></div>
          <div><dt className="text-[12px] text-muted-foreground">Commission ({(fin.commissionBps ?? 0) / 100}%)</dt><dd className="font-semibold">−{money(fin.commission, o.currency)}</dd></div>
          <div><dt className="text-[12px] text-muted-foreground">Your earnings</dt><dd className="font-bold">{money(fin.vendorEarnings, o.currency)}</dd></div>
        </dl>
      )}
      <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
        {primary && <Button loading={busy === primary} onClick={() => move(primary)}>{ACTION_LABEL[primary]}</Button>}
        {secondary.map((s) => <Button key={s} variant="secondary" loading={busy === s} onClick={() => move(s)}>{ACTION_LABEL[s]}</Button>)}
        {canCancel && <Button variant="ghost" className="text-danger hover:bg-danger-soft" onClick={() => setCancel(true)}>{status === 'awaiting_vendor_confirmation' ? 'Reject' : 'Cancel'}</Button>}
        {['delivered', 'active', 'awaiting_collection', 'returned', 'completed'].includes(status) && <Button variant="ghost" onClick={() => setReport(true)}><Flag /> Report damage</Button>}
        <Button variant="ghost" onClick={() => setHelp(true)}><LifeBuoy /> Ask Roomsir</Button>
      </div>
      {f.vendorContact === null && o.customer?.phone == null && <p className="mt-2 text-[12px] text-muted-foreground"><Mail className="mr-1 inline size-3" />Customer contact details are shared after you accept.</p>}
      <ReasonDialog open={cancel} onOpenChange={setCancel} title={status === 'awaiting_vendor_confirmation' ? 'Reject this order?' : 'Cancel this order?'} desc="The customer gets a full refund and sees your reason." cta={status === 'awaiting_vendor_confirmation' ? 'Reject order' : 'Cancel order'} onSubmit={async (note) => (await move('cancelled', note)) && setCancel(false)} />
      <ReportDialog open={report} onOpenChange={setReport} fid={f.id} onDone={onChange} />
      <ReasonDialog open={help} onOpenChange={setHelp} title="Ask Roomsir for help" desc="Our team replies by email." cta="Send message" min={10} onSubmit={async (message) => { try { await api(`/vendor/fulfillments/${f.id}/assistance`, { body: { message } }); toast.success('Sent to Roomsir support'); setHelp(false); } catch (e) { toast.error(errorMessage(e)); } }} />
    </Panel>
  );
}

function ReasonDialog({ open, onOpenChange, title, desc, cta, onSubmit, min = 3 }: { open: boolean; onOpenChange: (v: boolean) => void; title: string; desc: string; cta: string; onSubmit: (t: string) => Promise<unknown>; min?: number }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title} description={desc} footer={<Button loading={busy} disabled={text.trim().length < min} onClick={async () => { setBusy(true); await onSubmit(text.trim()); setBusy(false); }}>{cta}</Button>}>
      <Textarea value={text} onChange={(e) => setText(e.target.value)} aria-label="Message" />
    </Dialog>
  );
}

function ReportDialog({ open, onOpenChange, fid, onDone }: { open: boolean; onOpenChange: (v: boolean) => void; fid: string; onDone: () => void }) {
  const [kind, setKind] = useState('damage');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await api(`/vendor/fulfillments/${fid}/report`, { body: { kind, description: text } });
      toast.success('Reported. The deposit is held until Roomsir reviews it.');
      onOpenChange(false);
      onDone();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Report damage or missing item" description="Add what happened and what it costs to repair or replace. Roomsir reviews every claim before any deposit deduction." footer={<Button loading={busy} disabled={text.trim().length < 10} onClick={go}>Send report</Button>}>
      <div className="space-y-4">
        <Field label="Type">{(id) => <Select id={id} value={kind} onChange={(e) => setKind(e.target.value)}><option value="damage">Damage</option><option value="missing_item">Missing item or accessory</option></Select>}</Field>
        <Field label="Details">{(id) => <Textarea id={id} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}
