import { HashEmbedder, MockLLM } from "@webassist/ai-core";
import { DEMO_SETTINGS, MemoryStore } from "@webassist/database";
import type { Website } from "@webassist/types";
import { performance } from "node:perf_hooks";
import { runGroundedChat } from "./chat";
import { summarizeAnswerEvaluation, type AnswerEvaluationCase, type AnswerEvaluationObservation } from "./evaluation";
import { ingestDocument } from "./knowledge/ingest";

export interface EvaluationDatasetDocument {
  id: string;
  title: string;
  content: string;
}

export interface EvaluationDatasetCase extends AnswerEvaluationCase {
  question: string;
  conversationGroup?: string;
}

export interface EvaluationDataset {
  name: string;
  version: string;
  documents: EvaluationDatasetDocument[];
  cases: EvaluationDatasetCase[];
}

export interface EvaluationRunResult {
  summary: ReturnType<typeof summarizeAnswerEvaluation>;
  observations: AnswerEvaluationObservation[];
  runner: {
    embeddingModel: "HashEmbedder";
    providerModel: string;
    providerCostMeasured: false;
  };
}

export async function runMemoryAnswerEvaluation(dataset: EvaluationDataset): Promise<EvaluationRunResult> {
  const documentIds = new Set(dataset.documents.map(document => document.id));
  const caseIds = new Set(dataset.cases.map(item => item.id));
  if (!dataset.documents.length || documentIds.size !== dataset.documents.length ||
    !dataset.cases.length || caseIds.size !== dataset.cases.length ||
    dataset.cases.some(item => item.expectedDocumentIds.some(id => !documentIds.has(id)))) {
    throw new Error("Evaluation dataset must have unique source and case IDs, and all expected sources must exist");
  }

  const organizationId = "evaluation-org";
  const websiteId = "evaluation-website";
  const createdAt = new Date().toISOString();
  const store = new MemoryStore();
  store.orgs.set(organizationId, {
    id: organizationId,
    name: dataset.name,
    planId: "free",
    status: "active",
    createdAt,
  });
  const website: Website = {
    id: websiteId,
    organizationId,
    domain: "evaluation.local",
    allowedOrigins: ["https://evaluation.local"],
    publicKey: "evaluation-only",
    settings: { ...DEMO_SETTINGS },
    verifiedAt: null,
    createdAt,
  };
  store.websites.set(websiteId, website);

  const embedder = new HashEmbedder();
  const sourceIdByDocumentId = new Map<string, string>();
  for (const source of dataset.documents) {
    const document = await store.createDocument(organizationId, {
      websiteId,
      title: source.title,
      sourceType: "txt",
      sourceUri: null,
      rawText: source.content,
    });
    sourceIdByDocumentId.set(document.id, source.id);
    await ingestDocument(store, organizationId, document.id, embedder);
  }

  const provider = new MockLLM();
  const conversations = new Map<string, string>();
  const observations: AnswerEvaluationObservation[] = [];
  for (let index = 0; index < dataset.cases.length; index += 1) {
    const item = dataset.cases[index]!;
    const conversationId = item.conversationGroup ? conversations.get(item.conversationGroup) : undefined;
    const startedAt = performance.now();
    const result = await runGroundedChat(store, {
      organizationId,
      website,
      visitorId: `evaluation-${index}`,
      conversationId,
      question: item.question,
      embedder,
      provider,
    });
    const sourceDocumentIds = result.sources.map(source => {
      const sourceId = sourceIdByDocumentId.get(source.documentId);
      if (!sourceId) throw new Error(`Evaluation retrieved an unknown source for case "${item.id}"`);
      return sourceId;
    });
    if (item.conversationGroup) conversations.set(item.conversationGroup, result.conversationId);
    observations.push({
      id: item.id,
      fallback: result.fallback,
      sourceDocumentIds,
      latencyMs: performance.now() - startedAt,
      costMicros: 0,
    });
  }

  return {
    summary: summarizeAnswerEvaluation(dataset.cases, observations),
    observations,
    runner: {
      embeddingModel: "HashEmbedder",
      providerModel: provider.model,
      providerCostMeasured: false,
    },
  };
}
