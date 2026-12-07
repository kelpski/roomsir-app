import { DayPicker, type DateRange as R } from 'react-day-picker';
import 'react-day-picker/style.css';
import { addDays, parseISO } from 'date-fns';
import { toIso } from '@/lib/format';
import { useMediaQuery } from '@/lib/hooks';

/** Inclusive rental range: picking 12 → 14 Dec is 3 rental days. */
export function DateRangePicker({ start, end, onChange, minDate, maxDate, disabledDates, months }: {
  start: string | null; end: string | null; onChange: (s: string | null, e: string | null) => void;
  minDate?: string; maxDate?: string; disabledDates?: string[]; months?: number;
}) {
  const desktop = useMediaQuery('(min-width: 768px)');
  const from = start ? parseISO(start) : undefined;
  const to = end ? parseISO(end) : undefined;
  const today = new Date();
  const min = minDate ? parseISO(minDate) : today;
  const max = maxDate ? parseISO(maxDate) : addDays(today, 365);
  const blocked = (disabledDates ?? []).map((d) => parseISO(d));
  return (
    <DayPicker
      className="rs-rdp"
      mode="range"
      min={0}
      numberOfMonths={months ?? (desktop ? 2 : 1)}
      weekStartsOn={1}
      defaultMonth={from ?? min}
      startMonth={min}
      endMonth={max}
      selected={{ from, to } as R}
      disabled={[{ before: min }, { after: max }, ...blocked]}
      excludeDisabled
      onSelect={(r) => onChange(r?.from ? toIso(r.from) : null, r?.to ? toIso(r.to) : r?.from ? toIso(r.from) : null)}
    />
  );
}
