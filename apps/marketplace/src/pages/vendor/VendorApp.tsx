import { Suspense, lazy, useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeftRight, Bell, Boxes, CalendarRange, ChevronDown, LayoutDashboard, Menu as MenuIcon, Package, Receipt, Settings, ShoppingBag, X } from 'lucide-react';
import { api, errorMessage, setActiveVendor } from '@/lib/api';
import { useMe } from '@/state/auth';
import { cn } from '@/lib/utils';
import { Mark } from '@/components/Brand';
import { CountDot, useUnread } from '@/components/Header';
import { ErrorBoundary, PageFallback } from '@/components/Layout';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from '@/components/ui/overlay';
import { Empty } from '@/components/ui/misc';
import { Button, buttonVariants } from '@/components/ui/button';
import { VendorContext, type VendorCtx } from './shared';

const Apply = lazy(() => import('./Apply'));
const Overview = lazy(() => import('./Overview'));
const Orders = lazy(() => import('./Orders'));
const OrderDetail = lazy(() => import('./OrderDetail'));
const Products = lazy(() => import('./Products'));
const ProductEditor = lazy(() => import('./ProductEditor'));
const Inventory = lazy(() => import('./Inventory'));
const Calendar = lazy(() => import('./Calendar'));
const Finances = lazy(() => import('./Finances'));
const SettingsPage = lazy(() => import('./Settings'));
const VendorNotifications = lazy(() => import('./VendorNotifications'));

const NAV = [
  { to: '/vendor', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/vendor/orders', label: 'Orders', icon: ShoppingBag },
  { to: '/vendor/products', label: 'Products', icon: Package },
  { to: '/vendor/inventory', label: 'Inventory', icon: Boxes },
  { to: '/vendor/calendar', label: 'Calendar', icon: CalendarRange },
  { to: '/vendor/finances', label: 'Finances', icon: Receipt },
  { to: '/vendor/settings', label: 'Settings', icon: Settings },
];

export default function VendorApp() {
  const { user, loading } = useMe();
  const { pathname } = useLocation();
  const qc = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(() => localStorage.getItem('rs.vendor'));
  const vendors = user?.vendors ?? [];
  const active: VendorCtx | undefined = vendors.find((v) => v.id === activeId) ?? vendors[0];
  setActiveVendor(active?.id ?? null);
  useEffect(() => {
    if (active) localStorage.setItem('rs.vendor', active.id);
  }, [active?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <PageFallback />;
  if (!user) return <Navigate to={`/sign-in?next=${encodeURIComponent(pathname)}`} replace />;
  const isApply = pathname.startsWith('/vendor/apply');
  if (!active || isApply || active.status === 'draft' || active.status === 'rejected') {
    return (
      <SimpleShell>
        {!isApply && <PendingInvites onAccepted={(id) => { localStorage.setItem('rs.vendor', id); setActiveId(id); }} />}
        <Suspense fallback={<PageFallback />}>
          <Apply />
        </Suspense>
      </SimpleShell>
    );
  }
  const switchTo = (id: string) => {
    setActiveId(id);
    setActiveVendor(id);
    qc.removeQueries({ predicate: (q) => String(q.queryKey[0]).startsWith('v:') });
  };
  return (
    <VendorContext.Provider value={active}>
      <Shell vendors={vendors} active={active} onSwitch={switchTo}>
        <ErrorBoundary>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route index element={<Overview />} />
              <Route path="orders" element={<Orders />} />
              <Route path="orders/:orderId" element={<OrderDetail />} />
              <Route path="products" element={<Products />} />
              <Route path="products/new" element={<ProductEditor />} />
              <Route path="products/:id" element={<ProductEditor />} />
              <Route path="inventory" element={<Inventory />} />
              <Route path="calendar" element={<Calendar />} />
              <Route path="finances" element={<Finances />} />
              <Route path="settings/*" element={<SettingsPage />} />
              <Route path="notifications" element={<VendorNotifications />} />
              <Route path="*" element={<Empty title="Page not found" action={<Link to="/vendor" className={buttonVariants()}>Vendor overview</Link>} />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </Shell>
    </VendorContext.Provider>
  );
}

function SimpleShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="border-b bg-surface pt-safe">
        <div className="container flex h-16 items-center justify-between">
          <Link to="/" className="flex items-center gap-2"><Mark className="size-8" /><span className="display text-xl font-semibold">roomsir</span><span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-bold text-muted-foreground">Vendors</span></Link>
          <Link to="/" className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"><ArrowLeftRight className="size-4" /> Back to renting</Link>
        </div>
      </header>
      <main className="pb-16">{children}</main>
    </div>
  );
}

function Shell({ vendors, active, onSwitch, children }: { vendors: VendorCtx[]; active: VendorCtx; onSwitch: (id: string) => void; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const unread = useUnread();
  const navigate = useNavigate();
  useEffect(() => setOpen(false), [pathname]);
  const nav = (
    <nav className="flex flex-col gap-0.5 p-3" aria-label="Vendor">
      {NAV.map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cn('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors', isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
          <n.icon className="size-[18px]" /> {n.label}
        </NavLink>
      ))}
    </nav>
  );
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r bg-surface md:flex">
        <div className="flex h-16 items-center gap-2 border-b px-4">
          <Mark className="size-8" />
          <span className="display text-xl font-semibold">roomsir</span>
          <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-bold text-muted-foreground">Vendor</span>
        </div>
        <VendorSwitcher vendors={vendors} active={active} onSwitch={onSwitch} />
        {nav}
        <div className="mt-auto border-t p-3">
          <Link to="/" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"><ArrowLeftRight className="size-[18px]" /> Switch to renting</Link>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/90 px-4 pt-safe backdrop-blur md:h-16 md:px-8">
          <button className="grid size-10 place-items-center rounded-full hover:bg-muted md:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><MenuIcon className="size-5" /></button>
          <p className="truncate font-bold md:hidden">{active.name}</p>
          {active.status === 'suspended' && <span className="rounded-full bg-danger-soft px-2.5 py-1 text-xs font-bold text-danger">Suspended</span>}
          {active.status === 'pending' && <Link to="/vendor/apply" className="hidden rounded-full bg-warning-soft px-2.5 py-1 text-xs font-bold text-warning sm:inline">Application under review — you can draft products</Link>}
          <button onClick={() => navigate('/vendor/notifications')} className="relative ml-auto grid size-10 place-items-center rounded-full hover:bg-muted" aria-label="Vendor notifications">
            <Bell className="size-5" />
            <CountDot n={unread.data?.vendor} />
          </button>
        </header>
        <main className="px-4 py-6 pb-24 md:px-8 md:py-8">{children}</main>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal aria-label="Vendor menu">
          <div className="absolute inset-0 bg-[hsl(var(--shadow)/0.45)]" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 flex-col bg-surface pt-safe shadow-pop">
            <div className="flex h-14 items-center justify-between border-b px-4">
              <span className="display text-xl font-semibold">roomsir</span>
              <button onClick={() => setOpen(false)} className="grid size-9 place-items-center rounded-full hover:bg-muted" aria-label="Close menu"><X className="size-5" /></button>
            </div>
            <VendorSwitcher vendors={vendors} active={active} onSwitch={onSwitch} />
            {nav}
            <Link to="/" className="mx-3 mt-auto mb-4 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-muted pb-safe"><ArrowLeftRight className="size-[18px]" /> Switch to renting</Link>
          </div>
        </div>
      )}
    </div>
  );
}

function VendorSwitcher({ vendors, active, onSwitch }: { vendors: VendorCtx[]; active: VendorCtx; onSwitch: (id: string) => void }) {
  const box = (
    <span className="flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent/40 text-sm font-bold text-primary dark:bg-accent">{active.name[0]}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold">{active.name}</span>
        <span className="block text-[12px] capitalize text-muted-foreground">{active.role}</span>
      </span>
      {vendors.length > 1 && <ChevronDown className="size-4 text-muted-foreground" />}
    </span>
  );
  if (vendors.length < 2) return <div className="px-3 pt-3">{box}</div>;
  return (
    <div className="px-3 pt-3">
      <Menu>
        <MenuTrigger className="w-full">{box}</MenuTrigger>
        <MenuContent align="start" className="w-[224px]">
          <MenuLabel>Vendor accounts</MenuLabel>
          {vendors.map((v) => <MenuItem key={v.id} onSelect={() => onSwitch(v.id)}>{v.name}</MenuItem>)}
        </MenuContent>
      </Menu>
    </div>
  );
}

/** Team invitations addressed to the signed-in user's email. */
function PendingInvites({ onAccepted }: { onAccepted: (vendorId: string) => void }) {
  const qc = useQueryClient();
  const inv = useQuery({ queryKey: ['my-invitations'], queryFn: () => api<{ invitations: { id: string; role: string; vendorName: string }[] }>('/vendor/invitations').then((r) => r.invitations) });
  const [busy, setBusy] = useState<string | null>(null);
  if (!inv.data?.length) return null;
  const accept = async (id: string) => {
    setBusy(id);
    try {
      const r = await api<{ vendorId: string }>(`/vendor/invitations/${id}/accept`, { method: 'POST' });
      await qc.invalidateQueries({ queryKey: ['me'] });
      onAccepted(r.vendorId);
      toast.success('You’ve joined the team');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="mx-auto mb-6 max-w-2xl space-y-2">
      {inv.data.map((i) => (
        <div key={i.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/30 bg-accent/15 p-4">
          <p className="min-w-0 flex-1 text-sm"><span className="font-semibold">{i.vendorName}</span> invited you to join as {i.role}.</p>
          <Button size="sm" loading={busy === i.id} onClick={() => accept(i.id)}>Join {i.vendorName}</Button>
        </div>
      ))}
    </div>
  );
}
