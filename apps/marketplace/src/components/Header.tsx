import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bell, Heart, LogOut, Moon, Package, Search, ShoppingBag, Store, Sun, User, Monitor, LifeBuoy, Receipt } from 'lucide-react';
import { api } from '@/lib/api';
import { useMe, useAuthActions } from '@/state/auth';
import { useCart } from '@/state/cart';
import { useTheme } from '@/state/theme';
import { cn } from '@/lib/utils';
import { Logo } from './Brand';
import { StayPass, TripEditor } from './Trip';
import { Button, buttonVariants } from './ui/button';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from './ui/overlay';

export function useUnread() {
  const { user } = useMe();
  return useQuery({ queryKey: ['notifications', 'unread'], queryFn: () => api<{ customer: number; vendor: number }>('/account/notifications/unread'), enabled: !!user, refetchInterval: 60_000 });
}

export function CountDot({ n, className }: { n?: number; className?: string }) {
  if (!n) return null;
  return <span className={cn('absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground ring-2 ring-background tabular', className)}>{n > 99 ? '99+' : n}</span>;
}

export function useTripEditor() {
  const [state, setState] = useState<{ open: boolean; step: 'where' | 'when' }>({ open: false, step: 'where' });
  return {
    open: (step: 'where' | 'when') => setState({ open: true, step }),
    element: <TripEditor open={state.open} step={state.step} onOpenChange={(o) => setState((s) => ({ ...s, open: o }))} />,
  };
}

export function Header() {
  const { user } = useMe();
  const cart = useCart();
  const unread = useUnread();
  const editor = useTripEditor();
  const navigate = useNavigate();
  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 pt-safe backdrop-blur-md">
      <div className="container flex h-16 items-center gap-4 md:h-[72px]">
        <Logo className="shrink-0" />
        <StayPass onOpen={editor.open} className="hidden max-w-md flex-1 md:flex" />
        <nav className="ml-auto hidden items-center gap-1 md:flex" aria-label="Main">
          <NavLink to="/search" className={({ isActive }) => cn(buttonVariants({ variant: 'ghost', size: 'sm' }), isActive && 'bg-muted')}>
            <Search /> Browse
          </NavLink>
          <NavLink to="/rentals" className={({ isActive }) => cn(buttonVariants({ variant: 'ghost', size: 'sm' }), isActive && 'bg-muted')}>
            <Package /> My rentals
          </NavLink>
          <Link to="/favorites" className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }))} aria-label="Favorites">
            <Heart className="size-5" />
          </Link>
          {user && (
            <Link to="/notifications" className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'relative')} aria-label={`Notifications${unread.data?.customer ? `, ${unread.data.customer} unread` : ''}`}>
              <Bell className="size-5" />
              <CountDot n={unread.data?.customer} />
            </Link>
          )}
        </nav>
        <Link to="/cart" className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'relative ml-auto md:ml-0')} aria-label={`Cart${cart.data?.count ? `, ${cart.data.count} items` : ''}`}>
          <ShoppingBag className="size-5" />
          <CountDot n={cart.data?.count} />
        </Link>
        <div className="hidden md:block">{user ? <AccountMenu /> : <Button size="sm" onClick={() => navigate('/sign-in')}>Sign in</Button>}</div>
      </div>
      <div className="container pb-3 md:hidden">
        <StayPass onOpen={editor.open} compact />
      </div>
      {editor.element}
    </header>
  );
}

export function AccountMenu() {
  const { user } = useMe();
  const { signOut } = useAuthActions();
  const [theme, setTheme] = useTheme();
  const navigate = useNavigate();
  if (!user) return null;
  const vendor = user.vendors[0];
  const initials = (user.fullName ?? user.email).split(/\s+/).map((s) => s[0]).join('').slice(0, 2).toUpperCase();
  return (
    <Menu>
      <MenuTrigger className="grid size-10 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground" aria-label="Account menu">
        {initials}
      </MenuTrigger>
      <MenuContent>
        <MenuLabel>{user.email}</MenuLabel>
        <MenuItem onSelect={() => navigate('/account')}><User /> Account</MenuItem>
        <MenuItem onSelect={() => navigate('/rentals')}><Package /> My rentals</MenuItem>
        <MenuItem onSelect={() => navigate('/account/receipts')}><Receipt /> Receipts</MenuItem>
        <MenuItem onSelect={() => navigate('/support')}><LifeBuoy /> Help & support</MenuItem>
        <MenuSeparator />
        {vendor ? (
          <MenuItem onSelect={() => navigate('/vendor')}><Store /> Switch to vendor mode</MenuItem>
        ) : (
          <MenuItem onSelect={() => navigate('/vendor/apply')}><Store /> Rent out your equipment</MenuItem>
        )}
        <MenuSeparator />
        <div className="flex items-center justify-between px-2.5 py-1.5 text-sm">
          <span>Theme</span>
          <div className="flex rounded-lg bg-muted p-0.5">
            {([['light', Sun], ['system', Monitor], ['dark', Moon]] as const).map(([t, I]) => (
              <button key={t} onClick={() => setTheme(t)} aria-label={`${t} theme`} aria-pressed={theme === t} className={cn('grid size-7 place-items-center rounded-md', theme === t && 'bg-surface shadow-sm')}>
                <I className="size-3.5" />
              </button>
            ))}
          </div>
        </div>
        <MenuSeparator />
        <MenuItem onSelect={async () => { await signOut(); navigate('/'); }}><LogOut /> Sign out</MenuItem>
      </MenuContent>
    </Menu>
  );
}
