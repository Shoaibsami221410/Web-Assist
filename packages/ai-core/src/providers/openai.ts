import type { AIProvider, AIResponse, Delta, EmbeddingProvider, Msg } from "../provider";
import { ensureOk, readSSE } from "./http";

interface OpenAIStreamChunk {
  choices?: { delta?: { content?: string } }[];
  usage?: { prompt_tokens: number; completion_tokens: number } | null;
}

export class OpenAIProvider implements AIProvider {
  readonly name = "openai";
  constructor(private apiKey: string, readonly model = "gpt-4o-mini", private baseUrl = "https://api.openai.com/v1", private timeoutMs = 30_000) {}

  private payload(system: string, messages: Msg[], extra: Record<string, unknown>) {
    return JSON.stringify({
      model: this.model,
      messages: [{ role: "system", content: system }, ...messages],
      max_tokens: 800,
      ...extra,
    });
  }

  async generate(p: { system: string; messages: Msg[]; temperature?: number }): Promise<AIResponse> {
    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
      body: this.payload(p.system, p.messages, { temperature: p.temperature ?? 0.2 }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    await ensureOk(res, "openai");
    const json = (await res.json()) as { choices: { message: { content: string } }[]; usage: { prompt_tokens: number; completion_tokens: number } };
    return { text: json.choices[0]?.message.content ?? "", inputTokens: json.usage.prompt_tokens, outputTokens: json.usage.completion_tokens, model: this.model };
  }

  async *stream(p: { system: string; messages: Msg[]; signal?: AbortSignal }): AsyncIterable<Delta> {
    const signal = p.signal ? AbortSignal.any([p.signal, AbortSignal.timeout(this.timeoutMs)]) : AbortSignal.timeout(this.timeoutMs);
    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
      body: this.payload(p.system, p.messages, { temperature: 0.2, stream: true, stream_options: { include_usage: true } }),
      signal,
    });
    await ensureOk(res, "openai");
    for await (const data of readSSE(res, signal)) {
      if (data === "[DONE]") return;
      const chunk = JSON.parse(data) as OpenAIStreamChunk;
      yield {
        text: chunk.choices?.[0]?.delta?.content ?? "",
        usage: chunk.usage ? { inputTokens: chunk.usage.prompt_tokens, outputTokens: chunk.usage.completion_tokens } : undefined,
      };
    }
  }
}

export class OpenAIEmbedder implements EmbeddingProvider {
  constructor(private apiKey: string, readonly model = "text-embedding-3-small", readonly dimensions = 1536, private baseUrl = "https://api.openai.com/v1") {}

  async embed(texts: string[]): Promise<number[][]> {
    const res = await fetch(`${this.baseUrl}/embeddings`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({ model: this.model, input: texts, dimensions: this.dimensions }),
      signal: AbortSignal.timeout(30_000),
    });
    await ensureOk(res, "openai-embed");
    const json = (await res.json()) as { data: { embedding: number[]; index: number }[] };
    return json.data.sort((a, b) => a.index - b.index).map(d => d.embedding);
  }
}
