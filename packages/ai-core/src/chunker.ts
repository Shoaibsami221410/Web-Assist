export interface Chunk { content: string; headingPath: string; tokenCount: number }
export interface ChunkOptions { maxTokens: number; overlapTokens: number; title?: string }

/** Rough token estimate (~4 chars/token; Bangla is denser, so use a conservative 3). Replace with a real tokenizer later. */
export const estimateTokens = (s: string) => Math.ceil(s.length / 3);

interface Section { headingPath: string; text: string }

function splitSections(markdown: string): Section[] {
  const sections: Section[] = [];
  const stack: string[] = [];
  let buf: string[] = [];
  const flush = () => {
    const text = buf.join("\n").trim();
    if (text) sections.push({ headingPath: stack.filter(Boolean).join(" > "), text });
    buf = [];
  };
  for (const line of markdown.split("\n")) {
    const m = /^(#{1,6})\s+(.*)$/.exec(line);
    if (m) {
      flush();
      const level = m[1]!.length;
      stack.length = level - 1;
      stack[level - 1] = m[2]!.trim();
    } else buf.push(line);
  }
  flush();
  return sections;
}

/** Structure-aware chunking: split by headings, then paragraphs; never break a paragraph unless it alone exceeds the budget. */
export function chunkMarkdown(markdown: string, opts: ChunkOptions): Chunk[] {
  if (opts.overlapTokens >= opts.maxTokens) throw new Error("overlapTokens must be < maxTokens");
  const out: Chunk[] = [];
  const prefix = opts.title ? `${opts.title}\n` : "";

  for (const sec of splitSections(markdown)) {
    const paragraphs = sec.text.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
    let current: string[] = [];
    let tokens = 0;
    const emit = () => {
      if (!current.length) return;
      const body = current.join("\n\n");
      const content = `${prefix}${sec.headingPath ? sec.headingPath + "\n" : ""}${body}`;
      out.push({ content, headingPath: sec.headingPath, tokenCount: estimateTokens(content) });
    };
    for (const p of paragraphs) {
      for (const piece of hardSplit(p, opts.maxTokens)) {
        const t = estimateTokens(piece);
        if (tokens + t > opts.maxTokens && current.length) {
          emit();
          // carry overlap: trailing paragraphs up to overlapTokens
          const carry: string[] = [];
          let c = 0;
          for (let i = current.length - 1; i >= 0; i--) {
            const ct = estimateTokens(current[i]!);
            if (c + ct > opts.overlapTokens) break;
            carry.unshift(current[i]!); c += ct;
          }
          current = carry; tokens = c;
        }
        current.push(piece); tokens += t;
      }
    }
    emit();
  }
  return out;
}

function hardSplit(text: string, maxTokens: number): string[] {
  if (estimateTokens(text) <= maxTokens) return [text];
  const maxChars = maxTokens * 3;
  const sentences = text.split(/(?<=[.!?।])\s+/);
  const pieces: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if ((cur + " " + s).length > maxChars && cur) { pieces.push(cur); cur = s; }
    else cur = cur ? cur + " " + s : s;
  }
  if (cur) pieces.push(cur);
  return pieces.flatMap(p => p.length > maxChars ? p.match(new RegExp(`.{1,${maxChars}}`, "gs")) ?? [p] : [p]);
}
