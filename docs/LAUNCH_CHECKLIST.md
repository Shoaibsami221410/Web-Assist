# Phase 6 launch checklist

The product is not ready to accept paid customers until every blocking item below is completed and verified in the target deployment.

## Product and billing

- [x] Enforce website count from the active plan.
- [x] Reserve monthly AI usage atomically across concurrent requests.
- [x] Show plan prices, limits, and payment setup status in the dashboard.
- [ ] Confirm plan prices, limits, taxes, renewal, cancellation, and refund policy.
- [x] Select bKash and Nagad as desired provider targets.
- [ ] Implement and activate the built-in bKash and Nagad checkout adapters.
- [ ] Verify webhook signatures against the raw request body.
- [ ] Make webhook processing idempotent and test duplicate/out-of-order events.
- [ ] Complete sandbox checkout, failure, cancellation, refund, and subscription-change tests.

## Security and operations

- [x] Disable the seeded demo dashboard session in production.
- [x] Require a strong runtime visitor-session signing secret in production.
- [x] Integrate Supabase-authenticated dashboard sessions, resolve active organization membership, and enforce existing role checks on private write routes.
- [ ] Verify login, logout, session refresh, and role behavior against the configured hosted Supabase project.
- [x] Use Redis-backed atomic token-bucket rate limiting for API routes in production.
- [ ] Configure production Redis/TLS and verify throttling across multiple application instances.
- [ ] Configure production Postgres, private secrets, TLS, and monitored error reporting.
- [ ] Configure encrypted automated backups and verify a restore into an isolated environment.
- [ ] Complete bounded load tests against the production-like staging environment.
- [x] Resolve all current npm dependency audit findings without force overrides.
- [ ] Complete an application security review before launch.

## Evaluation and legal

- [ ] Collect and anonymize 100-200 real questions for each pilot vertical.
- [ ] Add expected source documents and expected answerability for every evaluation case.
- [ ] Set and pass CI thresholds for retrieval hit rate, groundedness, correct fallback, hallucination, latency, and cost.
- [ ] Replace placeholders in the draft Terms, Privacy, and Cookies pages and obtain jurisdiction-specific legal review.
- [ ] Confirm data retention, deletion, export, support, and incident-response procedures.

## Pilot onboarding

- [ ] Verify the customer website origin and widget installation.
- [ ] Index approved customer sources and review retrieval quality with the customer.
- [ ] Test human handover, agent reply, usage alerts, and plan-limit behavior.
- [ ] Record the support owner, escalation channel, and rollback plan.

## Phase 7 pilot validation

- [ ] Recruit 5-10 businesses total across e-commerce and services; keep cohort results separate.
- [ ] Obtain consent for the agreed data and observation scope.
- [ ] Complete owner-reviewed setup and real-site widget checks for each participant.
- [ ] Collect approved, anonymized real questions with expected source and answerability (100-200 per vertical).
- [ ] Review pilot quality, installation friction, support burden, and pricing feedback.
- [ ] Close all Phase 6 launch blockers before accepting payments or broad public launch.
