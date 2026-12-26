export interface AnswerEvaluationCase {
  id: string;
  answerable: boolean;
  expectedDocumentIds: string[];
}

export interface AnswerEvaluationObservation {
  id: string;
  fallback: boolean;
  sourceDocumentIds: string[];
  latencyMs: number;
  costMicros: number;
}

export interface AnswerEvaluationSummary {
  retrievalHitRate: number;
  groundedness: number;
  correctFallbackRate: number;
  hallucinationRate: number;
  medianLatencyMs: number;
  p95LatencyMs: number;
  costPerAnswerMicros: number;
}

export function summarizeAnswerEvaluation(
  cases: AnswerEvaluationCase[],
  observations: AnswerEvaluationObservation[],
): AnswerEvaluationSummary {
  const caseIds = new Set(cases.map(item => item.id));
  const observationById = new Map(observations.map(item => [item.id, item]));
  if (caseIds.size !== cases.length || observationById.size !== observations.length ||
    cases.length !== observations.length || cases.some(item => !observationById.has(item.id))) {
    throw new Error("Evaluation cases and observations must have unique, matching IDs");
  }
  if (observations.some(item =>
    !Number.isFinite(item.latencyMs) || !Number.isFinite(item.costMicros) ||
    item.latencyMs < 0 || item.costMicros < 0,
  )) {
    throw new Error("Evaluation latency and cost must be finite, non-negative values");
  }

  const answerable = cases.filter(item => item.answerable);
  const unanswerable = cases.filter(item => !item.answerable);
  const answered = cases.filter(item => !observationById.get(item.id)!.fallback);
  const retrievalHits = answerable.filter(item =>
    observationById.get(item.id)!.sourceDocumentIds.some(id => item.expectedDocumentIds.includes(id)),
  ).length;
  const groundedAnswers = answered.filter(item =>
    observationById.get(item.id)!.sourceDocumentIds.some(id => item.expectedDocumentIds.includes(id)),
  ).length;
  const correctFallbacks = unanswerable.filter(item => observationById.get(item.id)!.fallback).length;
  const hallucinations = unanswerable.length - correctFallbacks;
  const latencies = observations.map(item => item.latencyMs).sort((a, b) => a - b);
  const totalCost = observations.reduce((sum, item) => sum + item.costMicros, 0);

  return {
    retrievalHitRate: answerable.length ? retrievalHits / answerable.length : 0,
    groundedness: answered.length ? groundedAnswers / answered.length : 0,
    correctFallbackRate: unanswerable.length ? correctFallbacks / unanswerable.length : 0,
    hallucinationRate: unanswerable.length ? hallucinations / unanswerable.length : 0,
    medianLatencyMs: percentile(latencies, 0.5),
    p95LatencyMs: percentile(latencies, 0.95),
    costPerAnswerMicros: answered.length ? totalCost / answered.length : 0,
  };
}

function percentile(sortedValues: number[], quantile: number) {
  if (!sortedValues.length) return 0;
  const index = Math.max(0, Math.ceil(quantile * sortedValues.length) - 1);
  return sortedValues[index]!;
}
