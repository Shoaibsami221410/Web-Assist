# Database & Supabase Connection Guide

WebAssist AI uses **PostgreSQL + pgvector** for multi-tenant data, vector search, Row Level Security (RLS), and usage metering.

In local development, the app defaults to `DATA_STORE=memory` so you can test immediately with zero setup. To persist data permanently across restarts (and in production), connect **Supabase** (recommended, free tier available) or **local Docker Postgres**.

---

## Option A — Connect Supabase (Recommended, 3 minutes)

### 1. Create a Supabase project
1. Open [supabase.com/dashboard](https://supabase.com/dashboard) and click **New project**.
2. Choose a project name (e.g. `webassist-ai`), set a strong database password, and pick the closest region (e.g. Singapore).

### 2. Copy your connection string and API keys
1. Click **Connect** (top bar of your Supabase project) → **Connection string** → select **Transaction pooler** (port `6543`) or **Direct connection** (port `5432`) and copy the URI:
   ```text
   postgresql://postgres.[PROJECT-REF]:[YOUR-DB-PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres
   ```
   *(If your password has special characters like `@`, `#`, or `%`, URL-encode them first.)*
2. Go to **Project Settings → API** and copy:
   - **Project URL** (`https://xxxx.supabase.co`)
   - **anon public key** (`eyJhbGci...`)

### 3. Update `apps/dashboard/.env.local`
```env
DATA_STORE=postgres
DATABASE_URL=postgresql://postgres.[PROJECT-REF]:[YOUR-DB-PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres

NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGci...

SESSION_JWT_SECRET=replace-with-a-random-32-plus-character-secret

LLM_PROVIDER=gemini
LLM_MODEL=gemini-3.5-flash-lite
LLM_API_KEY=your-gemini-api-key
EMBEDDING_PROVIDER=gemini
EMBEDDING_MODEL=gemini-embedding-001
EMBEDDING_DIMENSIONS=1536

NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 4. Run all 5 SQL migrations (works on Windows, macOS, Linux)
From the repository root (`webassist-ai/`):
```bash
npm run db:migrate
```
This automatically:
- Enables `pgvector` and `pgcrypto`
- Creates all multi-tenant tables (`organizations`, `organization_members`, `websites`, `documents`, `knowledge_chunks`, `knowledge_jobs`, `conversations`, `messages`, `usage_events`, `usage_reservations`, `unanswered_questions`, `audit_logs`)
- Installs Row Level Security (RLS) policies and hybrid vector+keyword `match_chunks_v2()`
- Tracks applied migrations in `public._webassist_migrations` so re-running is safe

### 5. Enable Email & Google Sign In (optional, for real multi-user login)
1. In Supabase → **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:3000` (or your Vercel URL in production)
   - **Redirect URLs:** add `http://localhost:3000/auth/callback` and `https://<your-domain>/auth/callback`
2. In **Authentication → Providers → Google**: enable Google and paste your Google Cloud OAuth Client ID and Client Secret.

### 6. Restart and verify
```bash
npm run dev
```
Open `http://localhost:3000/api/health` — you should see:
```json
{ "ok": true, "dataStore": "postgres", "llmProvider": "gemini", "embeddingProvider": "gemini" }
```

---

## Option B — Local Docker Postgres + pgvector

If you have Docker Desktop installed:
```bash
npm run db:up
```
Set in `apps/dashboard/.env.local`:
```env
DATA_STORE=postgres
DATABASE_URL=postgres://postgres:postgres@localhost:54322/webassist
```
Then run:
```bash
npm run db:migrate
```

---

## Schema & Isolation Verification
- Migrations live in `supabase/migrations/` (`0001_init.sql` through `0005_usage_reservations.sql`).
- Every tenant-owned table carries `organization_id` (and website-scoped tables also carry `website_id`).
- Cross-tenant RLS and retrieval isolation tests live in `supabase/tests/isolation.sql` and run automatically in GitHub Actions CI.
