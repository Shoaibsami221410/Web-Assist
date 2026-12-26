# Roadmap

## Phase 1 - Foundation

- Dashboard shell and responsive ledger-style UI
- Organization view
- Website list and create flow
- Zod, role and rate-limit controls
- Memory/Postgres tenancy boundary
- Isolation tests preserved

## Phase 2 - Knowledge engine

- SSRF-safe URL fetch
- FAQ and text source ingestion
- Structure-aware chunking and content hashes
- Hash embedding for local development
- Versioned chunk swap
- Knowledge status ledger
- BullMQ worker shell for Redis/Postgres deployments

## Phase 3 - Chat engine

- Signed visitor sessions and origin/tenant validation
- Hybrid retrieval with tenant and website filters
- Grounded mock-provider chat
- Bangla, English and Banglish detection
- SSE event protocol
- Conversation resume
- Thumbs feedback and unanswered-question logging
- Human handover state

## Phase 4 - Embeddable widget

- Standalone loader with a Shadow DOM interface
- Streamed chat, suggested questions, source labels and human handover
- Responsive launcher, keyboard controls and reduced-motion support
- Origin-validated CORS for config, chat and handover
- Dashboard install snippet and CSP guidance

## Phase 5 - Business features

- Tenant-scoped conversation inbox with take-over, team replies, resolve and reopen actions
- Widget polls the authorized resume API after handover and displays team replies
- Embedded semantic clustering of unanswered questions; one answer teaches and resolves a full cluster
- Analytics for conversations over time, evidence-backed answers vs fallback, top topics and handover rate
- Monthly AI usage meter based on billable usage events and the organization's plan limit
- Persistent handover timestamps for accurate reporting in Postgres
- Exit criteria: an owner can answer a visitor, teach a repeated unanswered topic, and see the resulting usage and support metrics

## Phase 6 - Billing and hardening (in progress)

- Plan catalog, provider-backed checkout, signed/idempotent webhooks, and server-enforced limits
- Security and bounded load tests, production authentication, backups, and restore validation
- Terms, privacy, and browser-storage pages reviewed for the operating jurisdictions
- A 100-200 real-question evaluation set per pilot vertical, covering Bangla, Banglish, typos, follow-ups, unanswerable questions, and prompt-injection attempts
- Track retrieval hit rate, groundedness, correct-fallback rate, hallucination rate, latency, and cost per answer; run evaluation gates in CI for prompt, chunking, retrieval, and model changes
- Exit criteria: launch checklist complete and pilot onboarding ready

### Phase 6 progress

- Website creation is capped by the active plan; monthly AI usage uses atomic reservations so concurrent requests cannot exceed the plan limit.
- The production demo session is disabled; dashboard login now uses Supabase Auth, resolves organization membership, and refreshes sessions through the Next.js proxy convention. All API rate limits now use Redis atomic token buckets in production; hosted-project authentication and multi-instance Redis behavior still need staging verification.
- Dependency security upgrades (Zod 4, Vitest 4, Next.js 16) pass the current type-check, tests, production build, and `npm audit`; application-level security review and hosted-environment validation remain outstanding.
- The billing page displays plan limits; the user selected bKash and Nagad as targets, but neither adapter is implemented and checkout/webhooks remain disabled.
- Draft legal pages and backup/evaluation runbooks exist; they are not launch-approved.
- A regression test prevents weak one-word keyword overlap from grounding an unrelated VAT question; a local mock-backed evaluation runner and optional threshold-based CI step are available.
- Remaining: implement and sandbox-test the selected bKash and Nagad checkout/webhook adapters (Nagad merchant API documentation is not publicly available in the sources checked), confirm commercial terms, collect the real pilot evaluation set and set reviewed thresholds, evaluate the production model, execute production-like restore/load testing, and complete legal review.

## Phase 7 - Pilot validation (in progress)

This phase was added at the user's request. The original master build brief defines
only Phases 1-6. Phase 7 follows the blueprint's recommendation to validate with
5-10 businesses before broad launch.

- Recruit 5-10 small businesses total across Bangladesh e-commerce and service
  businesses; label and report the two cohorts separately.
- Configure approved knowledge sources with each owner and review answer quality,
  fallbacks, handover, and installation on the real website.
- Observe real visitor use only with agreed notice, consent, and retention controls.
- Collect approved, anonymized questions with expected source and answerability;
  feed these into Phase 6 evaluation gates.
- Record setup friction, support effort, owner feedback, and pricing willingness;
  prioritize changes from observed evidence.
- Exit criteria: the pilot workflow is completed and reviewed for 5-10 businesses
  total, evaluation data and product decisions are documented separately by
  vertical, and Phase 6 launch blockers are closed before paid or broad public
  launch.

The protocol is documented in [PILOT_VALIDATION.md](./PILOT_VALIDATION.md). No
businesses or real pilot data are available yet, so Phase 7 execution has not
started.
