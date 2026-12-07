import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Notice, Spinner } from '@/components/ui/misc';

/** Stripe redirects here. We confirm the session server-side before showing
 * a confirmation — the webhook remains the source of truth either way. */
export default function CheckoutComplete() {
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const sessionId = sp.get('session_id');
  const orderId = sp.get('order');
  const access = sp.get('access');
  useEffect(() => {
    if (!sessionId) return setError('This link is missing payment details.');
    let tries = 0;
    const run = () =>
      api<{ orderId: string }>('/checkout/verify', { body: { sessionId } })
        .then((r) => {
          qc.invalidateQueries({ queryKey: ['cart'] });
          navigate(`/orders/${r.orderId}${access ? `?access=${access}` : ''}`, { replace: true });
        })
        .catch((e) => {
          if (++tries < 4) setTimeout(run, 1500 * tries);
          else setError(errorMessage(e));
        });
    run();
  }, [sessionId]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="container grid min-h-[50vh] max-w-lg place-items-center">
      {error ? (
        <div className="w-full">
          <Notice tone="warning" title="We couldn’t confirm your payment yet">
            {error} If you were charged, your booking will appear in My rentals within a few minutes and you’ll get an email.
          </Notice>
          <div className="mt-4 flex gap-2">
            {orderId && <Link to={`/orders/${orderId}${access ? `?access=${access}` : ''}`}><Button variant="secondary">Check order status</Button></Link>}
            <Link to="/support"><Button variant="ghost">Contact support</Button></Link>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 text-center">
          <Spinner className="size-8" />
          <p className="font-semibold">Confirming your payment…</p>
          <p className="text-sm text-muted-foreground">Please don’t close this page.</p>
        </div>
      )}
    </div>
  );
}
