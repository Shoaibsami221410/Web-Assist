import postgres from "postgres";
import type {
  ApiKeyRecord, ApiKeyScope, BillingCycle, BillingTransaction, BillingTransactionStatus, ChunkInput, Conversation,
  KnowledgeDocument, KnowledgeJob, KnowledgeJobStatus, Membership, Message, Organization, OrganizationControls, PlanId,
  RetrievedChunk, Role, Subscription, SubscriptionStatus, TeamInvitation, UnansweredQuestion, UsageEvent, Website,
} from "@webassist/types";
import type { DataStore } from "./store";
import { ActiveKnowledgeJobError, PlanLimitError } from "./store";

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ts = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));
const vec = (v: number[]) => `[${v.join(",")}]`;

const mapWebsite = (r: Row): Website => ({
  id: r.id, organizationId: r.organization_id, domain: r.domain, allowedOrigins: r.allowed_origins ?? [],
  publicKey: r.public_key, settings: r.settings, verifiedAt: ts(r.verified_at), createdAt: ts(r.created_at)!,
});
const mapDoc = (r: Row): KnowledgeDocument => ({
  id: r.id, organizationId: r.organization_id, websiteId: r.website_id, title: r.title, sourceType: r.source_type,
  sourceUri: r.source_uri, rawText: r.raw_text, contentHash: r.content_hash, status: r.status, error: r.error,
  version: r.version, chunkCount: r.chunk_count ?? 0, lastSyncedAt: ts(r.last_synced_at), createdAt: ts(r.created_at)!,
});
const mapConv = (r: Row): Conversation => ({
  id: r.id, organizationId: r.organization_id, websiteId: r.website_id, visitorId: r.visitor_id, status: r.status,
  handoverAt: ts(r.handover_at), language: r.language, createdAt: ts(r.created_at)!, lastMessageAt: ts(r.last_message_at)!,
  messageCount: Number(r.message_count ?? 0), preview: r.preview ?? "",
});
const mapMsg = (r: Row): Message => ({
  id: r.id, organizationId: r.organization_id, conversationId: r.conversation_id, role: r.role, content: r.content,
  sources: r.sources ?? [], confidence: r.confidence, status: r.status, latencyMs: r.latency_ms, feedback: r.feedback ?? null,
  createdAt: ts(r.created_at)!,
});
const mapSub = (r: Row): Subscription => ({
  id: r.id, organizationId: r.organization_id, planId: r.plan_id, billingCycle: r.billing_cycle, status: r.status,
  providerId: r.provider_id ?? null, providerCustomerId: r.provider_customer_id ?? null,
  providerSubscriptionId: r.provider_subscription_id ?? null,
  currentPeriodStart: ts(r.current_period_start)!, currentPeriodEnd: ts(r.current_period_end)!,
  cancelAtPeriodEnd: Boolean(r.cancel_at_period_end), createdAt: ts(r.created_at)!, updatedAt: ts(r.updated_at)!,
});
const mapBillingTx = (r: Row): BillingTransaction => ({
  id: r.id, organizationId: r.organization_id, planId: r.plan_id, billingCycle: r.billing_cycle,
  amountBdt: Number(r.amount_bdt ?? 0), currency: r.currency ?? "BDT", providerId: r.provider_id,
  providerReference: r.provider_reference ?? null, status: r.status, description: r.description,
  paidAt: ts(r.paid_at), createdAt: ts(r.created_at)!,
});

const RETRYABLE_PG_CODES = new Set(["40P01", "40001"]);

async function runWithRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let attempt = 0;
  for (;;) {
    attempt += 1;
    try {
      return await fn();
    } catch (error) {
      const code = typeof error === "object" && error !== null && "code" in error ? String((error as { code?: unknown }).code) : "";
      if (!RETRYABLE_PG_CODES.has(code) || attempt >= maxAttempts) throw error;
      const jitterMs = Math.floor(Math.random() * 25);
      await new Promise((resolve) => setTimeout(resolve, 15 * attempt + jitterMs));
    }
  }
}

/**
 * Postgres + pgvector adapter. Connects with a server-side role; tenant scoping is enforced by the explicit
 * `organization_id = ${orgId}` predicate in every statement (RLS additionally protects direct client access).
 */
export class PostgresStore implements DataStore {
  readonly kind = "postgres" as const;
  constructor(private sql: postgres.Sql) {}

  private begin<T>(fn: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
    return runWithRetry(() => this.sql.begin(fn) as Promise<T>);
  }

  static fromUrl(url: string) {
    const isLocal = /^postgres(ql)?:\/\/[^/]*@(localhost|127\.0\.0\.1|\[::1\])/i.test(url);
    return new PostgresStore(
      postgres(url, {
        max: 10,
        idle_timeout: 20,
        prepare: false,
        ...(isLocal ? {} : { ssl: "require" }),
      }),
    );
  }

  async getOrganization(orgId: string): Promise<Organization | null> {
    const [r] = await this.sql`SELECT * FROM organizations WHERE id = ${orgId}`;
    return r ? { id: r.id, name: r.name, planId: r.plan_id, status: r.status, createdAt: ts(r.created_at)! } : null;
  }
  async updateOrganizationPlan(orgId: string, planId: PlanId): Promise<Organization | null> {
    const [r] = await this.sql`
      UPDATE organizations SET plan_id = ${planId}
      WHERE id = ${orgId}
      RETURNING *`;
    return r ? { id: r.id, name: r.name, planId: r.plan_id, status: r.status, createdAt: ts(r.created_at)! } : null;
  }
  async getMembershipsForUser(userId: string): Promise<Membership[]> {
    const rows = await this.sql`SELECT organization_id, user_id, role, created_at FROM organization_members WHERE user_id = ${userId}`;
    return rows.map(r => ({ organizationId: r.organization_id, userId: r.user_id, role: r.role, createdAt: ts(r.created_at) ?? undefined }));
  }
  async listOrganizationMembers(orgId: string): Promise<Membership[]> {
    const rows = await this.sql`
      SELECT organization_id, user_id, role, created_at
      FROM organization_members
      WHERE organization_id = ${orgId}
      ORDER BY created_at ASC`;
    return rows.map(r => ({ organizationId: r.organization_id, userId: r.user_id, role: r.role, createdAt: ts(r.created_at) ?? undefined }));
  }
  async countOrganizationMembers(orgId: string): Promise<number> {
    const [r] = await this.sql`SELECT count(*)::int AS n FROM organization_members WHERE organization_id = ${orgId}`;
    return Number(r?.n ?? 0);
  }
  async updateOrganizationMemberRole(orgId: string, userId: string, role: Exclude<Role, "owner">): Promise<Membership | null> {
    const [r] = await this.sql`
      UPDATE organization_members
      SET role = ${role}
      WHERE organization_id = ${orgId} AND user_id = ${userId} AND role <> 'owner'
      RETURNING organization_id, user_id, role, created_at`;
    return r ? { organizationId: r.organization_id, userId: r.user_id, role: r.role, createdAt: ts(r.created_at) ?? undefined } : null;
  }
  async removeOrganizationMember(orgId: string, userId: string): Promise<boolean> {
    const rows = await this.sql`
      DELETE FROM organization_members
      WHERE organization_id = ${orgId} AND user_id = ${userId} AND role <> 'owner'
      RETURNING user_id`;
    return rows.length > 0;
  }
  async listTeamInvitations(orgId: string): Promise<TeamInvitation[]> {
    const rows = await this.sql`
      SELECT * FROM team_invitations
      WHERE organization_id = ${orgId}
      ORDER BY created_at DESC`;
    return rows.map(r => ({
      id: r.id, organizationId: r.organization_id, email: r.email, role: r.role, status: r.status,
      invitedBy: r.invited_by, createdAt: ts(r.created_at)!, expiresAt: ts(r.expires_at)!,
    }));
  }
  async createTeamInvitation(
    orgId: string,
    input: { email: string; role: Exclude<Role, "owner">; invitedBy: string },
    maxSeats: number,
  ): Promise<TeamInvitation> {
    return this.begin(async tx => {
      const [org] = await tx`SELECT id FROM organizations WHERE id = ${orgId} FOR NO KEY UPDATE`;
      if (!org) throw new Error("Organization not found");
      const [memberCount] = await tx`SELECT count(*)::int AS n FROM organization_members WHERE organization_id = ${orgId}`;
      const [inviteCount] = await tx`SELECT count(*)::int AS n FROM team_invitations WHERE organization_id = ${orgId} AND status = 'pending'`;
      if (Number(memberCount?.n ?? 0) + Number(inviteCount?.n ?? 0) >= maxSeats) {
        throw new PlanLimitError("team seats", maxSeats);
      }
      const [r] = await tx`
        INSERT INTO team_invitations (organization_id, email, role, invited_by)
        VALUES (${orgId}, ${input.email.toLowerCase()}, ${input.role}, ${input.invitedBy})
        RETURNING *`;
      return {
        id: r!.id, organizationId: r!.organization_id, email: r!.email, role: r!.role, status: r!.status,
        invitedBy: r!.invited_by, createdAt: ts(r!.created_at)!, expiresAt: ts(r!.expires_at)!,
      };
    });
  }
  async revokeTeamInvitation(orgId: string, invitationId: string): Promise<boolean> {
    const rows = await this.sql`
      UPDATE team_invitations
      SET status = 'revoked'
      WHERE organization_id = ${orgId} AND id = ${invitationId} AND status = 'pending'
      RETURNING id`;
    return rows.length > 0;
  }
  async listApiKeys(orgId: string): Promise<ApiKeyRecord[]> {
    const rows = await this.sql`
      SELECT id, organization_id, name, key_prefix, scopes, last_used_at, revoked_at, created_at
      FROM api_keys
      WHERE organization_id = ${orgId}
      ORDER BY created_at DESC`;
    return rows.map(r => ({
      id: r.id, organizationId: r.organization_id, name: r.name, keyPrefix: r.key_prefix,
      scopes: r.scopes ?? [], lastUsedAt: ts(r.last_used_at), revokedAt: ts(r.revoked_at), createdAt: ts(r.created_at)!,
    }));
  }
  async createApiKey(
    orgId: string,
    input: { name: string; keyPrefix: string; keyHash: string; scopes: ApiKeyScope[] },
  ): Promise<ApiKeyRecord> {
    const [r] = await this.sql`
      INSERT INTO api_keys (organization_id, name, key_prefix, key_hash, scopes)
      VALUES (${orgId}, ${input.name}, ${input.keyPrefix}, ${input.keyHash}, ${input.scopes})
      RETURNING id, organization_id, name, key_prefix, scopes, last_used_at, revoked_at, created_at`;
    return {
      id: r!.id, organizationId: r!.organization_id, name: r!.name, keyPrefix: r!.key_prefix,
      scopes: r!.scopes ?? [], lastUsedAt: ts(r!.last_used_at), revokedAt: ts(r!.revoked_at), createdAt: ts(r!.created_at)!,
    };
  }
  async revokeApiKey(orgId: string, keyId: string): Promise<boolean> {
    const rows = await this.sql`
      UPDATE api_keys
      SET revoked_at = now()
      WHERE organization_id = ${orgId} AND id = ${keyId} AND revoked_at IS NULL
      RETURNING id`;
    return rows.length > 0;
  }
  async authenticateApiKey(keyHash: string): Promise<{ keyId: string; organizationId: string; scopes: ApiKeyScope[] } | null> {
    const [r] = await this.sql`
      UPDATE api_keys
      SET last_used_at = now()
      WHERE key_hash = ${keyHash} AND revoked_at IS NULL
      RETURNING id, organization_id, scopes`;
    return r ? { keyId: r.id, organizationId: r.organization_id, scopes: r.scopes ?? [] } : null;
  }
  async getOrganizationControls(orgId: string): Promise<OrganizationControls> {
    const [r] = await this.sql`SELECT * FROM organization_controls WHERE organization_id = ${orgId}`;
    if (!r) {
      return {
        organizationId: orgId,
        dataRetentionDays: 90,
        strictOriginCheck: true,
        customRateLimitPerMin: 60,
        handoverWebhookUrl: null,
        updatedAt: new Date().toISOString(),
      };
    }
    return {
      organizationId: r.organization_id,
      dataRetentionDays: Number(r.data_retention_days),
      strictOriginCheck: Boolean(r.strict_origin_check),
      customRateLimitPerMin: Number(r.custom_rate_limit_per_min),
      handoverWebhookUrl: r.handover_webhook_url ?? null,
      updatedAt: ts(r.updated_at)!,
    };
  }
  async upsertOrganizationControls(
    orgId: string,
    input: { dataRetentionDays: number; strictOriginCheck: boolean; customRateLimitPerMin: number; handoverWebhookUrl: string | null },
  ): Promise<OrganizationControls> {
    const [r] = await this.sql`
      INSERT INTO organization_controls (
        organization_id, data_retention_days, strict_origin_check, custom_rate_limit_per_min, handover_webhook_url, updated_at
      )
      VALUES (
        ${orgId}, ${input.dataRetentionDays}, ${input.strictOriginCheck}, ${input.customRateLimitPerMin}, ${input.handoverWebhookUrl}, now()
      )
      ON CONFLICT (organization_id) DO UPDATE SET
        data_retention_days = EXCLUDED.data_retention_days,
        strict_origin_check = EXCLUDED.strict_origin_check,
        custom_rate_limit_per_min = EXCLUDED.custom_rate_limit_per_min,
        handover_webhook_url = EXCLUDED.handover_webhook_url,
        updated_at = now()
      RETURNING *`;
    return {
      organizationId: r!.organization_id,
      dataRetentionDays: Number(r!.data_retention_days),
      strictOriginCheck: Boolean(r!.strict_origin_check),
      customRateLimitPerMin: Number(r!.custom_rate_limit_per_min),
      handoverWebhookUrl: r!.handover_webhook_url ?? null,
      updatedAt: ts(r!.updated_at)!,
    };
  }
  async createOrganizationWithOwner(input: { name: string; userId: string; planId?: PlanId }): Promise<Organization> {
    const cleanName = input.name.trim() || "My workspace";
    const planId = input.planId ?? "free";
    return await this.begin(async tx => {
      const [org] = await tx`
        INSERT INTO organizations (name, plan_id, status)
        VALUES (${cleanName}, ${planId}, 'active')
        RETURNING *`;
      await tx`
        INSERT INTO organization_members (organization_id, user_id, role)
        VALUES (${org!.id}, ${input.userId}, 'owner')`;
      return { id: org!.id, name: org!.name, planId: org!.plan_id, status: org!.status, createdAt: ts(org!.created_at)! };
    });
  }

  async getSubscription(orgId: string): Promise<Subscription | null> {
    const [r] = await this.sql`SELECT * FROM subscriptions WHERE organization_id = ${orgId}`;
    return r ? mapSub(r) : null;
  }
  async upsertSubscription(orgId: string, input: {
    planId: PlanId;
    billingCycle: BillingCycle;
    status: SubscriptionStatus;
    providerId: string | null;
    providerCustomerId?: string | null;
    providerSubscriptionId?: string | null;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    cancelAtPeriodEnd?: boolean;
  }): Promise<Subscription> {
    const [r] = await this.sql`
      INSERT INTO subscriptions (
        organization_id, plan_id, billing_cycle, status, provider_id,
        provider_customer_id, provider_subscription_id,
        current_period_start, current_period_end, cancel_at_period_end, updated_at
      )
      VALUES (
        ${orgId}, ${input.planId}, ${input.billingCycle}, ${input.status}, ${input.providerId},
        ${input.providerCustomerId ?? null}, ${input.providerSubscriptionId ?? null},
        ${input.currentPeriodStart}, ${input.currentPeriodEnd}, ${input.cancelAtPeriodEnd ?? false}, now()
      )
      ON CONFLICT (organization_id) DO UPDATE SET
        plan_id = EXCLUDED.plan_id,
        billing_cycle = EXCLUDED.billing_cycle,
        status = EXCLUDED.status,
        provider_id = EXCLUDED.provider_id,
        provider_customer_id = COALESCE(EXCLUDED.provider_customer_id, subscriptions.provider_customer_id),
        provider_subscription_id = COALESCE(EXCLUDED.provider_subscription_id, subscriptions.provider_subscription_id),
        current_period_start = EXCLUDED.current_period_start,
        current_period_end = EXCLUDED.current_period_end,
        cancel_at_period_end = EXCLUDED.cancel_at_period_end,
        updated_at = now()
      RETURNING *`;
    return mapSub(r!);
  }
  async createBillingTransaction(orgId: string, input: {
    planId: PlanId;
    billingCycle: BillingCycle;
    amountBdt: number;
    currency?: string;
    providerId: string;
    providerReference?: string | null;
    status: BillingTransactionStatus;
    description: string;
    paidAt?: string | null;
  }): Promise<BillingTransaction> {
    const [r] = await this.sql`
      INSERT INTO billing_transactions (
        organization_id, plan_id, billing_cycle, amount_bdt, currency,
        provider_id, provider_reference, status, description, paid_at
      )
      VALUES (
        ${orgId}, ${input.planId}, ${input.billingCycle}, ${input.amountBdt}, ${input.currency ?? "BDT"},
        ${input.providerId}, ${input.providerReference ?? null}, ${input.status}, ${input.description}, ${input.paidAt ?? null}
      )
      RETURNING *`;
    return mapBillingTx(r!);
  }
  async getBillingTransaction(orgId: string, transactionId: string): Promise<BillingTransaction | null> {
    const [r] = await this.sql`
      SELECT * FROM billing_transactions
      WHERE organization_id = ${orgId} AND id = ${transactionId}`;
    return r ? mapBillingTx(r) : null;
  }
  async getBillingTransactionByReference(providerReference: string): Promise<BillingTransaction | null> {
    const [r] = await this.sql`
      SELECT * FROM billing_transactions
      WHERE provider_reference = ${providerReference}`;
    return r ? mapBillingTx(r) : null;
  }
  async updateBillingTransactionStatus(
    orgId: string,
    transactionId: string,
    status: BillingTransactionStatus,
    patch?: { paidAt?: string | null; providerReference?: string | null },
  ): Promise<BillingTransaction | null> {
    const [r] = await this.sql`
      UPDATE billing_transactions
      SET status = ${status},
          paid_at = CASE WHEN ${patch?.paidAt !== undefined} THEN ${patch?.paidAt ?? null} ELSE paid_at END,
          provider_reference = CASE WHEN ${patch?.providerReference !== undefined} THEN ${patch?.providerReference ?? null} ELSE provider_reference END
      WHERE organization_id = ${orgId} AND id = ${transactionId}
      RETURNING *`;
    return r ? mapBillingTx(r) : null;
  }
  async listBillingTransactions(orgId: string, limit = 25): Promise<BillingTransaction[]> {
    const rows = await this.sql`
      SELECT * FROM billing_transactions
      WHERE organization_id = ${orgId}
      ORDER BY created_at DESC
      LIMIT ${limit}`;
    return rows.map(mapBillingTx);
  }

  async listWebsites(orgId: string) {
    return (await this.sql`SELECT * FROM websites WHERE organization_id = ${orgId} ORDER BY created_at`).map(mapWebsite);
  }
  async getWebsite(orgId: string, id: string) {
    const [r] = await this.sql`SELECT * FROM websites WHERE organization_id = ${orgId} AND id = ${id}`;
    return r ? mapWebsite(r) : null;
  }
  async getWebsiteByPublicKey(publicKey: string) {
    const [r] = await this.sql`
      SELECT w.* FROM websites w JOIN organizations o ON o.id = w.organization_id
      WHERE w.public_key = ${publicKey} AND o.status = 'active'`;
    return r ? mapWebsite(r) : null;
  }
  async createWebsite(orgId: string, input: { domain: string; allowedOrigins: string[]; settings: Website["settings"] }, maxWebsites: number) {
    return this.begin(async tx => {
      // FOR NO KEY UPDATE serializes concurrent limit checks without blocking FK FOR KEY SHARE child inserts.
      const [organization] = await tx`SELECT id FROM organizations WHERE id = ${orgId} FOR NO KEY UPDATE`;
      if (!organization) throw new Error("Organization not found");
      const [count] = await tx`SELECT count(*)::int AS n FROM websites WHERE organization_id = ${orgId}`;
      if (Number(count?.n ?? 0) >= maxWebsites) throw new PlanLimitError("websites", maxWebsites);
      const [row] = await tx`
        INSERT INTO websites (organization_id, domain, allowed_origins, settings)
        VALUES (${orgId}, ${input.domain}, ${input.allowedOrigins}, ${tx.json(input.settings as never)}) RETURNING *`;
      return mapWebsite(row!);
    });
  }
  async updateWebsite(orgId: string, id: string, patch: { allowedOrigins?: string[]; settings?: Website["settings"] }) {
    const [r] = await this.sql`
      UPDATE websites SET
        allowed_origins = COALESCE(${patch.allowedOrigins ?? null}, allowed_origins),
        settings = COALESCE(${patch.settings ? this.sql.json(patch.settings as never) : null}, settings)
      WHERE organization_id = ${orgId} AND id = ${id} RETURNING *`;
    return r ? mapWebsite(r) : null;
  }
  async deleteWebsite(orgId: string, id: string) {
    return (await this.sql`DELETE FROM websites WHERE organization_id = ${orgId} AND id = ${id}`).count > 0;
  }

  async listDocuments(orgId: string, websiteId?: string) {
    const rows = websiteId
      ? await this.sql`SELECT * FROM documents WHERE organization_id = ${orgId} AND website_id = ${websiteId} ORDER BY created_at DESC`
      : await this.sql`SELECT * FROM documents WHERE organization_id = ${orgId} ORDER BY created_at DESC`;
    return rows.map(mapDoc);
  }
  async getDocument(orgId: string, id: string) {
    const [r] = await this.sql`SELECT * FROM documents WHERE organization_id = ${orgId} AND id = ${id}`;
    return r ? mapDoc(r) : null;
  }
  async createDocument(orgId: string, i: Parameters<DataStore["createDocument"]>[1], maxDocuments?: number) {
    if (maxDocuments !== undefined) {
      return this.begin(async tx => {
        const [organization] = await tx`SELECT id FROM organizations WHERE id = ${orgId} FOR NO KEY UPDATE`;
        if (!organization) throw new Error("Organization not found");
        const [count] = await tx`SELECT count(*)::int AS n FROM documents WHERE organization_id = ${orgId}`;
        if (Number(count?.n ?? 0) >= maxDocuments) throw new PlanLimitError("documents", maxDocuments);
        const [r] = await tx`
          INSERT INTO documents (organization_id, website_id, title, source_type, source_uri, raw_text, version)
          SELECT ${orgId}, w.id, ${i.title}, ${i.sourceType}, ${i.sourceUri}, ${i.rawText}, 0
          FROM websites w WHERE w.id = ${i.websiteId} AND w.organization_id = ${orgId}
          RETURNING *`;
        if (!r) throw new Error("Website not found");
        return mapDoc(r);
      });
    }
    const [r] = await this.sql`
      INSERT INTO documents (organization_id, website_id, title, source_type, source_uri, raw_text, version)
      SELECT ${orgId}, w.id, ${i.title}, ${i.sourceType}, ${i.sourceUri}, ${i.rawText}, 0
      FROM websites w WHERE w.id = ${i.websiteId} AND w.organization_id = ${orgId}
      RETURNING *`;
    if (!r) throw new Error("Website not found");
    return mapDoc(r);
  }
  async updateDocument(orgId: string, id: string, p: Partial<KnowledgeDocument>) {
    await this.sql`
      UPDATE documents SET
        status = COALESCE(${p.status ?? null}, status),
        error = CASE WHEN ${p.error !== undefined} THEN ${p.error ?? null} ELSE error END,
        title = COALESCE(${p.title ?? null}, title),
        content_hash = COALESCE(${p.contentHash ?? null}, content_hash),
        version = COALESCE(${p.version ?? null}, version),
        chunk_count = COALESCE(${p.chunkCount ?? null}, chunk_count),
        last_synced_at = COALESCE(${p.lastSyncedAt ?? null}, last_synced_at)
      WHERE organization_id = ${orgId} AND id = ${id}`;
  }
  async setDocumentStatus(orgId: string, id: string, status: KnowledgeDocument["status"], error: string | null = null) {
    await this.updateDocument(orgId, id, { status, error });
  }
  async deleteDocument(orgId: string, id: string) {
    return (await this.sql`DELETE FROM documents WHERE organization_id = ${orgId} AND id = ${id}`).count > 0;
  }
  async createKnowledgeJob(orgId: string, websiteId: string, documentId: string): Promise<KnowledgeJob> {
    return this.begin(async tx => {
      // Lock the parent document row so concurrent enqueue calls cannot race to create duplicate active jobs.
      const [doc] = await tx`
        SELECT d.id
        FROM documents d
        JOIN websites w ON w.id = d.website_id AND w.organization_id = d.organization_id
        WHERE d.id = ${documentId} AND d.website_id = ${websiteId} AND d.organization_id = ${orgId}
        FOR NO KEY UPDATE OF d`;
      if (!doc) throw new Error("Document not found");

      const [existing] = await tx`
        SELECT id FROM knowledge_jobs
        WHERE organization_id = ${orgId} AND document_id = ${documentId}
          AND status IN ('queued', 'processing')
        LIMIT 1`;
      if (existing) throw new ActiveKnowledgeJobError(existing.id);

      const [row] = await tx`
        INSERT INTO knowledge_jobs (organization_id, website_id, document_id)
        VALUES (${orgId}, ${websiteId}, ${documentId})
        RETURNING *`;
      return {
        id: row!.id,
        organizationId: row!.organization_id,
        websiteId: row!.website_id,
        documentId: row!.document_id,
        status: row!.status,
        error: row!.error,
        queuedAt: ts(row!.queued_at)!,
        startedAt: ts(row!.started_at),
        completedAt: ts(row!.completed_at),
      };
    });
  }
  async updateKnowledgeJobStatus(orgId: string, id: string, status: KnowledgeJobStatus, error: string | null = null) {
    await this.sql`
      UPDATE knowledge_jobs SET
        status = ${status},
        error = ${error},
        started_at = CASE WHEN ${status} = 'processing' THEN COALESCE(started_at, now()) ELSE started_at END,
        completed_at = CASE WHEN ${status} IN ('completed','failed') THEN now() ELSE NULL END
      WHERE organization_id = ${orgId} AND id = ${id}`;
  }
  async recoverStaleKnowledgeJobs(olderThanMinutes = 15): Promise<number> {
    const processingTimeoutMsg = "Processing timed out after worker interruption. Ready to re-sync.";
    const queuedTimeoutMsg = "Queued job expired before starting. Ready to re-sync.";
    return this.begin(async tx => {
      const stale = await tx`
        SELECT id, organization_id, document_id, status
        FROM knowledge_jobs
        WHERE (
          status = 'processing'
          AND started_at IS NOT NULL
          AND started_at < now() - (${olderThanMinutes}::int * interval '1 minute')
        ) OR (
          status = 'queued'
          AND queued_at < now() - (${olderThanMinutes}::int * interval '1 minute')
        )
        FOR UPDATE SKIP LOCKED`;
      if (!stale.length) return 0;

      for (const row of stale) {
        const msg = row.status === "processing" ? processingTimeoutMsg : queuedTimeoutMsg;
        await tx`
          UPDATE knowledge_jobs
          SET status = 'failed', error = ${msg}, completed_at = now()
          WHERE id = ${row.id} AND organization_id = ${row.organization_id}`;
        await tx`
          UPDATE documents
          SET status = 'failed', error = ${msg}
          WHERE id = ${row.document_id}
            AND organization_id = ${row.organization_id}
            AND status IN ('processing', 'queued')`;
      }
      return stale.length;
    });
  }

  async replaceChunks(orgId: string, websiteId: string, documentId: string, version: number, chunks: ChunkInput[]) {
    await this.begin(async tx => {
      // Lock the parent document row so concurrent replacements serialize cleanly and cannot duplicate or regress versions.
      const [doc] = await tx`
        SELECT id, version FROM documents
        WHERE id = ${documentId} AND organization_id = ${orgId} AND website_id = ${websiteId}
        FOR NO KEY UPDATE`;
      if (!doc) throw new Error("Document not found");
      if (Number(doc.version ?? 0) > version) {
        throw new Error(`Stale document version ${version}; current version is ${doc.version}`);
      }
      // Clear any prior rows for the same target version so retried/duplicate version runs cannot double-insert.
      await tx`DELETE FROM knowledge_chunks
               WHERE organization_id = ${orgId} AND document_id = ${documentId} AND document_version = ${version}`;
      if (chunks.length > 0) {
        const contents = chunks.map(c => c.content);
        const headingPaths = chunks.map(c => c.headingPath ?? null);
        const pageNumbers = chunks.map(c => c.pageNumber ?? null);
        const tokenCounts = chunks.map(c => c.tokenCount);
        const embeddings = chunks.map(c => vec(c.embedding));
        const models = chunks.map(c => c.embeddingModel);
        await tx`
          INSERT INTO knowledge_chunks (
            organization_id, website_id, document_id, document_version,
            content, heading_path, page_number, token_count, embedding, embedding_model, is_active
          )
          SELECT
            ${orgId}::uuid, ${websiteId}::uuid, ${documentId}::uuid, ${version}::int,
            u.content, u.heading_path, u.page_number, u.token_count, u.embedding::vector, u.embedding_model, false
          FROM unnest(
            ${contents}::text[],
            ${headingPaths}::text[],
            ${pageNumbers}::int[],
            ${tokenCounts}::int[],
            ${embeddings}::text[],
            ${models}::text[]
          ) AS u(content, heading_path, page_number, token_count, embedding, embedding_model)`;
      }
      // Atomic version swap: activate the new version, delete older ones, and advance document version in the same transaction.
      await tx`UPDATE knowledge_chunks SET is_active = true
               WHERE organization_id = ${orgId} AND document_id = ${documentId} AND document_version = ${version}`;
      await tx`DELETE FROM knowledge_chunks
               WHERE organization_id = ${orgId} AND document_id = ${documentId} AND document_version <> ${version}`;
      await tx`UPDATE documents SET version = GREATEST(version, ${version}), chunk_count = ${chunks.length}
               WHERE organization_id = ${orgId} AND id = ${documentId}`;
    });
  }

  async matchChunks(orgId: string, websiteId: string, embedding: number[], query: string, limit = 8): Promise<RetrievedChunk[]> {
    const rows = await this.sql`SELECT * FROM match_chunks_v2(${orgId}, ${websiteId}, ${vec(embedding)}::vector, ${query}, ${limit})`;
    return rows.map(r => ({
      id: r.id, documentId: r.document_id, content: r.content, headingPath: r.heading_path, source: r.source ?? "Knowledge base",
      similarity: Number(r.similarity), keywordMatch: Boolean(r.keyword_match), score: Number(r.rrf),
    }));
  }

  private convSelect = (orgId: string) => this.sql`
    SELECT c.*,
      (SELECT count(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count,
      (SELECT m.content FROM messages m WHERE m.conversation_id = c.id AND m.role = 'visitor' ORDER BY m.created_at DESC LIMIT 1) AS preview
    FROM conversations c WHERE c.organization_id = ${orgId}`;

  async createConversation(orgId: string, websiteId: string, visitorId: string) {
    const [r] = await this.sql`
      INSERT INTO conversations (organization_id, website_id, visitor_id) VALUES (${orgId}, ${websiteId}, ${visitorId}) RETURNING *`;
    return mapConv(r!);
  }
  async getConversation(orgId: string, id: string) {
    const [r] = await this.sql`${this.convSelect(orgId)} AND c.id = ${id}`;
    return r ? mapConv(r) : null;
  }
  async listConversations(orgId: string, o: { websiteId?: string; status?: Conversation["status"]; limit?: number } = {}) {
    const rows = await this.sql`${this.convSelect(orgId)}
      ${o.websiteId ? this.sql`AND c.website_id = ${o.websiteId}` : this.sql``}
      ${o.status ? this.sql`AND c.status = ${o.status}` : this.sql``}
      ORDER BY c.last_message_at DESC LIMIT ${o.limit ?? 50}`;
    return rows.map(mapConv);
  }
  async setConversationStatus(orgId: string, id: string, status: Conversation["status"]) {
    await this.sql`
      UPDATE conversations SET
        status = ${status},
        handover_at = CASE WHEN ${status} IN ('waiting_human','human') THEN COALESCE(handover_at, now()) ELSE handover_at END
      WHERE organization_id = ${orgId} AND id = ${id}`;
  }
  async dailyConversationCounts(orgId: string, days: number) {
    const rows = await this.sql`
      SELECT to_char(d, 'YYYY-MM-DD') AS date,
             (SELECT count(*)::int FROM conversations c
              WHERE c.organization_id = ${orgId} AND c.created_at::date = d::date) AS conversations,
             (SELECT count(*)::int FROM conversations c
              WHERE c.organization_id = ${orgId} AND c.created_at::date = d::date
                AND (c.handover_at IS NOT NULL OR c.status IN ('waiting_human','human'))) AS handovers
      FROM generate_series(current_date - (${days}::int - 1), current_date, interval '1 day') d
      ORDER BY d`;
    return rows.map(r => ({ date: r.date, conversations: r.conversations, handovers: r.handovers }));
  }
  async conversationMetrics(orgId: string, since: Date) {
    const [row] = await this.sql`
      SELECT count(*) FILTER (WHERE created_at >= ${since})::int AS conversations,
             count(*) FILTER (WHERE created_at >= ${since}
                 AND (handover_at IS NOT NULL OR status IN ('waiting_human','human')))::int AS handovers,
             count(*) FILTER (WHERE status IN ('waiting_human','human'))::int AS active_handovers
      FROM conversations WHERE organization_id = ${orgId}`;
    return {
      conversations: row?.conversations ?? 0,
      handovers: row?.handovers ?? 0,
      activeHandovers: row?.active_handovers ?? 0,
    };
  }
  async listVisitorQuestions(orgId: string, since: Date, limit = 1000) {
    const rows = await this.sql`
      SELECT id, content, created_at FROM messages
      WHERE organization_id = ${orgId} AND role = 'visitor' AND created_at >= ${since}
      ORDER BY created_at DESC LIMIT ${limit}`;
    return rows.map(r => ({ id: r.id, question: r.content, createdAt: ts(r.created_at)! }));
  }
  async addMessage(orgId: string, i: Parameters<DataStore["addMessage"]>[1]) {
    return this.begin(async tx => {
      const [r] = await tx`
        INSERT INTO messages (organization_id, conversation_id, role, content, sources, confidence, status, latency_ms)
        SELECT ${orgId}, c.id, ${i.role}, ${i.content}, ${tx.json((i.sources ?? []) as never)}, ${i.confidence ?? null},
               ${i.status ?? "complete"}, ${i.latencyMs ?? null}
        FROM conversations c WHERE c.id = ${i.conversationId} AND c.organization_id = ${orgId}
        RETURNING *`;
      if (!r) throw new Error("Conversation not found");
      await tx`
        UPDATE conversations
        SET last_message_at = GREATEST(last_message_at, ${r.created_at})
        WHERE id = ${i.conversationId} AND organization_id = ${orgId}`;
      return mapMsg(r);
    });
  }
  async listMessages(orgId: string, conversationId: string, limit = 200) {
    const rows = await this.sql`
      SELECT * FROM (SELECT * FROM messages WHERE organization_id = ${orgId} AND conversation_id = ${conversationId}
                     ORDER BY created_at DESC LIMIT ${limit}) t ORDER BY created_at`;
    return rows.map(mapMsg);
  }
  async getMessage(orgId: string, id: string) {
    const [r] = await this.sql`SELECT * FROM messages WHERE organization_id = ${orgId} AND id = ${id}`;
    return r ? mapMsg(r) : null;
  }
  async setMessageFeedback(orgId: string, id: string, feedback: "up" | "down") {
    await this.sql`UPDATE messages SET feedback = ${feedback} WHERE organization_id = ${orgId} AND id = ${id}`;
  }

  async recordUsage(e: UsageEvent) {
    await this.sql`
      INSERT INTO usage_events (organization_id, website_id, message_id, model, input_tokens, output_tokens, cost_micros, billable, status)
      VALUES (${e.organizationId}, ${e.websiteId}, ${e.messageId}, ${e.model}, ${e.inputTokens}, ${e.outputTokens}, ${e.costMicros}, ${e.billable}, ${e.status})`;
  }
  async reserveMonthlyUsage(orgId: string, websiteId: string, since: Date, limit: number) {
    return this.begin(async tx => {
      // FOR NO KEY UPDATE serializes quota reservations without conflicting with FK FOR KEY SHARE inserts.
      const [organization] = await tx`SELECT id FROM organizations WHERE id = ${orgId} FOR NO KEY UPDATE`;
      if (!organization) throw new Error("Organization not found");
      await tx`DELETE FROM usage_reservations WHERE organization_id = ${orgId} AND created_at < now() - interval '20 minutes'`;
      const [count] = await tx`
        SELECT
          (SELECT count(*) FROM usage_events
           WHERE organization_id = ${orgId} AND billable AND created_at >= ${since}) +
          (SELECT count(*) FROM usage_reservations
           WHERE organization_id = ${orgId} AND created_at >= ${since}) AS n`;
      if (Number(count?.n ?? 0) >= limit) return null;
      const [reservation] = await tx`
        INSERT INTO usage_reservations (organization_id, website_id)
        VALUES (${orgId}, ${websiteId}) RETURNING id`;
      return reservation?.id ?? null;
    });
  }
  async completeMonthlyUsage(reservationId: string, event: UsageEvent) {
    await this.begin(async tx => {
      const [reservation] = await tx`SELECT organization_id, website_id FROM usage_reservations WHERE id = ${reservationId} FOR UPDATE`;
      if (!reservation || reservation.organization_id !== event.organizationId || reservation.website_id !== event.websiteId) {
        throw new Error("Monthly usage reservation not found");
      }
      await tx`
        INSERT INTO usage_events (organization_id, website_id, message_id, model, input_tokens, output_tokens, cost_micros, billable, status)
        VALUES (${event.organizationId}, ${event.websiteId}, ${event.messageId}, ${event.model}, ${event.inputTokens}, ${event.outputTokens}, ${event.costMicros}, ${event.billable}, ${event.status})`;
      await tx`DELETE FROM usage_reservations WHERE id = ${reservationId}`;
    });
  }
  async releaseMonthlyUsage(reservationId: string) {
    await this.sql`DELETE FROM usage_reservations WHERE id = ${reservationId}`;
  }
  async countBillableMessages(orgId: string, since: Date) {
    const [r] = await this.sql`SELECT count(*)::int AS n FROM usage_events WHERE organization_id = ${orgId} AND billable AND created_at >= ${since}`;
    return r?.n ?? 0;
  }
  async dailyMessageCounts(orgId: string, days: number) {
    const rows = await this.sql`
      SELECT to_char(d, 'YYYY-MM-DD') AS date,
             count(u.id)::int AS messages,
             count(u.id) FILTER (WHERE u.status = 'fallback')::int AS fallbacks
      FROM generate_series(current_date - (${days}::int - 1), current_date, interval '1 day') d
      LEFT JOIN usage_events u ON u.organization_id = ${orgId} AND u.created_at::date = d::date
      GROUP BY d ORDER BY d`;
    return rows.map(r => ({ date: r.date, messages: r.messages, fallbacks: r.fallbacks }));
  }
  async recordUnanswered(i: Parameters<DataStore["recordUnanswered"]>[0]) {
    await this.sql`
      INSERT INTO unanswered_questions (organization_id, website_id, conversation_id, question, reason)
      VALUES (${i.organizationId}, ${i.websiteId}, ${i.conversationId}, ${i.question}, ${i.reason})`;
  }
  async listUnanswered(orgId: string, o: { websiteId?: string; limit?: number } = {}): Promise<UnansweredQuestion[]> {
    const rows = await this.sql`
      SELECT * FROM unanswered_questions WHERE organization_id = ${orgId} AND NOT resolved
      ${o.websiteId ? this.sql`AND website_id = ${o.websiteId}` : this.sql``}
      ORDER BY created_at DESC LIMIT ${o.limit ?? 100}`;
    return rows.map(r => ({
      id: r.id, organizationId: r.organization_id, websiteId: r.website_id, conversationId: r.conversation_id,
      question: r.question, reason: r.reason, resolved: r.resolved, createdAt: ts(r.created_at)!,
    }));
  }
  async resolveUnanswered(orgId: string, id: string) {
    await this.resolveUnansweredMany(orgId, [id]);
  }
  async resolveUnansweredMany(orgId: string, ids: string[]) {
    if (!ids.length) return;
    await this.sql`
      UPDATE unanswered_questions SET resolved = true
      WHERE organization_id = ${orgId} AND id = ANY(${ids}::uuid[])`;
  }
  async audit(i: Parameters<DataStore["audit"]>[0]) {
    await this.sql`
      INSERT INTO audit_logs (organization_id, actor_id, action, resource, metadata)
      VALUES (${i.organizationId}, ${i.actorId}, ${i.action}, ${i.resource ?? null}, ${this.sql.json((i.metadata ?? {}) as never)})`;
  }
}
