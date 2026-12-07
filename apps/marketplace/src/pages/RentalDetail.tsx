import { useState } from 'react';
import { Link, useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, CalendarPlus, Flag, LifeBuoy, Receipt, Star, XCircle } from 'lucide-react';
import { addDays, parseISO } from 'date-fns';
import { FULFILLMENT_LABELS, type FulfillmentStatus } from '@roomsir/validation';
import { api, ApiError, errorMessage } from '@/lib/api';
import { dateTime, longDate, money, range, toIso } from '@/lib/format';
import { useMe } from '@/state/auth';
import { useDocumentTitle } from '@/lib/hooks';
import type { Fulfillment, Order, OrderItem } from '@/lib/types';
import { cn, routerPath } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Field, Select, Textarea, Input } from '@/components/ui/input';
import { Empty, Notice, Panel, Skeleton, Badge } from '@/components/ui/misc';
import { Dialog, Sheet } from '@/components/ui/overlay';
import { DateRangePicker } from '@/components/DateRange';
import { DeliveryCard, FulfillmentHeader, ItemList, Schedule, TotalsCard, VendorContact } from '@/components/OrderParts';
import { SignInPrompt } from './auth/SignIn';

export default function RentalDetail() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const { user, loading } = useMe();
  const qc = useQueryClient();
  const r = useQuery({ queryKey: ['rental', id], queryFn: () => api<{ rental: Order }>(`/rentals/${id}`).then((x) => x.rental), enabled: !!user });
  useDocumentTitle(r.data ? `Rental ${r.data.number}` : 'Rental');
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['rental', id] });
    qc.invalidateQueries({ queryKey: ['rentals'] });
  };
  if (loading) return null;
  if (!user) return <SignInPrompt title="Your rental" next={`/rentals/${id}`}>Sign in with the email you booked with to manage this rental.</SignInPrompt>;
  if (r.isLoading) return <div className="container max-w-4xl pt-8"><Skeleton className="h-96" /></div>;
  if (!r.data) return <Empty title="Rental not found" action={<Link to="/rentals" className="font-semibold text-primary">Back to My rentals</Link>} />;
  const o = r.data;
  return (
    <div className="container max-w-4xl pt-6">
      <Link to="/rentals" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> My rentals</Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="display text-3xl font-semibold">{range(o.startDate, o.endDate)}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Order {o.number} · booked {dateTime(o.createdAt)}</p>
        </div>
        <Link to={`/support?order=${o.id}`}><Button variant="secondary" size="sm"><LifeBuoy /> Get help</Button></Link>
      </div>
      {sp.get('extension') === 'paid' && <Notice tone="success" className="mt-5">Extension paid. Your new end date is shown below.</Notice>}

      <div className="mt-6 space-y-4">
        {o.fulfillments.map((f) => <FulfillmentCard key={f.id} o={o} f={f} onChange={refresh} />)}
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <DeliveryCard o={o} />
        <TotalsCard o={o} />
      </div>
      {(o.refunds.length > 0 || o.payments.length > 0) && (
        <Panel className="mt-4 p-5">
          <h2 className="flex items-center gap-2 font-bold"><Receipt className="size-4 text-primary" /> Payments & refunds</h2>
          <ul className="mt-3 divide-y text-sm">
            {o.payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                <span>{p.kind === 'extension' ? 'Extension payment' : 'Payment'} · {dateTime(p.createdAt)}{p.provider === 'dev' && <Badge className="ml-2" tone="warning">Test</Badge>}</span>
                <span className="flex items-center gap-3 font-semibold tabular">{money(p.amount, o.currency)}{p.receiptUrl && <a href={p.receiptUrl} target="_blank" rel="noreferrer" className="text-primary">Receipt</a>}</span>
              </li>
            ))}
            {o.refunds.map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-3 py-2.5">
                <span>Refund{x.depositPortion === x.amount ? ' (deposit)' : ''} · {dateTime(x.createdAt)} <Badge tone={x.status === 'succeeded' ? 'success' : 'neutral'}>{x.status}</Badge></span>
                <span className="font-semibold text-success tabular">{money(x.amount, o.currency)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Panel className="mt-4 p-5">
        <h2 className="font-bold">Timeline</h2>
        <ol className="mt-4 space-y-4 border-l pl-5">
          {[...o.timeline].reverse().map((e) => (
            <li key={e.id} className="relative">
              <span className="absolute -left-[25px] top-1.5 size-2.5 rounded-full bg-primary ring-4 ring-surface" />
              <p className="text-sm font-semibold">{eventLabel(e)}</p>
              {e.note && <p className="text-sm text-muted-foreground">{e.note}</p>}
              <p className="text-[12px] text-muted-foreground">{dateTime(e.at)}{e.vendorName ? ` · ${e.vendorName}` : ''}</p>
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}

function eventLabel(e: Order['timeline'][number]) {
  if (e.to) return FULFILLMENT_LABELS[e.to as FulfillmentStatus] ?? e.to;
  const map: Record<string, string> = { order_created: 'Order placed', payment_succeeded: 'Payment received', payment_failed: 'Payment failed', refund: 'Refund issued', extension: 'Rental extended', dispute: 'Problem reported', extension_approved: 'Extension confirmed', extension_rejected: 'Extension declined', dispute_opened: 'Problem reported', issue_reported: 'Issue reported', note: 'Note' };
  return map[e.kind] ?? e.kind.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
}

function FulfillmentCard({ o, f, onChange }: { o: Order; f: Fulfillment; onChange: () => void }) {
  const [cancelOpen, setCancelOpen] = useState(false);
  const [extendOpen, setExtendOpen] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [review, setReview] = useState<OrderItem | null>(null);
  const exts = o.extensions.filter((e) => e.fulfillmentId === f.id);
  const openExt = exts.find((e) => e.status === 'requested' || e.status === 'awaiting_payment');
  const dispute = o.disputes.find((d) => d.fulfillmentId === f.id && d.status !== 'resolved' && d.status !== 'closed');
  const navigate = useNavigate();
  const pay = async (eid: string) => {
    try {
      const r = await api<{ redirectUrl: string | null; completed: boolean }>(`/rentals/${o.id}/extensions/${eid}/pay`, { method: 'POST' });
      if (r.redirectUrl) {
        const u = new URL(r.redirectUrl, location.origin);
        u.origin === location.origin ? navigate(routerPath(u)) : location.assign(r.redirectUrl);
      } else onChange();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const cancelExt = async (eid: string) => {
    await api(`/rentals/${o.id}/extensions/${eid}/cancel`, { method: 'POST' }).catch((e) => toast.error(errorMessage(e)));
    onChange();
  };
  const reportable = ['delivered', 'active', 'awaiting_collection', 'returned', 'completed', 'out_for_delivery', 'confirmed', 'preparing'].includes(f.status);
  return (
    <Panel className="p-5">
      <FulfillmentHeader f={f} />
      {f.status === 'cancelled' && f.cancelReason && <p className="mt-2 text-sm text-muted-foreground">Reason: {f.cancelReason}</p>}
      <Schedule f={f} />
      <VendorContact f={f} />
      <ItemList f={f} currency={o.currency} />
      {f.items.some((i) => i.returnInstructions) && ['delivered', 'active', 'awaiting_collection'].includes(f.status) && (
        <Notice className="mt-4" title="Returning the items">{f.items.find((i) => i.returnInstructions)?.returnInstructions} {f.collectionArrangements}</Notice>
      )}
      {f.finance.deposit > 0 && (
        <p className="mt-3 text-[13px] text-muted-foreground">Deposit {money(f.finance.deposit, o.currency)}{f.finance.depositRefunded > 0 ? ` — ${money(f.finance.depositRefunded, o.currency)} refunded` : ' — refunded after collection and inspection'}.</p>
      )}
      {openExt && (
        <div className="mt-4 rounded-xl border border-primary/30 bg-accent/15 p-3.5 text-sm">
          <p className="font-semibold">Extension to {longDate(openExt.newEndDate)} · {money(openExt.additionalAmount, o.currency)}</p>
          <p className="text-muted-foreground">{openExt.status === 'requested' ? 'Waiting for the vendor to confirm.' : 'Confirmed by the vendor — pay to lock in the new date.'}</p>
          {openExt.vendorNote && <p className="mt-1">“{openExt.vendorNote}”</p>}
          <div className="mt-2 flex gap-2">
            {openExt.status === 'awaiting_payment' && <Button size="sm" onClick={() => pay(openExt.id)}>Pay {money(openExt.additionalAmount, o.currency)}</Button>}
            <Button size="sm" variant="ghost" onClick={() => cancelExt(openExt.id)}>Withdraw request</Button>
          </div>
        </div>
      )}
      {exts.filter((e) => e.status === 'rejected').slice(0, 1).map((e) => <Notice key={e.id} tone="warning" className="mt-4">The vendor couldn’t extend to {longDate(e.newEndDate)}.{e.vendorNote ? ` “${e.vendorNote}”` : ''}</Notice>)}
      {dispute && <Notice tone="warning" className="mt-4" title="Problem reported">Our team is looking into it and will reply by email. {dispute.description}</Notice>}
      <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
        {f.canExtend && !openExt && <Button size="sm" variant="secondary" onClick={() => setExtendOpen(true)}><CalendarPlus /> Extend rental</Button>}
        {f.items.filter((i) => i.canReview).map((i) => <Button key={i.id} size="sm" variant="secondary" onClick={() => setReview(i)}><Star /> Review {f.items.length > 1 ? i.name : 'this rental'}</Button>)}
        {reportable && !dispute && <Button size="sm" variant="ghost" onClick={() => setDisputeOpen(true)}><Flag /> Report a problem</Button>}
        {f.canCancel && <Button size="sm" variant="ghost" className="text-danger hover:bg-danger-soft" onClick={() => setCancelOpen(true)}><XCircle /> Cancel</Button>}
        {!f.canCancel && ['confirmed', 'awaiting_vendor_confirmation'].includes(f.status) && <p className="self-center text-[13px] text-muted-foreground">Free cancellation has ended. <Link className="font-semibold text-primary" to={`/support?order=${o.id}`}>Ask support</Link> if your plans changed.</p>}
      </div>
      <CancelDialog open={cancelOpen} onOpenChange={setCancelOpen} o={o} f={f} onDone={onChange} />
      <ExtendSheet open={extendOpen} onOpenChange={setExtendOpen} o={o} f={f} onDone={onChange} pay={pay} />
      <DisputeDialog open={disputeOpen} onOpenChange={setDisputeOpen} o={o} f={f} onDone={onChange} />
      <ReviewDialog item={review} onClose={() => setReview(null)} onDone={onChange} />
    </Panel>
  );
}

function CancelDialog({ open, onOpenChange, o, f, onDone }: { open: boolean; onOpenChange: (v: boolean) => void; o: Order; f: Fulfillment; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const total = f.items.reduce((s, i) => s + i.rentalNet + i.deposit, 0);
  const go = async () => {
    setBusy(true);
    try {
      await api(`/rentals/${o.id}/fulfillments/${f.id}/cancel`, { body: { reason: reason || undefined } });
      toast.success('Rental cancelled. Your refund is on its way.');
      onOpenChange(false);
      onDone();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={`Cancel the rental from ${f.vendorName}?`} description={`You’ll get a full refund of about ${money(total, o.currency)} plus any delivery fee for this vendor. Refunds reach your card in 5–10 business days.`}
      footer={<><Button variant="ghost" onClick={() => onOpenChange(false)}>Keep rental</Button><Button variant="danger" loading={busy} onClick={go}>Cancel rental</Button></>}>
      <Field label="Reason" optional>{(id) => <Textarea id={id} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Helps the vendor plan — e.g. trip cancelled" />}</Field>
    </Dialog>
  );
}

function ExtendSheet({ open, onOpenChange, o, f, onDone, pay }: { open: boolean; onOpenChange: (v: boolean) => void; o: Order; f: Fulfillment; onDone: () => void; pay: (id: string) => void }) {
  const [end, setEnd] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const min = toIso(addDays(parseISO(f.endDate), 1));
  const go = async () => {
    if (!end) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ extension: { id: string; status: string; additionalAmount: number } }>(`/rentals/${o.id}/fulfillments/${f.id}/extensions`, { body: { newEndDate: end } });
      onOpenChange(false);
      onDone();
      if (r.extension.status === 'awaiting_payment') pay(r.extension.id);
      else toast.success('Request sent. We’ll let you know when the vendor confirms.');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange} wide title="Extend your rental" description={`Currently ends ${longDate(f.endDate)}. Pick a new last day — collection moves to that day.`}
      footer={<Button disabled={!end} loading={busy} onClick={go}>{end ? `Extend to ${longDate(end)}` : 'Choose a new end date'}</Button>}>
      <div className="flex justify-center">
        <DateRangePicker start={f.startDate} end={end ?? f.endDate} minDate={min} onChange={(_s, e) => setEnd(e && e >= min ? e : null)} />
      </div>
      <p className="mt-2 text-center text-[13px] text-muted-foreground">Tap your new end date. The price is calculated on the full new period, so longer-rental rates apply.</p>
      {err && <Notice tone="danger" className="mt-3">{err}</Notice>}
    </Sheet>
  );
}

function DisputeDialog({ open, onOpenChange, o, f, onDone }: { open: boolean; onOpenChange: (v: boolean) => void; o: Order; f: Fulfillment; onDone: () => void }) {
  const [kind, setKind] = useState('quality');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await api(`/rentals/${o.id}/disputes`, { body: { fulfillmentId: f.id, kind, description: text } });
      toast.success('Thanks — our team will contact you by email.');
      onOpenChange(false);
      onDone();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Report a problem" description="Roomsir support reviews every report. Deposits are held until it’s resolved."
      footer={<><Button variant="ghost" onClick={() => onOpenChange(false)}>Close</Button><Button loading={busy} disabled={text.trim().length < 10} onClick={go}>Send report</Button></>}>
      <div className="space-y-4">
        <Field label="What happened?">{(id) => (
          <Select id={id} value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="not_delivered">Item wasn’t delivered</option>
            <option value="missing_item">Something is missing</option>
            <option value="quality">Item doesn’t work or isn’t as described</option>
            <option value="damage">Damage</option>
            <option value="billing">Payment or refund</option>
            <option value="other">Something else</option>
          </Select>
        )}</Field>
        <Field label="Details" hint="At least 10 characters. Include times and what you’ve tried.">{(id, d) => <Textarea id={id} aria-describedby={d} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}

function ReviewDialog({ item, onClose, onDone }: { item: OrderItem | null; onClose: () => void; onDone: () => void }) {
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!item) return;
    setBusy(true);
    try {
      const r = await api<{ review: { status: string } }>('/rentals/reviews', { body: { orderItemId: item.id, rating, title: title || null, body } });
      toast.success(r.review?.status === 'pending' ? 'Thanks! Your review will appear after a quick check.' : 'Thanks for your review!');
      onClose();
      onDone();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()} title={`Review ${item?.name ?? ''}`} description="Reviews are shown with your first name and marked as a verified rental."
      footer={<Button loading={busy} disabled={!rating || body.trim().length < 10} onClick={go}>Publish review</Button>}>
      <div className="space-y-4">
        <div role="radiogroup" aria-label="Rating" className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => setRating(n)} className="p-1">
              <Star className={cn('size-8 transition-colors', n <= rating ? 'fill-amber text-amber' : 'text-input')} />
            </button>
          ))}
        </div>
        <Field label="Headline" optional>{(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />}</Field>
        <Field label="Your review" hint="What worked, and what should the next renter know?">{(id, d) => <Textarea id={id} aria-describedby={d} value={body} onChange={(e) => setBody(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}
