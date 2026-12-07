import { one, q, tx } from '../db';
import { badRequest } from '../lib/http';
import { audit } from '../lib/audit';

/**
 * deleteAccount — erases personal data while keeping financial records that
 * must be retained (orders, payments, refunds) in pseudonymised form.
 */
export async function deleteAccount(userId: string) {
  const open = await one<any>(
    `SELECT count(*)::int n FROM fulfillments f JOIN orders o ON o.id=f.order_id
      WHERE o.user_id=$1 AND o.payment_status IN ('paid','partially_refunded') AND f.status NOT IN ('completed','cancelled','returned')`,
    [userId],
  );
  if (open.n > 0) throw badRequest('active_rentals', 'You have upcoming or active rentals. Account deletion is possible once they are completed or cancelled.');
  const soleOwner = await one<any>(
    `SELECT v.name FROM vendor_members m JOIN vendor_profiles v ON v.id=m.vendor_id
      WHERE m.user_id=$1 AND m.role='owner' AND v.status IN ('approved','pending','under_review')
        AND NOT EXISTS (SELECT 1 FROM vendor_members m2 WHERE m2.vendor_id=m.vendor_id AND m2.role='owner' AND m2.user_id<>$1) LIMIT 1`,
    [userId],
  );
  if (soleOwner) throw badRequest('vendor_owner', `You are the only owner of ${soleOwner.name}. Transfer ownership or close the vendor account through support first.`);

  await tx(async (db) => {
    await q(
      `UPDATE users SET email=NULL, password_hash=NULL, full_name='Deleted user', phone=NULL, avatar_url=NULL, marketing_opt_in=false,
         analytics_consent=NULL, deleted_at=now() WHERE id=$1`,
      [userId],
      db,
    );
    for (const t of ['sessions', 'oauth_accounts', 'auth_tokens', 'favorites', 'carts', 'saved_places', 'notifications', 'notification_preferences', 'user_roles', 'vendor_members'])
      await q(`DELETE FROM ${t} WHERE user_id=$1`, [userId], db);
    await q(
      `UPDATE orders SET customer_name='Deleted user', customer_email='deleted-user@roomsir.invalid', customer_phone=NULL, room_number=NULL,
         delivery_instructions=NULL, notes=NULL, lat=NULL, lng=NULL WHERE user_id=$1`,
      [userId],
      db,
    );
    await q(`UPDATE reviews SET author_name='Former guest', user_id=NULL WHERE user_id=$1`, [userId], db);
    await q(`UPDATE analytics_events SET user_id=NULL WHERE user_id=$1`, [userId], db);
    await audit('account.deleted', 'user', userId, null, { db, actorId: null, role: 'customer' });
  });
}
