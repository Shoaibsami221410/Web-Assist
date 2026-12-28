export interface AppConfig {
  isProduction: boolean;
  appUrl: string;
  sessionSecret: string;
  sessionTtlSeconds: number;
  /** Minimum cosine similarity for a chunk to count as evidence (keyword matches also count). */
  minSimilarity: number;
  retrievalLimit: number;
  chunkMaxTokens: number;
  chunkOverlapTokens: number;
  /** Per visitor+website: max chat messages per minute. */
  chatRatePerMinute: number;
}

export function configFromEnv(env: Record<string, string | undefined> = process.env): AppConfig {
  const isProduction = env.NODE_ENV === "production";
  const secret = env.SESSION_JWT_SECRET ?? "";
  const isBuildPhase = env.NEXT_PHASE === "phase-production-build";
  if (isProduction && !isBuildPhase && (secret.length < 32 || secret.startsWith("change-me"))) {
    throw new Error("SESSION_JWT_SECRET must be a random string of at least 32 characters in production");
  }
  const mockEmbeddings = (env.EMBEDDING_PROVIDER ?? "mock") === "mock";
  return {
    isProduction,
    appUrl: (env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, ""),
    sessionSecret: secret || "dev-only-insecure-session-secret-change-me",
    sessionTtlSeconds: 60 * 60,
    minSimilarity: Number(env.RAG_MIN_SIMILARITY ?? (mockEmbeddings ? 0.12 : 0.38)),
    retrievalLimit: 10,
    chunkMaxTokens: 400,
    chunkOverlapTokens: 60,
    chatRatePerMinute: Number(env.CHAT_RATE_PER_MINUTE ?? 12),
  };
}
