import { z } from 'zod';
import { isIsoDate } from './rental-dates';
import { PRODUCT_CONDITIONS } from './status';

export const isoDate = z.string().refine(isIsoDate, 'Invalid date (YYYY-MM-DD)');
export const uuid = z.string().uuid();
export const minor = z.number().int().min(0).max(100_000_000);

export const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
export const password = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(200)
  .refine((p) => /[a-zA-Z]/.test(p) && /\d/.test(p), 'Use letters and at least one number');

export const signUpSchema = z.object({
  email,
  password,
  fullName: z.string().trim().min(1, 'Enter your name').max(120),
  marketingOptIn: z.boolean().optional(),
});
export const signInSchema = z.object({ email, password: z.string().min(1, 'Enter your password').max(200) });
export const forgotSchema = z.object({ email });
export const resetSchema = z.object({ token: z.string().min(20).max(200), password });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: password });

export const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ()-]{6,24}$/, 'Enter a valid phone number');

export const deliveryTargetSchema = z.object({
  serviceAreaId: uuid,
  hotelId: uuid.nullish(),
  placeId: z.string().max(300).nullish(),
  accommodationName: z.string().trim().max(200).nullish(),
  address: z.string().trim().min(3).max(400),
  lat: z.number().min(-90).max(90).nullish(),
  lng: z.number().min(-180).max(180).nullish(),
});

export const addCartItemSchema = z.object({
  productId: uuid,
  quantity: z.number().int().min(1).max(50),
  startDate: isoDate,
  endDate: isoDate,
  serviceAreaId: uuid,
  hotelId: uuid.nullish(),
});
export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(1).max(50).optional(),
  startDate: isoDate.optional(),
  endDate: isoDate.optional(),
});

export const checkoutSchema = z.object({
  customer: z.object({
    fullName: z.string().trim().min(1, 'Enter your name').max(120),
    email,
    phone,
  }),
  delivery: z.object({
    serviceAreaId: uuid,
    hotelId: uuid.nullish(),
    accommodationName: z.string().trim().max(200).nullish(),
    address: z.string().trim().min(3, 'Enter the delivery address').max(400),
    roomNumber: z.string().trim().max(40).nullish(),
    instructions: z.string().trim().max(1000).nullish(),
    lat: z.number().nullish(),
    lng: z.number().nullish(),
  }),
  billing: z
    .object({ name: z.string().trim().max(120).nullish(), company: z.string().trim().max(160).nullish(), vatId: z.string().trim().max(40).nullish(), address: z.string().trim().max(400).nullish() })
    .nullish(),
  notes: z.string().trim().max(1000).nullish(),
  promoCode: z.string().trim().max(40).nullish(),
  consents: z.object({
    terms: z.literal(true, { errorMap: () => ({ message: 'Please accept the terms and rental agreement' }) }),
    cancellationPolicy: z.literal(true, { errorMap: () => ({ message: 'Please confirm the cancellation policy' }) }),
  }),
  /** Client-generated key to make repeated submissions safe. */
  idempotencyKey: z.string().min(8).max(100),
  /** The total the customer saw; the backend rejects the checkout if prices changed. */
  expectedTotal: minor,
});

export const quantityDiscountSchema = z.object({ minQuantity: z.number().int().min(2).max(100), percentBps: z.number().int().min(1).max(9000) });

export const productInputSchema = z.object({
  name: z.string().trim().min(3, 'Name is too short').max(140),
  description: z.string().trim().min(20, 'Describe the product in at least 20 characters').max(6000),
  categoryIds: z.array(uuid).min(1, 'Choose at least one category').max(5),
  specifications: z.array(z.object({ label: z.string().trim().min(1).max(60), value: z.string().trim().min(1).max(200) })).max(30).default([]),
  condition: z.enum(PRODUCT_CONDITIONS),
  currency: z.string().length(3).default('EUR'),
  dailyPrice: minor.min(100, 'Minimum daily price is 1.00'),
  firstDayPrice: minor.nullish(),
  additionalDayPrice: minor.nullish(),
  weeklyPrice: minor.nullish(),
  monthlyPrice: minor.nullish(),
  quantityDiscounts: z.array(quantityDiscountSchema).max(5).default([]),
  depositAmount: minor.default(0),
  deliveryFee: minor.default(0),
  totalQuantity: z.number().int().min(0).max(10_000),
  minRentalDays: z.number().int().min(1).max(180).default(1),
  maxRentalDays: z.number().int().min(1).max(180).default(60),
  leadDays: z.number().int().min(0).max(30).default(1),
  serviceAreaIds: z.array(uuid).min(1, 'Choose at least one city'),
  hotelIds: z.array(uuid).max(200).default([]),
  inventoryLocationId: uuid.nullish(),
  rentalConditions: z.string().trim().max(4000).nullish(),
  returnInstructions: z.string().trim().max(2000).nullish(),
  tags: z.array(z.string().trim().toLowerCase().min(2).max(30)).max(10).default([]),
  requiresVendorConfirmation: z.boolean().default(true),
});
export type ProductInput = z.infer<typeof productInputSchema>;

export const reviewSchema = z.object({
  orderItemId: uuid,
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).nullish(),
  body: z.string().trim().min(10, 'Write at least 10 characters').max(3000),
  imageIds: z.array(uuid).max(4).default([]),
});

export const vendorApplicationSchema = z.object({
  companyName: z.string().trim().min(2).max(160),
  legalName: z.string().trim().min(2).max(200),
  registrationNumber: z.string().trim().max(60).nullish(),
  vatNumber: z.string().trim().max(40).nullish(),
  businessType: z.enum(['company', 'sole_trader', 'hotel', 'other']),
  countryCode: z.string().length(2),
  address: z.string().trim().min(5).max(400),
  contactName: z.string().trim().min(2).max(120),
  contactEmail: email,
  contactPhone: phone,
  website: z.string().trim().url().max(300).nullish().or(z.literal('')),
  description: z.string().trim().min(30, 'Tell us a bit more (30+ characters)').max(3000),
  serviceAreaIds: z.array(uuid).min(1, 'Choose at least one city'),
  categoryIds: z.array(uuid).min(1, 'Choose at least one category'),
  deliveryCapabilities: z.array(z.enum(['own_delivery', 'courier', 'hotel_front_desk', 'customer_pickup'])).min(1, 'Choose at least one'),
  documentIds: z.array(uuid).max(10).default([]),
  acceptVendorTerms: z.boolean().optional(),
});
export type VendorApplicationInput = z.infer<typeof vendorApplicationSchema>;

export const supportTicketSchema = z.object({
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(10).max(5000),
  orderId: uuid.nullish(),
  kind: z.enum(['question', 'problem', 'dispute', 'damage', 'missing_item', 'vendor_assistance', 'privacy']).default('question'),
});
