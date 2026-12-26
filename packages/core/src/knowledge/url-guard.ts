import { lookup } from "node:dns/promises";
import net from "node:net";

/** True when an IP is loopback, private, link-local, CGNAT, multicast, reserved or cloud-metadata. */
export function isForbiddenIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number) as [number, number];
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  if (net.isIPv6(ip)) {
    const l = ip.toLowerCase();
    if (l === "::1" || l === "::") return true;
    if (l.startsWith("::ffff:")) return isForbiddenIp(l.slice(7));
    return /^f[cd]/.test(l) || /^fe[89ab]/.test(l) || l.startsWith("ff");
  }
  return true;
}

export type Resolver = (host: string) => Promise<string[]>;
const defaultResolver: Resolver = async h => (await lookup(h, { all: true })).map(r => r.address);

/** Validates a URL before fetching. Call again for every redirect hop. */
export async function assertSafeUrl(raw: string, resolve: Resolver = defaultResolver): Promise<URL> {
  const url = new URL(raw);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Blocked protocol");
  if (url.username || url.password) throw new Error("Credentials in URL not allowed");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal")) throw new Error("Blocked host");
  const ips = net.isIP(host) ? [host] : await resolve(host);
  if (!ips.length || ips.some(isForbiddenIp)) throw new Error("Blocked address");
  return url;
}

/** Fetch with manual redirect handling so each hop is re-validated. Limits redirects, time and size. */
export async function safeFetch(raw: string, opts: { maxRedirects?: number; maxBytes?: number; timeoutMs?: number; resolve?: Resolver } = {}) {
  const { maxRedirects = 3, maxBytes = 5_000_000, timeoutMs = 15_000, resolve } = opts;
  let current = raw;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const url = await assertSafeUrl(current, resolve);
    const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(timeoutMs), headers: { "user-agent": "WebAssistBot/1.0" } });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = new URL(res.headers.get("location")!, url).toString();
      continue;
    }
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > maxBytes) throw new Error("Response too large");
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > maxBytes) throw new Error("Response too large");
    return { status: res.status, contentType: res.headers.get("content-type") ?? "", body: buf };
  }
  throw new Error("Too many redirects");
}
