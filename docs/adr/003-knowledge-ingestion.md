# ADR 003: In-process ingestion with a BullMQ worker shell

## Context

Phase 2 needs an executable knowledge pipeline, visible source statuses, and a path to
scale indexing independently from the dashboard.

## Options

1. Process indexing inside private dashboard requests.
2. Add BullMQ jobs and a separate worker.
3. Combine a local in-process pipeline with a BullMQ worker contract.

## Decision

Use an in-process pipeline in local development and expose the same `ingestDocument`
function to a BullMQ worker in deployed environments. The worker validates and processes
tenant-scoped document IDs; it never accepts tenant IDs in an untrusted public request.

Use hash embeddings locally only. Production embedding providers remain behind the
`EmbeddingProvider` interface.

## Consequences

FAQ and text indexing are immediately testable without Redis or Docker. Redis/BullMQ is
the production queue path. PDF/DOCX parsing remains deferred until storage and sandboxed
parsing are available.
