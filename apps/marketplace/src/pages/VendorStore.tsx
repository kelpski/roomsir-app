import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Store } from 'lucide-react';
import { api } from '@/lib/api';
import { useProducts } from '@/lib/queries';
import { useTrip } from '@/state/trip';
import { useDocumentTitle } from '@/lib/hooks';
import { CardGrid, CardSkeleton, ProductCard, Rating } from '@/components/ProductCard';
import { Empty } from '@/components/ui/misc';

export default function VendorStore() {
  const { slug } = useParams();
  const { query } = useTrip();
  const v = useQuery({ queryKey: ['vendor', slug], queryFn: () => api<{ vendor: { id: string; name: string; slug: string; description: string | null; logoUrl: string | null; since: string; ratingAvg: number | null; ratingCount: number } }>(`/vendors/${slug}`).then((r) => r.vendor) });
  const products = useProducts({ ...query, area: undefined, vendor: slug, pageSize: 48 });
  useDocumentTitle(v.data?.name);
  if (v.isError) return <Empty icon={Store} title="Vendor not found" action={<Link to="/search" className="font-semibold text-primary">Browse rentals</Link>} />;
  return (
    <div className="container pt-8">
      <div className="flex items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl border bg-surface">
          {v.data?.logoUrl ? <img src={v.data.logoUrl} alt="" className="size-full object-cover" /> : <Store className="size-6 text-primary" />}
        </span>
        <div>
          <h1 className="display text-3xl font-semibold">{v.data?.name ?? '…'}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            {v.data && <span>On Roomsir since {format(new Date(v.data.since), 'MMMM yyyy')}</span>}
            {v.data && <Rating avg={v.data.ratingAvg} count={v.data.ratingCount} />}
          </div>
        </div>
      </div>
      {v.data?.description && <p className="mt-4 max-w-2xl text-muted-foreground">{v.data.description}</p>}
      <h2 className="mb-5 mt-10 text-lg font-bold">All items</h2>
      {products.isLoading ? (
        <CardGrid>{Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}</CardGrid>
      ) : products.data?.products.length ? (
        <CardGrid>{products.data.products.map((p) => <ProductCard key={p.id} p={p} />)}</CardGrid>
      ) : (
        <Empty title="No items listed right now" />
      )}
    </div>
  );
}
