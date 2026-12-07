import { one, q } from '../db';

export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Finds the active service area whose delivery radius covers a point. */
export async function areaForPoint(lat: number, lng: number) {
  const areas = await q<any>('SELECT * FROM service_areas WHERE is_active');
  let best: any = null;
  for (const a of areas) {
    const d = haversineKm(lat, lng, a.center_lat, a.center_lng);
    if (d <= Number(a.radius_km) && (!best || d < best.distance)) best = { ...a, distance: d };
  }
  return best;
}

/** Validates that a delivery target lies inside the given area. */
export async function validateDeliveryTarget(input: { serviceAreaId: string; hotelId?: string | null; lat?: number | null; lng?: number | null }) {
  const area = await one<any>('SELECT * FROM service_areas WHERE id=$1 AND is_active', [input.serviceAreaId]);
  if (!area) return { ok: false as const, message: 'Roomsir does not deliver to this location yet.' };
  if (input.hotelId) {
    const h = await one<any>('SELECT * FROM hotels WHERE id=$1 AND is_active', [input.hotelId]);
    if (!h || h.service_area_id !== area.id) return { ok: false as const, message: 'This accommodation is outside the selected delivery area.' };
    return { ok: true as const, area, hotel: h };
  }
  if (input.lat != null && input.lng != null) {
    const d = haversineKm(input.lat, input.lng, area.center_lat, area.center_lng);
    if (d > Number(area.radius_km)) return { ok: false as const, message: `This address is ${d.toFixed(1)} km from ${area.name}, outside our delivery zone.` };
  }
  return { ok: true as const, area, hotel: null };
}
