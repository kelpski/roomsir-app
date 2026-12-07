import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { rentalDays, unitRentalPrice, type PricingConfig } from '@roomsir/validation';

/** The trip ("stay pass") drives location coverage, availability and the
 * stay price shown on every card. Persisted locally; never sent anywhere
 * except as query parameters to the catalogue. */
export type Trip = {
  areaId: string | null;
  areaName: string | null;
  timezone: string | null;
  hotelId: string | null;
  hotelName: string | null;
  placeLabel: string | null; // accommodation found via address search (not in our hotel list)
  placeAddress: string | null;
  lat: number | null;
  lng: number | null;
  start: string | null;
  end: string | null;
};
const EMPTY: Trip = { areaId: null, areaName: null, timezone: null, hotelId: null, hotelName: null, placeLabel: null, placeAddress: null, lat: null, lng: null, start: null, end: null };
const KEY = 'rs.trip';

type Ctx = {
  trip: Trip;
  setTrip: (patch: Partial<Trip>) => void;
  clearTrip: () => void;
  days: number | null;
  hasDates: boolean;
  stayPrice: (p: PricingConfig, minDays?: number) => number | null;
  query: { area?: string; hotel?: string; start?: string; end?: string };
};
const TripContext = createContext<Ctx | null>(null);

function load(): Trip {
  try {
    const t = { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } as Trip;
    // Drop dates that are already in the past.
    const today = new Date().toISOString().slice(0, 10);
    if (t.start && t.start < today) return { ...t, start: null, end: null };
    return t;
  } catch {
    return EMPTY;
  }
}

export function TripProvider({ children }: { children: ReactNode }) {
  const [trip, setState] = useState<Trip>(load);
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(trip));
  }, [trip]);
  const setTrip = useCallback((patch: Partial<Trip>) => setState((t) => ({ ...t, ...patch })), []);
  const clearTrip = useCallback(() => setState(EMPTY), []);
  const days = trip.start && trip.end ? rentalDays(trip.start, trip.end) : null;
  const value = useMemo<Ctx>(
    () => ({
      trip,
      setTrip,
      clearTrip,
      days,
      hasDates: days != null && days > 0,
      stayPrice: (p, minDays = 1) => (days && days >= minDays ? unitRentalPrice(p, days).amount : null),
      query: { area: trip.areaId ?? undefined, hotel: trip.hotelId ?? undefined, start: trip.start ?? undefined, end: trip.end ?? undefined },
    }),
    [trip, setTrip, clearTrip, days],
  );
  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
}

export function useTrip() {
  const c = useContext(TripContext);
  if (!c) throw new Error('TripProvider missing');
  return c;
}
