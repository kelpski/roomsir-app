import { Component, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Header } from './Header';
import { TabBar } from './TabBar';
import { Button } from './ui/button';
import { Spinner } from './ui/misc';
import { getConsent, setConsent, track } from '@/lib/analytics';
import { useFavoriteMerge } from '@/state/favorites';
import { Logo } from './Brand';

export function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export function PageFallback() {
  return (
    <div className="grid min-h-[50vh] place-items-center">
      <Spinner />
    </div>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    const chunk = /dynamically imported module|Loading chunk/i.test(this.state.error.message);
    return (
      <div className="container grid min-h-[60vh] place-items-center text-center">
        <div className="max-w-sm">
          <h1 className="display text-3xl font-semibold">{chunk ? 'A new version is available' : 'This page didn’t load'}</h1>
          <p className="mt-2 text-muted-foreground">{chunk ? 'Reload to get the latest version of Roomsir.' : 'Something went wrong while showing this page. Reloading usually fixes it.'}</p>
          <Button className="mt-6" onClick={() => location.reload()}>Reload page</Button>
        </div>
      </div>
    );
  }
}

function CookieBanner() {
  const [open, setOpen] = useState(() => !getConsent());
  if (!open) return null;
  const decide = (v: boolean) => {
    setConsent(v);
    setOpen(false);
    if (v) track('marketplace_visit');
  };
  return (
    <div role="dialog" aria-label="Cookie preferences" className="fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-50 mx-auto max-w-xl rounded-2xl border bg-surface p-4 shadow-pop md:bottom-5">
      <p className="text-sm leading-relaxed">
        We use essential cookies to keep you signed in and remember your cart. With your permission we also measure anonymous usage to improve Roomsir.{' '}
        <Link to="/legal/cookies" className="font-semibold text-primary underline-offset-2 hover:underline">Cookie policy</Link>
      </p>
      <div className="mt-3 flex gap-2">
        <Button size="sm" onClick={() => decide(true)}>Allow analytics</Button>
        <Button size="sm" variant="secondary" onClick={() => decide(false)}>Essential only</Button>
      </div>
    </div>
  );
}

function Footer() {
  return (
    <footer className="mt-20 hidden border-t bg-surface md:block">
      <div className="container grid gap-8 py-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-sm text-muted-foreground">Rent what you need for your stay — delivered to your accommodation and collected when you’re done.</p>
        </div>
        <FooterCol title="Rent" links={[['Browse everything', '/search'], ['My rentals', '/rentals'], ['Favorites', '/favorites']]} />
        <FooterCol title="Partners" links={[['Rent out your equipment', '/vendor/apply'], ['Vendor dashboard', '/vendor'], ['Vendor terms', '/legal/vendor-terms']]} />
        <FooterCol title="Help" links={[['Support', '/support'], ['Cancellation policy', '/legal/cancellation'], ['Delivery & returns', '/legal/delivery-returns'], ['Terms', '/legal/terms'], ['Privacy', '/legal/privacy']]} />
      </div>
      <div className="container border-t py-5 text-xs text-muted-foreground">© {new Date().getFullYear()} Roomsir. Prices include VAT where applicable.</div>
    </footer>
  );
}
function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <p className="text-sm font-bold">{title}</p>
      <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
        {links.map(([l, h]) => (
          <li key={h}><Link to={h} className="hover:text-foreground">{l}</Link></li>
        ))}
      </ul>
    </div>
  );
}

export function CustomerLayout() {
  useFavoriteMerge();
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2">Skip to content</a>
      <Header />
      <main id="main" className="flex-1 pb-24 md:pb-0">
        <ErrorBoundary>
          <Suspense fallback={<PageFallback />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      <Footer />
      <TabBar />
      <CookieBanner />
    </div>
  );
}
