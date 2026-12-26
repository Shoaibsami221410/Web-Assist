# Database

The initial schema is in `supabase/migrations/0001_init.sql`.

Tenant tables carry `organization_id`; website-scoped tables also carry `website_id`.
Dashboard access is mediated by RLS and organization membership. Phase 2 adds the
tenant-scoped `knowledge_jobs` table for indexing status.

Run `bash supabase/tests/run-local.sh` against a local Postgres or CI service to verify
cross-tenant reads, writes and retrieval.
