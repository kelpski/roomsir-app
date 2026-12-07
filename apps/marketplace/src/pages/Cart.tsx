import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertTriangle, CalendarDays, MapPin, Minus, Plus, ShoppingBag, Tag, Trash2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { money, plural, range } from '@/lib/format';
import { useCart, useCartMutation } from '@/state/cart';
import { useDocumentTitle } from '@/lib/hooks';
import type { Cart as CartT, CartItem } from '@/lib/types';
import { Button, buttonVariants } from '@/components/ui/button';
import { Empty, Notice, PageTitle, Panel, Skeleton } from '@/components/ui/misc';
import { Input } from '@/components/ui/input';
import { Sheet } from '@/components/ui/overlay';
import { DateRangePicker } from '@/components/DateRange';

export default function Cart() {
  useDocumentTitle('Cart');
  const cart = useCart();
  const navigate = useNavigate();
  if (cart.isLoading)
    return (
      <div className="container pt-8">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="mt-6 h-32" />
      </div>
    );
  const c = cart.data;
  if (!c || !c.items.length)
    return (
      <div className="container pt-8">
        <Empty icon={ShoppingBag} title="Your cart is empty" action={<Link to="/search" className={buttonVariants()}>Browse rentals</Link>}>Items you add stay here for 30 days on this device — and on your account when you sign in.</Empty>
      </div>
    );
  const vendors = [...new Map(c.items.map((i) => [i.vendorId, i.vendorName])).entries()];
  return (
    <div className="container pt-8">
      <PageTitle title="Cart">{plural(c.count, 'item')} from {plural(vendors.length, 'vendor')}</PageTitle>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          {vendors.map(([vid, vname]) => (
            <section key={vid} aria-label={`Items from ${vname}`}>
              <h2 className="mb-2 text-sm font-semibold text-muted-foreground">Delivered by {vname}</h2>
              <Panel className="divide-y">
                {c.items.filter((i) => i.vendorId === vid).map((i) => <Line key={i.id} item={i} currency={c.quote?.currency ?? 'EUR'} />)}
              </Panel>
            </section>
          ))}
        </div>
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Summary cart={c} onCheckout={() => navigate('/checkout')} />
        </aside>
      </div>
    </div>
  );
}

function Line({ item, currency }: { item: CartItem; currency: string }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ s: item.startDate as string | null, e: item.endDate as string | null });
  const update = useCartMutation((body: object) => api(`/cart/items/${item.id}`, { method: 'PATCH', body }));
  const remove = useCartMutation(() => api(`/cart/items/${item.id}`, { method: 'DELETE' }));
  const accept = useCartMutation(() => api(`/cart/items/${item.id}/accept-price`, { method: 'POST' }));
  const run = (p: Promise<unknown>) => p.catch((e) => toast.error(e instanceof ApiError ? e.message : 'Could not update the cart.'));
  const priceChanged = item.issues.find((x) => x.code === 'price_changed');
  return (
    <div className="flex gap-4 p-4">
      <Link to={`/p/${item.productSlug}`} className="size-20 shrink-0 overflow-hidden rounded-xl border bg-surface-2 sm:size-24">
        {item.image && <img src={item.image.url} srcSet={item.image.srcset ?? undefined} sizes="96px" alt="" className="size-full object-cover" />}
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <Link to={`/p/${item.productSlug}`} className="font-semibold leading-snug hover:underline">{item.productName}</Link>
          <p className="shrink-0 font-bold tabular">{item.line ? money(item.line.rentalNet, currency) : '—'}</p>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
          <button onClick={() => setEditing(true)} className="flex items-center gap-1.5 hover:text-foreground"><CalendarDays className="size-3.5" /> {range(item.startDate, item.endDate)} · {plural(item.days, 'day')}</button>
          <span className="flex items-center gap-1.5"><MapPin className="size-3.5" /> {item.hotelName ?? item.serviceAreaName}</span>
        </div>
        {item.issues.filter((x) => x.code !== 'price_changed').map((x) => (
          <p key={x.code} className="mt-2 flex items-start gap-1.5 text-[13px] font-medium text-danger"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {x.message}</p>
        ))}
        {priceChanged && (
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-warning-soft px-3 py-2 text-[13px]">
            <span>{priceChanged.message} New price: <strong>{money(item.line?.rentalNet, currency)}</strong></span>
            <Button size="sm" variant="secondary" className="h-7" loading={accept.isPending} onClick={() => run(accept.mutateAsync(undefined))}>Accept new price</Button>
          </div>
        )}
        <div className="mt-3 flex items-center justify-between">
          <div className="flex items-center rounded-lg border" role="group" aria-label="Quantity">
            <button className="grid size-8 place-items-center disabled:opacity-30" disabled={item.quantity <= 1 || update.isPending} onClick={() => run(update.mutateAsync({ quantity: item.quantity - 1 }))} aria-label="Fewer"><Minus className="size-3.5" /></button>
            <span className="w-7 text-center text-sm font-semibold tabular">{item.quantity}</span>
            <button className="grid size-8 place-items-center disabled:opacity-30" disabled={update.isPending || item.quantity >= item.available} onClick={() => run(update.mutateAsync({ quantity: item.quantity + 1 }))} aria-label="More"><Plus className="size-3.5" /></button>
          </div>
          <button onClick={() => run(remove.mutateAsync(undefined))} className="flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground hover:text-danger"><Trash2 className="size-3.5" /> Remove</button>
        </div>
      </div>
      <Sheet open={editing} onOpenChange={setEditing} wide title="Change dates" footer={<Button disabled={!draft.s} loading={update.isPending} onClick={() => run(update.mutateAsync({ startDate: draft.s, endDate: draft.e ?? draft.s }).then(() => setEditing(false)))}>Save dates</Button>}>
        <div className="flex justify-center"><DateRangePicker start={draft.s} end={draft.e} onChange={(s, e) => setDraft({ s, e })} /></div>
      </Sheet>
    </div>
  );
}

export function Summary({ cart, onCheckout, compact }: { cart: CartT; onCheckout?: () => void; compact?: boolean }) {
  const q = cart.quote;
  const [code, setCode] = useState('');
  const promo = useCartMutation((promoCode: string | null) => api('/cart/promo', { method: 'PUT', body: { code: promoCode } }));
  const cur = q?.currency ?? 'EUR';
  return (
    <Panel className="p-5">
      <h2 className="font-bold">Summary</h2>
      {q ? (
        <dl className="mt-4 space-y-2 text-sm tabular">
          <R k="Rental" v={money(q.rentalSubtotal, cur)} />
          {q.quantityDiscounts > 0 && <R k="Quantity discounts" v={`−${money(q.quantityDiscounts, cur)}`} className="text-success" />}
          <R k="Delivery & collection" v={q.deliveryFees ? money(q.deliveryFees, cur) : 'Free'} />
          {q.promoDiscount > 0 && <R k={`Promo ${q.promoCode}`} v={`−${money(q.promoDiscount, cur)}`} className="text-success" />}
          {q.deposits > 0 && <R k="Refundable deposits" v={money(q.deposits, cur)} />}
          <R k="Total" v={money(q.total, cur)} className="border-t pt-3 text-base font-bold" />
          {q.tax > 0 && <p className="text-[12px] text-muted-foreground">Includes {money(q.tax, cur)} VAT. Deposits are refunded after collection.</p>}
        </dl>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Fix the highlighted items to see your total.</p>
      )}
      {!compact && (
        <div className="mt-4 border-t pt-4">
          {cart.promoCode ? (
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2 font-semibold"><Tag className="size-4 text-primary" /> {cart.promoCode}</span>
              <button className="font-semibold text-muted-foreground hover:text-danger" onClick={() => promo.mutate(null)}>Remove</button>
            </div>
          ) : (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (code.trim()) promo.mutate(code.trim(), { onError: (err) => toast.error(err.message) }); }}>
              <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Promo code" aria-label="Promo code" className="h-10" />
              <Button type="submit" variant="secondary" size="sm" className="h-10" loading={promo.isPending}>Apply</Button>
            </form>
          )}
          {cart.promoMessage && <p className="mt-2 text-[13px] text-warning">{cart.promoMessage}</p>}
        </div>
      )}
      {cart.checkoutBlockers.map((b) => <Notice key={b} tone="warning" className="mt-4">{b}</Notice>)}
      {onCheckout && <Button size="lg" className="mt-5 w-full" disabled={!cart.canCheckout} onClick={onCheckout}>Continue to checkout</Button>}
    </Panel>
  );
}
function R({ k, v, className }: { k: string; v: string; className?: string }) {
  return <div className={`flex justify-between gap-3 ${className ?? ''}`}><dt>{k}</dt><dd>{v}</dd></div>;
}
