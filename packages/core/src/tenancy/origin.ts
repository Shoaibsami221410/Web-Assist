import type { Website } from "@webassist/types";

/**
 * Origin allow-list check for public widget requests. Useful against casual key copying; NOT authentication
 * (non-browser clients can forge Origin). Rate limits + quotas + session tokens provide the real protection.
 */
export function isOriginAllowed(site: Pick<Website, "domain" | "allowedOrigins">, origin: string | null, opts: { allowLocalhost: boolean }): boolean {
  if (!origin) return false;
  let url: URL;
  try { url = new URL(origin); } catch { return false; }
  const host = url.hostname.toLowerCase();

  if (opts.allowLocalhost && (host === "localhost" || host === "127.0.0.1")) return true;
  if (url.protocol !== "https:" && !opts.allowLocalhost) return false;

  const normalized = `${url.protocol}//${url.host}`.toLowerCase();
  if (site.allowedOrigins.some(o => o.replace(/\/$/, "").toLowerCase() === normalized)) return true;

  const domain = site.domain.toLowerCase();
  return host === domain || host === `www.${domain}` || host.endsWith(`.${domain}`);
}
