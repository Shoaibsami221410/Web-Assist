import { assertSafeUrl, safeFetch } from "./url-guard";

export interface CrawlDiscoveryResult {
  rootUrl: string;
  urls: string[];
  usedSitemap: boolean;
}

const SKIP_EXTENSIONS = /\.(png|jpe?g|gif|webp|svg|ico|css|js|mjs|map|woff2?|ttf|eot|mp4|webm|mp3|wav|zip|tar|gz|rar|exe|dmg|pdf|docx?|xlsx?|pptx?)$/i;
const SKIP_PATHS = /\/(wp-admin|wp-login|wp-json|cart|checkout|my-account|account|login|logout|register|signup|admin|api|_next)\b/i;

/** Normalizes a URL for deduplication: strips hash, trailing slash (except root), and common tracking params. */
export function normalizeCrawlUrl(raw: string, base?: string): string | null {
  try {
    const url = base ? new URL(raw, base) : new URL(raw);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|ref|mc_)/i.test(key)) url.searchParams.delete(key);
    }
    if (SKIP_EXTENSIONS.test(url.pathname) || SKIP_PATHS.test(url.pathname)) return null;
    const normalized = url.toString();
    return url.pathname !== "/" && normalized.endsWith("/") ? normalized.slice(0, -1) : normalized;
  } catch {
    return null;
  }
}

export function isSameSite(candidate: URL, root: URL): boolean {
  const stripWww = (h: string) => h.toLowerCase().replace(/^www\./, "");
  return stripWww(candidate.hostname) === stripWww(root.hostname);
}

/** Extracts `<loc>...</loc>` entries from a sitemap.xml body. */
export function extractSitemapUrls(xml: string, root: URL, maxUrls: number): { urls: string[]; nestedSitemaps: string[] } {
  const urls: string[] = [];
  const nestedSitemaps: string[] = [];
  const isIndex = /<sitemapindex[\s>]/i.test(xml);
  const regex = /<loc>\s*([\s\S]*?)\s*<\/loc>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml)) !== null) {
    const raw = match[1]!.replace(/<!\[CDATA\[|\]\]>/g, "").trim();
    if (isIndex) {
      if (nestedSitemaps.length < 5) nestedSitemaps.push(raw);
      continue;
    }
    const norm = normalizeCrawlUrl(raw);
    if (!norm) continue;
    try {
      const parsed = new URL(norm);
      if (isSameSite(parsed, root) && !urls.includes(norm)) {
        urls.push(norm);
        if (urls.length >= maxUrls) break;
      }
    } catch {
      /* ignore invalid URL */
    }
  }
  return { urls, nestedSitemaps };
}

/** Extracts same-site `<a href="...">` links from an HTML document. */
export function extractInternalLinks(html: string, pageUrl: string, root: URL, maxUrls: number): string[] {
  const found: string[] = [];
  const regex = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    const href = (match[1] ?? match[2] ?? match[3] ?? "").trim();
    if (!href || href.startsWith("#") || /^(mailto:|tel:|javascript:)/i.test(href)) continue;
    const norm = normalizeCrawlUrl(href, pageUrl);
    if (!norm) continue;
    try {
      const parsed = new URL(norm);
      if (isSameSite(parsed, root) && !found.includes(norm)) {
        found.push(norm);
        if (found.length >= maxUrls) break;
      }
    } catch {
      /* ignore */
    }
  }
  return found;
}

export type FetchLike = typeof safeFetch;

/**
 * Discovers up to `maxPages` same-site pages starting from `rawRootUrl`.
 * Uses sitemap.xml first (fast, comprehensive), then falls back to breadth-first internal link discovery
 * across the homepage and top-level pages. Every network call goes through SSRF-safe `safeFetch`.
 */
export async function discoverSiteUrls(
  rawRootUrl: string,
  opts: { maxPages?: number; fetcher?: FetchLike } = {},
): Promise<CrawlDiscoveryResult> {
  const maxPages = Math.max(1, Math.min(opts.maxPages ?? 20, 50));
  const fetcher = opts.fetcher ?? safeFetch;

  const rootParsed = await assertSafeUrl(rawRootUrl);
  const rootUrl = normalizeCrawlUrl(rootParsed.toString()) ?? rootParsed.toString();
  const discovered = new Set<string>([rootUrl]);
  let usedSitemap = false;

  // 1. Try /sitemap.xml first
  try {
    const sitemapUrl = `${rootParsed.origin}/sitemap.xml`;
    const res = await fetcher(sitemapUrl, { timeoutMs: 8_000, maxBytes: 2_000_000 });
    if (res.status >= 200 && res.status < 300) {
      const xml = new TextDecoder("utf-8").decode(res.body);
      const { urls, nestedSitemaps } = extractSitemapUrls(xml, rootParsed, maxPages);
      for (const u of urls) {
        if (discovered.size >= maxPages) break;
        discovered.add(u);
        usedSitemap = true;
      }
      // Follow up to 3 child sitemaps if sitemapindex
      for (const childUrl of nestedSitemaps.slice(0, 3)) {
        if (discovered.size >= maxPages) break;
        try {
          const childRes = await fetcher(childUrl, { timeoutMs: 6_000, maxBytes: 2_000_000 });
          if (childRes.status >= 200 && childRes.status < 300) {
            const childXml = new TextDecoder("utf-8").decode(childRes.body);
            const child = extractSitemapUrls(childXml, rootParsed, maxPages);
            for (const u of child.urls) {
              if (discovered.size >= maxPages) break;
              discovered.add(u);
              usedSitemap = true;
            }
          }
        } catch {
          /* skip unreachable child sitemap */
        }
      }
    }
  } catch {
    /* sitemap optional */
  }

  // 2. If sitemap didn't fill the budget, crawl internal links (BFS up to 5 hub pages to stay fast)
  if (discovered.size < maxPages) {
    const queue = [rootUrl];
    const visited = new Set<string>();
    const maxHubFetches = Math.min(5, maxPages);

    while (queue.length > 0 && visited.size < maxHubFetches && discovered.size < maxPages) {
      const current = queue.shift()!;
      if (visited.has(current)) continue;
      visited.add(current);

      try {
        const res = await fetcher(current, { timeoutMs: 10_000, maxBytes: 3_000_000 });
        if (res.status < 200 || res.status >= 300 || !res.contentType.includes("text/html")) continue;
        const html = new TextDecoder("utf-8").decode(res.body);
        const links = extractInternalLinks(html, current, rootParsed, maxPages * 2);
        for (const link of links) {
          if (discovered.size >= maxPages) break;
          if (!discovered.has(link)) {
            discovered.add(link);
            if (!visited.has(link)) queue.push(link);
          }
        }
      } catch {
        /* continue with remaining pages */
      }
    }
  }

  return {
    rootUrl,
    urls: [...discovered].slice(0, maxPages),
    usedSitemap,
  };
}

/**
 * Converts a CSV file (e.g. product catalog, course list, service price list) into structured Markdown
 * sections so structure-aware chunking keeps every item intact with its price, sizes, and description.
 */
export function csvToMarkdown(csvText: string, title: string): string {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return csvText.trim();
  const headers = rows[0]!.map((h) => h.trim()).filter(Boolean);
  if (!headers.length) return csvText.trim();

  const sections: string[] = [`# ${title}`];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]!;
    if (row.every((cell) => !cell.trim())) continue;
    const itemTitle = row[0]?.trim() || `Item ${i}`;
    const lines = [`## ${itemTitle}`];
    headers.forEach((header, idx) => {
      const val = row[idx]?.trim();
      if (val) lines.push(`- ${header}: ${val}`);
    });
    sections.push(lines.join("\n"));
  }
  return sections.join("\n\n");
}

function parseCsvRows(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    const next = input[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}
