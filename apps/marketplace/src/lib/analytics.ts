import { api } from './api';
/** Privacy-conscious analytics: nothing is sent unless the visitor accepted
 * analytics cookies. Only whitelisted, non-personal properties are stored. */
const KEY = 'rs.consent';
export type Consent = { analytics: boolean; decidedAt: string };
export const getConsent = (): Consent | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
};
export const setConsent = (analytics: boolean) => {
  const c = { analytics, decidedAt: new Date().toISOString() };
  localStorage.setItem(KEY, JSON.stringify(c));
  window.dispatchEvent(new Event('rs-consent'));
  api('/account/consent', { body: { analytics } }).catch(() => {});
};
function anonId() {
  let id = localStorage.getItem('rs.anon');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('rs.anon', id);
  }
  return id;
}
export type TrackEvent = 'marketplace_visit' | 'product_search' | 'category_view' | 'product_view' | 'favorite_added' | 'cart_added';
export function track(name: TrackEvent, props: Record<string, unknown> = {}) {
  if (!getConsent()?.analytics) return;
  api('/analytics', { body: { name, props, anonId: anonId() }, headers: { 'x-analytics-consent': 'granted' } }).catch(() => {});
}
