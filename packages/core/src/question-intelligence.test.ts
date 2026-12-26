import { describe, expect, it } from "vitest";
import { clusterQuestions } from "./question-intelligence";

describe("clusterQuestions", () => {
  it("groups repeated questions and ranks clusters by frequency", async () => {
    const clusters = await clusterQuestions([
      { id: "stock", question: "Is the blue panjabi available in XL?", createdAt: "2025-01-03T00:00:00.000Z" },
      { id: "ship-1", question: "Do you ship to India?", createdAt: "2025-01-02T00:00:00.000Z" },
      { id: "ship-2", question: "Do you ship to India?", createdAt: "2025-01-01T00:00:00.000Z" },
    ]);

    expect(clusters[0]).toMatchObject({ question: "Do you ship to India?", count: 2, ids: ["ship-1", "ship-2"] });
    expect(clusters[1]).toMatchObject({ question: "Is the blue panjabi available in XL?", count: 1 });
  });

  it("returns no clusters for an empty input", async () => {
    await expect(clusterQuestions([])).resolves.toEqual([]);
  });
});
