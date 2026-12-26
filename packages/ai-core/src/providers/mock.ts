import type { AIProvider, AIResponse, Delta, EmbeddingProvider, Msg } from "../provider";
import { tokenize } from "../text";

/**
 * Deterministic, offline embedder (feature hashing over word unigrams + bigrams).
 * Good enough to demo retrieval end-to-end with zero API keys. NOT for production quality.
 */
export class HashEmbedder implements EmbeddingProvider {
  readonly model = "mock-hash-v1";
  constructor(readonly dimensions = 1536) {}

  async embed(texts: string[]): Promise<number[][]> {
    return texts.map(t => this.embedOne(t));
  }

  private embedOne(text: string): number[] {
    const v = new Array<number>(this.dimensions).fill(0);
    const toks = tokenize(text);
    const feats = [...toks, ...toks.slice(1).map((t, i) => `${toks[i]}_${t}`)];
    for (const f of feats) {
      const h = fnv1a(f);
      v[h % this.dimensions]! += (h & 0x80000000) ? -1 : 1;
    }
    const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
    return v.map(x => x / norm);
  }
}

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/**
 * Extractive "LLM" for offline development: picks the sentences from the provided <source> blocks that best
 * overlap the visitor question. Follows the same contract as real providers (reads context from the last user turn).
 */
export class MockLLM implements AIProvider {
  readonly name = "mock";
  readonly model = "mock-extractive-v1";

  async generate(p: { system: string; messages: Msg[] }): Promise<AIResponse> {
    const text = this.answer(p.system, p.messages);
    return { text, inputTokens: estimate(p.system + p.messages.map(m => m.content).join("")), outputTokens: estimate(text), model: this.model };
  }

  async *stream(p: { system: string; messages: Msg[]; signal?: AbortSignal }): AsyncIterable<Delta> {
    const text = this.answer(p.system, p.messages);
    for (const word of text.split(/(?<=\s)/)) {
      if (p.signal?.aborted) return;
      await new Promise(r => setTimeout(r, 18));
      yield { text: word };
    }
  }

  private answer(system: string, messages: Msg[]): string {
    const last = messages.at(-1)?.content ?? "";
    const question = /Visitor question:\s*([\s\S]*)$/.exec(last)?.[1]?.trim() ?? last;
    const fallback = /reply with exactly: (.*)/.exec(system)?.[1]?.trim() ?? "I don't have that information.";
    const sources = [...last.matchAll(/<source[^>]*>\n?([\s\S]*?)\n?<\/source>/g)].map(m => m[1]!);
    const q = new Set(tokenize(question));
    if (!sources.length || !q.size) return fallback;

    const scored = sources
      .flatMap(s => s.split(/\n+|(?<=[.!?।])\s+/))
      .map(s => s.trim())
      .filter(s => s.length > 3 && !/^#/.test(s))
      .map(s => ({ s, score: tokenize(s).filter(t => q.has(t)).length }))
      .filter(x => x.score > 0)
      .sort((a, b) => b.score - a.score);
    if (!scored.length) return fallback;
    const picked = [...new Set(scored.slice(0, 2).map(x => x.s))];
    return picked.join(" ");
  }
}

const estimate = (s: string) => Math.ceil(s.length / 3);
