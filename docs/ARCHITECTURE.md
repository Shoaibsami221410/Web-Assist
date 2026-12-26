# Architecture

WebAssist AI uses a modular TypeScript monorepo and a separate worker.

The dashboard and private API call the `@webassist/database` `DataStore` interface.
Tenancy is explicit at repository boundaries. Postgres RLS remains the database-level
guard. Public widget access derives the tenant from a verified public website key.

Current local development uses `MemoryStore`. Production uses `PostgresStore` through
`DATA_STORE=postgres`.

Knowledge indexing is tracked in `knowledge_jobs`. With `REDIS_URL` configured, the
dashboard enqueues BullMQ jobs and the worker processes them. Without Redis, local
development runs the same indexing function in-process and persists job state in the
memory adapter.
