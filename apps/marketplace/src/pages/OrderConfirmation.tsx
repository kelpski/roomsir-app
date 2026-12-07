import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { useMe } from '@/state/auth';
import { useDocumentTitle } from '@/lib/hooks';
import type { Order } from '@/lib/types';
import { Button, buttonVariants } from '@/components/ui/button';
import { Empty, Skeleton } from '@/components/ui/misc';
import { DeliveryCard, FulfillmentHeader, ItemList, Schedule, TotalsCard } from '@/components/OrderParts';

export default function OrderConfirmation() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const access = sp.get('access');
  const { user } = useMe();
  const o = useQuery({
    queryKey: ['order', id, access],
    queryFn: () => api<{ order: Order }>(`/orders/${id}${access ? `?access=${access}` : ''}`).then((r) => r.order),
    refetchInterval: (q) => (q.state.data?.paymentStatus === 'pending' ? 3000 : false),
  });
  useDocumentTitle(o.data ? `Order ${o.data.number}` : 'Order');
  if (o.isLoading) return <div className="container max-w-3xl pt-10"><Skeleton className="h-64" /></div>;
  if (!o.data) return <Empty title="Order not found">Open the link from your confirmation email, or sign in to see your rentals.</Empty>;
  const order = o.data;
  const paid = order.paymentStatus === 'paid' || order.paymentStatus.includes('refund');
  const pending = order.paymentStatus === 'pending';
  const awaitingVendor = order.fulfillments.some((f) => f.status === 'awaiting_vendor_confirmation');
  return (
    <div className="container max-w-3xl pt-10">
      <div className="text-center">
        {paid ? <CheckCircle2 className="mx-auto size-12 text-success" /> : pending ? <Clock className="mx-auto size-12 text-warning" /> : <XCircle className="mx-auto size-12 text-danger" />}
        <h1 className="display mt-4 text-3xl font-semibold md:text-4xl">{paid ? 'You’re booked' : pending ? 'Waiting for payment' : 'Payment didn’t go through'}</h1>
        <p className="mx-auto mt-2 max-w-md text-muted-foreground">
          {paid
            ? awaitingVendor
              ? `Order ${order.number}. Some items need the vendor to confirm — we’ll email you as soon as they do (usually within a few hours).`
              : `Order ${order.number}. A confirmation is on its way to ${order.customer?.email ?? 'your inbox'}.`
            : pending
              ? 'This updates automatically once your bank confirms the payment.'
              : 'Nothing was charged. Your items may still be in your cart.'}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {user && paid && <Link to={`/rentals/${order.id}`} className={buttonVariants()}>Manage this rental</Link>}
          {!paid && !pending && <Link to="/cart" className={buttonVariants()}>Back to cart</Link>}
          <Link to="/search"><Button variant="secondary">Keep browsing</Button></Link>
        </div>
        {!user && paid && <p className="mt-4 text-sm text-muted-foreground"><Link to={`/sign-up?email=${encodeURIComponent(order.customer?.email ?? '')}`} className="font-semibold text-primary">Create an account</Link> with the same email to manage, extend or cancel this rental.</p>}
      </div>
      <div className="mt-10 space-y-4">
        {order.fulfillments.map((f) => (
          <div key={f.id} className="rounded-2xl border bg-surface p-5">
            <FulfillmentHeader f={f} />
            <Schedule f={f} />
            <ItemList f={f} currency={order.currency} />
          </div>
        ))}
        <div className="grid gap-4 md:grid-cols-2">
          <DeliveryCard o={order} />
          <TotalsCard o={order} />
        </div>
      </div>
    </div>
  );
}
