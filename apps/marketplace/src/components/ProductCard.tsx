import { Link } from 'react-router-dom';
import { Heart, Star } from 'lucide-react';
import type { Card } from '@/lib/types';
import { money, plural } from '@/lib/format';
import { useTrip } from '@/state/trip';
import { useFavoriteIds, useToggleFavorite } from '@/state/favorites';
import { cn } from '@/lib/utils';
import { Skeleton } from './ui/misc';

export function Rating({ avg, count, className }: { avg: number | null; count: number; className?: string }) {
  if (!count || avg == null) return null; // never show placeholder ratings
  return (
    <span className={cn('inline-flex items-center gap-1 text-[13px] font-semibold tabular', className)}>
      <Star className="size-3.5 fill-amber text-amber" aria-hidden />
      {avg.toFixed(1)}
      <span className="font-normal text-muted-foreground">({count})</span>
      <span className="sr-only">average from {plural(count, 'review')}</span>
    </span>
  );
}

export function FavoriteButton({ id, name, className }: { id: string; name: string; className?: string }) {
  const ids = useFavoriteIds();
  const toggle = useToggleFavorite();
  const on = ids.data?.includes(id) ?? false;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `Remove ${name} from favorites` : `Save ${name} to favorites`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle.mutate({ id, on: !on });
      }}
      className={cn('grid size-9 place-items-center rounded-full bg-surface/90 backdrop-blur transition-transform active:scale-90', className)}
    >
      <Heart className={cn('size-[18px] transition-colors', on ? 'fill-danger text-danger' : 'text-foreground')} aria-hidden />
    </button>
  );
}

export function ProductCard({ p, className }: { p: Card; className?: string }) {
  const { stayPrice, days } = useTrip();
  const stay = stayPrice(p.pricing, p.minRentalDays);
  const tooShort = days != null && days < p.minRentalDays;
  const unavailable = p.available === 0;
  const scarce = p.available != null && p.available > 0 && p.available <= 2;
  return (
    <Link to={`/p/${p.slug}`} className={cn('group block rounded-2xl outline-offset-4', className)}>
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border bg-surface-2">
        {p.image ? (
          <img src={p.image.url} srcSet={p.image.srcset ?? undefined} sizes="(min-width:1024px) 22vw, (min-width:640px) 45vw, 90vw" alt={p.image.alt ?? p.name} loading="lazy" decoding="async" className={cn('size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]', unavailable && 'opacity-50 grayscale')} />
        ) : (
          <div className="size-full" />
        )}
        <FavoriteButton id={p.id} name={p.name} className="absolute right-2.5 top-2.5" />
        <div className="absolute bottom-2.5 left-2.5 flex flex-wrap gap-1.5">
          {p.atSelectedHotel && <span className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-bold text-primary-foreground">Kept at your stay</span>}
          {unavailable && <span className="rounded-full bg-surface px-2.5 py-1 text-[11px] font-bold">Booked for your dates</span>}
          {scarce && <span className="rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-bold text-amber">Only {p.available} left</span>}
        </div>
      </div>
      <div className="px-0.5 pt-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 font-semibold leading-snug">{p.name}</h3>
          <Rating avg={p.ratingAvg} count={p.ratingCount} className="mt-0.5 shrink-0" />
        </div>
        <p className="mt-0.5 truncate text-[13px] text-muted-foreground">{p.vendorName}</p>
        <p className="mt-2 tabular">
          {stay != null ? (
            <>
              <span className="text-[17px] font-bold">{money(stay, p.currency)}</span>
              <span className="text-sm text-muted-foreground"> for {plural(days!, 'day')}</span>
            </>
          ) : (
            <>
              <span className="text-sm text-muted-foreground">From </span>
              <span className="text-[17px] font-bold">{money(p.startingPrice, p.currency)}</span>
              <span className="text-sm text-muted-foreground"> / day</span>
            </>
          )}
        </p>
        {tooShort && <p className="mt-0.5 text-[13px] text-warning">Minimum {plural(p.minRentalDays, 'day')}</p>}
      </div>
    </Link>
  );
}

export function CardSkeleton() {
  return (
    <div>
      <Skeleton className="aspect-[4/3] rounded-2xl" />
      <Skeleton className="mt-3 h-4 w-3/4" />
      <Skeleton className="mt-2 h-3 w-1/3" />
      <Skeleton className="mt-3 h-5 w-1/2" />
    </div>
  );
}

export function CardGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4', className)}>{children}</div>;
}
