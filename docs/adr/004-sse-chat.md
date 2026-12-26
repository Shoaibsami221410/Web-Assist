# ADR 004: SSE chat protocol

## Context

The public chat endpoint must stream answers safely without exposing tenant secrets and
must persist complete or partial outcomes.

## Options

1. Return JSON responses only.
2. Add a WebSocket service.
3. Use server-sent events on one public POST endpoint.

## Decision

Use an SSE stream with `message_start`, `delta`, `sources`, `handover_offered`,
`message_end`, and `error` events. The public request uses a Zod schema, HMAC visitor
session, origin allow-list, rate limit, and tenant-scoped store methods.

The Phase 3 local implementation uses the existing mock provider for deterministic
answers. It has the same provider interface and SSE contract as production adapters.

## Consequences

SSE is compatible with the one-script widget and does not require a new realtime service.
Upstream generation cancellation and partial-message persistence remain required before
the widget is considered production-complete.
