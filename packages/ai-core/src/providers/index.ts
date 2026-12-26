import type { AIProvider, EmbeddingProvider } from "../provider";
import { GeminiEmbedder, GeminiProvider } from "./gemini";
import { HashEmbedder, MockLLM } from "./mock";
import { OpenAIEmbedder, OpenAIProvider } from "./openai";

export interface ProviderConfig {
  llmProvider: "mock" | "gemini" | "openai";
  llmModel?: string;
  llmApiKey?: string;
  embeddingProvider: "mock" | "gemini" | "openai";
  embeddingModel?: string;
  embeddingApiKey?: string;
  embeddingDimensions: number;
  /** USD per 1M tokens; used for cost tracking only. Keep in sync with your provider's price list. */
  inputCostPerMTok?: number;
  outputCostPerMTok?: number;
}

export function providerConfigFromEnv(env: Record<string, string | undefined> = process.env): ProviderConfig {
  const pick = <T extends string>(v: string | undefined, allowed: readonly T[], d: T): T =>
    (allowed as readonly string[]).includes(v ?? "") ? (v as T) : d;
  const kinds = ["mock", "gemini", "openai"] as const;
  return {
    llmProvider: pick(env.LLM_PROVIDER, kinds, "mock"),
    llmModel: env.LLM_MODEL || undefined,
    llmApiKey: env.LLM_API_KEY || undefined,
    embeddingProvider: pick(env.EMBEDDING_PROVIDER, kinds, "mock"),
    embeddingModel: env.EMBEDDING_MODEL || undefined,
    embeddingApiKey: env.EMBEDDING_API_KEY || env.LLM_API_KEY || undefined,
    embeddingDimensions: Number(env.EMBEDDING_DIMENSIONS ?? 1536) || 1536,
    inputCostPerMTok: Number(env.LLM_COST_INPUT_PER_MTOK ?? 0) || 0,
    outputCostPerMTok: Number(env.LLM_COST_OUTPUT_PER_MTOK ?? 0) || 0,
  };
}

function requireKey(key: string | undefined, what: string): string {
  if (!key) throw new Error(`${what} requires an API key (set LLM_API_KEY / EMBEDDING_API_KEY)`);
  return key;
}

export function createLLM(c: ProviderConfig): AIProvider {
  switch (c.llmProvider) {
    case "gemini": return new GeminiProvider(requireKey(c.llmApiKey, "Gemini"), c.llmModel);
    case "openai": return new OpenAIProvider(requireKey(c.llmApiKey, "OpenAI"), c.llmModel);
    default: return new MockLLM();
  }
}

export function createEmbedder(c: ProviderConfig): EmbeddingProvider {
  switch (c.embeddingProvider) {
    case "gemini": return new GeminiEmbedder(requireKey(c.embeddingApiKey, "Gemini embeddings"), c.embeddingModel, c.embeddingDimensions);
    case "openai": return new OpenAIEmbedder(requireKey(c.embeddingApiKey, "OpenAI embeddings"), c.embeddingModel, c.embeddingDimensions);
    default: return new HashEmbedder(c.embeddingDimensions);
  }
}

/** Cost in micro-dollars (1e-6 USD) so it can be stored as an integer. */
export function costMicros(c: ProviderConfig, inputTokens: number, outputTokens: number): number {
  return Math.round(inputTokens * (c.inputCostPerMTok ?? 0) + outputTokens * (c.outputCostPerMTok ?? 0));
}
