import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FlaskConical } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { money } from '@/lib/format';
import type { Order } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Notice, Panel } from '@/components/ui/misc';
import { useDocumentTitle } from '@/lib/hooks';

/** Development-only payment simulator. The backend refuses these calls
 * unless PAYMENTS_MODE=dev, and production cannot run in that mode. */
export default function TestPayment() {
  useDocumentTitle('Test payment');
  const { orderId, extensionId } = useParams();
  const [sp] = useSearchParams();
  const access = sp.get('access');
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<'pay' | 'fail' | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const order = useQuery({
    queryKey: ['order', orderId, access],
    queryFn: () => api<{ order: Order }>(`/orders/${orderId}${access ? `?access=${access}` : ''}`).then((r) => r.order),
    enabled: !!orderId,
  });
  const pay = async (outcome: 'pay' | 'fail') => {
    setBusy(outcome);
    setMsg(null);
    try {
      if (extensionId) {
        const r = await api<{ orderId: string }>(`/checkout/test-payment/extension/${extensionId}`, { method: 'POST' });
        if (outcome === 'pay') return navigate(`/rentals/${r.orderId}?extension=paid`, { replace: true });
      }
      const r = await api<{ orderId: string; status: string; failed?: boolean }>(`/checkout/test-payment/${orderId}?${new URLSearchParams({ ...(access ? { access } : {}), ...(outcome === 'fail' ? { outcome: 'fail' } : {}) })}`, { method: 'POST' });
      if (r.failed) return setMsg('Simulated a declined card. Nothing was charged — you can try again or go back to checkout.');
      qc.invalidateQueries({ queryKey: ['cart'] });
      navigate(`/orders/${r.orderId}${access ? `?access=${access}` : ''}`, { replace: true });
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="container max-w-lg pt-10">
      <Panel className="p-6">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-warning-soft text-warning"><FlaskConical className="size-5" /></span>
          <div>
            <h1 className="text-lg font-bold">Test payment</h1>
            <p className="text-sm text-muted-foreground">Stripe is not connected in this environment.</p>
          </div>
        </div>
        <Notice tone="warning" className="mt-5">No real card is charged. This page exists only in development so the full booking flow can be tested.</Notice>
        {order.data && (
          <dl className="mt-5 space-y-1.5 text-sm tabular">
            <div className="flex justify-between"><dt>Order</dt><dd className="font-semibold">{order.data.number}</dd></div>
            <div className="flex justify-between"><dt>Amount</dt><dd className="font-semibold">{money(order.data.totals?.total, order.data.currency)}</dd></div>
          </dl>
        )}
        {extensionId && <p className="mt-5 text-sm">Rental extension payment.</p>}
        {msg && <Notice tone="danger" className="mt-5">{msg}</Notice>}
        <div className="mt-6 flex flex-wrap gap-2">
          <Button loading={busy === 'pay'} disabled={!!busy} onClick={() => pay('pay')}>Simulate successful payment</Button>
          {!extensionId && <Button variant="secondary" loading={busy === 'fail'} disabled={!!busy} onClick={() => pay('fail')}>Simulate declined card</Button>}
          <Button variant="ghost" onClick={() => (extensionId ? navigate(-1) : navigate(`/checkout?cancelled=${orderId}`))}>Cancel</Button>
        </div>
      </Panel>
    </div>
  );
}
