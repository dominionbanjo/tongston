/**
 * Builds URLs that live on the API host from a single build-time value.
 *
 * `VITE_API_BASE_URL` is either empty — the Vite dev proxy and the nginx image
 * serve `/api`, `/docs` and `/mock-media` on the same origin — or absolute, for
 * example `https://t-world-api.onrender.com/api/v1`. Relative links such as
 * `/docs` only work in the first case; on a static host like Vercel they land on
 * the SPA, which treats them as a protected route and bounces to the login page.
 */
const RAW_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '').trim();

function apiOrigin(): string {
  if (!/^https?:\/\//i.test(RAW_BASE)) return '';
  // Drop the `/api/v1` suffix so `/docs` and `/openapi.yaml` resolve to the root.
  return RAW_BASE.replace(/\/+$/, '').replace(/\/api(\/v\d+)*$/i, '');
}

/**
 * Absolute URL on the API host when one is configured, otherwise a same-origin
 * path for the proxy setups.
 */
export function apiUrl(path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${apiOrigin()}${clean}`;
}
