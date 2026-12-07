import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Building2, CalendarDays, Check, MapPin, MapPinOff, Search, X } from 'lucide-react';
import { api, qs } from '@/lib/api';
import { useTrip } from '@/state/trip';
import { useDebounced } from '@/lib/hooks';
import { range, plural } from '@/lib/format';
import type { Area } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Sheet } from './ui/overlay';
import { Button } from './ui/button';
import { DateRangePicker } from './DateRange';
import { Badge } from './ui/misc';

type PlaceResult = { type: 'area' | 'hotel' | 'place'; id: string; title: string; subtitle?: string; serviceAreaId?: string | null; hotelId?: string; isPartner?: boolean; covered: boolean | null; placeId?: string };

export const useAreas = () => useQuery({ queryKey: ['areas'], queryFn: () => api<{ areas: Area[] }>('/service-areas').then((r) => r.areas), staleTime: 10 * 60_000 });

/** The stay pass: a compact ticket stub showing where & when. Tapping it
 * opens the trip editor. Every price in the app follows it. */
export function StayPass({ className, onOpen, compact }: { className?: string; onOpen: (step: 'where' | 'when') => void; compact?: boolean }) {
  const { trip, days } = useTrip();
  const place = trip.hotelName ?? trip.placeLabel ?? trip.areaName;
  return (
    <div className={cn('flex h-12 items-stretch overflow-hidden rounded-2xl border bg-surface text-left shadow-sm', className)}>
      <button type="button" onClick={() => onOpen('where')} className="flex min-w-0 flex-1 items-center gap-2.5 pl-3.5 pr-3 hover:bg-surface-2">
        <MapPin className="size-4 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0">
          {!compact && <span className="block text-[11px] font-medium leading-none text-muted-foreground">Staying at</span>}
          <span className={cn('block truncate text-sm font-semibold leading-tight', !compact && 'mt-1', !place && 'text-muted-foreground')}>{place ?? 'Where are you staying?'}</span>
        </span>
      </button>
      <span className="stub-seam w-[2px] shrink-0 my-1.5" aria-hidden />
      <button type="button" onClick={() => onOpen('when')} className="flex shrink-0 items-center gap-2.5 pl-3 pr-3.5 hover:bg-surface-2">
        <CalendarDays className="size-4 shrink-0 text-primary" aria-hidden />
        <span>
          {!compact && <span className="block text-[11px] font-medium leading-none text-muted-foreground">{days ? plural(days, 'day') : 'Dates'}</span>}
          <span className={cn('block whitespace-nowrap text-sm font-semibold leading-tight tabular', !compact && 'mt-1', !trip.start && 'text-muted-foreground')}>{trip.start && trip.end ? range(trip.start, trip.end) : 'Add dates'}</span>
        </span>
      </button>
    </div>
  );
}

export function TripEditor({ open, onOpenChange, step: initial }: { open: boolean; onOpenChange: (o: boolean) => void; step: 'where' | 'when' }) {
  const { trip, setTrip, days } = useTrip();
  const [step, setStep] = useState(initial);
  const [text, setText] = useState('');
  const [draft, setDraft] = useState({ start: trip.start, end: trip.end });
  const [notCovered, setNotCovered] = useState<string | null>(null);
  const q = useDebounced(text.trim(), 220);
  const areas = useAreas();
  useEffect(() => {
    if (open) {
      setStep(initial);
      setDraft({ start: trip.start, end: trip.end });
      setNotCovered(null);
      setText('');
    }
  }, [open, initial]); // eslint-disable-line react-hooks/exhaustive-deps
  const results = useQuery({
    queryKey: ['places', q],
    queryFn: () => api<{ results: PlaceResult[]; googleEnabled: boolean }>(`/places/search${qs({ q })}`),
    enabled: q.length >= 2,
  });
  const areaById = (id: string | null) => areas.data?.find((a) => a.id === id);

  const choose = async (r: PlaceResult) => {
    if (r.type === 'place' && r.placeId) {
      // Resolve real coordinates and check them against delivery coverage.
      const d = await api<{ covered: boolean; serviceArea: Area | null; hotel: { id: string; name: string } | null; address: string; lat: number; lng: number }>(`/places/${encodeURIComponent(r.placeId)}`).catch(() => null);
      if (!d?.covered || !d.serviceArea) return setNotCovered(r.title);
      setTrip({
        areaId: d.serviceArea.id, areaName: d.serviceArea.name, timezone: d.serviceArea.timezone,
        hotelId: d.hotel?.id ?? null, hotelName: d.hotel?.name ?? null, placeLabel: d.hotel ? null : r.title,
        placeAddress: d.address, lat: d.lat, lng: d.lng,
      });
    } else {
      if (!r.covered || !r.serviceAreaId) return setNotCovered(r.title);
      const a = areaById(r.serviceAreaId);
      setTrip({
        areaId: r.serviceAreaId, areaName: a?.name ?? r.subtitle ?? null, timezone: a?.timezone ?? null,
        hotelId: r.type === 'hotel' ? r.hotelId ?? r.id : null, hotelName: r.type === 'hotel' ? r.title : null,
        placeLabel: null, placeAddress: r.type === 'hotel' ? r.subtitle ?? null : null, lat: null, lng: null,
      });
    }
    if (!trip.start) setStep('when');
    else onOpenChange(false);
  };
  const chooseArea = (a: Area) => {
    setTrip({ areaId: a.id, areaName: a.name, timezone: a.timezone, hotelId: null, hotelName: null, placeLabel: null, placeAddress: null, lat: null, lng: null });
    if (!trip.start) setStep('when');
    else onOpenChange(false);
  };
  const draftDays = draft.start && draft.end ? Math.round((Date.parse(draft.end) - Date.parse(draft.start)) / 864e5) + 1 : null;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      wide={step === 'when'}
      title={step === 'where' ? 'Where are you staying?' : 'When do you need it?'}
      description={step === 'where' ? 'We check that vendors deliver to your accommodation.' : 'Delivery on the first day, collection on the last day. Both days count.'}
      footer={
        step === 'when' ? (
          <>
            <Button variant="ghost" onClick={() => setDraft({ start: null, end: null })} disabled={!draft.start}>
              Clear dates
            </Button>
            <Button
              onClick={() => {
                setTrip({ start: draft.start, end: draft.end ?? draft.start });
                onOpenChange(false);
              }}
            >
              {draftDays ? `Use ${plural(draftDays, 'day')}` : 'Done'}
            </Button>
          </>
        ) : undefined
      }
    >
      <div className="mb-4 flex gap-1 rounded-xl bg-muted p-1 text-sm font-semibold" role="tablist">
        {(['where', 'when'] as const).map((s) => (
          <button key={s} role="tab" aria-selected={step === s} onClick={() => setStep(s)} className={cn('flex-1 rounded-lg py-2 transition-colors', step === s ? 'bg-surface shadow-sm' : 'text-muted-foreground')}>
            {s === 'where' ? trip.areaName ?? 'Where' : days ? range(trip.start, trip.end) : 'When'}
          </button>
        ))}
      </div>
      {step === 'where' ? (
        <div className="space-y-4">
          <label className="relative block">
            <span className="sr-only">Search hotel, apartment or city</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              autoFocus
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setNotCovered(null);
              }}
              placeholder="Hotel, apartment or city"
              className="h-12 w-full rounded-xl border border-input bg-surface pl-10 pr-10 text-[15px] focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-0"
            />
            {text && (
              <button type="button" onClick={() => setText('')} className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full hover:bg-muted" aria-label="Clear search">
                <X className="size-4" />
              </button>
            )}
          </label>
          {notCovered && (
            <div className="flex gap-3 rounded-xl border border-warning/25 bg-warning-soft p-3.5 text-sm">
              <MapPinOff className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
              <p>
                <strong>Roomsir doesn’t deliver to {notCovered} yet.</strong> Pick one of the cities below to browse what’s available there.
              </p>
            </div>
          )}
          {q.length >= 2 ? (
            <ul className="divide-y rounded-xl border" aria-live="polite">
              {results.isLoading && <li className="p-4 text-sm text-muted-foreground">Searching…</li>}
              {results.data?.results.length === 0 && <li className="p-4 text-sm text-muted-foreground">No matches for “{q}”. Try the city name instead.</li>}
              {results.data?.results.map((r) => (
                <li key={r.type + r.id}>
                  <button type="button" onClick={() => choose(r)} className="flex w-full items-center gap-3 px-3.5 py-3 text-left hover:bg-surface-2">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">{r.type === 'area' ? <MapPin className="size-4" /> : <Building2 className="size-4" />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{r.title}</span>
                      {r.subtitle && <span className="block truncate text-[13px] text-muted-foreground">{r.subtitle}</span>}
                    </span>
                    {r.isPartner && <Badge tone="primary">Partner stay</Badge>}
                    {!r.covered && <Badge tone="warning">Not covered</Badge>}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div>
              <p className="mb-2 text-sm font-semibold text-muted-foreground">Cities we deliver in</p>
              <div className="grid gap-2 sm:grid-cols-3">
                {areas.data?.map((a) => (
                  <button key={a.id} type="button" onClick={() => chooseArea(a)} className={cn('flex items-center justify-between rounded-xl border px-3.5 py-3 text-left hover:border-primary/40', trip.areaId === a.id && 'border-primary bg-accent/20')}>
                    <span>
                      <span className="block font-semibold">{a.name}</span>
                      <span className="text-[13px] text-muted-foreground">{a.countryName}</span>
                    </span>
                    {trip.areaId === a.id && <Check className="size-4 text-primary" />}
                  </button>
                ))}
              </div>
              {results.data?.googleEnabled === false && <p className="mt-3 text-[13px] text-muted-foreground">Can’t find your accommodation? Choose its city — you’ll enter the exact address at checkout and we’ll confirm it’s inside the delivery area.</p>}
            </div>
          )}
        </div>
      ) : (
        <div className="flex justify-center">
          <DateRangePicker start={draft.start} end={draft.end} onChange={(s, e) => setDraft({ start: s, end: e })} />
        </div>
      )}
    </Sheet>
  );
}
