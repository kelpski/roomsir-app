import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Building2, CalendarDays, MapPin, PackageCheck, Truck, Undo2 } from 'lucide-react';
import { api, qs } from '@/lib/api';
import { useCategories } from '@/lib/queries';
import { useTrip } from '@/state/trip';
import { useDocumentTitle } from '@/lib/hooks';
import { plural, range } from '@/lib/format';
import type { Card, Hotel } from '@/lib/types';
import { categoryIcon } from '@/components/icons';
import { CardGrid, CardSkeleton, ProductCard } from '@/components/ProductCard';
import { useTripEditor } from '@/components/Header';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { cn } from '@/lib/utils';

type HomeData = { sections: { key: string; title: string; subtitle?: string | null; products: Card[] }[]; partnerHotels: Hotel[]; campaigns: { id: string; title: string; body: string | null; ctaLabel: string | null; ctaLink: string | null; imageUrl: string | null }[] };

export default function Home() {
  useDocumentTitle('Rent what you need for your stay');
  const { trip, query, days } = useTrip();
  const editor = useTripEditor();
  const home = useQuery({ queryKey: ['home', query], queryFn: () => api<HomeData>(`/home${qs(query)}`) });
  const cats = useCategories();
  const place = trip.hotelName ?? trip.placeLabel ?? trip.areaName;

  return (
    <div>
      {/* Hero: the stay pass, enlarged. Everything below is priced for it. */}
      <section className="border-b bg-surface">
        <div className="container grid gap-10 py-10 md:grid-cols-[1.05fr_1fr] md:items-center md:py-16">
          <div>
            <h1 className="display text-[40px] font-semibold leading-[1.02] md:text-[64px]">
              Travel light.
              <br />
              We’ll bring the rest.
            </h1>
            <p className="mt-4 max-w-md text-[17px] leading-relaxed text-muted-foreground">
              Rent a laptop, a stroller, a bike or a beach kit from local vendors. Delivered to your accommodation on the first day, collected on the last.
            </p>
          </div>
          <div className="rounded-3xl border bg-background p-2 shadow-lift">
            <div className="rounded-[20px] border bg-surface">
              <button onClick={() => editor.open('where')} className="flex w-full items-center gap-4 rounded-t-[20px] p-5 text-left hover:bg-surface-2">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent/40 text-primary dark:bg-accent"><MapPin className="size-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium text-muted-foreground">Staying at</span>
                  <span className={cn('block truncate text-lg font-bold', !place && 'text-muted-foreground')}>{place ?? 'Hotel, apartment or city'}</span>
                </span>
              </button>
              <div className="relative h-px">
                <span className="absolute -left-[9px] -top-[9px] size-[18px] rounded-full border bg-background" aria-hidden />
                <span className="absolute -right-[9px] -top-[9px] size-[18px] rounded-full border bg-background" aria-hidden />
                <span className="absolute inset-x-5 top-0 border-t border-dashed" aria-hidden />
              </div>
              <button onClick={() => editor.open('when')} className="flex w-full items-center gap-4 p-5 text-left hover:bg-surface-2">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent/40 text-primary dark:bg-accent"><CalendarDays className="size-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium text-muted-foreground">{days ? plural(days, 'rental day') : 'Rental dates'}</span>
                  <span className={cn('block text-lg font-bold tabular', !trip.start && 'text-muted-foreground')}>{trip.start ? range(trip.start, trip.end) : 'Arrival to departure'}</span>
                </span>
              </button>
              <div className="p-3 pt-0">
                <Link to="/search" className={cn(buttonVariants({ size: 'lg' }), 'w-full')}>
                  {place && days ? `See what’s available in ${trip.areaName}` : 'Browse rentals'}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="container mt-10" aria-labelledby="cats">
        <h2 id="cats" className="sr-only">Categories</h2>
        <div className="scrollbar-none -mx-4 flex gap-2.5 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-6 md:px-0 lg:grid-cols-8">
          {cats.isLoading
            ? Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-[92px] w-28 shrink-0 md:w-auto" />)
            : cats.data
                ?.filter((c) => !c.parentId)
                .map((c) => {
                  const Icon = categoryIcon(c.icon);
                  return (
                    <Link key={c.id} to={`/c/${c.slug}`} className="flex w-28 shrink-0 flex-col justify-between gap-3 rounded-2xl border bg-surface p-3.5 transition-colors hover:border-primary/40 md:w-auto">
                      <Icon className="size-6 text-primary" aria-hidden />
                      <span className="text-[13px] font-semibold leading-tight">{c.name}</span>
                    </Link>
                  );
                })}
        </div>
      </section>

      {home.data?.campaigns.map((c) => (
        <section key={c.id} className="container mt-10">
          <div className="flex flex-col gap-4 rounded-3xl bg-primary p-7 text-primary-foreground md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="display text-2xl font-semibold">{c.title}</h2>
              {c.body && <p className="mt-1 opacity-80">{c.body}</p>}
            </div>
            {c.ctaLink && <a href={c.ctaLink} className={cn(buttonVariants({ variant: 'secondary' }), 'shrink-0')}>{c.ctaLabel ?? 'Learn more'}</a>}
          </div>
        </section>
      ))}

      {home.isLoading && (
        <section className="container mt-12">
          <Skeleton className="mb-5 h-7 w-48" />
          <CardGrid>{Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}</CardGrid>
        </section>
      )}
      {home.data?.sections
        .filter((s) => s.products.length)
        .map((s) => (
          <section key={s.key} className="container mt-14" aria-labelledby={`s-${s.key}`}>
            <div className="mb-5 flex items-end justify-between gap-3">
              <div>
                <h2 id={`s-${s.key}`} className="display text-2xl font-semibold md:text-[28px]">{s.title}</h2>
                {s.subtitle && <p className="mt-1 text-sm text-muted-foreground">{s.subtitle}</p>}
              </div>
              <Link to={s.key === 'featured' ? '/search?featured=true' : s.key === 'hotel' && trip.hotelId ? `/search?hotel=${trip.hotelId}` : s.key === 'popular' ? '/search?sort=popular' : '/search?sort=newest'} className="flex shrink-0 items-center gap-1 text-sm font-semibold text-primary hover:underline">
                See all <ArrowRight className="size-4" />
              </Link>
            </div>
            <CardGrid>
              {s.products.slice(0, 8).map((p) => (
                <ProductCard key={p.id} p={p} />
              ))}
            </CardGrid>
          </section>
        ))}
      {home.data && home.data.sections.every((s) => !s.products.length) && (
        <section className="container mt-14">
          <div className="rounded-3xl border bg-surface p-8 text-center">
            <h2 className="text-lg font-bold">Nothing listed for {trip.areaName ?? 'this area'} yet</h2>
            <p className="mt-1 text-muted-foreground">Vendors are still joining here. Try another city or clear your dates.</p>
            <Button className="mt-5" variant="secondary" onClick={() => editor.open('where')}>Change location</Button>
          </div>
        </section>
      )}

      {!!home.data?.partnerHotels.length && (
        <section className="container mt-16" aria-labelledby="partners">
          <h2 id="partners" className="display text-2xl font-semibold md:text-[28px]">Partner stays</h2>
          <p className="mt-1 text-muted-foreground">These accommodations work with Roomsir directly — some items are kept on site.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {home.data.partnerHotels.map((h) => (
              <Link key={h.id} to={`/search?hotel=${h.id}`} className="flex items-center gap-3.5 rounded-2xl border bg-surface p-4 hover:border-primary/40">
                <span className="grid size-11 place-items-center rounded-xl bg-muted"><Building2 className="size-5 text-primary" /></span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{h.name}</span>
                  <span className="block truncate text-[13px] text-muted-foreground">{h.address}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="container mt-16" aria-labelledby="how">
        <h2 id="how" className="display text-2xl font-semibold md:text-[28px]">How a rental works</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            { icon: PackageCheck, t: 'Book for your dates', d: 'Pick your accommodation and dates. You pay the rental, delivery and a refundable deposit upfront.' },
            { icon: Truck, t: 'Delivered on day one', d: 'The vendor brings it to your room or the front desk on your first rental day.' },
            { icon: Undo2, t: 'Collected on the last day', d: 'Leave it packed as instructed. Your deposit is released once the item is checked.' },
          ].map((s, i) => (
            <li key={s.t} className="rounded-2xl border bg-surface p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-8 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground tabular">{i + 1}</span>
                <s.icon className="size-5 text-muted-foreground" aria-hidden />
              </div>
              <h3 className="mt-4 font-bold">{s.t}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="container mt-16">
        <div className="grid gap-6 rounded-3xl border bg-surface p-7 md:grid-cols-[1fr_auto] md:items-center md:p-10">
          <div>
            <h2 className="display text-2xl font-semibold md:text-3xl">Have equipment travellers need?</h2>
            <p className="mt-2 max-w-lg text-muted-foreground">List it on Roomsir. You set prices and availability, deliver locally, and get paid after each rental is completed.</p>
          </div>
          <Link to="/vendor/apply" className={buttonVariants({ variant: 'secondary', size: 'lg' })}>Become a vendor</Link>
        </div>
      </section>
      {editor.element}
    </div>
  );
}
