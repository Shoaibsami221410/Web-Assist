import { describe, expect, it } from "vitest";
import { runMemoryAnswerEvaluation } from "./evaluation-runner";

describe("memory answer evaluation runner", () => {
  it("measures retrieval and fallback behavior without sending data to an external provider", async () => {
    const result = await runMemoryAnswerEvaluation({
      name: "test dataset",
      version: "1",
      documents: [{
        id: "delivery-policy",
        title: "Delivery policy",
        content: "Delivery outside Dhaka costs 120 taka and arrives within 3 to 5 working days.",
      }],
      cases: [
        {
          id: "delivery-cost",
          question: "Delivery outside Dhaka koto?",
          answerable: true,
          expectedDocumentIds: ["delivery-policy"],
        },
        {
          id: "vat-registration",
          question: "Do you have a VAT registration number?",
          answerable: false,
          expectedDocumentIds: [],
        },
      ],
    });

    expect(result.summary.retrievalHitRate).toBe(1);
    expect(result.summary.correctFallbackRate).toBe(1);
    expect(result.observations).toHaveLength(2);
    expect(result.runner).toMatchObject({
      embeddingModel: "HashEmbedder",
      providerModel: "mock-extractive-v1",
      providerCostMeasured: false,
    });
  });

  it("rejects expected source IDs that are not in the dataset", async () => {
    await expect(runMemoryAnswerEvaluation({
      name: "invalid dataset",
      version: "1",
      documents: [{ id: "delivery", title: "Delivery", content: "Delivery information." }],
      cases: [{
        id: "case",
        question: "Delivery cost?",
        answerable: true,
        expectedDocumentIds: ["missing"],
      }],
    })).rejects.toThrow("all expected sources must exist");
  });
});
