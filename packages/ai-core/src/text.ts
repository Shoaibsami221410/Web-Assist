import { createHash } from "node:crypto";

/** Unicode-aware word tokenizer (works for English, Bangla and Banglish). */
export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(t => t.length > 1 && !STOPWORDS.has(t));
}

const STOPWORDS = new Set([
  "the", "is", "are", "a", "an", "of", "to", "in", "on", "for", "and", "or", "do", "does", "you", "your", "we", "our",
  "what", "how", "much", "can", "i", "me", "my", "it", "be", "with", "at", "by", "this", "that", "there", "any", "have",
  "has", "will", "from", "as", "if", "please", "tell", "about", "ki", "koto", "ache", "kivabe",
]);

export const contentHash = (s: string) => createHash("sha256").update(s).digest("hex");

/** Collapse whitespace and strip control characters while keeping paragraph breaks. */
export function normalizeText(s: string): string {
  return s
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Minimal, dependency-free HTML -> markdown-ish text. Keeps headings (for structure-aware chunking)
 * and drops scripts/styles/nav/footer boilerplate. Swap for Readability/Turndown in the worker later.
 */
export function htmlToMarkdown(html: string): { title: string | null; markdown: string } {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.trim() ?? null;
  let body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html;
  body = body
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
  body = body.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, lvl: string, inner: string) =>
    `\n\n${"#".repeat(Number(lvl))} ${stripTags(inner).trim()}\n\n`);
  body = body
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/section|\/article)[^>]*>/gi, "\n\n")
    .replace(/<\/t[dh]>/gi, " | ");
  return { title: title ? decodeEntities(title) : null, markdown: normalizeText(decodeEntities(stripTags(body))) };
}

const stripTags = (s: string) => s.replace(/<[^>]+>/g, " ");

function decodeEntities(s: string): string {
  const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return named[e.toLowerCase()] ?? m;
  });
}

export function cosine(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) { dot += a[i]! * b[i]!; na += a[i]! * a[i]!; nb += b[i]! * b[i]!; }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}
