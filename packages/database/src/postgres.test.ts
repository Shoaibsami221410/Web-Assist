import { describe, expect, it } from "vitest";
import postgres from "postgres";
import { PostgresStore } from "./postgres";
import { ActiveKnowledgeJobError, PlanLimitError } from "./store";
import { DEMO_SETTINGS } from "./seed";
import type { ChunkInput, UsageEvent } from "@webassist/types";

type LockMode = "FOR UPDATE" | "FOR NO KEY UPDATE" | "FOR KEY SHARE";

interface LockEntry {
  txId: number;
  mode: LockMode;
}

interface LockWaiter {
  txId: number;
  mode: LockMode;
  resolve: () => void;
}

function locksConflict(a: LockMode, b: LockMode): boolean {
  if (a === "FOR KEY SHARE" && b === "FOR KEY SHARE") return false;
  if (
    (a === "FOR KEY SHARE" && b === "FOR NO KEY UPDATE") ||
    (a === "FOR NO KEY UPDATE" && b === "FOR KEY SHARE")
  ) {
    return false;
  }
  return true;
}

interface SimState {
  organizations: Map<string, { id: string; name: string; plan_id: string; status: string; created_at: Date }>;
  organization_members: Map<string, { organization_id: string; user_id: string; role: string }>;
  websites: Map<
    string,
    {
      id: string;
      organization_id: string;
      domain: string;
      allowed_origins: string[];
      public_key: string;
      settings: unknown;
      verified_at: Date | null;
      created_at: Date;
    }
  >;
  documents: Map<
    string,
    {
      id: string;
      organization_id: string;
      website_id: string;
      title: string | null;
      source_type: string;
      source_uri: string | null;
      raw_text: string | null;
      content_hash: string | null;
      status: string;
      error: string | null;
      version: number;
      chunk_count: number;
      last_synced_at: Date | null;
      created_at: Date;
    }
  >;
  knowledge_chunks: Map<
    string,
    {
      id: string;
      organization_id: string;
      website_id: string;
      document_id: string;
      document_version: number;
      content: string;
      is_active: boolean;
    }
  >;
  conversations: Map<
    string,
    {
      id: string;
      organization_id: string;
      website_id: string;
      visitor_id: string;
      status: string;
      handover_at: Date | null;
      language: string | null;
      created_at: Date;
      last_message_at: Date;
    }
  >;
  messages: Map<
    string,
    {
      id: string;
      organization_id: string;
      conversation_id: string;
      role: string;
      content: string;
      sources: unknown;
      confidence: number | null;
      status: string;
      latency_ms: number | null;
      feedback: string | null;
      created_at: Date;
    }
  >;
  usage_reservations: Map<string, { id: string; organization_id: string; website_id: string; created_at: Date }>;
  usage_events: Map<
    string,
    {
      id: string;
      organization_id: string;
      website_id: string | null;
      message_id: string | null;
      billable: boolean;
      created_at: Date;
    }
  >;
}

/**
 * Stateful PostgreSQL READ COMMITTED transaction simulator with row-level locking
 * (FOR UPDATE, FOR NO KEY UPDATE, FK FOR KEY SHARE), transactional rollback, and
 * statement-level failure/delay injection for deterministic concurrency testing.
 */
function createTransactionalPgHarness(options?: {
  onBeforeStatement?: (sqlText: string, txId: number, statementIndex: number) => Promise<void> | void;
  clock?: () => Date;
}) {
  let idCounter = 1;
  let txCounter = 1;
  const nextUuid = (prefix: string) => `${prefix}-${idCounter++}`;
  const now = () => (options?.clock ? options.clock() : new Date());

  const committed: SimState = {
    organizations: new Map(),
    organization_members: new Map(),
    websites: new Map(),
    documents: new Map(),
    knowledge_chunks: new Map(),
    conversations: new Map(),
    messages: new Map(),
    usage_reservations: new Map(),
    usage_events: new Map(),
  };

  const rowLocks = new Map<string, { holders: LockEntry[]; waiters: LockWaiter[] }>();
  const lockLog: { txId: number; key: string; mode: LockMode }[] = [];

  async function acquireLock(txId: number, key: string, mode: LockMode, heldByTx: Set<string>) {
    lockLog.push({ txId, key, mode });
    let entry = rowLocks.get(key);
    if (!entry) {
      entry = { holders: [], waiters: [] };
      rowLocks.set(key, entry);
    }
    const hasConflict = () =>
      entry!.holders.some((h) => h.txId !== txId && locksConflict(h.mode, mode));

    while (hasConflict()) {
      await new Promise<void>((resolve) => {
        entry!.waiters.push({ txId, mode, resolve });
      });
    }
    entry.holders.push({ txId, mode });
    heldByTx.add(key);
  }

  function releaseLocks(txId: number, heldByTx: Set<string>) {
    for (const key of heldByTx) {
      const entry = rowLocks.get(key);
      if (!entry) continue;
      entry.holders = entry.holders.filter((h) => h.txId !== txId);
      const pending = [...entry.waiters];
      entry.waiters = [];
      for (const waiter of pending) {
        waiter.resolve();
      }
      if (!entry.holders.length && !pending.length && !entry.waiters.length) {
        rowLocks.delete(key);
      }
    }
    heldByTx.clear();
  }

  function cloneState(s: SimState): SimState {
    return {
      organizations: new Map([...s.organizations.entries()].map(([k, v]) => [k, { ...v }])),
      organization_members: new Map([...s.organization_members.entries()].map(([k, v]) => [k, { ...v }])),
      websites: new Map([...s.websites.entries()].map(([k, v]) => [k, { ...v }])),
      documents: new Map([...s.documents.entries()].map(([k, v]) => [k, { ...v }])),
      knowledge_chunks: new Map([...s.knowledge_chunks.entries()].map(([k, v]) => [k, { ...v }])),
      conversations: new Map([...s.conversations.entries()].map(([k, v]) => [k, { ...v }])),
      messages: new Map([...s.messages.entries()].map(([k, v]) => [k, { ...v }])),
      usage_reservations: new Map([...s.usage_reservations.entries()].map(([k, v]) => [k, { ...v }])),
      usage_events: new Map([...s.usage_events.entries()].map(([k, v]) => [k, { ...v }])),
    };
  }

  interface TxContext {
    txId: number;
    heldLocks: Set<string>;
    statementIndex: number;
    // Pending writes staged until commit (mirrors uncommitted MVCC tuples)
    pending: Array<(target: SimState) => void>;
  }

  function materializedView(ctx: TxContext | null): SimState {
    const view = cloneState(committed);
    if (ctx) {
      for (const apply of ctx.pending) apply(view);
    }
    return view;
  }

  async function execute(
    strings: TemplateStringsArray,
    values: unknown[],
    ctx: TxContext | null,
  ): Promise<unknown[]> {
    const text = strings.join("?").replace(/\s+/g, " ").trim();
    const txId = ctx?.txId ?? 0;
    const stmtIdx = ctx ? ++ctx.statementIndex : 0;

    if (options?.onBeforeStatement) {
      await options.onBeforeStatement(text, txId, stmtIdx);
    }

    const stage = (mutator: (target: SimState) => void) => {
      if (ctx) {
        ctx.pending.push(mutator);
      } else {
        mutator(committed);
      }
    };

    // 1. INSERT INTO organizations
    if (text.startsWith("INSERT INTO organizations")) {
      const [name, planId] = values as [string, string];
      const row = { id: nextUuid("org"), name, plan_id: planId, status: "active", created_at: now() };
      stage((s) => s.organizations.set(row.id, row));
      return [row];
    }

    // 2. INSERT INTO organization_members
    if (text.startsWith("INSERT INTO organization_members")) {
      const [organization_id, user_id] = values as [string, string];
      stage((s) => {
        if (!s.organizations.has(organization_id)) throw Object.assign(new Error("FK violation"), { code: "23503" });
        s.organization_members.set(`${organization_id}:${user_id}`, { organization_id, user_id, role: "owner" });
      });
      return [];
    }

    // 3. SELECT id FROM organizations WHERE id = ? FOR (NO KEY )?UPDATE
    if (text.startsWith("SELECT id FROM organizations WHERE id = ?")) {
      const [orgId] = values as [string];
      if (ctx) {
        const mode: LockMode = text.includes("FOR NO KEY UPDATE") ? "FOR NO KEY UPDATE" : "FOR UPDATE";
        await acquireLock(ctx.txId, `organizations:${orgId}`, mode, ctx.heldLocks);
      }
      const view = materializedView(ctx);
      const org = view.organizations.get(orgId);
      return org ? [{ id: org.id }] : [];
    }

    // 4. SELECT count(*)::int AS n FROM websites WHERE organization_id = ?
    if (text.startsWith("SELECT count(*)::int AS n FROM websites WHERE organization_id = ?")) {
      const [orgId] = values as [string];
      const view = materializedView(ctx);
      const n = [...view.websites.values()].filter((w) => w.organization_id === orgId).length;
      return [{ n }];
    }

    // 5. INSERT INTO websites
    if (text.startsWith("INSERT INTO websites")) {
      const [organization_id, domain, allowed_origins, settings] = values as [string, string, string[], unknown];
      if (ctx) {
        await acquireLock(ctx.txId, `organizations:${organization_id}`, "FOR KEY SHARE", ctx.heldLocks);
      }
      const view = materializedView(ctx);
      if ([...view.websites.values()].some((w) => w.organization_id === organization_id && w.domain === domain)) {
        throw Object.assign(new Error(`duplicate key value violates unique constraint (${domain})`), { code: "23505" });
      }
      const row = {
        id: nextUuid("site"),
        organization_id,
        domain,
        allowed_origins,
        public_key: `wa_live_${nextUuid("pk")}`,
        settings,
        verified_at: null,
        created_at: now(),
      };
      stage((s) => {
        if ([...s.websites.values()].some((w) => w.organization_id === organization_id && w.domain === domain)) {
          throw Object.assign(new Error(`duplicate key value violates unique constraint (${domain})`), { code: "23505" });
        }
        s.websites.set(row.id, row);
      });
      return [row];
    }

    // 6. SELECT id, version FROM documents ... FOR NO KEY UPDATE
    if (text.startsWith("SELECT id, version FROM documents")) {
      const [documentId, orgId, websiteId] = values as [string, string, string];
      if (ctx) {
        await acquireLock(ctx.txId, `documents:${documentId}`, "FOR NO KEY UPDATE", ctx.heldLocks);
      }
      const view = materializedView(ctx);
      const doc = view.documents.get(documentId);
      if (!doc || doc.organization_id !== orgId || doc.website_id !== websiteId) return [];
      return [{ id: doc.id, version: doc.version }];
    }

    // 7. DELETE FROM knowledge_chunks ... document_version = ?
    if (text.startsWith("DELETE FROM knowledge_chunks") && text.includes("document_version = ?")) {
      const [orgId, documentId, version] = values as [string, string, number];
      stage((s) => {
        for (const [id, chunk] of s.knowledge_chunks.entries()) {
          if (
            chunk.organization_id === orgId &&
            chunk.document_id === documentId &&
            chunk.document_version === version
          ) {
            s.knowledge_chunks.delete(id);
          }
        }
      });
      return [];
    }

    // 8. INSERT INTO knowledge_chunks (batched unnest)
    if (text.startsWith("INSERT INTO knowledge_chunks")) {
      const [orgId, websiteId, documentId, version, contents] = values as [
        string,
        string,
        string,
        number,
        string[],
      ];
      const rows = contents.map((content) => ({
        id: nextUuid("chunk"),
        organization_id: orgId,
        website_id: websiteId,
        document_id: documentId,
        document_version: version,
        content,
        is_active: false,
      }));
      stage((s) => {
        for (const row of rows) s.knowledge_chunks.set(row.id, row);
      });
      return rows;
    }

    // 9. UPDATE knowledge_chunks SET is_active = true
    if (text.startsWith("UPDATE knowledge_chunks SET is_active = true")) {
      const [orgId, documentId, version] = values as [string, string, number];
      stage((s) => {
        for (const chunk of s.knowledge_chunks.values()) {
          if (
            chunk.organization_id === orgId &&
            chunk.document_id === documentId &&
            chunk.document_version === version
          ) {
            chunk.is_active = true;
          }
        }
      });
      return [];
    }

    // 10. DELETE FROM knowledge_chunks ... document_version <> ?
    if (text.startsWith("DELETE FROM knowledge_chunks") && text.includes("document_version <> ?")) {
      const [orgId, documentId, version] = values as [string, string, number];
      stage((s) => {
        for (const [id, chunk] of s.knowledge_chunks.entries()) {
          if (
            chunk.organization_id === orgId &&
            chunk.document_id === documentId &&
            chunk.document_version !== version
          ) {
            s.knowledge_chunks.delete(id);
          }
        }
      });
      return [];
    }

    // 11. UPDATE documents SET version = GREATEST(version, ?), chunk_count = ?
    if (text.startsWith("UPDATE documents SET version = GREATEST")) {
      const [version, chunkCount, orgId, documentId] = values as [number, number, string, string];
      stage((s) => {
        const doc = s.documents.get(documentId);
        if (doc && doc.organization_id === orgId) {
          doc.version = Math.max(doc.version, version);
          doc.chunk_count = chunkCount;
        }
      });
      return [];
    }

    // 12. INSERT INTO messages ... FROM conversations c WHERE c.id = ? AND c.organization_id = ?
    if (text.startsWith("INSERT INTO messages")) {
      const [orgId, role, content, sources, confidence, status, latency_ms, conversationId] = values as [
        string,
        string,
        string,
        unknown,
        number | null,
        string,
        number | null,
        string,
      ];
      if (ctx) {
        await acquireLock(ctx.txId, `organizations:${orgId}`, "FOR KEY SHARE", ctx.heldLocks);
      }
      const view = materializedView(ctx);
      const conv = view.conversations.get(conversationId);
      if (!conv || conv.organization_id !== orgId) return [];
      const row = {
        id: nextUuid("msg"),
        organization_id: orgId,
        conversation_id: conversationId,
        role,
        content,
        sources,
        confidence,
        status,
        latency_ms,
        feedback: null,
        created_at: now(),
      };
      stage((s) => s.messages.set(row.id, row));
      return [row];
    }

    // 13. UPDATE conversations SET last_message_at = GREATEST(last_message_at, ?)
    if (text.startsWith("UPDATE conversations SET last_message_at")) {
      const [msgCreatedAt, conversationId, orgId] = values as [Date, string, string];
      if (ctx) {
        await acquireLock(ctx.txId, `conversations:${conversationId}`, "FOR NO KEY UPDATE", ctx.heldLocks);
      }
      stage((s) => {
        const conv = s.conversations.get(conversationId);
        if (conv && conv.organization_id === orgId) {
          const incoming = msgCreatedAt instanceof Date ? msgCreatedAt : new Date(String(msgCreatedAt));
          if (incoming.getTime() > conv.last_message_at.getTime()) {
            conv.last_message_at = incoming;
          }
        }
      });
      return [];
    }

    // 14. DELETE FROM usage_reservations WHERE organization_id = ? AND created_at < now() - interval '20 minutes'
    if (text.startsWith("DELETE FROM usage_reservations WHERE organization_id = ?")) {
      const [orgId] = values as [string];
      const cutoff = now().getTime() - 20 * 60_000;
      const view = materializedView(ctx);
      const staleIds = [...view.usage_reservations.values()]
        .filter((r) => r.organization_id === orgId && r.created_at.getTime() < cutoff)
        .map((r) => r.id);
      if (ctx) {
        for (const id of staleIds) {
          await acquireLock(ctx.txId, `usage_reservations:${id}`, "FOR UPDATE", ctx.heldLocks);
        }
      }
      stage((s) => {
        for (const id of staleIds) s.usage_reservations.delete(id);
      });
      return [];
    }

    // 15. SELECT (SELECT count(*) FROM usage_events ...) + (SELECT count(*) FROM usage_reservations ...) AS n
    if (text.includes("FROM usage_events") && text.includes("FROM usage_reservations")) {
      const [orgId, since] = values as [string, Date];
      const view = materializedView(ctx);
      const eventsCount = [...view.usage_events.values()].filter(
        (e) => e.organization_id === orgId && e.billable && e.created_at >= since,
      ).length;
      const resCount = [...view.usage_reservations.values()].filter(
        (r) => r.organization_id === orgId && r.created_at >= since,
      ).length;
      return [{ n: eventsCount + resCount }];
    }

    // 16. INSERT INTO usage_reservations
    if (text.startsWith("INSERT INTO usage_reservations")) {
      const [organization_id, website_id] = values as [string, string];
      const row = { id: nextUuid("res"), organization_id, website_id, created_at: now() };
      stage((s) => s.usage_reservations.set(row.id, row));
      return [{ id: row.id }];
    }

    // 17. SELECT organization_id, website_id FROM usage_reservations WHERE id = ? FOR UPDATE
    if (text.startsWith("SELECT organization_id, website_id FROM usage_reservations WHERE id = ?")) {
      const [reservationId] = values as [string];
      if (ctx) {
        await acquireLock(ctx.txId, `usage_reservations:${reservationId}`, "FOR UPDATE", ctx.heldLocks);
      }
      const view = materializedView(ctx);
      const res = view.usage_reservations.get(reservationId);
      return res ? [{ organization_id: res.organization_id, website_id: res.website_id }] : [];
    }

    // 18. INSERT INTO usage_events
    if (text.startsWith("INSERT INTO usage_events")) {
      const [organization_id, website_id, message_id, , , , , billable] = values as [
        string,
        string | null,
        string | null,
        string | null,
        number,
        number,
        number,
        boolean,
      ];
      if (ctx) {
        await acquireLock(ctx.txId, `organizations:${organization_id}`, "FOR KEY SHARE", ctx.heldLocks);
      }
      const row = { id: nextUuid("evt"), organization_id, website_id, message_id, billable, created_at: now() };
      stage((s) => s.usage_events.set(row.id, row));
      return [row];
    }

    // 19. DELETE FROM usage_reservations WHERE id = ?
    if (text.startsWith("DELETE FROM usage_reservations WHERE id = ?")) {
      const [reservationId] = values as [string];
      stage((s) => s.usage_reservations.delete(reservationId));
      return [];
    }

    throw new Error(`Unhandled SQL in harness: ${text}`);
  }

  function makeTaggedSql(ctx: TxContext | null) {
    const fn = ((strings: TemplateStringsArray, ...values: unknown[]) =>
      execute(strings, values, ctx)) as unknown as postgres.Sql;
    (fn as unknown as { json: (v: unknown) => unknown }).json = (v: unknown) => v;
    fn.begin = (async (callback: (tx: postgres.TransactionSql) => Promise<unknown>) => {
      const childCtx: TxContext = {
        txId: txCounter++,
        heldLocks: new Set(),
        statementIndex: 0,
        pending: [],
      };
      const txSql = makeTaggedSql(childCtx) as unknown as postgres.TransactionSql;
      try {
        const result = await callback(txSql);
        // Atomic commit
        for (const apply of childCtx.pending) apply(committed);
        return result;
      } finally {
        releaseLocks(childCtx.txId, childCtx.heldLocks);
      }
    }) as postgres.Sql["begin"];
    return fn;
  }

  return {
    state: committed,
    lockLog,
    sql: makeTaggedSql(null),
  };
}

const sampleChunk = (content: string): ChunkInput => ({
  content,
  headingPath: "Test",
  tokenCount: 10,
  embedding: [0.1, 0.2, 0.3],
  embeddingModel: "gemini-embedding-001",
});

const sampleUsageEvent = (organizationId: string, websiteId: string, messageId: string): UsageEvent => ({
  organizationId,
  websiteId,
  messageId,
  model: "gemini-3.5-flash-lite",
  inputTokens: 100,
  outputTokens: 50,
  costMicros: 120,
  billable: true,
  status: "ok",
});

describe("PostgresStore second-level transaction audit", () => {
  it("1. Concurrency: simultaneous createWebsite requests cannot bypass maxWebsites", async () => {
    const harness = createTransactionalPgHarness({
      onBeforeStatement: async (sqlText) => {
        // Yield right after count check to maximize race window if locking were broken
        if (sqlText.startsWith("INSERT INTO websites")) {
          await new Promise((r) => setTimeout(r, 10));
        }
      },
    });
    harness.state.organizations.set("org-1", {
      id: "org-1",
      name: "Acme",
      plan_id: "starter",
      status: "active",
      created_at: new Date(),
    });
    const store = new PostgresStore(harness.sql);

    const attempts = await Promise.allSettled(
      Array.from({ length: 12 }, (_, i) =>
        store.createWebsite(
          "org-1",
          {
            domain: `site-${i}.example.com`,
            allowedOrigins: [`https://site-${i}.example.com`],
            settings: DEMO_SETTINGS,
          },
          3,
        ),
      ),
    );

    const succeeded = attempts.filter((r) => r.status === "fulfilled");
    const limitErrors = attempts.filter(
      (r) => r.status === "rejected" && r.reason instanceof PlanLimitError,
    );

    expect(succeeded).toHaveLength(3);
    expect(limitErrors).toHaveLength(9);
    expect(harness.state.websites.size).toBe(3);
  });

  it("2. Usage idempotency: duplicate reserve respects limit and duplicate completeMonthlyUsage cannot double-bill", async () => {
    const harness = createTransactionalPgHarness({
      onBeforeStatement: async (sqlText) => {
        if (sqlText.startsWith("INSERT INTO usage_events")) {
          await new Promise((r) => setTimeout(r, 5));
        }
      },
    });
    harness.state.organizations.set("org-1", {
      id: "org-1",
      name: "Acme",
      plan_id: "free",
      status: "active",
      created_at: new Date(),
    });
    const store = new PostgresStore(harness.sql);
    const since = new Date(Date.now() - 86_400_000);

    // 15 simultaneous reservations against a limit of 5
    const reservations = await Promise.all(
      Array.from({ length: 15 }, () => store.reserveMonthlyUsage("org-1", "site-1", since, 5)),
    );
    const granted = reservations.filter((id): id is string => Boolean(id));
    expect(granted).toHaveLength(5);
    expect(harness.state.usage_reservations.size).toBe(5);

    // 5 simultaneous duplicate completion calls for the SAME reservationId
    const targetResId = granted[0]!;
    const completions = await Promise.allSettled(
      Array.from({ length: 5 }, (_, i) =>
        store.completeMonthlyUsage(targetResId, sampleUsageEvent("org-1", "site-1", `msg-${i}`)),
      ),
    );

    expect(completions.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(completions.filter((r) => r.status === "rejected")).toHaveLength(4);
    expect(harness.state.usage_events.size).toBe(1);
    expect(harness.state.usage_reservations.has(targetResId)).toBe(false);
  });

  it("3. Deadlock prevention: FOR NO KEY UPDATE on organizations avoids FK FOR KEY SHARE conflicts and retries 40P01", async () => {
    let injectedDeadlocks = 0;
    const harness = createTransactionalPgHarness({
      onBeforeStatement: async (sqlText) => {
        // Inject two transient 40P01 deadlocks on the first two attempts of createWebsite
        if (sqlText.startsWith("INSERT INTO websites") && injectedDeadlocks < 2) {
          injectedDeadlocks += 1;
          throw Object.assign(new Error("deadlock detected"), { code: "40P01" });
        }
      },
    });
    harness.state.organizations.set("org-1", {
      id: "org-1",
      name: "Acme",
      plan_id: "starter",
      status: "active",
      created_at: new Date(),
    });
    const store = new PostgresStore(harness.sql);

    const created = await store.createWebsite(
      "org-1",
      { domain: "retry.example.com", allowedOrigins: ["https://retry.example.com"], settings: DEMO_SETTINGS },
      2,
    );
    expect(created.domain).toBe("retry.example.com");
    expect(injectedDeadlocks).toBe(2);

    // Verify organizations lock uses FOR NO KEY UPDATE (compatible with FK FOR KEY SHARE)
    const orgLocks = harness.lockLog.filter((l) => l.key === "organizations:org-1" && l.mode !== "FOR KEY SHARE");
    expect(orgLocks.length).toBeGreaterThan(0);
    expect(orgLocks.every((l) => l.mode === "FOR NO KEY UPDATE")).toBe(true);
  });

  it("4. Message consistency: out-of-order concurrent addMessage commits never regress last_message_at", async () => {
    const t0 = new Date("2026-01-01T10:00:00.000Z");
    const t1 = new Date("2026-01-01T10:00:01.000Z");
    const t2 = new Date("2026-01-01T10:00:05.000Z");
    const times = [t1, t2];
    let timeIdx = 0;

    const harness = createTransactionalPgHarness({
      clock: () => times[timeIdx++] ?? t2,
      onBeforeStatement: async (sqlText, txId) => {
        // Force earlier-started tx1 (t1) to sleep before updating conversations so tx2 (t2) commits first!
        if (sqlText.startsWith("UPDATE conversations SET last_message_at") && txId === 1) {
          await new Promise((r) => setTimeout(r, 30));
        }
      },
    });
    harness.state.conversations.set("conv-1", {
      id: "conv-1",
      organization_id: "org-1",
      website_id: "site-1",
      visitor_id: "v-1",
      status: "ai",
      handover_at: null,
      language: "en",
      created_at: t0,
      last_message_at: t0,
    });
    const store = new PostgresStore(harness.sql);

    await Promise.all([
      store.addMessage("org-1", { conversationId: "conv-1", role: "visitor", content: "First (t1)" }),
      store.addMessage("org-1", { conversationId: "conv-1", role: "assistant", content: "Second (t2)" }),
    ]);

    expect(harness.state.messages.size).toBe(2);
    expect(harness.state.conversations.get("conv-1")?.last_message_at.toISOString()).toBe(t2.toISOString());
  });

  it("5. Chunk replacement: concurrent same-version and stale-version replaceChunks preserve single active version without duplicates", async () => {
    const harness = createTransactionalPgHarness({
      onBeforeStatement: async (sqlText) => {
        if (sqlText.startsWith("INSERT INTO knowledge_chunks")) {
          await new Promise((r) => setTimeout(r, 5));
        }
      },
    });
    harness.state.documents.set("doc-1", {
      id: "doc-1",
      organization_id: "org-1",
      website_id: "site-1",
      title: "Policy",
      source_type: "txt",
      source_uri: null,
      raw_text: "hello",
      content_hash: null,
      status: "processing",
      error: null,
      version: 1,
      chunk_count: 1,
      last_synced_at: null,
      created_at: new Date(),
    });
    harness.state.knowledge_chunks.set("old-chunk", {
      id: "old-chunk",
      organization_id: "org-1",
      website_id: "site-1",
      document_id: "doc-1",
      document_version: 1,
      content: "old v1 chunk",
      is_active: true,
    });

    const store = new PostgresStore(harness.sql);

    // Two concurrent calls with the SAME target version (v=2)
    await Promise.all([
      store.replaceChunks("org-1", "site-1", "doc-1", 2, [sampleChunk("v2-a"), sampleChunk("v2-b")]),
      store.replaceChunks("org-1", "site-1", "doc-1", 2, [sampleChunk("v2-a"), sampleChunk("v2-b")]),
    ]);

    const chunksAfterV2 = [...harness.state.knowledge_chunks.values()];
    expect(chunksAfterV2).toHaveLength(2);
    expect(chunksAfterV2.every((c) => c.document_version === 2 && c.is_active)).toBe(true);
    expect(harness.state.documents.get("doc-1")?.version).toBe(2);

    // Now a stale version (v=1) arrives late — must be rejected and leave v=2 intact!
    await expect(
      store.replaceChunks("org-1", "site-1", "doc-1", 1, [sampleChunk("stale-v1")]),
    ).rejects.toThrow("Stale document version 1");

    const chunksAfterStale = [...harness.state.knowledge_chunks.values()];
    expect(chunksAfterStale).toHaveLength(2);
    expect(chunksAfterStale.every((c) => c.document_version === 2 && c.is_active)).toBe(true);
  });

  it("6. Failure injection: mid-transaction failures roll back completely across critical writes", async () => {
    // 6a. Fail between INSERT organizations and INSERT organization_members
    const orgHarness = createTransactionalPgHarness({
      onBeforeStatement: (sqlText) => {
        if (sqlText.startsWith("INSERT INTO organization_members")) {
          throw new Error("Simulated failure before member insert");
        }
      },
    });
    const orgStore = new PostgresStore(orgHarness.sql);
    await expect(orgStore.createOrganizationWithOwner({ name: "Ghost Org", userId: "u-1" })).rejects.toThrow(
      "Simulated failure",
    );
    expect(orgHarness.state.organizations.size).toBe(0);
    expect(orgHarness.state.organization_members.size).toBe(0);

    // 6b. Fail between INSERT messages and UPDATE conversations
    const msgHarness = createTransactionalPgHarness({
      onBeforeStatement: (sqlText) => {
        if (sqlText.startsWith("UPDATE conversations SET last_message_at")) {
          throw new Error("Simulated failure before timestamp update");
        }
      },
    });
    const initialTime = new Date("2026-01-01T00:00:00.000Z");
    msgHarness.state.conversations.set("conv-1", {
      id: "conv-1",
      organization_id: "org-1",
      website_id: "site-1",
      visitor_id: "v-1",
      status: "ai",
      handover_at: null,
      language: "en",
      created_at: initialTime,
      last_message_at: initialTime,
    });
    const msgStore = new PostgresStore(msgHarness.sql);
    await expect(
      msgStore.addMessage("org-1", { conversationId: "conv-1", role: "visitor", content: "Should rollback" }),
    ).rejects.toThrow("Simulated failure");
    expect(msgHarness.state.messages.size).toBe(0);
    expect(msgHarness.state.conversations.get("conv-1")?.last_message_at.toISOString()).toBe(
      initialTime.toISOString(),
    );

    // 6c. Fail mid-replaceChunks after inserting chunks — old active v1 chunks must remain untouched
    const chunkHarness = createTransactionalPgHarness({
      onBeforeStatement: (sqlText) => {
        if (sqlText.startsWith("UPDATE knowledge_chunks SET is_active = true")) {
          throw new Error("Simulated failure before chunk activation");
        }
      },
    });
    chunkHarness.state.documents.set("doc-1", {
      id: "doc-1",
      organization_id: "org-1",
      website_id: "site-1",
      title: "Policy",
      source_type: "txt",
      source_uri: null,
      raw_text: "hello",
      content_hash: null,
      status: "indexed",
      error: null,
      version: 1,
      chunk_count: 1,
      last_synced_at: null,
      created_at: initialTime,
    });
    chunkHarness.state.knowledge_chunks.set("old-v1", {
      id: "old-v1",
      organization_id: "org-1",
      website_id: "site-1",
      document_id: "doc-1",
      document_version: 1,
      content: "active v1",
      is_active: true,
    });
    const chunkStore = new PostgresStore(chunkHarness.sql);
    await expect(
      chunkStore.replaceChunks("org-1", "site-1", "doc-1", 2, [sampleChunk("partial-v2")]),
    ).rejects.toThrow("Simulated failure");
    expect([...chunkHarness.state.knowledge_chunks.values()]).toEqual([
      expect.objectContaining({ id: "old-v1", document_version: 1, is_active: true }),
    ]);
    expect(chunkHarness.state.documents.get("doc-1")?.version).toBe(1);

    // 6d. Fail between INSERT usage_events and DELETE usage_reservations
    const usageHarness = createTransactionalPgHarness({
      onBeforeStatement: (sqlText) => {
        if (sqlText.startsWith("DELETE FROM usage_reservations WHERE id = ?")) {
          throw new Error("Simulated failure before deleting reservation");
        }
      },
    });
    usageHarness.state.usage_reservations.set("res-1", {
      id: "res-1",
      organization_id: "org-1",
      website_id: "site-1",
      created_at: initialTime,
    });
    const usageStore = new PostgresStore(usageHarness.sql);
    await expect(
      usageStore.completeMonthlyUsage("res-1", sampleUsageEvent("org-1", "site-1", "m-1")),
    ).rejects.toThrow("Simulated failure");
    expect(usageHarness.state.usage_events.size).toBe(0);
    expect(usageHarness.state.usage_reservations.has("res-1")).toBe(true);
  });

  it("7. Database integrity: unique domain violations do not retry and leave state consistent", async () => {
    let attempts = 0;
    const harness = createTransactionalPgHarness({
      onBeforeStatement: (sqlText) => {
        if (sqlText.startsWith("INSERT INTO websites")) attempts += 1;
      },
    });
    harness.state.organizations.set("org-1", {
      id: "org-1",
      name: "Acme",
      plan_id: "pro",
      status: "active",
      created_at: new Date(),
    });
    const store = new PostgresStore(harness.sql);

    await store.createWebsite(
      "org-1",
      { domain: "dup.example.com", allowedOrigins: ["https://dup.example.com"], settings: DEMO_SETTINGS },
      5,
    );
    attempts = 0;

    await expect(
      store.createWebsite(
        "org-1",
        { domain: "dup.example.com", allowedOrigins: ["https://dup.example.com"], settings: DEMO_SETTINGS },
        5,
      ),
    ).rejects.toThrow("unique constraint");

    // 23505 unique_violation must NOT be retried
    expect(attempts).toBe(1);
    expect(harness.state.websites.size).toBe(1);
  });
});

const livePgUrl = process.env.TEST_POSTGRES_URL;

describe.skipIf(!livePgUrl)("Real PostgreSQL live concurrency & rollback verification", () => {
  const unitVec = (seed: number) => {
    const arr = new Array<number>(1536).fill(0);
    arr[seed % 1536] = 1;
    return arr;
  };

  it("enforces website limit, usage quota, duplicate completion, monotonic timestamps, and batched replaceChunks on real PostgreSQL", async () => {
    const isLocal = /^postgres(ql)?:\/\/[^/]*@(localhost|127\.0\.0\.1|\[::1\])/i.test(livePgUrl!);
    const sql = postgres(livePgUrl!, {
      max: 6,
      idle_timeout: 10,
      connect_timeout: 15,
      prepare: false,
      ...(isLocal ? {} : { ssl: "require" }),
    });
    const store = new PostgresStore(sql);
    const testUserId = "00000000-0000-4000-8000-000000000099";
    let createdOrgId: string | null = null;

    try {
      // 1. Atomic org + owner creation
      const org = await store.createOrganizationWithOwner({
        name: "__audit_concurrency_test__",
        userId: testUserId,
        planId: "starter",
      });
      createdOrgId = org.id;

      // 2. Real concurrent createWebsite (5 parallel requests vs limit 2)
      const siteAttempts = await Promise.allSettled(
        Array.from({ length: 5 }, (_, i) =>
          store.createWebsite(
            org.id,
            {
              domain: `audit-${i}-${Date.now()}.example.com`,
              allowedOrigins: [`https://audit-${i}.example.com`],
              settings: DEMO_SETTINGS,
            },
            2,
          ),
        ),
      );
      const createdSites = siteAttempts
        .filter((r): r is PromiseFulfilledResult<Awaited<ReturnType<PostgresStore["createWebsite"]>>> => r.status === "fulfilled")
        .map((r) => r.value);
      const limitRejected = siteAttempts.filter(
        (r) => r.status === "rejected" && r.reason instanceof PlanLimitError,
      );
      expect(createdSites).toHaveLength(2);
      expect(limitRejected).toHaveLength(3);

      const site = createdSites[0]!;

      // 3. Real concurrent reserveMonthlyUsage (6 parallel requests vs limit 3) + duplicate completeMonthlyUsage
      const since = new Date(Date.now() - 86_400_000);
      const resAttempts = await Promise.all(
        Array.from({ length: 6 }, () => store.reserveMonthlyUsage(org.id, site.id, since, 3)),
      );
      const grantedRes = resAttempts.filter((id): id is string => Boolean(id));
      expect(grantedRes).toHaveLength(3);

      const dupCompletions = await Promise.allSettled(
        Array.from({ length: 3 }, () =>
          store.completeMonthlyUsage(grantedRes[0]!, {
            organizationId: org.id,
            websiteId: site.id,
            messageId: null,
            model: "gemini-3.5-flash-lite",
            inputTokens: 10,
            outputTokens: 10,
            costMicros: 5,
            billable: true,
            status: "ok",
          }),
        ),
      );
      expect(dupCompletions.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(dupCompletions.filter((r) => r.status === "rejected")).toHaveLength(2);
      expect(await store.countBillableMessages(org.id, since)).toBe(1);

      // 4. Real concurrent addMessage monotonicity
      const conv = await store.createConversation(org.id, site.id, "audit-visitor");
      const addedMsgs = await Promise.all(
        Array.from({ length: 4 }, (_, i) =>
          store.addMessage(org.id, { conversationId: conv.id, role: "visitor", content: `Concurrent msg ${i}` }),
        ),
      );
      const refreshedConv = await store.getConversation(org.id, conv.id);
      const maxCreatedMs = Math.max(...addedMsgs.map((m) => new Date(m.createdAt).getTime()));
      expect(new Date(refreshedConv!.lastMessageAt).getTime()).toBeGreaterThanOrEqual(maxCreatedMs);

      // 5. Real concurrent batched replaceChunks (1536-dim pgvector + same version + stale version rejection)
      const doc = await store.createDocument(org.id, {
        websiteId: site.id,
        title: "Audit Doc",
        sourceType: "txt",
        sourceUri: null,
        rawText: "Audit content",
      });
      const v1Chunks: ChunkInput[] = [
        { content: "Chunk A", headingPath: "Intro", tokenCount: 12, embedding: unitVec(1), embeddingModel: "gemini-embedding-001" },
        { content: "Chunk B", headingPath: "FAQ", tokenCount: 15, embedding: unitVec(2), embeddingModel: "gemini-embedding-001" },
      ];
      await Promise.all([
        store.replaceChunks(org.id, site.id, doc.id, 1, v1Chunks),
        store.replaceChunks(org.id, site.id, doc.id, 1, v1Chunks),
      ]);
      const [chunkCountRow] = await sql`
        SELECT count(*)::int AS n, count(*) FILTER (WHERE is_active)::int AS active
        FROM knowledge_chunks WHERE organization_id = ${org.id} AND document_id = ${doc.id}`;
      expect(chunkCountRow?.n).toBe(2);
      expect(chunkCountRow?.active).toBe(2);

      // Stale version 0 must be rejected after v1 is committed
      await expect(store.replaceChunks(org.id, site.id, doc.id, 0, v1Chunks)).rejects.toThrow("Stale document version 0");

      // 6. Real PostgreSQL atomic duplicate active-job prevention (5 parallel claims -> exactly 1 succeeds)
      const jobAttempts = await Promise.allSettled(
        Array.from({ length: 5 }, () => store.createKnowledgeJob(org.id, site.id, doc.id)),
      );
      const createdJobs = jobAttempts
        .filter((r): r is PromiseFulfilledResult<Awaited<ReturnType<PostgresStore["createKnowledgeJob"]>>> => r.status === "fulfilled")
        .map((r) => r.value);
      const dupJobErrors = jobAttempts.filter(
        (r) => r.status === "rejected" && r.reason instanceof ActiveKnowledgeJobError,
      );
      expect(createdJobs).toHaveLength(1);
      expect(dupJobErrors).toHaveLength(4);

      // Different document in the same org can claim its own job independently
      const doc2 = await store.createDocument(org.id, {
        websiteId: site.id,
        title: "Second Audit Doc",
        sourceType: "txt",
        sourceUri: null,
        rawText: "Independent doc",
      });
      const independentJob = await store.createKnowledgeJob(org.id, site.id, doc2.id);
      expect(independentJob.documentId).toBe(doc2.id);

      // 7. Real PostgreSQL crash recovery: simulate stuck processing job (started 30m ago)
      const stuckJob = createdJobs[0]!;
      await sql`
        UPDATE knowledge_jobs
        SET status = 'processing', started_at = now() - interval '30 minutes'
        WHERE id = ${stuckJob.id} AND organization_id = ${org.id}`;
      await store.setDocumentStatus(org.id, doc.id, "processing");

      const recoveredCount = await store.recoverStaleKnowledgeJobs(15);
      expect(recoveredCount).toBeGreaterThanOrEqual(1);
      expect((await store.getDocument(org.id, doc.id))?.status).toBe("failed");

      // After recovery, a fresh job can be claimed while preserving prior job history
      const retryJob = await store.createKnowledgeJob(org.id, site.id, doc.id);
      expect(retryJob.id).not.toBe(stuckJob.id);
      const [jobHistoryRow] = await sql`
        SELECT count(*)::int AS total,
               count(*) FILTER (WHERE status = 'failed')::int AS failed,
               count(*) FILTER (WHERE status = 'queued')::int AS queued
        FROM knowledge_jobs WHERE organization_id = ${org.id} AND document_id = ${doc.id}`;
      expect(jobHistoryRow).toEqual({ total: 2, failed: 1, queued: 1 });

      // 8. Real PostgreSQL abandoned stale 'queued' job recovery + crash between replaceChunks & updateDocument
      await sql`
        UPDATE knowledge_jobs
        SET queued_at = now() - interval '30 minutes'
        WHERE id = ${retryJob.id} AND organization_id = ${org.id}`;
      expect(await store.recoverStaleKnowledgeJobs(15)).toBeGreaterThanOrEqual(1);

      // Simulate crash right after replaceChunks(v2) before updateDocument:
      await store.replaceChunks(org.id, site.id, doc.id, 2, v1Chunks);
      const docMidCrash = await store.getDocument(org.id, doc.id);
      expect(docMidCrash?.version).toBe(2);
      expect(docMidCrash?.chunkCount).toBe(2);

      // Subsequent retry (v3) replaces chunks cleanly with zero duplicates and marks indexed
      await store.replaceChunks(org.id, site.id, doc.id, 3, v1Chunks);
      await store.updateDocument(org.id, doc.id, { status: "indexed", error: null, version: 3, chunkCount: 2 });
      const [finalChunks] = await sql`
        SELECT count(*)::int AS n, count(*) FILTER (WHERE is_active)::int AS active
        FROM knowledge_chunks WHERE organization_id = ${org.id} AND document_id = ${doc.id}`;
      expect(finalChunks).toEqual({ n: 2, active: 2 });
      expect((await store.getDocument(org.id, doc.id))?.status).toBe("indexed");
      expect((await store.getDocument(org.id, doc.id))?.error).toBeNull();
    } finally {
      // Clean up temporary test org (ON DELETE CASCADE removes all child rows)
      if (createdOrgId) {
        await sql`DELETE FROM organizations WHERE id = ${createdOrgId}`;
      }
      await sql.end({ timeout: 5 });
    }
  }, 60_000);
});
