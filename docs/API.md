# API

## Private dashboard routes

### `GET /api/organization`

Returns the organization associated with the authenticated Supabase user. Production dashboard routes require a valid Supabase session and organization membership; local development uses the seeded demo session. Unauthenticated requests receive `401`.

### `GET /api/websites`

Lists websites owned by the current organization.

### `POST /api/websites`

Creates a website. Request body is validated with `createWebsiteSchema`. The route
requires an owner or admin role, is limited to 30 requests per minute per user, and
returns `402 PLAN_LIMIT_EXCEEDED` when the active plan's website allowance is full.

## Knowledge routes

### `GET /api/knowledge`

Lists knowledge documents for the current organization and optional website.

### `POST /api/knowledge`

Adds a FAQ, text document or public website URL. Request bodies use
`addKnowledgeSchema`, require owner/admin/agent access, and are limited to 20 requests
per minute per user. Accepted sources return `202` with a job ID; the document and
`knowledge_jobs` row transition through queued, processing, and indexed/failed.

## Conversation inbox

### `GET /api/conversations?status=waiting_human&limit=100`

Lists conversations in the current organization. `status` accepts `ai`,
`waiting_human`, `human`, `closed`, or `all`; `limit` is between 1 and 100.

### `GET /api/conversations/:conversationId`

Returns the tenant-scoped conversation summary and transcript.

### `POST /api/conversations/:conversationId/messages`

Adds a team reply and moves the conversation into `human`. Closed conversations
must be reopened before a reply can be sent. Requires owner, admin, or agent access.

### `PATCH /api/conversations/:conversationId`

Changes status using `{ "status": "human" }` (or `waiting_human`, `ai`, `closed`).
Requires owner, admin, or agent access.

### `POST /api/teach`

Accepts `unansweredIds` to create one FAQ and resolve a related cluster together.
The legacy single `unansweredId` field remains supported.

## Public chat routes

### `GET /api/widget/config`

Validates a public website key and Origin, then returns safe widget settings and a
one-hour HMAC visitor session. Returns origin-scoped CORS headers for browser embeds.

### `POST /api/chat`

Requires the website key and session token. Streams grounded answers over SSE.
The `key` query parameter enables origin-validated CORS preflight for browser clients.
Returns `402 PLAN_LIMIT_EXCEEDED` when the monthly AI message allowance is exhausted;
concurrent requests reserve usage atomically before answer generation.

### `POST /api/chat/feedback`

Records thumbs-up or thumbs-down feedback on an assistant message. Negative
feedback adds the preceding visitor question to unanswered-question intelligence.

### `POST /api/chat/handover`

Moves a tenant-scoped conversation into `waiting_human`.
Browser embeds use origin-validated CORS preflight for this route.

### `POST /api/chat/resume`

Returns a token-authorized conversation and its transcript. Browser embeds use
origin-validated CORS preflight; the widget polls this route after handover to show
new team replies.
