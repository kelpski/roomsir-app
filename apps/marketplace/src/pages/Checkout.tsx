import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Lock, Pencil } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { longDate, money, plural, range } from "@/lib/format";
import { useCart } from '@/state/cart';
import { useMe } from '@/state/auth';
import { useTrip } from '@/state/trip';
import { useDocumentTitle } from '@/lib/hooks';
import { cn, routerPath } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Notice, PageTitle, Panel, Skeleton } from '@/components/ui/misc';
import { Checkbox, Switch } from '@/components/ui/overlay';
import { Summary } from './Cart';

type Step = 'contact' | 'delivery' | 'review';
const STEPS: { id: Step; label: string }[] = [
  { id: 'contact', label: 'Contact' },
  { id: 'delivery', label: 'Delivery' },
  { id: 'review', label: 'Review & pay' },
];

export default function Checkout() {
  useDocumentTitle('Checkout');
  const cart = useCart();
  const { user, integrations } = useMe();
  const { trip } = useTrip();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [sp] = useSearchParams();
  const [step, setStep] = useState<Step>('contact');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const c = cart.data;
  const first = c?.items[0];
  const sameHotel = first && trip.hotelId && first.hotelId === trip.hotelId;

  const [f, setF] = useState({
    fullName: '', email: '', phone: '',
    accommodationName: '', address: '', roomNumber: '', instructions: '',
    notes: '', invoice: false, billingName: '', company: '', vatId: '', billingAddress: '',
    terms: false, cancellation: false,
  });
  const set = (k: keyof typeof f) => (v: string | boolean) => {
    setF((s) => ({ ...s, [k]: v }));
    setErrors((e) => ({ ...e, [k]: '' }));
  };
  // Prefill from account and trip once they load.
  useEffect(() => {
    setF((s) => ({
      ...s,
      fullName: s.fullName || user?.fullName || '',
      email: s.email || user?.email || '',
      phone: s.phone || user?.phone || '',
      accommodationName: s.accommodationName || (first?.hotelName ?? (trip.areaId === first?.serviceAreaId ? trip.placeLabel : '') ?? ''),
      address: s.address || (sameHotel || (trip.areaId === first?.serviceAreaId && trip.placeLabel) ? trip.placeAddress ?? '' : ''),
    }));
  }, [user?.id, first?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // One idempotency key per cart, kept across reloads so a retry can't double-charge.
  const idem = useRef<string>('');
  useMemo(() => {
    if (!c?.id) return;
    const k = `rs.checkout.${c.id}`;
    idem.current = sessionStorage.getItem(k) ?? crypto.randomUUID();
    sessionStorage.setItem(k, idem.current);
  }, [c?.id]);

  if (cart.isLoading) return <div className="container pt-8"><Skeleton className="h-96" /></div>;
  if (!c || !c.items.length) {
    return (
      <div className="container pt-8">
        <Notice title="Your cart is empty">Add something to your cart before checking out. <Link to="/search" className="font-semibold text-primary">Browse rentals</Link></Notice>
      </div>
    );
  }

  const validate = (s: Step) => {
    const e: Record<string, string> = {};
    if (s === 'contact') {
      if (!f.fullName.trim()) e.fullName = 'Enter your full name';
      if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Enter a valid email address';
      if (!/^\+?[0-9 ()-]{7,20}$/.test(f.phone.trim())) e.phone = 'Enter a phone number including the country code, e.g. +371 2000 0000';
    }
    if (s === 'delivery') {
      if (f.address.trim().length < 3) e.address = 'Enter the street address of your accommodation';
    }
    if (s === 'review') {
      if (!f.terms) e.terms = 'Please accept the terms and rental agreement';
      if (!f.cancellation) e.cancellation = 'Please confirm the cancellation policy';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };
  const next = (s: Step, to: Step) => validate(s) && setStep(to);

  const submit = async () => {
    if (!validate('review') || !c.quote) return;
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await api<{ orderId: string; redirectUrl: string | null; status?: string; guestAccessToken: string | null }>('/checkout/session', {
        body: {
          customer: { fullName: f.fullName, email: f.email, phone: f.phone },
          delivery: {
            serviceAreaId: first!.serviceAreaId,
            hotelId: first!.hotelId,
            accommodationName: f.accommodationName || null,
            address: f.address,
            roomNumber: f.roomNumber || null,
            instructions: f.instructions || null,
            lat: trip.areaId === first!.serviceAreaId ? trip.lat : null,
            lng: trip.areaId === first!.serviceAreaId ? trip.lng : null,
          },
          billing: f.invoice ? { name: f.billingName || null, company: f.company || null, vatId: f.vatId || null, address: f.billingAddress || null } : null,
          notes: f.notes || null,
          promoCode: c.promoCode,
          consents: { terms: f.terms, cancellationPolicy: f.cancellation },
          idempotencyKey: idem.current,
          expectedTotal: c.quote.total,
        },
      });
      if (res.redirectUrl) {
        const u = new URL(res.redirectUrl, location.origin);
        if (u.origin === location.origin) navigate(routerPath(u));
        else location.assign(res.redirectUrl);
      } else if (res.status === 'paid') navigate(`/orders/${res.orderId}`);
      else setFormError('This checkout has already been used. Refresh the page to start again.');
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.code === 'price_changed' || e.code === 'cart_invalid' || e.status === 409) {
          await qc.invalidateQueries({ queryKey: ['cart'] });
          sessionStorage.removeItem(`rs.checkout.${c.id}`);
          idem.current = crypto.randomUUID();
        }
        const fe = e.fields;
        const mapped: Record<string, string> = {};
        for (const [k, v] of Object.entries(fe)) mapped[k.split('.').pop()!] = v;
        setErrors(mapped);
        setFormError(e.message);
      } else setFormError('Payment could not be started. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const idx = STEPS.findIndex((s) => s.id === step);
  return (
    <div className="container pt-8">
      <PageTitle title="Checkout" />
      {sp.get('cancelled') && <Notice tone="warning" className="mb-6" title="Payment was cancelled">Nothing was charged. Your items are still reserved in your cart for a short while — you can try again below.</Notice>}
      <ol className="mb-8 flex items-center gap-2 text-sm font-semibold" aria-label="Checkout steps">
        {STEPS.map((s, i) => (
          <li key={s.id} className="flex items-center gap-2">
            <span className={cn('grid size-7 place-items-center rounded-full text-xs tabular', i < idx ? 'bg-primary text-primary-foreground' : i === idx ? 'border-2 border-primary text-primary' : 'border text-muted-foreground')} aria-current={i === idx ? 'step' : undefined}>
              {i < idx ? <Check className="size-3.5" /> : i + 1}
            </span>
            <span className={cn('hidden sm:inline', i > idx && 'text-muted-foreground')}>{s.label}</span>
            {i < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-border sm:w-10" aria-hidden />}
          </li>
        ))}
      </ol>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          <StepPanel title="Contact" done={idx > 0} active={step === 'contact'} onEdit={() => setStep('contact')} summary={`${f.fullName} · ${f.email} · ${f.phone}`}>
            {!user && <Notice className="mb-5">Checking out as a guest. <Link to="/sign-in?next=/checkout" className="font-semibold text-primary">Sign in</Link> to track rentals in your account — your cart comes with you.</Notice>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" error={errors.fullName} className="sm:col-span-2">{(id, d) => <Input id={id} aria-describedby={d} aria-invalid={!!errors.fullName} autoComplete="name" value={f.fullName} onChange={(e) => set('fullName')(e.target.value)} />}</Field>
              <Field label="Email" error={errors.email} hint="Your confirmation and receipts go here.">{(id, d) => <Input id={id} aria-describedby={d} aria-invalid={!!errors.email} type="email" autoComplete="email" value={f.email} onChange={(e) => set('email')(e.target.value)} />}</Field>
              <Field label="Mobile phone" error={errors.phone} hint="The vendor calls this number on delivery day.">{(id, d) => <Input id={id} aria-describedby={d} aria-invalid={!!errors.phone} type="tel" autoComplete="tel" placeholder="+371 2000 0000" value={f.phone} onChange={(e) => set('phone')(e.target.value)} />}</Field>
            </div>
            <Button className="mt-6" onClick={() => next('contact', 'delivery')}>Continue to delivery</Button>
          </StepPanel>

          <StepPanel title="Delivery" done={idx > 1} active={step === 'delivery'} onEdit={() => setStep('delivery')} summary={[f.accommodationName, f.address, f.roomNumber && `Room ${f.roomNumber}`].filter(Boolean).join(' · ')}>
            <p className="mb-5 text-sm text-muted-foreground">Delivered in <strong className="text-foreground">{first!.serviceAreaName}</strong> on {longDate(c.items[0].startDate)}. We check the address is inside the vendor’s delivery area.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Accommodation name" optional className="sm:col-span-2">{(id) => <Input id={id} value={f.accommodationName} onChange={(e) => set('accommodationName')(e.target.value)} placeholder="Hotel or apartment name" />}</Field>
              <Field label="Street address" error={errors.address} className="sm:col-span-2">{(id, d) => <Input id={id} aria-describedby={d} aria-invalid={!!errors.address} autoComplete="street-address" value={f.address} onChange={(e) => set('address')(e.target.value)} />}</Field>
              <Field label="Room or apartment number" optional>{(id) => <Input id={id} value={f.roomNumber} onChange={(e) => set('roomNumber')(e.target.value)} />}</Field>
              <Field label="Instructions for the vendor" optional className="sm:col-span-2" hint="E.g. leave at the front desk, door code, best time to call.">{(id, d) => <Textarea id={id} aria-describedby={d} value={f.instructions} onChange={(e) => set('instructions')(e.target.value)} />}</Field>
            </div>
            <Button className="mt-6" onClick={() => next('delivery', 'review')}>Continue to review</Button>
          </StepPanel>

          <StepPanel title="Review & pay" active={step === 'review'}>
            <ul className="divide-y rounded-xl border">
              {c.items.map((i) => (
                <li key={i.id} className="flex items-center gap-3 p-3 text-sm">
                  <span className="size-12 shrink-0 overflow-hidden rounded-lg bg-surface-2">{i.image && <img src={i.image.url} alt="" className="size-full object-cover" />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{i.quantity > 1 && `${i.quantity} × `}{i.productName}</span>
                    <span className="text-[13px] text-muted-foreground">{range(i.startDate, i.endDate)} · {plural(i.days, 'day')} · {i.vendorName}</span>
                  </span>
                  <span className="font-semibold tabular">{money(i.line?.rentalNet, c.quote?.currency)}</span>
                </li>
              ))}
            </ul>
            <Field label="Note for your order" optional className="mt-5">{(id) => <Textarea id={id} value={f.notes} onChange={(e) => set('notes')(e.target.value)} className="min-h-16" />}</Field>
            <label className="mt-5 flex items-center justify-between gap-4">
              <span className="text-sm font-semibold">I need an invoice for a company</span>
              <Switch checked={f.invoice} onCheckedChange={set('invoice')} />
            </label>
            {f.invoice && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Company name">{(id) => <Input id={id} autoComplete="organization" value={f.company} onChange={(e) => set('company')(e.target.value)} />}</Field>
                <Field label="VAT number" optional>{(id) => <Input id={id} value={f.vatId} onChange={(e) => set('vatId')(e.target.value)} />}</Field>
                <Field label="Billing address" className="sm:col-span-2">{(id) => <Input id={id} value={f.billingAddress} onChange={(e) => set('billingAddress')(e.target.value)} />}</Field>
              </div>
            )}
            <div className="mt-6 space-y-3">
              <Consent checked={f.terms} onChange={set('terms')} error={errors.terms}>
                I accept the <Link to="/legal/terms" target="_blank" className="font-semibold text-primary underline-offset-2 hover:underline">terms of service</Link> and the <Link to="/legal/rental-agreement" target="_blank" className="font-semibold text-primary underline-offset-2 hover:underline">rental agreement</Link>, including returning items in the same condition.
              </Consent>
              <Consent checked={f.cancellation} onChange={set('cancellation')} error={errors.cancellation}>
                I understand the <Link to="/legal/cancellation" target="_blank" className="font-semibold text-primary underline-offset-2 hover:underline">cancellation policy</Link>: free until 48 hours before the start date.
              </Consent>
            </div>
            {formError && <Notice tone="danger" className="mt-5">{formError}</Notice>}
            {integrations?.payments === 'dev' && <Notice tone="warning" className="mt-5" title="Test mode">Stripe isn’t connected in this environment. You’ll see a test payment page and no card is charged.</Notice>}
            <Button size="lg" className="mt-6 w-full sm:w-auto" loading={submitting} disabled={!c.canCheckout} onClick={submit}>
              <Lock /> Pay {money(c.quote?.total, c.quote?.currency)}
            </Button>
            <p className="mt-3 text-[13px] text-muted-foreground">You’ll be taken to a secure payment page. Items are held for you for 30 minutes.</p>
          </StepPanel>
        </div>
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Summary cart={c} compact />
        </aside>
      </div>
    </div>
  );
}

function StepPanel({ title, active, done, onEdit, summary, children }: { title: string; active: boolean; done?: boolean; onEdit?: () => void; summary?: string; children: React.ReactNode }) {
  return (
    <Panel className={cn('p-5 md:p-6', !active && 'bg-surface-2')}>
      <div className="flex items-center justify-between gap-3">
        <h2 className={cn('font-bold', !active && !done && 'text-muted-foreground')}>{title}</h2>
        {done && !active && onEdit && <button onClick={onEdit} className="flex items-center gap-1 text-sm font-semibold text-primary"><Pencil className="size-3.5" /> Edit</button>}
      </div>
      {done && !active && summary && <p className="mt-1 truncate text-sm text-muted-foreground">{summary}</p>}
      {active && <div className="mt-5">{children}</div>}
    </Panel>
  );
}

function Consent({ checked, onChange, error, children }: { checked: boolean; onChange: (v: boolean) => void; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed">
        <Checkbox checked={checked} onCheckedChange={(v) => onChange(v === true)} className="mt-0.5" aria-invalid={!!error} />
        <span>{children}</span>
      </label>
      {error && <p className="ml-8 mt-1 text-[13px] text-danger">{error}</p>}
    </div>
  );
}
