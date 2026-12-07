import { FULFILLMENT_LABELS, PAYMENT_LABELS, type FulfillmentStatus } from '@roomsir/validation';
import { Badge } from './ui/misc';

const TONE: Record<string, 'neutral' | 'primary' | 'success' | 'warning' | 'danger'> = {
  pending_payment: 'neutral', awaiting_vendor_confirmation: 'warning', confirmed: 'primary', preparing: 'primary', out_for_delivery: 'primary',
  delivered: 'success', active: 'success', awaiting_collection: 'primary', payment_confirmed: 'primary', returned: 'primary', completed: 'neutral', cancelled: 'danger', disputed: 'danger',
};
export function FulfillmentBadge({ status }: { status: string }) {
  return <Badge tone={TONE[status] ?? 'neutral'}>{FULFILLMENT_LABELS[status as FulfillmentStatus] ?? status}</Badge>;
}
export function PaymentBadge({ status }: { status: string }) {
  const tone = status === 'paid' ? 'success' : status === 'failed' || status === 'expired' ? 'danger' : status.includes('refund') ? 'warning' : 'neutral';
  return <Badge tone={tone}>{(PAYMENT_LABELS as Record<string, string>)[status] ?? status}</Badge>;
}
