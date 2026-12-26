import { createStore } from "@webassist/database";
import type { Website } from "@webassist/types";
import { isOriginAllowed } from "@webassist/core";

export function isWidgetOriginAllowed(website: Website, origin: string | null): origin is string {
  return isOriginAllowed(website, origin, { allowLocalhost: process.env.NODE_ENV !== "production" });
}

export function widgetCorsHeaders(origin: string): Record<string, string> {
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "600",
    "cache-control": "no-store",
    vary: "Origin",
  };
}

export async function getWidgetOriginAccess(websiteKey: string | null, origin: string | null) {
  if (!websiteKey || !origin) return null;
  const website = await createStore().getWebsiteByPublicKey(websiteKey);
  if (!website || !isWidgetOriginAllowed(website, origin)) return null;
  return { website, headers: widgetCorsHeaders(origin) };
}
