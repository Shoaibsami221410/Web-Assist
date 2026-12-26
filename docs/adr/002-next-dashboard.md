# ADR 002: Next.js dashboard foundation

## Context

Phase 1 requires authenticated organization and website management, while the repository
had no dashboard application.

## Options

1. Add a separate dashboard framework.
2. Add Next.js at the monorepo root and keep private routes server-side.

## Decision

Use Next.js App Router for the dashboard. Private API routes derive the organization from
the session, validate request bodies with Zod, enforce a role and rate limit, and call the
same `DataStore` port used by the rest of the application.

The initial demo session is explicitly local-only; real Supabase Auth is a subsequent
authentication implementation step.
