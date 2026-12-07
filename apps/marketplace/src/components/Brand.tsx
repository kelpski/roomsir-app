import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <rect width="100" height="100" rx="24" className="fill-primary" />
      <g fill="none" strokeWidth="7" strokeLinecap="round" className="stroke-primary-foreground">
        <path d="M32 41V30.3a4.4 4.4 0 0 1 4.4-4.4h27.5a4.4 4.4 0 0 1 4.4 4.4V41" />
        <path d="M25.6 53.2A28.8 28.8 0 0 0 75 52.9" />
      </g>
    </svg>
  );
}
export function Logo({ className, to = '/' }: { className?: string; to?: string }) {
  return (
    <Link to={to} className={cn('flex items-center gap-2', className)} aria-label="Roomsir home">
      <Mark className="size-8" />
      <span className="display text-[22px] font-semibold leading-none">roomsir</span>
    </Link>
  );
}
