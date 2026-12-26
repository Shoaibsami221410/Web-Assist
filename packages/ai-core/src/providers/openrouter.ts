import type { AIProvider, AIResponse, Delta, EmbeddingProvider, Msg } from "../provider";
import { ensureOk, readSSE } from "./http";

const DEFAULT_BASE_URL = "https://openrouter.ai/api/v1";

interface OpenRouterStreamChunk {
  choices?: { delta?: { content?: string } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
}

export interface OpenRouterOptions {
  model?: string;
  baseUrl?: string;
  siteUrl?: string;
  appName?: string;
  timeoutMs?: number;
}

export class OpenRouterProvider implements AIProvider {
  readonly name = "openrouter";
  readonly model: string;
  private readonly baseUrl: string;
  private readonly siteUrl?: string;
  private readonly appName: string;
  private readonly timeoutMs: number;

  constructor(private readonly apiKey: string, options: OpenRouterOptions = {}) {
    this.model = options.model ?? "google/gemini-2.5-flash";
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
    this.siteUrl = options.siteUrl;
    this.appName = options.appName ?? "WebAssist AI";
    this.timeoutMs = options.timeoutMs ?? 30_000;
  }

  private headers(): Record<string, string> {
    return {
      "content-type": "application/json",
      authorization: `Bearer ${this.apiKey}`,
      "x-title": this.appName,
      ...(this.siteUrl ? { "http-referer": this.siteUrl } : {}),
    };
  }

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
      headers: this.headers(),
      body: this.payload(p.system, p.messages, { temperature: p.temperature ?? 0.2 }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    await ensureOk(res, "openrouter");
    const json = (await res.json()) as {
      model?: string;
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    return {
      text: json.choices?.[0]?.message?.content ?? "",
      inputTokens: json.usage?.prompt_tokens ?? 0,
      outputTokens: json.usage?.completion_tokens ?? 0,
      model: json.model ?? this.model,
    };
  }

  async *stream(p: { system: string; messages: Msg[]; signal?: AbortSignal }): AsyncIterable<Delta> {
    const signal = p.signal
      ? AbortSignal.any([p.signal, AbortSignal.timeout(this.timeoutMs)])
      : AbortSignal.timeout(this.timeoutMs);
    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: this.headers(),
      body: this.payload(p.system, p.messages, {
        temperature: 0.2,
        stream: true,
        stream_options: { include_usage: true },
      }),
      signal,
    });
    await ensureOk(res, "openrouter");
    for await (const data of readSSE(res, signal)) {
      if (data === "[DONE]") return;
      const chunk = JSON.parse(data) as OpenRouterStreamChunk;
      yield {
        text: chunk.choices?.[0]?.delta?.content ?? "",
        usage: chunk.usage
          ? {
              inputTokens: chunk.usage.prompt_tokens ?? 0,
              outputTokens: chunk.usage.completion_tokens ?? 0,
            }
          : undefined,
      };
    }
  }
}

export class OpenRouterEmbedder implements EmbeddingProvider {
  readonly model: string;
  readonly dimensions: number;
  private readonly baseUrl: string;
  private readonly siteUrl?: string;
  private readonly appName: string;

  constructor(
    private readonly apiKey: string,
    model = "openai/text-embedding-3-small",
    dimensions = 1536,
    options: { baseUrl?: string; siteUrl?: string; appName?: string } = {},
  ) {
    this.model = model;
    this.dimensions = dimensions;
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
    this.siteUrl = options.siteUrl;
    this.appName = options.appName ?? "WebAssist AI";
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (!texts.length) return [];
    const res = await fetch(`${this.baseUrl}/embeddings`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.apiKey}`,
        "x-title": this.appName,
        ...(this.siteUrl ? { "http-referer": this.siteUrl } : {}),
      },
      body: JSON.stringify({
        model: this.model,
        input: texts,
        dimensions: this.dimensions,
      }),
      signal: AbortSignal.timeout(30_000),
    });
    await ensureOk(res, "openrouter-embed");
    const json = (await res.json()) as { data: { embedding: number[]; index: number }[] };
    return json.data.sort((a, b) => a.index - b.index).map(item => item.embedding);
  }
}
