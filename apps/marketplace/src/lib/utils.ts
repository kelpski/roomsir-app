import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Turns an absolute app URL from the API into a router path (drops the deploy base path, e.g. /roomsir-app). */
export function routerPath(u: URL) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const path = base && u.pathname.startsWith(`${base}/`) ? u.pathname.slice(base.length) : u.pathname;
  return path + u.search;
}
