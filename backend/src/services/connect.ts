import { env } from '../env';
import { one, q } from '../db';
import { badRequest } from '../lib/http';
import { stripe } from '../lib/stripe';
import { audit } from '../lib/audit';

/** createVendorConnectAccount — Stripe Express account for an approved vendor. */
export async function createVendorConnectAccount(vendorId: string, userId: string) {
  const s = stripe();
  if (!s) throw badRequest('payments_not_configured', 'Stripe Connect is not configured in this environment (PAYMENTS_MODE=dev).');
  const v = await one<any>('SELECT * FROM vendor_profiles WHERE id=$1', [vendorId]);
  if (v.stripe_account_id) return v.stripe_account_id as string;
  const acct = await s.accounts.create(
    {
      type: 'express',
      country: v.country_code ?? undefined,
      email: v.contact_email ?? undefined,
      business_type: v.business_type === 'sole_trader' ? 'individual' : 'company',
      capabilities: { transfers: { requested: true } },
      business_profile: { name: v.name, url: v.website ?? undefined },
      metadata: { vendor_id: v.id },
    },
    { idempotencyKey: `connect-account-${v.id}` },
  );
  await q('UPDATE vendor_profiles SET stripe_account_id=$2 WHERE id=$1', [v.id, acct.id]);
  await audit('vendor.connect_created', 'vendor', v.id, { account: acct.id }, { actorId: userId, role: 'vendor' });
  return acct.id;
}

/** createVendorOnboardingLink — single-use hosted onboarding link. */
export async function createVendorOnboardingLink(vendorId: string, userId: string) {
  const s = stripe();
  if (!s) throw badRequest('payments_not_configured', 'Stripe Connect is not configured in this environment (PAYMENTS_MODE=dev).');
  const account = await createVendorConnectAccount(vendorId, userId);
  const link = await s.accountLinks.create({
    account,
    type: 'account_onboarding',
    refresh_url: `${env.APP_URL}/vendor/finances?stripe=refresh`,
    return_url: `${env.APP_URL}/vendor/finances?stripe=return`,
  });
  return link.url;
}

export async function createVendorDashboardLink(vendorId: string) {
  const s = stripe();
  if (!s) throw badRequest('payments_not_configured', 'Stripe Connect is not configured in this environment.');
  const v = await one<any>('SELECT stripe_account_id FROM vendor_profiles WHERE id=$1', [vendorId]);
  if (!v?.stripe_account_id) throw badRequest('not_onboarded', 'Connect your Stripe account first.');
  return (await s.accounts.createLoginLink(v.stripe_account_id)).url;
}

export async function syncConnectAccount(account: { id: string; charges_enabled: boolean; payouts_enabled: boolean; details_submitted: boolean }) {
  await q(
    `UPDATE vendor_profiles SET stripe_charges_enabled=$2, stripe_payouts_enabled=$3, stripe_details_submitted=$4 WHERE stripe_account_id=$1`,
    [account.id, account.charges_enabled, account.payouts_enabled, account.details_submitted],
  );
}
