export type Img = { id?: string; url: string; srcset?: string | null; alt?: string | null };
export type Card = {
  id: string; slug: string; name: string; image: Img | null; currency: string;
  startingPrice: number; dailyPrice: number; additionalDayPrice: number | null; deliveryFee: number; deposit: number;
  ratingAvg: number | null; ratingCount: number; tags: string[]; condition: string; vendorName: string; vendorSlug: string;
  minRentalDays: number; maxRentalDays: number; pricing: import('@roomsir/validation').PricingConfig; available: number | null; atSelectedHotel: boolean | null;
};
export type Area = { id: string; name: string; slug: string; countryCode: string; countryName: string; timezone: string; lat: number; lng: number; radiusKm: number; imageUrl: string | null };
export type Hotel = { id: string; name: string; slug: string; kind: string; address: string; lat: number; lng: number; isPartner: boolean; imageUrl: string | null; description: string | null; serviceAreaId: string; serviceAreaName: string };
export type Category = { id: string; slug: string; name: string; description: string | null; imageUrl: string | null; icon: string | null; parentId: string | null; productCount: number };
export type LineQuote = { days: number; quantity: number; plan: string; unitPrice: number; rentalGross: number; quantityDiscount: number; rentalNet: number; deposit: number; deliveryFee: number };
export type OrderQuote = { currency: string; lines: (LineQuote & { key: string; vendorId: string })[]; rentalSubtotal: number; quantityDiscounts: number; deliveryFees: number; promoCode: string | null; promoDiscount: number; deposits: number; tax: number; total: number };
export type CartItem = {
  id: string; productId: string; productName: string; productSlug: string; image: Img | null; vendorId: string; vendorName: string; vendorSlug: string;
  quantity: number; startDate: string; endDate: string; days: number; serviceAreaId: string; serviceAreaName: string; hotelId: string | null; hotelName: string | null;
  available: number; line: LineQuote | null; issues: { code: string; message: string }[];
};
export type Cart = { id: string | null; items: CartItem[]; promoCode: string | null; promoMessage: string | null; quote: OrderQuote | null; canCheckout: boolean; checkoutBlockers: string[]; count: number };
export type Me = {
  id: string; email: string; fullName: string | null; phone: string | null; emailVerified: boolean; roles: string[]; hasPassword: boolean; avatarUrl?: string | null;
  vendors: { id: string; name: string; slug: string; status: string; role: string }[];
};
export type Integrations = { payments: 'dev' | 'stripe'; email: string; googleAuth: boolean; appleAuth: boolean; googlePlaces: boolean; discord: boolean; push: boolean };
export type OrderItem = { id: string; productId: string; productSlug: string; name: string; image: string | null; quantity: number; startDate: string; endDate: string; days: number; unitPrice: number; rentalNet: number; deposit: number; returnInstructions: string | null; reviewId: string | null; canReview: boolean };
export type Fulfillment = {
  id: string; vendorId: string; vendorName: string; vendorSlug: string; vendorContact: { phone: string | null; email: string | null } | null; collectionArrangements: string | null;
  status: string; startDate: string; endDate: string; cancelReason: string | null; canCancel: boolean; canExtend: boolean;
  finance: { rentalNet?: number; deliveryFee?: number; deposit: number; commission?: number; commissionBps?: number; vendorEarnings?: number; refunded?: number; depositRefunded: number };
  deliveries: { kind: 'delivery' | 'collection'; date: string; status: string; completedAt: string | null }[];
  items: OrderItem[];
};
export type Order = {
  id: string; number: string; createdAt: string; paidAt: string | null; paymentStatus: string; paymentProvider: string | null; currency: string; bucket: 'upcoming' | 'active' | 'completed' | 'cancelled';
  totals: { rentalSubtotal: number; quantityDiscounts: number; deliveryFees: number; promoCode: string | null; promoDiscount: number; deposits: number; tax: number; taxRateBps: number; total: number; refunded: number } | null;
  customer: { name: string; email: string | null; phone: string | null } | null;
  delivery: { serviceAreaId: string; areaName: string; timezone: string; hotelId: string | null; hotelName: string | null; hotelIsPartner: boolean | null; accommodationName: string | null; address: string; roomNumber: string | null; instructions: string | null };
  notes: string | null; startDate: string; endDate: string; today: string;
  fulfillments: Fulfillment[];
  timeline: { id: string; kind: string; from: string | null; to: string | null; actor: string; note: string | null; vendorName: string | null; at: string }[];
  extensions: { id: string; fulfillmentId: string; previousEndDate: string; newEndDate: string; additionalAmount: number; status: string; vendorNote: string | null; createdAt: string }[];
  refunds: { id: string; amount: number; depositPortion: number; reason: string | null; status: string; createdAt: string }[];
  payments: { id: string; kind: string; provider: string; amount: number; status: string; receiptUrl: string | null; createdAt: string }[];
  disputes: { id: string; fulfillmentId: string; kind: string; status: string; description: string; createdAt: string }[];
};
