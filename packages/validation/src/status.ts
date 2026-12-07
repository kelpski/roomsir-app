/**
 * Fulfillment lifecycle — tracked per vendor within an order ("fulfillment").
 * Payment status is tracked separately on the order (see PaymentStatus).
 */
export const FULFILLMENT_STATUSES = [
  'pending_payment',
  'payment_confirmed',
  'awaiting_vendor_confirmation',
  'confirmed',
  'preparing',
  'out_for_delivery',
  'delivered',
  'active',
  'awaiting_collection',
  'returned',
  'completed',
  'cancelled',
  'disputed',
] as const;
export type FulfillmentStatus = (typeof FULFILLMENT_STATUSES)[number];

export const PAYMENT_STATUSES = ['pending', 'paid', 'partially_refunded', 'refunded', 'failed', 'expired'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export type Actor = 'system' | 'vendor' | 'customer' | 'admin';

/** Allowed transitions and who may perform them. */
export const FULFILLMENT_TRANSITIONS: Record<FulfillmentStatus, Partial<Record<FulfillmentStatus, Actor[]>>> = {
  pending_payment: { payment_confirmed: ['system'], cancelled: ['system', 'customer', 'admin'] },
  payment_confirmed: { awaiting_vendor_confirmation: ['system'], confirmed: ['system'], cancelled: ['system', 'admin'] },
  awaiting_vendor_confirmation: { confirmed: ['vendor', 'admin'], cancelled: ['vendor', 'customer', 'admin', 'system'] },
  confirmed: { preparing: ['vendor', 'admin'], out_for_delivery: ['vendor', 'admin'], cancelled: ['vendor', 'customer', 'admin'] },
  preparing: { out_for_delivery: ['vendor', 'admin'], cancelled: ['vendor', 'admin'] },
  out_for_delivery: { delivered: ['vendor', 'admin'], disputed: ['customer', 'vendor', 'admin'] },
  delivered: { active: ['vendor', 'system', 'admin'], awaiting_collection: ['system', 'vendor', 'admin'], returned: ['vendor', 'admin'], disputed: ['customer', 'vendor', 'admin'] },
  active: { awaiting_collection: ['system', 'vendor', 'admin'], returned: ['vendor', 'admin'], disputed: ['customer', 'vendor', 'admin'] },
  awaiting_collection: { returned: ['vendor', 'admin'], disputed: ['customer', 'vendor', 'admin'] },
  returned: { completed: ['vendor', 'system', 'admin'], disputed: ['customer', 'vendor', 'admin'] },
  completed: { disputed: ['customer', 'admin'] },
  cancelled: {},
  disputed: { completed: ['admin'], returned: ['admin'], cancelled: ['admin'] },
};

export function canTransition(from: FulfillmentStatus, to: FulfillmentStatus, actor: Actor): boolean {
  return (FULFILLMENT_TRANSITIONS[from]?.[to] ?? []).includes(actor);
}

export const FULFILLMENT_LABELS: Record<FulfillmentStatus, string> = {
  pending_payment: 'Pending payment',
  payment_confirmed: 'Payment confirmed',
  awaiting_vendor_confirmation: 'Awaiting vendor confirmation',
  confirmed: 'Confirmed',
  preparing: 'Preparing',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  active: 'Active rental',
  awaiting_collection: 'Awaiting collection',
  returned: 'Returned',
  completed: 'Completed',
  cancelled: 'Cancelled',
  disputed: 'Disputed',
};

export const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  pending: 'Payment pending',
  paid: 'Paid',
  partially_refunded: 'Partially refunded',
  refunded: 'Refunded',
  failed: 'Payment failed',
  expired: 'Checkout expired',
};

/** Customer-facing rental grouping used by My Rentals. */
export function rentalBucket(status: FulfillmentStatus): 'upcoming' | 'active' | 'completed' | 'cancelled' {
  switch (status) {
    case 'cancelled':
      return 'cancelled';
    case 'delivered':
    case 'active':
    case 'awaiting_collection':
    case 'disputed':
      return 'active';
    case 'returned':
    case 'completed':
      return 'completed';
    default:
      return 'upcoming';
  }
}

export const VENDOR_APPLICATION_STATUSES = ['draft', 'pending', 'under_review', 'approved', 'rejected', 'suspended'] as const;
export type VendorApplicationStatus = (typeof VENDOR_APPLICATION_STATUSES)[number];

export const PRODUCT_STATUSES = ['draft', 'pending_review', 'active', 'paused', 'archived', 'rejected'] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const PRODUCT_CONDITIONS = ['new', 'like_new', 'very_good', 'good', 'fair'] as const;
export type ProductCondition = (typeof PRODUCT_CONDITIONS)[number];
export const CONDITION_LABELS: Record<ProductCondition, string> = {
  new: 'New',
  like_new: 'Like new',
  very_good: 'Very good',
  good: 'Good',
  fair: 'Fair',
};

export const EXTENSION_STATUSES = ['requested', 'awaiting_payment', 'approved', 'rejected', 'cancelled'] as const;
export type ExtensionStatus = (typeof EXTENSION_STATUSES)[number];
