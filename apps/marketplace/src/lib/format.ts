import { formatMoney } from '@roomsir/validation';
import { format, parseISO } from 'date-fns';

export const money = (minor: number | null | undefined, currency = 'EUR') => (minor == null ? '—' : formatMoney(minor, currency));

export function shortDate(iso: string | null | undefined) {
  if (!iso) return '';
  return format(parseISO(iso), 'd MMM');
}
export function longDate(iso: string | null | undefined) {
  if (!iso) return '';
  return format(parseISO(iso), 'EEE d MMM yyyy');
}
export function dateTime(iso: string | null | undefined) {
  if (!iso) return '';
  return format(new Date(iso), 'd MMM yyyy, HH:mm');
}
export function range(start?: string | null, end?: string | null) {
  if (!start || !end) return '';
  const s = parseISO(start);
  const e = parseISO(end);
  if (s.getFullYear() !== e.getFullYear()) return `${format(s, 'd MMM yyyy')} – ${format(e, 'd MMM yyyy')}`;
  if (s.getMonth() === e.getMonth()) return `${format(s, 'd')}–${format(e, 'd MMM')}`;
  return `${format(s, 'd MMM')} – ${format(e, 'd MMM')}`;
}
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const toIso = (d: Date) => format(d, 'yyyy-MM-dd');
