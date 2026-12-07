import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import { SlidersHorizontal, Search as SearchIcon, X, SearchX } from 'lucide-react';
import { CONDITION_LABELS, PRODUCT_CONDITIONS } from '@roomsir/validation';
import { api, qs } from '@/lib/api';
import { useCategories } from '@/lib/queries';
import { useTrip } from '@/state/trip';
import { useDebounced, useDocumentTitle } from '@/lib/hooks';
import { track } from '@/lib/analytics';
import { plural } from '@/lib/format';
import type { Card } from '@/lib/types';
import { cn } from '@/lib/utils';
import { CardGrid, CardSkeleton, ProductCard } from '@/components/ProductCard';
import { Button } from '@/components/ui/button';
import { Empty, Notice } from '@/components/ui/misc';
import { Sheet, Switch } from '@/components/ui/overlay';
import { Select } from '@/components/ui/input';
import { useTripEditor } from '@/components/Header';

const SORTS = [
  ['recommended', 'Recommended'],
  ['price_asc', 'Price: low to high'],
  ['price_desc', 'Price: high to low'],
  ['rating', 'Highest rated'],
  ['popular', 'Most booked'],
  ['newest', 'Newest'],
] as const;

export default function Search() {
  const { category: catParam } = useParams();
  const [sp, setSp] = useSearchParams();
  const { trip, query: tripQuery, hasDates } = useTrip();
  const cats = useCategories();
  const editor = useTripEditor();
  const [text, setText] = useState(sp.get('q') ?? '');
  const q = useDebounced(text.trim(), 300);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const category = catParam ?? sp.get('category') ?? undefined;
  const cat = cats.data?.find((c) => c.slug === category);
  useDocumentTitle(cat?.name ?? (q ? `“${q}”` : 'Browse rentals'));

  const set = (k: string, v: string | null) => {
    const n = new URLSearchParams(sp);
    v ? n.set(k, v) : n.delete(k);
    setSp(n, { replace: true });
  };
  useEffect(() => {
    if ((sp.get('q') ?? '') !== q) set('q', q || null);
    if (q) track('product_search', { length: q.length });
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (category) track('category_view', { category });
  }, [category]);

  const params = useMemo(
    () => ({
      ...tripQuery,
      hotel: sp.get('hotel') ?? tripQuery.hotel,
      q: q || undefined,
      category,
      sort: sp.get('sort') ?? undefined,
      condition: sp.get('condition') ?? undefined,
      minRating: sp.get('minRating') ?? undefined,
      maxPrice: sp.get('maxPrice') ?? undefined,
      freeDelivery: sp.get('freeDelivery') ?? undefined,
      availableOnly: hasDates && sp.get('availableOnly') !== 'false' ? 'true' : undefined,
      featured: sp.get('featured') ?? undefined,
      tag: sp.get('tag') ?? undefined,
      pageSize: 24,
    }),
    [tripQuery, sp, q, category, hasDates],
  );
  const list = useInfiniteQuery({
    queryKey: ['search', params],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => api<{ products: Card[]; total: number; hasMore: boolean; page: number }>(`/products${qs({ ...params, page: pageParam })}`, { signal }),
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
  });
  const products = list.data?.pages.flatMap((p) => p.products) ?? [];
  const total = list.data?.pages[0]?.total;
  const activeFilters = ['condition', 'minRating', 'maxPrice', 'freeDelivery', 'featured', 'tag', 'hotel'].filter((k) => sp.get(k)).length;

  return (
    <div className="container pt-6 md:pt-10">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="display text-[28px] font-semibold leading-tight md:text-4xl">{cat?.name ?? (sp.get('featured') ? 'Featured rentals' : 'Browse rentals')}</h1>
          <p className="mt-1 text-muted-foreground">
            {cat?.description ?? (trip.areaName ? `Delivered in ${trip.areaName}` : 'Choose where you’re staying to see what delivers there.')}
          </p>
        </div>
        <label className="relative w-full md:w-80">
          <span className="sr-only">Search rentals</span>
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search stroller, PS5, bike…" className="h-11 w-full rounded-xl border border-input bg-surface pl-10 pr-3 text-[15px] focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-0" />
        </label>
      </div>

      <div className="sticky top-[112px] z-30 -mx-4 mt-5 border-b bg-background/90 px-4 py-3 backdrop-blur md:top-[72px] md:mx-0 md:px-0">
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setFiltersOpen(true)} className="relative shrink-0">
            <SlidersHorizontal /> Filters
            {activeFilters > 0 && <span className="grid size-5 place-items-center rounded-full bg-primary text-[11px] text-primary-foreground">{activeFilters}</span>}
          </Button>
          <div className="scrollbar-none flex gap-2 overflow-x-auto">
            <Link to={{ pathname: '/search', search: sp.toString() }} className={chip(!category)}>All</Link>
            {cats.data?.filter((c) => !c.parentId).map((c) => (
              <Link key={c.id} to={{ pathname: `/c/${c.slug}`, search: sp.toString() }} className={chip(category === c.slug)}>{c.name}</Link>
            ))}
          </div>
        </div>
      </div>

      {!trip.areaId && (
        <Notice className="mt-5" title="Add where you’re staying" action={<Button size="sm" variant="secondary" className="mt-2" onClick={() => editor.open('where')}>Choose location</Button>}>
          You’re seeing everything on Roomsir. Add your accommodation to only see items that can be delivered there.
        </Notice>
      )}
      {trip.areaId && !hasDates && (
        <Notice className="mt-5" title="Add your dates for exact prices" action={<Button size="sm" variant="secondary" className="mt-2" onClick={() => editor.open('when')}>Add dates</Button>}>
          Prices drop for longer rentals. With dates we also hide items that are already booked.
        </Notice>
      )}

      <div className="mt-6 flex items-center justify-between text-sm text-muted-foreground">
        <span aria-live="polite">{total != null && plural(total, 'item')}</span>
        <label className="flex items-center gap-2">
          <span className="hidden sm:inline">Sort</span>
          <Select value={sp.get('sort') ?? 'recommended'} onChange={(e) => set('sort', e.target.value === 'recommended' ? null : e.target.value)} className="h-9 w-auto rounded-lg py-0 text-sm">
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </label>
      </div>

      <div className="mt-4">
        {list.isLoading ? (
          <CardGrid>{Array.from({ length: 8 }).map((_, i) => <CardSkeleton key={i} />)}</CardGrid>
        ) : list.isError ? (
          <Empty icon={SearchX} title="Results didn’t load" action={<Button onClick={() => list.refetch()}>Try again</Button>}>{(list.error as Error).message}</Empty>
        ) : products.length === 0 ? (
          <Empty icon={SearchX} title="Nothing matches yet" action={activeFilters || q ? <Button variant="secondary" onClick={() => { setText(''); setSp(new URLSearchParams(), { replace: true }); }}>Clear search and filters</Button> : undefined}>
            {hasDates ? 'Try different dates, or remove some filters.' : 'Try another word or category.'}
          </Empty>
        ) : (
          <>
            <CardGrid>{products.map((p) => <ProductCard key={p.id} p={p} />)}</CardGrid>
            {list.hasNextPage && (
              <div className="mt-10 flex justify-center">
                <Button variant="secondary" loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>Show more</Button>
              </div>
            )}
          </>
        )}
      </div>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen} title="Filters" footer={<><Button variant="ghost" onClick={() => { const n = new URLSearchParams(); if (sp.get('q')) n.set('q', sp.get('q')!); setSp(n, { replace: true }); }}>Reset</Button><Button onClick={() => setFiltersOpen(false)}>Show {total != null ? plural(total, 'result') : 'results'}</Button></>}>
        <div className="space-y-6 pb-2">
          <fieldset>
            <legend className="text-sm font-bold">Maximum price per day</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {[null, 1000, 2000, 4000].map((v) => (
                <button key={String(v)} onClick={() => set('maxPrice', v ? String(v) : null)} className={chip((sp.get('maxPrice') ?? null) === (v ? String(v) : null))}>{v ? `Up to €${v / 100}` : 'Any'}</button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-bold">Condition</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => set('condition', null)} className={chip(!sp.get('condition'))}>Any</button>
              {PRODUCT_CONDITIONS.map((c) => (
                <button key={c} onClick={() => set('condition', c)} className={chip(sp.get('condition') === c)}>{CONDITION_LABELS[c]}</button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-bold">Rating</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {[null, '4', '4.5'].map((v) => (
                <button key={String(v)} onClick={() => set('minRating', v)} className={chip((sp.get('minRating') ?? null) === v)}>{v ? `${v}+ stars` : 'Any'}</button>
              ))}
            </div>
            <p className="mt-2 text-[13px] text-muted-foreground">Only items with published reviews have a rating.</p>
          </fieldset>
          <Toggle label="Free delivery" checked={sp.get('freeDelivery') === 'true'} onChange={(v) => set('freeDelivery', v ? 'true' : null)} />
          <Toggle label="Hide items booked for my dates" hint={hasDates ? undefined : 'Add dates to use this'} disabled={!hasDates} checked={hasDates && sp.get('availableOnly') !== 'false'} onChange={(v) => set('availableOnly', v ? null : 'false')} />
          {sp.get('hotel') && (
            <button onClick={() => set('hotel', null)} className="flex items-center gap-1.5 text-sm font-semibold text-primary"><X className="size-4" /> Remove accommodation filter</button>
          )}
        </div>
      </Sheet>
      {editor.element}
    </div>
  );
}

const chip = (on: boolean) =>
  cn('inline-flex h-9 shrink-0 items-center rounded-full border px-3.5 text-sm font-semibold transition-colors', on ? 'border-primary bg-primary text-primary-foreground' : 'bg-surface hover:border-primary/40');

function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex items-center justify-between gap-4">
      <span>
        <span className="block text-sm font-bold">{label}</span>
        {hint && <span className="text-[13px] text-muted-foreground">{hint}</span>}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </label>
  );
}
