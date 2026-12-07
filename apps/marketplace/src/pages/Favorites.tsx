import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Heart } from 'lucide-react';
import { api, qs } from '@/lib/api';
import { useMe } from '@/state/auth';
import { useFavoriteIds } from '@/state/favorites';
import { useTrip } from '@/state/trip';
import { useDocumentTitle } from '@/lib/hooks';
import type { Card } from '@/lib/types';
import { CardGrid, CardSkeleton, ProductCard } from '@/components/ProductCard';
import { buttonVariants } from '@/components/ui/button';
import { Empty, Notice, PageTitle } from '@/components/ui/misc';

export default function Favorites() {
  useDocumentTitle('Favorites');
  const { user } = useMe();
  const ids = useFavoriteIds();
  const { query } = useTrip();
  const list = useQuery({
    queryKey: ['favorites', 'list', user?.id ?? 'guest', ids.data, query],
    queryFn: async () => {
      if (user) return (await api<{ products: (Card & { listed: boolean })[] }>(`/favorites${qs({ start: query.start, end: query.end })}`)).products;
      if (!ids.data?.length) return [];
      return (await api<{ products: Card[] }>(`/products${qs({ ids: ids.data.join(','), start: query.start, end: query.end, pageSize: 48 })}`)).products.map((p) => ({ ...p, listed: true }));
    },
    enabled: ids.isSuccess,
  });
  const listed = list.data?.filter((p) => p.listed) ?? [];
  const gone = (list.data?.length ?? 0) - listed.length;
  return (
    <div className="container pt-8">
      <PageTitle title="Favorites">{user ? 'Saved to your account.' : 'Saved on this device. Sign in to keep them across devices.'}</PageTitle>
      {!user && !!ids.data?.length && (
        <Notice className="mb-6" action={<Link to="/sign-in?next=/favorites" className="mt-1 inline-block font-semibold text-primary">Sign in</Link>}>Favorites you save now are added to your account when you sign in.</Notice>
      )}
      {list.isLoading || ids.isLoading ? (
        <CardGrid>{Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}</CardGrid>
      ) : listed.length ? (
        <>
          <CardGrid>{listed.map((p) => <ProductCard key={p.id} p={p} />)}</CardGrid>
          {gone > 0 && <p className="mt-6 text-sm text-muted-foreground">{gone} saved item{gone > 1 ? 's are' : ' is'} no longer listed and hidden here.</p>}
        </>
      ) : (
        <Empty icon={Heart} title="Nothing saved yet" action={<Link to="/search" className={buttonVariants()}>Browse rentals</Link>}>Tap the heart on any item to keep it here while you plan your trip.</Empty>
      )}
    </div>
  );
}
