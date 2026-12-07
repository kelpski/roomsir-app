import { NavLink, useLocation } from 'react-router-dom';
import { Compass, Heart, Package, Search, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useMe } from '@/state/auth';
import { CountDot, useUnread } from './Header';

const TABS = [
  { to: '/', label: 'Explore', icon: Compass, match: (p: string) => p === '/' || p.startsWith('/p/') || p.startsWith('/v/') },
  { to: '/search', label: 'Search', icon: Search, match: (p: string) => p.startsWith('/search') },
  { to: '/favorites', label: 'Favorites', icon: Heart, match: (p: string) => p.startsWith('/favorites') },
  { to: '/rentals', label: 'Rentals', icon: Package, match: (p: string) => p.startsWith('/rentals') },
  { to: '/account', label: 'Profile', icon: User, match: (p: string) => p.startsWith('/account') || p.startsWith('/notifications') || p.startsWith('/sign-') },
];

/** Mobile bottom navigation. Each tab remembers the last path visited inside it. */
const memory = new Map<string, string>();
export function TabBar() {
  const { pathname, search } = useLocation();
  const { user } = useMe();
  const unread = useUnread();
  const active = TABS.find((t) => t.match(pathname));
  if (active) memory.set(active.to, pathname + search);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-surface/95 pb-safe backdrop-blur-md md:hidden" aria-label="Primary">
      <ul className="grid grid-cols-5">
        {TABS.map((t) => {
          const on = active?.to === t.to;
          const to = on ? t.to : memory.get(t.to) ?? t.to;
          return (
            <li key={t.to}>
              <NavLink to={to} className={cn('relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold', on ? 'text-primary' : 'text-muted-foreground')} aria-current={on ? 'page' : undefined}>
                <span className="relative">
                  <t.icon className={cn('size-[22px]', on && 'stroke-[2.4]')} aria-hidden />
                  {t.to === '/account' && user && <CountDot n={unread.data?.customer} className="-right-2" />}
                </span>
                {t.label}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
