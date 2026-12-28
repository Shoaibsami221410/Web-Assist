import {
  buildMessages,
  buildSystemPrompt,
  costMicros,
  createEmbedder,
  createLLM,
  providerConfigFromEnv,
  tokenize,
} from "@webassist/ai-core";
import type { AIProvider, EmbeddingProvider, Msg } from "@webassist/ai-core";
import { PlanLimitError, type DataStore } from "@webassist/database";
import type { Message, RetrievedChunk, Website } from "@webassist/types";

export interface ChatRunInput {
  organizationId: string;
  website: Website;
  visitorId: string;
  conversationId?: string;
  question: string;
  embedder?: EmbeddingProvider;
  provider?: AIProvider;
  minSimilarity?: number;
  retrievalLimit?: number;
  monthlyMessageLimit?: number;
  billingPeriodStart?: Date;
  signal?: AbortSignal;
  onStart?: (meta: { conversationId: string; sources: RetrievedChunk[] }) => void;
  onDelta?: (text: string) => void;
}

export interface ChatRun {
  conversationId: string;
  visitorMessage: Message;
  assistantMessage: Message | null;
  answer: string;
  sources: RetrievedChunk[];
  fallback: boolean;
  handover: boolean;
  partial?: boolean;
  providerModel: string;
}

export function detectLanguage(text: string): "bn" | "en" | "mixed" {
  const bangla = (text.match(/\p{Script=Bengali}/gu) ?? []).length;
  const latin = (text.match(/\p{Script=Latin}/gu) ?? []).length;
  if (bangla && latin) return "mixed";
  if (latin && /\b(ami|apni|koto|kivabe|ki|ache|nai|kore|dhaka|bangla|banglish)\b/i.test(text)) return "mixed";
  return bangla > latin ? "bn" : "en";
}

export async function runGroundedChat(store: DataStore, input: ChatRunInput): Promise<ChatRun> {
  const startedAt = Date.now();
  const providerConfig = providerConfigFromEnv();
  const embedder = input.embedder ?? createEmbedder(providerConfig);
  const provider = input.provider ?? createLLM(providerConfig);
  const existingConversation = input.conversationId
    ? await store.getConversation(input.organizationId, input.conversationId)
    : null;
  if (input.conversationId && !existingConversation) throw new Error("Conversation not found");
  if (existingConversation && existingConversation.websiteId !== input.website.id) {
    throw new Error("Conversation does not belong to this website");
  }

  const history = existingConversation
    ? (await store.listMessages(input.organizationId, existingConversation.id, 12))
      .map<Msg>(m => ({ role: m.role === "visitor" ? "user" : "assistant", content: m.content }))
    : [];

  const standaloneQuery = await rewriteFollowUp(input.question, history);
  const [embedding] = await embedder.embed([standaloneQuery]);
  if (!embedding) throw new Error("Embedding provider returned no vector");
  const targetLimit = input.retrievalLimit ?? 10;
  const candidateLimit = Math.max(24, targetLimit * 3);
  const [chunks, indexedDocs] = await Promise.all([
    store.matchChunks(
      input.organizationId,
      input.website.id,
      embedding,
      standaloneQuery,
      candidateLimit,
    ),
    store.listDocuments(input.organizationId, input.website.id),
  ]);

  const queryTerms = new Set(tokenize(standaloneQuery));
  const minSim = input.minSimilarity ?? 0.12;
  const relevant = chunks.filter(chunk => {
    if (chunk.similarity >= minSim) return true;
    if (!chunk.keywordMatch) return false;
    const overlap = new Set(tokenize(chunk.content).filter(term => queryTerms.has(term)));
    return overlap.size >= 2;
  });
  const evidence = selectDiverseChunks(relevant, targetLimit, 2);
  const sitePages = indexedDocs
    .filter(doc => doc.status === "indexed" && doc.title)
    .map(doc => ({ title: doc.title!, url: doc.sourceUri }));
  const fallback = evidence.length === 0;
  const handover = fallback && input.website.settings.handoverEnabled;
  const system = buildSystemPrompt({
    assistantName: input.website.settings.assistantName,
    businessName: input.website.settings.businessName,
    tone: input.website.settings.tone,
    length: input.website.settings.length,
    language: input.website.settings.language,
    fallbackMessage: input.website.settings.fallbackMessage,
  });
  const messages = fallback
    ? [...history, { role: "user" as const, content: `Visitor question: ${input.question}` }]
    : buildMessages(
        history,
        evidence.map(c => ({ id: c.id, content: c.content, source: c.source })),
        input.question,
        16000,
        sitePages,
      );
  if (input.monthlyMessageLimit !== undefined && !input.billingPeriodStart) {
    throw new Error("A billing period start is required when enforcing a monthly message limit");
  }
  let usageReservationId: string | null = null;
  if (!fallback && input.monthlyMessageLimit !== undefined) {
    const billingPeriodStart = input.billingPeriodStart;
    if (!billingPeriodStart) throw new Error("A billing period start is required when enforcing a monthly message limit");
    usageReservationId = await store.reserveMonthlyUsage(
      input.organizationId,
      input.website.id,
      billingPeriodStart,
      input.monthlyMessageLimit,
    );
    if (!usageReservationId) throw new PlanLimitError("monthly AI messages", input.monthlyMessageLimit);
  }

  try {
    const conversation = existingConversation ??
      await store.createConversation(input.organizationId, input.website.id, input.visitorId);
    const visitorMessage = await store.addMessage(input.organizationId, {
      conversationId: conversation.id,
      role: "visitor",
      content: input.question,
    });

    input.onStart?.({ conversationId: conversation.id, sources: evidence });

    let answer = "";
    let inputTokens = 0;
    let outputTokens = 0;
    let partial = false;

    if (fallback) {
      answer = input.website.settings.fallbackMessage;
      input.onDelta?.(answer);
    } else if (input.onDelta) {
      try {
        for await (const delta of provider.stream({ system, messages, signal: input.signal })) {
          if (delta.usage) {
            inputTokens = delta.usage.inputTokens;
            outputTokens = delta.usage.outputTokens;
          }
          if (delta.text) {
            answer += delta.text;
            input.onDelta(delta.text);
          }
          if (input.signal?.aborted) {
            partial = true;
            break;
          }
        }
        if (input.signal?.aborted) partial = true;
      } catch (streamError) {
        if (input.signal?.aborted || (streamError instanceof Error && streamError.name === "AbortError")) {
          partial = true;
        } else {
          throw streamError;
        }
      }
    } else {
      const response = await provider.generate({ system, messages });
      answer = response.text;
      inputTokens = response.inputTokens;
      outputTokens = response.outputTokens;
    }

    const sources = evidence;
    const messageStatus = partial ? "partial" : "complete";
    const assistantMessage = (!partial || answer.trim().length > 0)
      ? await store.addMessage(input.organizationId, {
        conversationId: conversation.id,
        role: "assistant",
        content: answer,
        sources: sources.map(chunk => ({
          id: chunk.id,
          title: chunk.source,
          url: chunk.source,
        })),
        confidence: evidence.length ? Math.max(...evidence.map(chunk => chunk.similarity)) : 0,
        status: messageStatus,
        latencyMs: Date.now() - startedAt,
      })
      : null;

    const computedCost = costMicros(providerConfig, inputTokens, outputTokens);
    if (partial) {
      if (usageReservationId) await store.releaseMonthlyUsage(usageReservationId);
      await store.recordUsage({
        organizationId: input.organizationId,
        websiteId: input.website.id,
        messageId: assistantMessage?.id ?? null,
        model: provider.model,
        inputTokens,
        outputTokens,
        costMicros: computedCost,
        billable: false,
        status: "error",
      });
    } else {
      const usageEvent = {
        organizationId: input.organizationId,
        websiteId: input.website.id,
        messageId: assistantMessage?.id ?? null,
        model: provider.model,
        inputTokens,
        outputTokens,
        costMicros: computedCost,
        billable: !fallback,
        status: fallback ? "fallback" : "ok",
      } as const;
      if (usageReservationId) {
        await store.completeMonthlyUsage(usageReservationId, usageEvent);
      } else {
        await store.recordUsage(usageEvent);
      }
    }

    if (fallback) {
      await store.recordUnanswered({
        organizationId: input.organizationId,
        websiteId: input.website.id,
        conversationId: conversation.id,
        question: input.question,
        reason: "no_evidence",
      });
    }

    return {
      conversationId: conversation.id,
      visitorMessage,
      assistantMessage,
      answer,
      sources,
      fallback,
      handover,
      partial,
      providerModel: provider.model,
    };
  } catch (error) {
    if (usageReservationId) await store.releaseMonthlyUsage(usageReservationId);
    throw error;
  }
}

async function rewriteFollowUp(question: string, history: Msg[]): Promise<string> {
  if (!history.length) return question;
  const prior = history.filter(m => m.role === "user").at(-1)?.content;
  if (!prior) return question;
  if (/^(and|what about|how about|also|আরও|তাহলে)/i.test(question.trim())) return `${prior} ${question}`;
  return question;
}

/**
 * Ensures one long page (such as a homepage) cannot crowd out subpages (like individual project or product pages).
 * Pass 1 takes up to `maxPerDoc` chunks per document in relevance order; Pass 2 fills any remaining slots.
 */
function selectDiverseChunks(chunks: RetrievedChunk[], limit: number, maxPerDoc = 2): RetrievedChunk[] {
  const picked: RetrievedChunk[] = [];
  const overflow: RetrievedChunk[] = [];
  const counts = new Map<string, number>();

  for (const chunk of chunks) {
    const seen = counts.get(chunk.documentId) ?? 0;
    if (seen < maxPerDoc) {
      picked.push(chunk);
      counts.set(chunk.documentId, seen + 1);
      if (picked.length >= limit) return picked;
    } else {
      overflow.push(chunk);
    }
  }

  for (const chunk of overflow) {
    if (picked.length >= limit) break;
    picked.push(chunk);
  }
  return picked;
}
