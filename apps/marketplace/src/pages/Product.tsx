import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { addDays, format } from 'date-fns';
import { toast } from 'sonner';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Info, MapPin, Minus, Plus, ShieldCheck, Store, Truck, Undo2 } from 'lucide-react';
import { CONDITION_LABELS, rentalDays, type ProductCondition } from '@roomsir/validation';
import { api, ApiError } from '@/lib/api';
import { money, plural, range, longDate, toIso } from '@/lib/format';
import { useTrip } from '@/state/trip';
import { useCartMutation } from '@/state/cart';
import { useDocumentTitle } from '@/lib/hooks';
import { track } from '@/lib/analytics';
import type { Card, Img, LineQuote } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge, Empty, Notice, Skeleton } from '@/components/ui/misc';
import { Sheet } from '@/components/ui/overlay';
import { DateRangePicker } from '@/components/DateRange';
import { CardGrid, FavoriteButton, ProductCard, Rating } from '@/components/ProductCard';
import { useAreas } from '@/components/Trip';

type Detail = Card & {
  description: string; specifications: { label: string; value: string }[]; firstDayPrice: number | null; weeklyPrice: number | null; monthlyPrice: number | null;
  quantityDiscounts: { minQuantity: number; percentBps: number }[]; totalQuantity: number; maxRentalDays: number; leadDays: number;
  rentalConditions: string | null; countryRentalConditions: string | null; returnInstructions: string | null; requiresVendorConfirmation: boolean;
  images: Img[]; categories: { id: string; slug: string; name: string }[]; serviceAreas: { id: string; name: string; slug: string; timezone: string }[];
  hotels: { id: string; name: string }[];
  vendor: { id: string; name: string; slug: string; logoUrl: string | null; description: string | null; deliveryConditions: string | null; collectionArrangements: string | null; since: string; ratingAvg: number | null; ratingCount: number; cancellationPolicy?: string | null };
};
type Quote = { ok: true; available: number; days: number; line: LineQuote; total: number } | { ok: false; code: string; message: string; available: number | null };

export default function Product() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { trip, setTrip } = useTrip();
  const areas = useAreas();
  const pq = useQuery({ queryKey: ['product', slug], queryFn: () => api<{ product: Detail }>(`/products/${slug}`).then((r) => r.product) });
  const p = pq.data;
  useDocumentTitle(p?.name);
  useEffect(() => {
    if (p) track('product_view', { productId: p.id });
  }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const [qty, setQty] = useState(1);
  const [datesOpen, setDatesOpen] = useState(false);
  const [draft, setDraft] = useState<{ s: string | null; e: string | null }>({ s: trip.start, e: trip.end });
  const [img, setImg] = useState(0);

  // Which delivery area applies: the trip's area if this product delivers there.
  const areaOk = !!p && !!trip.areaId && p.serviceAreas.some((a) => a.id === trip.areaId);
  const serviceAreaId = areaOk ? trip.areaId : null;

  const today = toIso(new Date());
  const horizon = toIso(addDays(new Date(), 119));
  const avail = useQuery({
    queryKey: ['availability', p?.id],
    queryFn: () => api<{ days: { date: string; available: number }[] }>(`/products/${p!.id}/availability?from=${today}&to=${horizon}`).then((r) => r.days),
    enabled: !!p,
    staleTime: 30_000,
  });
  const blocked = useMemo(() => avail.data?.filter((d) => d.available < qty).map((d) => d.date) ?? [], [avail.data, qty]);
  const minDate = p ? toIso(addDays(new Date(), p.leadDays)) : today;

  const hasDates = !!trip.start && !!trip.end;
  const quote = useQuery({
    queryKey: ['quote', p?.id, qty, trip.start, trip.end, serviceAreaId],
    queryFn: () => api<Quote>(`/products/${p!.id}/quote`, { body: { quantity: qty, startDate: trip.start, endDate: trip.end, serviceAreaId } }),
    enabled: !!p && hasDates && !!serviceAreaId,
    placeholderData: (prev) => prev,
  });
  const q = quote.data;

  const add = useCartMutation(() =>
    api('/cart/items', { body: { productId: p!.id, quantity: qty, startDate: trip.start, endDate: trip.end, serviceAreaId, hotelId: trip.hotelId } }),
  );
  const onAdd = async () => {
    try {
      await add.mutateAsync(undefined);
      track('cart_added', { productId: p!.id, quantity: qty });
      toast.success(`${p!.name} added to your cart`, { action: { label: 'View cart', onClick: () => navigate('/cart') } });
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Could not add this item. Try again.');
    }
  };

  if (pq.isLoading) return <ProductSkeleton />;
  if (pq.isError || !p)
    return <Empty title="This item isn’t available" action={<Link to="/search" className="font-semibold text-primary">Browse other rentals</Link>}>{pq.error instanceof ApiError && pq.error.status === 404 ? 'It may have been removed by the vendor.' : 'The page didn’t load. Try again in a moment.'}</Empty>;

  const images = p.images.length ? p.images : p.image ? [p.image] : [];
  const days = hasDates ? rentalDays(trip.start!, trip.end!) : null;

  // What the action button should do next.
  let action: { label: string; onClick: () => void; disabled?: boolean } = { label: 'Add to cart', onClick: onAdd };
  if (!trip.areaId) action = { label: 'Choose delivery city', onClick: () => document.getElementById('areas')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) };
  else if (!areaOk) action = { label: `Not delivered in ${trip.areaName}`, onClick: () => {}, disabled: true };
  else if (!hasDates) action = { label: 'Choose dates', onClick: () => setDatesOpen(true) };
  else if (q && !q.ok) action = { label: 'Change dates', onClick: () => setDatesOpen(true) };

  const priceBlock = (
    <div>
      {q?.ok ? (
        <p className="tabular">
          <span className="text-2xl font-bold">{money(q.line.rentalNet, p.currency)}</span>
          <span className="text-muted-foreground"> for {plural(q.days, 'day')}{qty > 1 ? ` × ${qty}` : ''}</span>
        </p>
      ) : (
        <p className="tabular">
          <span className="text-muted-foreground">From </span>
          <span className="text-2xl font-bold">{money(p.startingPrice, p.currency)}</span>
          <span className="text-muted-foreground"> / day</span>
        </p>
      )}
    </div>
  );

  return (
    <div className="container pt-4 md:pt-8">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-sm text-muted-foreground">
        <Link to="/search" className="hover:text-foreground">Browse</Link>
        {p.categories[0] && (
          <>
            <ChevronRight className="size-3.5" />
            <Link to={`/c/${p.categories[0].slug}`} className="hover:text-foreground">{p.categories[0].name}</Link>
          </>
        )}
      </nav>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(340px,1fr)] lg:gap-12">
        <div className="min-w-0">
          <div className="relative overflow-hidden rounded-3xl border bg-surface-2">
            <div className="aspect-[4/3]">
              {images[img] && <img src={images[img].url} srcSet={images[img].srcset ?? undefined} sizes="(min-width:1024px) 55vw, 100vw" alt={images[img].alt ?? p.name} className="size-full object-cover" />}
            </div>
            <FavoriteButton id={p.id} name={p.name} className="absolute right-3 top-3 size-10" />
            {images.length > 1 && (
              <>
                <button onClick={() => setImg((i) => (i - 1 + images.length) % images.length)} className="absolute left-3 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-surface/90 shadow" aria-label="Previous image"><ChevronLeft className="size-5" /></button>
                <button onClick={() => setImg((i) => (i + 1) % images.length)} className="absolute right-3 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-surface/90 shadow" aria-label="Next image"><ChevronRight className="size-5" /></button>
                <span className="absolute bottom-3 right-3 rounded-full bg-surface/90 px-2.5 py-1 text-xs font-semibold tabular">{img + 1} / {images.length}</span>
              </>
            )}
          </div>
          {images.length > 1 && (
            <div className="scrollbar-none mt-3 flex gap-2 overflow-x-auto">
              {images.map((im, i) => (
                <button key={im.url} onClick={() => setImg(i)} aria-label={`Show image ${i + 1}`} aria-current={i === img} className={cn('size-16 shrink-0 overflow-hidden rounded-xl border-2', i === img ? 'border-primary' : 'border-transparent opacity-70')}>
                  <img src={im.url} alt="" className="size-full object-cover" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:row-span-2">
          <div className="lg:sticky lg:top-24">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="outline">{CONDITION_LABELS[p.condition as ProductCondition] ?? p.condition}</Badge>
              {p.minRentalDays > 1 && <Badge tone="outline">Min. {plural(p.minRentalDays, 'day')}</Badge>}
              {p.requiresVendorConfirmation && <Badge tone="warning">Vendor confirms booking</Badge>}
            </div>
            <h1 className="display mt-3 text-[30px] font-semibold leading-tight md:text-[38px]">{p.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <Link to={`/v/${p.vendor.slug}`} className="font-semibold text-primary hover:underline">{p.vendor.name}</Link>
              <Rating avg={p.ratingAvg} count={p.ratingCount} />
            </div>

            <div className="mt-6 rounded-3xl border bg-surface p-5">
              {priceBlock}
              <PricePlans p={p} />
              <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
                <button onClick={() => { setDraft({ s: trip.start, e: trip.end }); setDatesOpen(true); }} className="flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left hover:border-primary/40">
                  <CalendarDays className="size-4 text-primary" />
                  <span>
                    <span className="block text-[12px] text-muted-foreground">{days ? plural(days, 'rental day') : 'Dates'}</span>
                    <span className="block text-sm font-semibold tabular">{hasDates ? range(trip.start, trip.end) : 'Choose dates'}</span>
                  </span>
                </button>
                <div className="flex items-center rounded-xl border" role="group" aria-label="Quantity">
                  <button className="grid size-11 place-items-center disabled:opacity-30" onClick={() => setQty((n) => Math.max(1, n - 1))} disabled={qty <= 1} aria-label="Fewer"><Minus className="size-4" /></button>
                  <span className="w-6 text-center font-semibold tabular" aria-live="polite">{qty}</span>
                  <button className="grid size-11 place-items-center disabled:opacity-30" onClick={() => setQty((n) => n + 1)} disabled={qty >= (q?.ok ? q.available : p.totalQuantity)} aria-label="More"><Plus className="size-4" /></button>
                </div>
              </div>

              <div id="areas" className="mt-3 rounded-xl bg-surface-2 p-3 text-sm">
                <p className="flex items-center gap-2 font-semibold"><MapPin className="size-4 text-primary" /> Delivers in {p.serviceAreas.map((a) => a.name).join(', ')}</p>
                {!areaOk && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {trip.areaId && <p className="w-full text-warning">This vendor doesn’t deliver to {trip.areaName}.</p>}
                    {p.serviceAreas.map((a) => (
                      <Button key={a.id} size="sm" variant="secondary" onClick={() => { const full = areas.data?.find((x) => x.id === a.id); setTrip({ areaId: a.id, areaName: a.name, timezone: full?.timezone ?? a.timezone, hotelId: null, hotelName: null, placeLabel: null, placeAddress: null, lat: null, lng: null }); }}>
                        I’m staying in {a.name}
                      </Button>
                    ))}
                  </div>
                )}
              </div>

              {q && !q.ok && hasDates && <Notice tone="warning" className="mt-3">{q.message}</Notice>}
              {q?.ok && (
                <dl className="mt-4 space-y-1.5 border-t pt-4 text-sm tabular">
                  <Row k={`Rental, ${plural(q.days, 'day')}${qty > 1 ? ` × ${qty}` : ''}`} v={money(q.line.rentalGross, p.currency)} />
                  {q.line.quantityDiscount > 0 && <Row k="Quantity discount" v={`−${money(q.line.quantityDiscount, p.currency)}`} className="text-success" />}
                  <Row k="Delivery & collection" v={q.line.deliveryFee ? money(q.line.deliveryFee, p.currency) : 'Free'} hint="Charged once per vendor" />
                  {q.line.deposit > 0 && <Row k="Refundable deposit" v={money(q.line.deposit, p.currency)} hint="Returned after collection" />}
                  <Row k="Total due now" v={money(q.total, p.currency)} className="border-t pt-2 text-base font-bold" />
                  {q.available <= 2 && <p className="pt-1 text-[13px] font-semibold text-amber">Only {q.available} left for these dates</p>}
                </dl>
              )}
              <Button size="lg" className="mt-4 hidden w-full md:flex" onClick={action.onClick} disabled={action.disabled} loading={add.isPending || (quote.isFetching && !q)}>{action.label}</Button>
              <p className="mt-3 hidden text-center text-[13px] text-muted-foreground md:block">Free cancellation until 48 hours before delivery.</p>
            </div>

            <ul className="mt-5 space-y-3 text-sm">
              <li className="flex gap-3"><Truck className="mt-0.5 size-4 shrink-0 text-primary" /><span>{p.vendor.deliveryConditions ?? 'Delivered to your accommodation on the first rental day.'}</span></li>
              <li className="flex gap-3"><Undo2 className="mt-0.5 size-4 shrink-0 text-primary" /><span>{p.vendor.collectionArrangements ?? 'Collected on the last rental day.'}</span></li>
              {p.deposit > 0 && <li className="flex gap-3"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" /><span>{money(p.deposit, p.currency)} refundable deposit per item, released once the item is returned in the same condition.</span></li>}
            </ul>
          </div>
        </div>

        <div className="min-w-0 space-y-10">
          <section>
            <h2 className="text-lg font-bold">About this item</h2>
            <p className="mt-2 whitespace-pre-line leading-relaxed text-foreground/85">{p.description}</p>
          </section>
          {p.specifications.length > 0 && (
            <section>
              <h2 className="text-lg font-bold">Specifications</h2>
              <dl className="mt-3 divide-y rounded-2xl border bg-surface">
                {p.specifications.map((s) => (
                  <div key={s.label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-4 px-4 py-3 text-sm">
                    <dt className="text-muted-foreground">{s.label}</dt>
                    <dd className="font-medium">{s.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          <section className="space-y-2">
            <h2 className="text-lg font-bold">Rental terms</h2>
            {[
              ['Conditions of use', p.rentalConditions],
              ['Return instructions', p.returnInstructions],
              ['Local rules', p.countryRentalConditions],
              ['Cancellation', 'Cancel for free until 48 hours before the start date from My rentals. Later cancellations are reviewed by the vendor. Deposits are always refunded if the item was not delivered.'],
            ]
              .filter(([, v]) => v)
              .map(([t, v]) => (
                <details key={t} className="group rounded-2xl border bg-surface px-4 open:pb-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between py-3.5 font-semibold">
                    {t}
                    <ChevronRight className="size-4 transition-transform group-open:rotate-90" />
                  </summary>
                  <p className="text-sm leading-relaxed text-foreground/85">{v}</p>
                </details>
              ))}
          </section>
          <section className="flex items-start gap-4 rounded-2xl border bg-surface p-5">
            <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted">
              {p.vendor.logoUrl ? <img src={p.vendor.logoUrl} alt="" className="size-full object-cover" /> : <Store className="size-5 text-primary" />}
            </span>
            <div className="min-w-0">
              <p className="text-[13px] text-muted-foreground">Rented and delivered by</p>
              <Link to={`/v/${p.vendor.slug}`} className="font-bold hover:underline">{p.vendor.name}</Link>
              <Rating avg={p.vendor.ratingAvg} count={p.vendor.ratingCount} className="ml-2" />
              {p.vendor.description && <p className="mt-1.5 text-sm text-muted-foreground">{p.vendor.description}</p>}
              <p className="mt-1.5 text-[13px] text-muted-foreground">On Roomsir since {format(new Date(p.vendor.since), 'MMMM yyyy')}</p>
            </div>
          </section>
          <Reviews productId={p.id} />
        </div>
      </div>

      <Related productId={p.id} />

      {/* Mobile booking bar */}
      <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-30 border-t bg-surface/95 px-4 py-3 backdrop-blur md:hidden">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            {q?.ok ? (
              <p className="tabular"><span className="text-lg font-bold">{money(q.total, p.currency)}</span> <span className="text-[13px] text-muted-foreground">total</span></p>
            ) : (
              <p className="tabular"><span className="text-lg font-bold">{money(p.startingPrice, p.currency)}</span> <span className="text-[13px] text-muted-foreground">/ day</span></p>
            )}
            <p className="truncate text-[13px] text-muted-foreground">{hasDates ? range(trip.start, trip.end) : 'Add dates for exact price'}</p>
          </div>
          <Button onClick={action.onClick} disabled={action.disabled} loading={add.isPending}>{action.label}</Button>
        </div>
      </div>
      <div className="h-20 md:hidden" />

      <Sheet
        open={datesOpen}
        onOpenChange={(o) => { setDatesOpen(o); if (o) setDraft({ s: trip.start, e: trip.end }); }}
        wide
        title="Rental dates"
        description={`Delivery on the first day, collection on the last. ${p.minRentalDays > 1 ? `Minimum ${plural(p.minRentalDays, 'day')}.` : ''} Crossed-out days are fully booked.`}
        footer={
          <Button
            disabled={!draft.s}
            onClick={() => {
              setTrip({ start: draft.s, end: draft.e ?? draft.s });
              setDatesOpen(false);
            }}
          >
            {draft.s ? `Use ${range(draft.s, draft.e ?? draft.s)}` : 'Choose a start date'}
          </Button>
        }
      >
        <div className="flex justify-center">
          <DateRangePicker start={draft.s} end={draft.e} onChange={(s, e) => setDraft({ s, e })} minDate={minDate} maxDate={horizon} disabledDates={blocked} />
        </div>
        {draft.s && draft.e && rentalDays(draft.s, draft.e) < p.minRentalDays && <Notice tone="warning" className="mt-3">This item needs at least {plural(p.minRentalDays, 'day')}. Ends {longDate(draft.e)}.</Notice>}
        {p.leadDays > 0 && <p className="mt-3 flex items-center gap-2 text-[13px] text-muted-foreground"><Info className="size-4" /> Book at least {plural(p.leadDays, 'day')} ahead.</p>}
      </Sheet>
    </div>
  );
}

function Row({ k, v, hint, className }: { k: string; v: string; hint?: string; className?: string }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3', className)}>
      <dt>
        {k}
        {hint && <span className="block text-[12px] font-normal text-muted-foreground">{hint}</span>}
      </dt>
      <dd>{v}</dd>
    </div>
  );
}

function PricePlans({ p }: { p: Detail }) {
  const plans = [
    p.firstDayPrice != null ? ['First day', money(p.firstDayPrice, p.currency)] : null,
    p.additionalDayPrice != null ? ['Each extra day', money(p.additionalDayPrice, p.currency)] : null,
    p.weeklyPrice != null ? ['Per week', money(p.weeklyPrice, p.currency)] : null,
    p.monthlyPrice != null ? ['Per month', money(p.monthlyPrice, p.currency)] : null,
  ].filter(Boolean) as [string, string][];
  const discounts = p.quantityDiscounts ?? [];
  if (!plans.length && !discounts.length) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground tabular">
      {plans.map(([k, v]) => <span key={k}>{k} <strong className="font-semibold text-foreground">{v}</strong></span>)}
      {discounts.map((d) => <span key={d.minQuantity} className="text-success">{d.percentBps / 100}% off from {d.minQuantity} items</span>)}
      <span className="w-full">We always charge the cheapest plan for your dates.</span>
    </div>
  );
}

function Reviews({ productId }: { productId: string }) {
  const r = useQuery({ queryKey: ['reviews', productId], queryFn: () => api<{ reviews: { id: string; rating: number; title: string | null; body: string; authorName: string; createdAt: string; images: string[] }[]; total: number; average: number | null }>(`/products/${productId}/reviews`) });
  if (!r.data) return null;
  return (
    <section>
      <h2 className="text-lg font-bold">Reviews</h2>
      {r.data.total === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">No reviews yet. Reviews come only from customers who completed a rental.</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">{r.data.average?.toFixed(1)} average from {plural(r.data.total, 'verified rental')}</p>
          <ul className="mt-4 space-y-4">
            {r.data.reviews.map((rv) => (
              <li key={rv.id} className="rounded-2xl border bg-surface p-4">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{rv.authorName}</span>
                  <span className="text-[13px] text-muted-foreground">{format(new Date(rv.createdAt), 'MMM yyyy')}</span>
                </div>
                <p className="mt-1 text-amber" aria-label={`${rv.rating} out of 5`}>{'★'.repeat(rv.rating)}<span className="text-muted">{'★'.repeat(5 - rv.rating)}</span></p>
                {rv.title && <p className="mt-1 font-semibold">{rv.title}</p>}
                <p className="mt-1 text-sm leading-relaxed text-foreground/85">{rv.body}</p>
                <p className="mt-2 flex items-center gap-1 text-[12px] text-muted-foreground"><Check className="size-3.5" /> Verified rental</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function Related({ productId }: { productId: string }) {
  const r = useQuery({ queryKey: ['related', productId], queryFn: () => api<{ products: Card[] }>(`/products/${productId}/related`).then((x) => x.products) });
  if (!r.data?.length) return null;
  return (
    <section className="mt-16">
      <h2 className="display mb-5 text-2xl font-semibold">Often rented alongside</h2>
      <CardGrid>{r.data.slice(0, 4).map((p) => <ProductCard key={p.id} p={p} />)}</CardGrid>
    </section>
  );
}

function ProductSkeleton() {
  return (
    <div className="container grid gap-8 pt-8 lg:grid-cols-[1.35fr_1fr]">
      <Skeleton className="aspect-[4/3] rounded-3xl" />
      <div className="space-y-3">
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="mt-6 h-64 rounded-3xl" />
      </div>
    </div>
  );
}
