import { Link } from 'react-router-dom';
import { MapPin, Phone, Mail } from 'lucide-react';
import { money, plural, range, longDate } from '@/lib/format';
import type { Order, Fulfillment } from '@/lib/types';
import { FulfillmentBadge } from './StatusBadge';

export function DeliveryCard({ o }: { o: Order }) {
  const d = o.delivery;
  return (
    <div className="rounded-2xl border bg-surface p-5">
      <h3 className="flex items-center gap-2 font-bold"><MapPin className="size-4 text-primary" /> Delivery</h3>
      <p className="mt-2 font-semibold">{d.accommodationName ?? d.hotelName ?? 'Your accommodation'}</p>
      <p className="text-sm text-muted-foreground">{d.address}{d.roomNumber ? `, room ${d.roomNumber}` : ''}</p>
      <p className="text-sm text-muted-foreground">{d.areaName}</p>
      {d.instructions && <p className="mt-2 rounded-lg bg-surface-2 p-2.5 text-sm">“{d.instructions}”</p>}
    </div>
  );
}

export function TotalsCard({ o }: { o: Order }) {
  const t = o.totals;
  if (!t) return null;
  const cur = o.currency;
  return (
    <div className="rounded-2xl border bg-surface p-5">
      <h3 className="font-bold">Payment</h3>
      <dl className="mt-3 space-y-1.5 text-sm tabular">
        <Row k="Rental" v={money(t.rentalSubtotal, cur)} />
        {t.quantityDiscounts > 0 && <Row k="Quantity discounts" v={`−${money(t.quantityDiscounts, cur)}`} />}
        <Row k="Delivery & collection" v={t.deliveryFees ? money(t.deliveryFees, cur) : 'Free'} />
        {t.promoDiscount > 0 && <Row k={`Promo ${t.promoCode ?? ''}`} v={`−${money(t.promoDiscount, cur)}`} />}
        {t.deposits > 0 && <Row k="Refundable deposits" v={money(t.deposits, cur)} />}
        <Row k="Total paid" v={money(t.total, cur)} className="border-t pt-2 font-bold" />
        {t.refunded > 0 && <Row k="Refunded" v={`−${money(t.refunded, cur)}`} className="text-success" />}
        {t.tax > 0 && <p className="pt-1 text-[12px] text-muted-foreground">Includes {money(t.tax, cur)} VAT ({t.taxRateBps / 100}%).</p>}
      </dl>
    </div>
  );
}
function Row({ k, v, className }: { k: string; v: string; className?: string }) {
  return <div className={`flex justify-between gap-3 ${className ?? ''}`}><dt>{k}</dt><dd>{v}</dd></div>;
}

export function FulfillmentHeader({ f, children }: { f: Fulfillment; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="text-[13px] text-muted-foreground">From <Link to={`/v/${f.vendorSlug}`} className="font-semibold text-foreground hover:underline">{f.vendorName}</Link></p>
        <p className="mt-0.5 font-semibold tabular">{range(f.startDate, f.endDate)}</p>
      </div>
      <div className="flex items-center gap-2">
        <FulfillmentBadge status={f.status} />
        {children}
      </div>
    </div>
  );
}

export function ItemList({ f, currency }: { f: Fulfillment; currency: string }) {
  return (
    <ul className="mt-4 divide-y rounded-xl border">
      {f.items.map((i) => (
        <li key={i.id} className="flex items-center gap-3 p-3">
          <Link to={`/p/${i.productSlug}`} className="size-14 shrink-0 overflow-hidden rounded-lg bg-surface-2">{i.image && <img src={i.image} alt="" className="size-full object-cover" />}</Link>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{i.quantity > 1 && `${i.quantity} × `}{i.name}</p>
            <p className="text-[13px] text-muted-foreground">{plural(i.days, 'day')}{i.deposit ? ` · ${money(i.deposit, currency)} deposit` : ''}</p>
          </div>
          <span className="font-semibold tabular">{money(i.rentalNet, currency)}</span>
        </li>
      ))}
    </ul>
  );
}

export function VendorContact({ f }: { f: Fulfillment }) {
  if (!f.vendorContact) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {f.vendorContact.phone && <a href={`tel:${f.vendorContact.phone}`} className="flex items-center gap-1.5 font-semibold text-primary"><Phone className="size-3.5" /> {f.vendorContact.phone}</a>}
      {f.vendorContact.email && <a href={`mailto:${f.vendorContact.email}`} className="flex items-center gap-1.5 font-semibold text-primary"><Mail className="size-3.5" /> Email vendor</a>}
    </div>
  );
}

export function Schedule({ f }: { f: Fulfillment }) {
  const del = f.deliveries.find((d) => d.kind === 'delivery');
  const col = f.deliveries.find((d) => d.kind === 'collection');
  return (
    <div className="mt-4 grid gap-2 sm:grid-cols-2">
      <div className="rounded-xl bg-surface-2 p-3 text-sm">
        <p className="text-[12px] text-muted-foreground">Delivery</p>
        <p className="font-semibold">{longDate(del?.date ?? f.startDate)}</p>
        {del?.completedAt && <p className="text-[12px] text-success">Delivered</p>}
      </div>
      <div className="rounded-xl bg-surface-2 p-3 text-sm">
        <p className="text-[12px] text-muted-foreground">Collection</p>
        <p className="font-semibold">{longDate(col?.date ?? f.endDate)}</p>
        {col?.completedAt && <p className="text-[12px] text-success">Collected</p>}
      </div>
    </div>
  );
}
