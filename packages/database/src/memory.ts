import { randomBytes, randomUUID } from "node:crypto";
import { cosine, tokenize } from "@webassist/ai-core";
import type {
  ApiKeyRecord, ApiKeyScope, BillingCycle, BillingTransaction, BillingTransactionStatus, ChunkInput, Conversation,
  KnowledgeDocument, KnowledgeJob, Membership, Message, Organization, OrganizationControls, PlanId, RetrievedChunk,
  Role, Subscription, SubscriptionStatus, TeamInvitation, UnansweredQuestion, UsageEvent, Website,
} from "@webassist/types";
import { ActiveKnowledgeJobError, PlanLimitError, type DataStore } from "./store";
import { seedMemoryStore } from "./seed";

interface StoredChunk extends ChunkInput {
  id: string; organizationId: string; websiteId: string; documentId: string; version: number; active: boolean; tokens: Set<string>;
}
interface StoredUsage extends UsageEvent { createdAt: string }
interface StoredUsageReservation { organizationId: string; websiteId: string; createdAt: string }

const now = () => new Date().toISOString();

/**
 * In-memory adapter for local development and tests. Same contract as PostgresStore, including tenant filters.
 * State lives on globalThis so it survives Next.js hot reloads; it is lost when the process restarts.
 */
export class MemoryStore implements DataStore {
  readonly kind = "memory" as const;
  orgs = new Map<string, Organization>();
  members: Membership[] = [];
  websites = new Map<string, Website>();
  documents = new Map<string, KnowledgeDocument>();
  knowledgeJobs = new Map<string, KnowledgeJob>();
  chunks: StoredChunk[] = [];
  conversations = new Map<string, Conversation>();
  messages = new Map<string, Message>();
  usage: StoredUsage[] = [];
  usageReservations = new Map<string, StoredUsageReservation>();
  subscriptions = new Map<string, Subscription>();
  billingTransactions = new Map<string, BillingTransaction>();
  teamInvitations = new Map<string, TeamInvitation>();
  apiKeys = new Map<string, ApiKeyRecord & { keyHash: string }>();
  controls = new Map<string, OrganizationControls>();
  unanswered: UnansweredQuestion[] = [];
  auditLog: { organizationId: string | null; actorId: string | null; action: string; resource?: string; createdAt: string }[] = [];

  async getOrganization(orgId: string) { return this.orgs.get(orgId) ?? null; }
  async updateOrganizationPlan(orgId: string, planId: PlanId) {
    const org = this.orgs.get(orgId);
    if (!org) return null;
    const updated = { ...org, planId };
    this.orgs.set(orgId, updated);
    return updated;
  }
  async getMembershipsForUser(userId: string) { return this.members.filter(m => m.userId === userId); }
  async listOrganizationMembers(orgId: string) {
    return this.members.filter(m => m.organizationId === orgId);
  }
  async countOrganizationMembers(orgId: string) {
    return this.members.filter(m => m.organizationId === orgId).length;
  }
  async updateOrganizationMemberRole(orgId: string, userId: string, role: Exclude<Role, "owner">) {
    const idx = this.members.findIndex(m => m.organizationId === orgId && m.userId === userId);
    if (idx === -1 || this.members[idx]!.role === "owner") return null;
    this.members[idx] = { ...this.members[idx]!, role };
    return this.members[idx]!;
  }
  async removeOrganizationMember(orgId: string, userId: string) {
    const idx = this.members.findIndex(m => m.organizationId === orgId && m.userId === userId);
    if (idx === -1 || this.members[idx]!.role === "owner") return false;
    this.members.splice(idx, 1);
    return true;
  }
  async listTeamInvitations(orgId: string) {
    this.teamInvitations ??= new Map();
    return [...this.teamInvitations.values()]
      .filter(inv => inv.organizationId === orgId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async createTeamInvitation(
    orgId: string,
    input: { email: string; role: Exclude<Role, "owner">; invitedBy: string },
    maxSeats: number,
  ): Promise<TeamInvitation> {
    this.teamInvitations ??= new Map();
    const memberCount = this.members.filter(m => m.organizationId === orgId).length;
    const pendingInvites = [...this.teamInvitations.values()].filter(
      inv => inv.organizationId === orgId && inv.status === "pending",
    );
    if (pendingInvites.some(inv => inv.email.toLowerCase() === input.email.toLowerCase())) {
      throw new Error("An invitation is already pending for this email address");
    }
    if (memberCount + pendingInvites.length >= maxSeats) {
      throw new PlanLimitError("team seats", maxSeats);
    }
    const createdAt = now();
    const inv: TeamInvitation = {
      id: randomUUID(),
      organizationId: orgId,
      email: input.email.toLowerCase(),
      role: input.role,
      status: "pending",
      invitedBy: input.invitedBy,
      createdAt,
      expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    };
    this.teamInvitations.set(inv.id, inv);
    return inv;
  }
  async revokeTeamInvitation(orgId: string, invitationId: string) {
    this.teamInvitations ??= new Map();
    const inv = this.teamInvitations.get(invitationId);
    if (!inv || inv.organizationId !== orgId || inv.status !== "pending") return false;
    this.teamInvitations.set(invitationId, { ...inv, status: "revoked" });
    return true;
  }
  async listApiKeys(orgId: string): Promise<ApiKeyRecord[]> {
    this.apiKeys ??= new Map();
    return [...this.apiKeys.values()]
      .filter(k => k.organizationId === orgId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ keyHash: _hash, ...pub }) => pub);
  }
  async createApiKey(
    orgId: string,
    input: { name: string; keyPrefix: string; keyHash: string; scopes: ApiKeyScope[] },
  ): Promise<ApiKeyRecord> {
    this.apiKeys ??= new Map();
    const rec: ApiKeyRecord & { keyHash: string } = {
      id: randomUUID(),
      organizationId: orgId,
      name: input.name,
      keyPrefix: input.keyPrefix,
      keyHash: input.keyHash,
      scopes: input.scopes,
      lastUsedAt: null,
      revokedAt: null,
      createdAt: now(),
    };
    this.apiKeys.set(rec.id, rec);
    const { keyHash: _hash, ...pub } = rec;
    return pub;
  }
  async revokeApiKey(orgId: string, keyId: string) {
    this.apiKeys ??= new Map();
    const rec = this.apiKeys.get(keyId);
    if (!rec || rec.organizationId !== orgId || rec.revokedAt) return false;
    this.apiKeys.set(keyId, { ...rec, revokedAt: now() });
    return true;
  }
  async authenticateApiKey(keyHash: string) {
    this.apiKeys ??= new Map();
    const rec = [...this.apiKeys.values()].find(k => k.keyHash === keyHash && !k.revokedAt);
    if (!rec) return null;
    this.apiKeys.set(rec.id, { ...rec, lastUsedAt: now() });
    return { keyId: rec.id, organizationId: rec.organizationId, scopes: rec.scopes };
  }
  async getOrganizationControls(orgId: string): Promise<OrganizationControls> {
    this.controls ??= new Map();
    return (
      this.controls.get(orgId) ?? {
        organizationId: orgId,
        dataRetentionDays: 90,
        strictOriginCheck: true,
        customRateLimitPerMin: 60,
        handoverWebhookUrl: null,
        updatedAt: now(),
      }
    );
  }
  async upsertOrganizationControls(
    orgId: string,
    input: { dataRetentionDays: number; strictOriginCheck: boolean; customRateLimitPerMin: number; handoverWebhookUrl: string | null },
  ): Promise<OrganizationControls> {
    this.controls ??= new Map();
    const next: OrganizationControls = {
      organizationId: orgId,
      ...input,
      updatedAt: now(),
    };
    this.controls.set(orgId, next);
    return next;
  }
  async createOrganizationWithOwner(input: { name: string; userId: string; planId?: PlanId }): Promise<Organization> {
    const org: Organization = {
      id: randomUUID(),
      name: input.name.trim() || "My workspace",
      planId: input.planId ?? "free",
      status: "active",
      createdAt: now(),
    };
    this.orgs.set(org.id, org);
    this.members.push({ organizationId: org.id, userId: input.userId, role: "owner" });
    return org;
  }

  async getSubscription(orgId: string) {
    this.subscriptions ??= new Map();
    return this.subscriptions.get(orgId) ?? null;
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
    this.subscriptions ??= new Map();
    const existing = this.subscriptions.get(orgId);
    const timestamp = now();
    const sub: Subscription = {
      id: existing?.id ?? randomUUID(),
      organizationId: orgId,
      planId: input.planId,
      billingCycle: input.billingCycle,
      status: input.status,
      providerId: input.providerId,
      providerCustomerId: input.providerCustomerId ?? existing?.providerCustomerId ?? null,
      providerSubscriptionId: input.providerSubscriptionId ?? existing?.providerSubscriptionId ?? null,
      currentPeriodStart: input.currentPeriodStart,
      currentPeriodEnd: input.currentPeriodEnd,
      cancelAtPeriodEnd: input.cancelAtPeriodEnd ?? false,
      createdAt: existing?.createdAt ?? timestamp,
      updatedAt: timestamp,
    };
    this.subscriptions.set(orgId, sub);
    return sub;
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
    this.billingTransactions ??= new Map();
    const tx: BillingTransaction = {
      id: randomUUID(),
      organizationId: orgId,
      planId: input.planId,
      billingCycle: input.billingCycle,
      amountBdt: input.amountBdt,
      currency: input.currency ?? "BDT",
      providerId: input.providerId,
      providerReference: input.providerReference ?? null,
      status: input.status,
      description: input.description,
      paidAt: input.paidAt ?? null,
      createdAt: now(),
    };
    this.billingTransactions.set(tx.id, tx);
    return tx;
  }
  async getBillingTransaction(orgId: string, transactionId: string) {
    this.billingTransactions ??= new Map();
    const tx = this.billingTransactions.get(transactionId);
    return tx && tx.organizationId === orgId ? tx : null;
  }
  async getBillingTransactionByReference(providerReference: string) {
    this.billingTransactions ??= new Map();
    return [...this.billingTransactions.values()].find(tx => tx.providerReference === providerReference) ?? null;
  }
  async updateBillingTransactionStatus(
    orgId: string,
    transactionId: string,
    status: BillingTransactionStatus,
    patch?: { paidAt?: string | null; providerReference?: string | null },
  ) {
    this.billingTransactions ??= new Map();
    const tx = await this.getBillingTransaction(orgId, transactionId);
    if (!tx) return null;
    const updated: BillingTransaction = {
      ...tx,
      status,
      ...(patch?.paidAt !== undefined ? { paidAt: patch.paidAt } : {}),
      ...(patch?.providerReference !== undefined ? { providerReference: patch.providerReference } : {}),
    };
    this.billingTransactions.set(transactionId, updated);
    return updated;
  }
  async listBillingTransactions(orgId: string, limit = 25) {
    this.billingTransactions ??= new Map();
    return [...this.billingTransactions.values()]
      .filter(tx => tx.organizationId === orgId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }

  async listWebsites(orgId: string) {
    return [...this.websites.values()].filter(w => w.organizationId === orgId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  async getWebsite(orgId: string, id: string) {
    const w = this.websites.get(id);
    return w && w.organizationId === orgId ? w : null;
  }
  async getWebsiteByPublicKey(publicKey: string) {
    return [...this.websites.values()].find(w => w.publicKey === publicKey) ?? null;
  }
  async createWebsite(orgId: string, input: { domain: string; allowedOrigins: string[]; settings: Website["settings"] }, maxWebsites: number) {
    if ([...this.websites.values()].filter(w => w.organizationId === orgId).length >= maxWebsites) {
      throw new PlanLimitError("websites", maxWebsites);
    }
    if ([...this.websites.values()].some(w => w.organizationId === orgId && w.domain === input.domain)) {
      throw new Error("A website with this domain already exists");
    }
    const w: Website = {
      id: randomUUID(), organizationId: orgId, domain: input.domain, allowedOrigins: input.allowedOrigins,
      publicKey: `wa_live_${randomBytes(16).toString("hex")}`, settings: input.settings, verifiedAt: null, createdAt: now(),
    };
    this.websites.set(w.id, w);
    return w;
  }
  async updateWebsite(orgId: string, id: string, patch: { allowedOrigins?: string[]; settings?: Website["settings"] }) {
    const w = await this.getWebsite(orgId, id);
    if (!w) return null;
    const next = { ...w, ...(patch.allowedOrigins ? { allowedOrigins: patch.allowedOrigins } : {}), ...(patch.settings ? { settings: patch.settings } : {}) };
    this.websites.set(id, next);
    return next;
  }
  async deleteWebsite(orgId: string, id: string) {
    if (!(await this.getWebsite(orgId, id))) return false;
    this.websites.delete(id);
    for (const d of [...this.documents.values()]) {
      if (d.websiteId !== id) continue;
      this.documents.delete(d.id);
      for (const [jobId, job] of this.knowledgeJobs) if (job.documentId === d.id) this.knowledgeJobs.delete(jobId);
    }
    this.chunks = this.chunks.filter(c => c.websiteId !== id);
    return true;
  }

  async listDocuments(orgId: string, websiteId?: string) {
    return [...this.documents.values()]
      .filter(d => d.organizationId === orgId && (!websiteId || d.websiteId === websiteId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async getDocument(orgId: string, id: string) {
    const d = this.documents.get(id);
    return d && d.organizationId === orgId ? d : null;
  }
  async createDocument(orgId: string, input: Parameters<DataStore["createDocument"]>[1], maxDocuments?: number) {
    if (!(await this.getWebsite(orgId, input.websiteId))) throw new Error("Website not found");
    if (maxDocuments !== undefined) {
      const currentCount = [...this.documents.values()].filter(d => d.organizationId === orgId).length;
      if (currentCount >= maxDocuments) throw new PlanLimitError("documents", maxDocuments);
    }
    if (input.sourceUri && [...this.documents.values()].some(d => d.websiteId === input.websiteId && d.sourceUri === input.sourceUri)) {
      throw new Error("This source has already been added");
    }
    const d: KnowledgeDocument = {
      id: randomUUID(), organizationId: orgId, websiteId: input.websiteId, title: input.title, sourceType: input.sourceType,
      sourceUri: input.sourceUri, rawText: input.rawText, contentHash: null, status: "queued", error: null, version: 0,
      chunkCount: 0, lastSyncedAt: null, createdAt: now(),
    };
    this.documents.set(d.id, d);
    return d;
  }
  async updateDocument(orgId: string, id: string, patch: Partial<KnowledgeDocument>) {
    const d = await this.getDocument(orgId, id);
    if (d) this.documents.set(id, { ...d, ...patch });
  }
  async setDocumentStatus(orgId: string, id: string, status: KnowledgeDocument["status"], error: string | null = null) {
    await this.updateDocument(orgId, id, { status, error });
  }
  async deleteDocument(orgId: string, id: string) {
    if (!(await this.getDocument(orgId, id))) return false;
    this.documents.delete(id);
    this.chunks = this.chunks.filter(c => c.documentId !== id);
    for (const [jobId, job] of this.knowledgeJobs) if (job.documentId === id) this.knowledgeJobs.delete(jobId);
    return true;
  }

  async createKnowledgeJob(orgId: string, websiteId: string, documentId: string) {
    const [website, document] = await Promise.all([
      this.getWebsite(orgId, websiteId),
      this.getDocument(orgId, documentId),
    ]);
    if (!website || !document || document.websiteId !== websiteId) throw new Error("Document not found");
    const active = [...this.knowledgeJobs.values()].find(
      (j) =>
        j.organizationId === orgId &&
        j.documentId === documentId &&
        (j.status === "queued" || j.status === "processing"),
    );
    if (active) throw new ActiveKnowledgeJobError(active.id);
    const job: KnowledgeJob = {
      id: randomUUID(),
      organizationId: orgId,
      websiteId,
      documentId,
      status: "queued",
      error: null,
      queuedAt: now(),
      startedAt: null,
      completedAt: null,
    };
    this.knowledgeJobs.set(job.id, job);
    return job;
  }

  async recoverStaleKnowledgeJobs(olderThanMinutes = 15): Promise<number> {
    const cutoff = Date.now() - olderThanMinutes * 60_000;
    const processingMsg = "Processing timed out after worker interruption. Ready to re-sync.";
    const queuedMsg = "Queued job expired before starting. Ready to re-sync.";
    let recovered = 0;
    for (const [id, job] of this.knowledgeJobs.entries()) {
      const isStaleProcessing =
        job.status === "processing" && job.startedAt && new Date(job.startedAt).getTime() < cutoff;
      const isStaleQueued =
        job.status === "queued" && new Date(job.queuedAt).getTime() < cutoff;
      if (!isStaleProcessing && !isStaleQueued) continue;
      const message = isStaleProcessing ? processingMsg : queuedMsg;
      this.knowledgeJobs.set(id, { ...job, status: "failed", error: message, completedAt: now() });
      const doc = this.documents.get(job.documentId);
      if (doc && doc.organizationId === job.organizationId && (doc.status === "processing" || doc.status === "queued")) {
        this.documents.set(doc.id, { ...doc, status: "failed", error: message });
      }
      recovered += 1;
    }
    return recovered;
  }

  async updateKnowledgeJobStatus(orgId: string, id: string, status: KnowledgeJob["status"], error: string | null = null) {
    const job = this.knowledgeJobs.get(id);
    if (!job || job.organizationId !== orgId) return;
    this.knowledgeJobs.set(id, {
      ...job,
      status,
      error,
      startedAt: status === "processing" ? job.startedAt ?? now() : job.startedAt,
      completedAt: status === "completed" || status === "failed" ? now() : null,
    });
  }

  async replaceChunks(orgId: string, websiteId: string, documentId: string, version: number, chunks: ChunkInput[]) {
    const fresh: StoredChunk[] = chunks.map(c => ({
      ...c, id: randomUUID(), organizationId: orgId, websiteId, documentId, version, active: false, tokens: new Set(tokenize(c.content)),
    }));
    // Swap in one synchronous step: readers never observe a half-indexed document.
    this.chunks = [...this.chunks.filter(c => c.documentId !== documentId), ...fresh.map(c => ({ ...c, active: true }))];
  }

  async matchChunks(orgId: string, websiteId: string, embedding: number[], query: string, limit = 8): Promise<RetrievedChunk[]> {
    const pool = this.chunks.filter(c => c.organizationId === orgId && c.websiteId === websiteId && c.active);
    const q = new Set(tokenize(query));
    const vec = pool.map(c => ({ c, sim: cosine(embedding, c.embedding) })).sort((a, b) => b.sim - a.sim).slice(0, 20);
    const kw = pool
      .map(c => ({ c, hits: [...q].filter(t => c.tokens.has(t)).length }))
      .filter(x => x.hits > 0)
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 20);
    const vRank = new Map(vec.map((x, i) => [x.c.id, i + 1]));
    const kRank = new Map(kw.map((x, i) => [x.c.id, i + 1]));
    const ids = new Set([...vRank.keys(), ...kRank.keys()]);
    return [...ids]
      .map(id => {
        const c = pool.find(p => p.id === id)!;
        const doc = this.documents.get(c.documentId);
        const v = vRank.get(id), k = kRank.get(id);
        return {
          id, documentId: c.documentId, content: c.content, headingPath: c.headingPath || null,
          source: doc?.sourceUri ?? doc?.title ?? "Knowledge base",
          similarity: Math.max(0, cosine(embedding, c.embedding)),
          keywordMatch: k !== undefined,
          score: (v ? 1 / (60 + v) : 0) + (k ? 1 / (60 + k) : 0),
        } satisfies RetrievedChunk;
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  async createConversation(orgId: string, websiteId: string, visitorId: string) {
    const c: Conversation = {
      id: randomUUID(), organizationId: orgId, websiteId, visitorId, status: "ai", language: null,
      handoverAt: null, createdAt: now(), lastMessageAt: now(), messageCount: 0, preview: "",
    };
    this.conversations.set(c.id, c);
    return c;
  }
  async getConversation(orgId: string, id: string) {
    const c = this.conversations.get(id);
    return c && c.organizationId === orgId ? c : null;
  }
  async listConversations(orgId: string, opts: { websiteId?: string; status?: Conversation["status"]; limit?: number } = {}) {
    return [...this.conversations.values()]
      .filter(c => c.organizationId === orgId && (!opts.websiteId || c.websiteId === opts.websiteId) && (!opts.status || c.status === opts.status))
      .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))
      .slice(0, opts.limit ?? 50);
  }
  async setConversationStatus(orgId: string, id: string, status: Conversation["status"]) {
    const c = await this.getConversation(orgId, id);
    if (c) this.conversations.set(id, {
      ...c,
      status,
      handoverAt: status === "waiting_human" || status === "human" ? c.handoverAt ?? now() : c.handoverAt,
    });
  }
  async dailyConversationCounts(orgId: string, days: number) {
    const out: { date: string; conversations: number; handovers: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
      const conversations = [...this.conversations.values()].filter(c => c.organizationId === orgId);
      out.push({
        date,
        conversations: conversations.filter(c => c.createdAt.startsWith(date)).length,
        handovers: conversations.filter(c =>
          c.createdAt.startsWith(date) && (Boolean(c.handoverAt) || c.status === "waiting_human" || c.status === "human"),
        ).length,
      });
    }
    return out;
  }
  async conversationMetrics(orgId: string, since: Date) {
    const sinceIso = since.toISOString();
    const conversations = [...this.conversations.values()].filter(c => c.organizationId === orgId);
    return {
      conversations: conversations.filter(c => c.createdAt >= sinceIso).length,
      handovers: conversations.filter(c =>
        c.createdAt >= sinceIso && (Boolean(c.handoverAt) || c.status === "waiting_human" || c.status === "human"),
      ).length,
      activeHandovers: conversations.filter(c =>
        c.status === "waiting_human" || c.status === "human",
      ).length,
    };
  }
  async listVisitorQuestions(orgId: string, since: Date, limit = 1000) {
    return [...this.messages.values()]
      .filter(m => m.organizationId === orgId && m.role === "visitor" && m.createdAt >= since.toISOString())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map(m => ({ id: m.id, question: m.content, createdAt: m.createdAt }));
  }
  async addMessage(orgId: string, input: Parameters<DataStore["addMessage"]>[1]) {
    const conv = await this.getConversation(orgId, input.conversationId);
    if (!conv) throw new Error("Conversation not found");
    const m: Message = {
      id: randomUUID(), organizationId: orgId, conversationId: input.conversationId, role: input.role, content: input.content,
      sources: input.sources ?? [], confidence: input.confidence ?? null, status: input.status ?? "complete",
      latencyMs: input.latencyMs ?? null, feedback: null, createdAt: now(),
    };
    this.messages.set(m.id, m);
    this.conversations.set(conv.id, {
      ...conv, lastMessageAt: m.createdAt, messageCount: conv.messageCount + 1,
      preview: input.role === "visitor" || !conv.preview ? input.content.slice(0, 140) : conv.preview,
    });
    return m;
  }
  async listMessages(orgId: string, conversationId: string, limit = 200) {
    return [...this.messages.values()]
      .filter(m => m.organizationId === orgId && m.conversationId === conversationId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(-limit);
  }
  async getMessage(orgId: string, id: string) {
    const m = this.messages.get(id);
    return m && m.organizationId === orgId ? m : null;
  }
  async setMessageFeedback(orgId: string, id: string, feedback: "up" | "down") {
    const m = await this.getMessage(orgId, id);
    if (m) this.messages.set(id, { ...m, feedback });
  }

  async recordUsage(e: UsageEvent) { this.usage.push({ ...e, createdAt: now() }); }
  async countBillableMessages(orgId: string, since: Date) {
    const s = since.toISOString();
    return this.usage.filter(u => u.organizationId === orgId && u.billable && u.createdAt >= s).length;
  }
  async reserveMonthlyUsage(orgId: string, websiteId: string, since: Date, limit: number) {
    this.usageReservations ??= new Map();
    const nowMs = Date.now();
    for (const [id, reservation] of this.usageReservations) {
      if (Date.parse(reservation.createdAt) < nowMs - 20 * 60_000) this.usageReservations.delete(id);
    }
    const sinceIso = since.toISOString();
    const used = this.usage.filter(event => event.organizationId === orgId && event.billable && event.createdAt >= sinceIso).length;
    const reserved = [...this.usageReservations.values()].filter(reservation =>
      reservation.organizationId === orgId && reservation.createdAt >= sinceIso,
    ).length;
    if (used + reserved >= limit) return null;
    const id = randomUUID();
    this.usageReservations.set(id, { organizationId: orgId, websiteId, createdAt: now() });
    return id;
  }
  async completeMonthlyUsage(reservationId: string, event: UsageEvent) {
    this.usageReservations ??= new Map();
    const reservation = this.usageReservations.get(reservationId);
    if (!reservation || reservation.organizationId !== event.organizationId || reservation.websiteId !== event.websiteId) {
      throw new Error("Monthly usage reservation not found");
    }
    this.usage.push({ ...event, createdAt: now() });
    this.usageReservations.delete(reservationId);
  }
  async releaseMonthlyUsage(reservationId: string) {
    this.usageReservations ??= new Map();
    this.usageReservations.delete(reservationId);
  }
  async dailyMessageCounts(orgId: string, days: number) {
    const out: { date: string; messages: number; fallbacks: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
      const day = this.usage.filter(u => u.organizationId === orgId && u.createdAt.startsWith(date));
      out.push({ date, messages: day.length, fallbacks: day.filter(u => u.status === "fallback").length });
    }
    return out;
  }
  async recordUnanswered(input: Parameters<DataStore["recordUnanswered"]>[0]) {
    this.unanswered.push({ ...input, id: randomUUID(), resolved: false, createdAt: now() });
  }
  async listUnanswered(orgId: string, opts: { websiteId?: string; limit?: number } = {}) {
    return this.unanswered
      .filter(u => u.organizationId === orgId && !u.resolved && (!opts.websiteId || u.websiteId === opts.websiteId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, opts.limit ?? 100);
  }
  async resolveUnanswered(orgId: string, id: string) {
    await this.resolveUnansweredMany(orgId, [id]);
  }
  async resolveUnansweredMany(orgId: string, ids: string[]) {
    const selected = new Set(ids);
    this.unanswered = this.unanswered.map(u =>
      selected.has(u.id) && u.organizationId === orgId ? { ...u, resolved: true } : u,
    );
  }
  async audit(input: Parameters<DataStore["audit"]>[0]) { this.auditLog.push({ ...input, createdAt: now() }); }
}

const g = globalThis as unknown as { __webassistMemoryStore?: MemoryStore };

/** Process-wide singleton, seeded with demo data on first use. */
export function getMemoryStore(): MemoryStore {
  if (!g.__webassistMemoryStore) {
    const store = new MemoryStore();
    seedMemoryStore(store);
    g.__webassistMemoryStore = store;
  } else if (Object.getPrototypeOf(g.__webassistMemoryStore) !== MemoryStore.prototype) {
    Object.setPrototypeOf(g.__webassistMemoryStore, MemoryStore.prototype);
  }
  return g.__webassistMemoryStore;
}
