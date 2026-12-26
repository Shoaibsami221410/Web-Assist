# ADR 001: Memory adapter for local development

## Context

The first application sessions must be usable without provisioning Supabase or Postgres.

## Options

1. Require Postgres for every local run.
2. Add a process-memory adapter behind the existing `DataStore` port.

## Decision

Use `MemoryStore` as the zero-config development adapter. Production rejects it unless
`ALLOW_MEMORY_STORE=true` is explicitly set, but production should use `DATA_STORE=postgres`.

## Consequences

Local development is fast and deterministic. State is lost on restart, and the adapter must
preserve the same tenant scoping assumptions as the Postgres implementation.
