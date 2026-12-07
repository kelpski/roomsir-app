/** Thin fetch wrapper for the Roomsir API. Cookies carry the session; the
 * x-requested-with header satisfies the backend's CSRF check. */
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: any) {
    super(message);
  }
  get fields(): Record<string, string> {
    return this.details?.fields ?? {};
  }
}

let vendorId: string | null = null;
export const setActiveVendor = (id: string | null) => {
  vendorId = id;
};
export const getActiveVendor = () => vendorId;

type Opts = { method?: string; body?: unknown; vendor?: boolean; signal?: AbortSignal; headers?: Record<string, string> };

export async function api<T = any>(path: string, opts: Opts = {}): Promise<T> {
  const headers: Record<string, string> = { 'x-requested-with': 'roomsir', ...(opts.headers ?? {}) };
  let body: BodyInit | undefined;
  if (opts.body instanceof FormData) body = opts.body;
  else if (opts.body !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  if ((opts.vendor || path.startsWith('/vendor')) && vendorId) headers['x-vendor-id'] = vendorId;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method: opts.method ?? (body ? 'POST' : 'GET'), headers, body, credentials: 'include', signal: opts.signal });
  } catch (e: any) {
    if (e?.name === 'AbortError') throw e;
    throw new ApiError(0, 'network', 'You appear to be offline. Check your connection and try again.');
  }
  const text = await res.text();
  const data = text ? safeJson(text) : null;
  if (!res.ok) {
    const err = data?.error ?? {};
    throw new ApiError(res.status, err.code ?? 'error', err.message ?? 'Something went wrong. Please try again.', err.details);
  }
  return data as T;
}
function safeJson(t: string) {
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
}
export const qs = (o: Record<string, unknown>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '' && v !== false) p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};
export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Please try again.');
