export type Role = "user" | "assistant";
export interface Msg { role: Role; content: string }
export interface AIResponse { text: string; inputTokens: number; outputTokens: number; model: string }
export interface TokenUsage { inputTokens: number; outputTokens: number }
/** A streamed piece of text. Providers that report usage attach it to (usually) the final delta. */
export interface Delta { text: string; usage?: TokenUsage }

/** Provider-agnostic LLM interface. Add new vendors by implementing this; nothing else changes. */
export interface AIProvider {
  readonly name: string;
  readonly model: string;
  generate(p: { system: string; messages: Msg[]; temperature?: number }): Promise<AIResponse>;
  stream(p: { system: string; messages: Msg[]; signal?: AbortSignal }): AsyncIterable<Delta>;
}

export interface EmbeddingProvider {
  readonly model: string;
  readonly dimensions: number;
  embed(texts: string[]): Promise<number[][]>;
}
