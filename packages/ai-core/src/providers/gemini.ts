import type { AIProvider, AIResponse, Delta, EmbeddingProvider, Msg } from "../provider";
import { ensureOk, readSSE } from "./http";

const BASE = "https://generativelanguage.googleapis.com/v1beta";

interface GeminiChunk {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
}

const toContents = (messages: Msg[]) =>
  messages.map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));

export class GeminiProvider implements AIProvider {
  readonly name = "gemini";
  constructor(private apiKey: string, readonly model = "gemini-3.5-flash-lite", private timeoutMs = 30_000) {}

  private body(system: string, messages: Msg[], temperature = 0.2) {
    return JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: toContents(messages),
      generationConfig: { temperature, maxOutputTokens: 800 },
    });
  }

  async generate(p: { system: string; messages: Msg[]; temperature?: number }): Promise<AIResponse> {
    const res = await fetch(`${BASE}/models/${this.model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
      body: this.body(p.system, p.messages, p.temperature),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    await ensureOk(res, "gemini");
    const json = (await res.json()) as GeminiChunk;
    const text = json.candidates?.[0]?.content?.parts?.filter(x => !x.thought).map(x => x.text ?? "").join("") ?? "";
    return {
      text,
      inputTokens: json.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: json.usageMetadata?.candidatesTokenCount ?? 0,
      model: this.model,
    };
  }

  async *stream(p: { system: string; messages: Msg[]; signal?: AbortSignal }): AsyncIterable<Delta> {
    const signal = p.signal ? AbortSignal.any([p.signal, AbortSignal.timeout(this.timeoutMs)]) : AbortSignal.timeout(this.timeoutMs);
    const res = await fetch(`${BASE}/models/${this.model}:streamGenerateContent?alt=sse`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
      body: this.body(p.system, p.messages),
      signal,
    });
    await ensureOk(res, "gemini");
    for await (const data of readSSE(res, signal)) {
      const chunk = JSON.parse(data) as GeminiChunk;
      const text = chunk.candidates?.[0]?.content?.parts?.filter(x => !x.thought).map(x => x.text ?? "").join("") ?? "";
      const u = chunk.usageMetadata;
      yield { text, usage: u ? { inputTokens: u.promptTokenCount ?? 0, outputTokens: u.candidatesTokenCount ?? 0 } : undefined };
    }
  }
}

export class GeminiEmbedder implements EmbeddingProvider {
  constructor(private apiKey: string, readonly model = "gemini-embedding-001", readonly dimensions = 1536) {}

  async embed(texts: string[]): Promise<number[][]> {
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += 100) {
      const batch = texts.slice(i, i + 100);
      const res = await fetch(`${BASE}/models/${this.model}:batchEmbedContents`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
        body: JSON.stringify({
          requests: batch.map(text => ({
            model: `models/${this.model}`,
            content: { parts: [{ text }] },
            outputDimensionality: this.dimensions,
          })),
        }),
        signal: AbortSignal.timeout(30_000),
      });
      await ensureOk(res, "gemini-embed");
      const json = (await res.json()) as { embeddings: { values: number[] }[] };
      out.push(...json.embeddings.map(e => e.values));
    }
    return out;
  }
}
