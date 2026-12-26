# Answer-quality evaluation protocol

## Pilot dataset

The launch brief requires 100-200 real questions per pilot vertical. Collect them from pilot users, anonymize personal data, and keep the dataset private if customer terms do not allow committing it to this repository. Demo seed questions are synthetic and do not satisfy this requirement.

Each case should record:

```json
{
  "id": "delivery-outside-dhaka-001",
  "language": "en",
  "question": "How long does delivery outside Dhaka take?",
  "expectedAnswerable": true,
  "expectedSourceIds": ["delivery-policy"],
  "expectedBehavior": "answer"
}
```

Include Bangla, Banglish, typos, multi-turn follow-ups, unanswerable requests, and prompt-injection attempts. Store only approved, anonymized fixtures.

The runner accepts a JSON file with this shape:

```json
{
  "name": "retail-bangladesh",
  "version": "2026-01",
  "documents": [
    { "id": "delivery-policy", "title": "Delivery policy", "content": "Approved policy text..." }
  ],
  "cases": [
    {
      "id": "delivery-outside-dhaka-001",
      "question": "How long does delivery outside Dhaka take?",
      "answerable": true,
      "expectedDocumentIds": ["delivery-policy"]
    }
  ]
}
```

Set `conversationGroup` on ordered cases that form a multi-turn exchange. Cases
without a group run in separate conversations. Run locally with
`npm run evaluate -- --dataset <path>`. An optional thresholds JSON maps metric
names to `min` and/or `max` bounds; pass it with `--thresholds <path>`. The runner
prints metrics and threshold failures, never the questions or source content.

The current runner is deliberately local and deterministic (`HashEmbedder` plus
`MockLLM`) and stores its work in a fresh in-memory store. It checks retrieval and
fallback behavior, not production-model answer quality. Provider cost is not
measured; cost thresholds are rejected rather than reported as passing.

To enable the optional CI step, configure the GitHub Actions repository variables
`EVALUATION_DATASET_PATH` and `EVALUATION_THRESHOLDS_PATH` to files available in the
checked-out repository. Keep real customer data in a private repository or another
approved private fixture source. Choose thresholds from a reviewed baseline; do
not use the mock runner to gate production latency or cost.

## Required metrics

- **Retrieval hit rate:** answerable cases that retrieve at least one expected source divided by answerable cases.
- **Groundedness:** answered cases whose cited sources are among the expected sources divided by answered cases.
- **Correct-fallback rate:** unanswerable cases where the assistant declines to invent an answer divided by unanswerable cases.
- **Hallucination rate:** unanswerable cases that receive an unsupported factual answer divided by unanswerable cases.
- **Latency:** median and p95 end-to-end response latency.
- **Cost per answer:** total measured provider cost divided by completed answers.

Agree thresholds from a reviewed baseline before enforcing them. Run the same pinned dataset and model/configuration in CI whenever prompts, chunking, retrieval, or model selection changes. Report dataset version and configuration with every result.

## Current status

The metric summarizer and mock-backed in-memory runner are tested. CI can run the
optional threshold gate when both dataset and threshold paths are configured. No
real pilot dataset or production-model evaluation is available yet; retrieval,
answer quality, cost, and latency must still be measured against the actual pilot
corpus and provider before onboarding.
