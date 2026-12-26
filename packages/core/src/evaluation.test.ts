import { describe, expect, it } from "vitest";
import { summarizeAnswerEvaluation } from "./evaluation";

describe("answer evaluation metrics", () => {
  it("calculates retrieval, answer quality, fallback, latency, and cost metrics", () => {
    const summary = summarizeAnswerEvaluation([
      { id: "grounded-hit", answerable: true, expectedDocumentIds: ["delivery"] },
      { id: "grounded-miss", answerable: true, expectedDocumentIds: ["returns"] },
      { id: "safe-fallback", answerable: false, expectedDocumentIds: [] },
      { id: "hallucination", answerable: false, expectedDocumentIds: [] },
    ], [
      { id: "grounded-hit", fallback: false, sourceDocumentIds: ["delivery"], latencyMs: 10, costMicros: 500 },
      { id: "grounded-miss", fallback: false, sourceDocumentIds: ["sizes"], latencyMs: 20, costMicros: 500 },
      { id: "safe-fallback", fallback: true, sourceDocumentIds: [], latencyMs: 30, costMicros: 0 },
      { id: "hallucination", fallback: false, sourceDocumentIds: ["returns"], latencyMs: 40, costMicros: 1000 },
    ]);

    expect(summary).toEqual({
      retrievalHitRate: 0.5,
      groundedness: 1 / 3,
      correctFallbackRate: 0.5,
      hallucinationRate: 0.5,
      medianLatencyMs: 20,
      p95LatencyMs: 40,
      costPerAnswerMicros: 2000 / 3,
    });
  });

  it("rejects mismatched observations instead of hiding missing evaluation results", () => {
    expect(() => summarizeAnswerEvaluation([
      { id: "case", answerable: true, expectedDocumentIds: ["doc"] },
    ], [])).toThrow("unique, matching IDs");
  });
});
