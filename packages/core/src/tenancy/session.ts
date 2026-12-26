import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Short-lived visitor session token issued by GET /api/widget/config and required by POST /api/chat.
 * Binds a visitor to ONE website so a copied public key cannot be replayed against other tenants, and lets the
 * chat endpoint skip a DB lookup for session state. Format: base64url(payload).base64url(HMAC-SHA256).
 */
export interface VisitorSession {
  /** website id */
  wid: string;
  /** organization id */
  oid: string;
  /** visitor id (random, stored in the browser) */
  vid: string;
  /** expiry, unix seconds */
  exp: number;
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const sign = (data: string, secret: string) => createHmac("sha256", secret).update(data).digest();

export function signSession(s: VisitorSession, secret: string): string {
  const payload = b64(JSON.stringify(s));
  return `${payload}.${b64(sign(payload, secret))}`;
}

export function verifySession(token: string, secret: string, nowSeconds = Math.floor(Date.now() / 1000)): VisitorSession | null {
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload, secret);
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, "base64url").toString()) as VisitorSession;
    if (typeof s.exp !== "number" || s.exp < nowSeconds) return null;
    if (!s.wid || !s.oid || !s.vid) return null;
    return s;
  } catch {
    return null;
  }
}
