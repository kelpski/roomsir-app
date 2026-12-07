import { env } from '../env';

/** Posts an internal alert to Discord. No customer contact details are included. */
export async function postDiscord(channel: 'orders' | 'vendors', content: string) {
  const url = channel === 'orders' ? env.DISCORD_ORDERS_WEBHOOK_URL : env.DISCORD_VENDORS_WEBHOOK_URL;
  if (!url) return; // not configured
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: content.slice(0, 1900), allowed_mentions: { parse: [] } }),
  });
  if (!res.ok && res.status !== 204) throw new Error(`Discord webhook failed: ${res.status}`);
}
