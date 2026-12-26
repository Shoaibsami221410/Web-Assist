# WebAssist AI

Multi-tenant AI website chat assistant. See the plan doc for architecture.

## What exists (Phase 1-6 in progress)
- `supabase/migrations/0001_init.sql`: schema, RLS, hybrid `match_chunks()` retrieval
- `supabase/tests/isolation.sql`: tenant-isolation test (run in CI)
- `packages/ai-core`: provider interfaces, structure-aware chunker, grounded prompt builder
- `packages/validation`: zod schemas for public/private API input
- `packages/core/src/knowledge/url-guard.ts`: SSRF-safe fetch (re-validates every redirect)
- `packages/core/src/knowledge/ingest.ts`: FAQ/text/URL indexing pipeline
- `apps/dashboard/lib/knowledge-queue.ts`: tracked local jobs and BullMQ enqueueing
- `apps/worker/src/index.ts`: BullMQ worker with retry-aware job status transitions
- `apps/dashboard/app/api/chat`: signed visitor sessions, grounded chat, resume, feedback and handover
- `apps/dashboard/app/api/conversations`: tenant-scoped team inbox, replies and status transitions
- `packages/core/src/question-intelligence.ts`: local embedding-based unanswered-question clustering
- Dashboard analytics: conversation volume, evidence/fallback balance, popular topics and handover rate
- Monthly AI usage meter based on billable messages and the active plan limit
- Website and monthly AI usage caps are enforced server-side, including concurrent usage reservations
- Billing plan comparison is available; checkout stays disabled until a built-in payment provider is selected and configured
- Production dashboard sessions use Supabase Auth and an active organization membership; local development retains the seeded demo session
- Production API rate limits use Redis-backed atomic token buckets; local development uses in-memory limits
- Dependency audit currently reports no known npm advisories; production deployment validation and application security review remain required
- `apps/widget/src/widget.js`: standalone Shadow DOM widget loader and chat client
- `docs/WIDGET.md`: install, origin and Content Security Policy guide
- `docs/PILOT_VALIDATION.md`: Phase 7 pilot protocol and exit criteria

## Run
```
npm install
npm run dev
npm test
npm run typecheck
npm run build
```

Open `http://localhost:3000`. The local demo session is seeded with Dhaka Threads
organization data, websites, conversations and unanswered questions. `npm start` is
for production only; configure `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_ANON_KEY`, a production database, and a user membership before
signing into the dashboard.

## Phase 1 demo

1. Open the dashboard home.
2. Review the knowledge-health ring and Teach Moment cards.
3. Confirm the website list at the bottom of the page.
4. Add `shop.example.com` and verify that it appears in the local website list.
5. Use `GET /api/organization` and `GET /api/websites` to verify the API.

## Phase 2 knowledge demo

1. Open the dashboard and scroll to **Knowledge**.
2. Use the **FAQ** tab to add:
   - Question: `Do you deliver outside Dhaka?`
   - Answer: `Delivery outside Dhaka costs 120 taka and arrives within 3 to 5 working days.`
3. Wait briefly, then confirm the source shows `indexed`, one chunk, and a sync time.
4. Use `GET /api/knowledge?websiteId=<website-id>` to inspect source statuses.

## Known limitations

- Local development uses an explicitly seeded demo session; production dashboard routes require Supabase Auth and a membership in an active organization.
- Hosted Supabase sign-in, membership provisioning, refresh-cookie behavior, and multi-instance Redis throttling still need staging verification. Production also requires Postgres, Redis, and a strong `SESSION_JWT_SECRET`.
- Billing prices are illustrative. No live checkout is configured, and the legal pages are drafts that require owner and counsel review.
- Docker, psql and bash were unavailable in this Windows session, so SQL isolation tests
  could not be executed locally. They remain available in CI and in `pnpm db:reset`.
- PDF and DOCX parsing require sandboxed storage/parsing infrastructure and are not enabled yet.
- Redis/BullMQ is available for deployments, while local development uses an in-process pipeline.
- Phase 3 uses the mock extractive provider and hash embedding locally; provider bake-off and real model selection remain required.
- SSE disconnect cancellation and provider-upstream cancellation need final production wiring.
- The local knowledge queue runs in-process; configure `REDIS_URL` and run `npm run dev:worker` to use BullMQ.

## Phase 4 widget demo

1. In local development, expand **Install widget** and click **Preview widget** to open the floating chat.
2. Copy the script tag and add it to a page whose origin is allowed for that website.
3. Open the floating assistant, submit a suggested question, and verify the streamed reply.
4. See [docs/WIDGET.md](docs/WIDGET.md) for Content Security Policy and deployment notes.

## Phase 5 business features demo

1. Open **Conversation inbox** and select the waiting handover.
2. Take over, reply as the team, then resolve or reopen the conversation.
3. Use **Teach your assistant** to answer a repeated topic once; all matching unanswered questions resolve together.
4. Review the four support analytics and the plan-based monthly AI usage meter.
5. After requesting a person in the widget, verify a team reply appears in the visitor chat.

## Phase 6 status

The user selected bKash and Nagad as payment targets, but their adapters are not implemented, so checkout and payment webhooks remain unavailable. Provider adapters must be included in the application and configured with server-side secrets; the application does not download executable provider code. Review [the launch checklist](docs/LAUNCH_CHECKLIST.md), [operations runbook](docs/OPERATIONS.md), [evaluation protocol](docs/EVALUATION.md), and [pilot validation protocol](docs/PILOT_VALIDATION.md) before onboarding a pilot.
