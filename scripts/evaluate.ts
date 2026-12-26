import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  runMemoryAnswerEvaluation,
  type AnswerEvaluationSummary,
  type EvaluationDataset,
  type EvaluationDatasetCase,
  type EvaluationDatasetDocument,
} from "@webassist/core";

type Thresholds = Partial<Record<keyof AnswerEvaluationSummary, { min?: number; max?: number }>>;

const metricKeys: (keyof AnswerEvaluationSummary)[] = [
  "retrievalHitRate",
  "groundedness",
  "correctFallbackRate",
  "hallucinationRate",
  "medianLatencyMs",
  "p95LatencyMs",
  "costPerAnswerMicros",
];

function record(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${label} must be a JSON object`);
  }
  return value as Record<string, unknown>;
}

function text(value: unknown, label: string, maxLength: number): string {
  if (typeof value !== "string" || !value.trim() || value.length > maxLength) {
    throw new Error(`${label} must be a non-empty string of at most ${maxLength} characters`);
  }
  return value.trim();
}

function parseDataset(value: unknown): EvaluationDataset {
  const input = record(value, "Dataset");
  if (!Array.isArray(input.documents) || input.documents.length < 1 || input.documents.length > 500) {
    throw new Error("Dataset documents must contain between 1 and 500 entries");
  }
  if (!Array.isArray(input.cases) || input.cases.length < 1 || input.cases.length > 1000) {
    throw new Error("Dataset cases must contain between 1 and 1000 entries");
  }

  const documents: EvaluationDatasetDocument[] = input.documents.map((value, index) => {
    const item = record(value, `Document ${index + 1}`);
    return {
      id: text(item.id, `Document ${index + 1} ID`, 128),
      title: text(item.title, `Document ${index + 1} title`, 500),
      content: text(item.content, `Document ${index + 1} content`, 200_000),
    };
  });
  const sourceIds = new Set(documents.map(item => item.id));
  if (sourceIds.size !== documents.length) throw new Error("Dataset source IDs must be unique");

  const cases: EvaluationDatasetCase[] = input.cases.map((value, index) => {
    const item = record(value, `Case ${index + 1}`);
    if (typeof item.answerable !== "boolean") throw new Error(`Case ${index + 1} answerable must be a boolean`);
    if (!Array.isArray(item.expectedDocumentIds)) {
      throw new Error(`Case ${index + 1} expectedDocumentIds must reference dataset sources`);
    }
    const expectedDocumentIds = item.expectedDocumentIds.map(id => {
      if (typeof id !== "string" || !sourceIds.has(id)) {
        throw new Error(`Case ${index + 1} expectedDocumentIds must reference dataset sources`);
      }
      return id;
    });
    if (item.answerable && expectedDocumentIds.length === 0) {
      throw new Error(`Answerable case ${index + 1} must include an expected source`);
    }
    const conversationGroup = item.conversationGroup === undefined
      ? undefined
      : text(item.conversationGroup, `Case ${index + 1} conversationGroup`, 128);
    return {
      id: text(item.id, `Case ${index + 1} ID`, 128),
      question: text(item.question, `Case ${index + 1} question`, 5_000),
      answerable: item.answerable,
      expectedDocumentIds,
      ...(conversationGroup ? { conversationGroup } : {}),
    };
  });
  if (new Set(cases.map(item => item.id)).size !== cases.length) {
    throw new Error("Dataset case IDs must be unique");
  }

  return {
    name: text(input.name, "Dataset name", 120),
    version: text(input.version, "Dataset version", 80),
    documents,
    cases,
  };
}

function parseThresholds(value: unknown): Thresholds {
  const input = record(value, "Thresholds");
  const entries = Object.entries(input);
  if (!entries.length) throw new Error("Thresholds must include at least one metric");

  const thresholds: Thresholds = {};
  for (const [rawKey, rawBounds] of entries) {
    if (!metricKeys.includes(rawKey as keyof AnswerEvaluationSummary)) {
      throw new Error(`Unsupported evaluation metric: ${rawKey}`);
    }
    const key = rawKey as keyof AnswerEvaluationSummary;
    const bounds = record(rawBounds, `Threshold for ${key}`);
    const min = bounds.min;
    const max = bounds.max;
    if ((min !== undefined && (typeof min !== "number" || !Number.isFinite(min))) ||
      (max !== undefined && (typeof max !== "number" || !Number.isFinite(max))) ||
      (min === undefined && max === undefined) ||
      (min !== undefined && max !== undefined && min > max)) {
      throw new Error(`Threshold for ${key} must have valid min and/or max bounds`);
    }
    thresholds[key] = {
      ...(min === undefined ? {} : { min }),
      ...(max === undefined ? {} : { max }),
    };
  }
  return thresholds;
}

function checkThresholds(summary: AnswerEvaluationSummary, thresholds: Thresholds) {
  return Object.entries(thresholds).flatMap(([rawKey, bounds]) => {
    const key = rawKey as keyof AnswerEvaluationSummary;
    const value = summary[key];
    const failures: string[] = [];
    if (bounds?.min !== undefined && value < bounds.min) {
      failures.push(`${key} ${value} is below minimum ${bounds.min}`);
    }
    if (bounds?.max !== undefined && value > bounds.max) {
      failures.push(`${key} ${value} exceeds maximum ${bounds.max}`);
    }
    return failures;
  });
}

function option(name: string): string | undefined {
  const matches = process.argv.flatMap((argument, index) => argument === name ? [index] : []);
  if (matches.length > 1) throw new Error(`${name} may only be specified once`);
  if (!matches.length) return undefined;
  const value = process.argv[matches[0]! + 1];
  if (!value || value.startsWith("--")) throw new Error(`${name} requires a file path`);
  return value;
}

async function main() {
  if (process.argv.includes("--help")) {
    console.log("Usage: npm run evaluate -- --dataset <path> [--thresholds <path>]");
    return;
  }
  const datasetPath = option("--dataset");
  if (!datasetPath) throw new Error("Usage: npm run evaluate -- --dataset <path> [--thresholds <path>]");
  const rawDataset = JSON.parse(await readFile(resolve(datasetPath), "utf8")) as unknown;
  const dataset = parseDataset(rawDataset);
  const result = await runMemoryAnswerEvaluation(dataset);
  const thresholdsPath = option("--thresholds");
  const thresholds = thresholdsPath
    ? parseThresholds(JSON.parse(await readFile(resolve(thresholdsPath), "utf8")) as unknown)
    : undefined;

  if (thresholds?.costPerAnswerMicros && !result.runner.providerCostMeasured) {
    throw new Error("A cost threshold cannot be checked by the mock provider; use a provider that reports real cost first");
  }
  const failures = thresholds ? checkThresholds(result.summary, thresholds) : [];
  console.log(JSON.stringify({
    dataset: { name: dataset.name, version: dataset.version, caseCount: dataset.cases.length },
    runner: result.runner,
    metrics: result.summary,
    thresholdFailures: failures,
  }, null, 2));
  if (failures.length) process.exitCode = 1;
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "Evaluation runner failed");
  process.exitCode = 1;
});
