import type {
  ApiKeyRecord, ApiKeyScope, BillingCycle, BillingTransaction, BillingTransactionStatus, ChunkInput, Conversation,
  ConversationStatus, DocumentStatus, KnowledgeDocument, KnowledgeJob, KnowledgeJobStatus, Membership, Message,
  MessageRole, MessageSource, Organization, OrganizationControls, PlanId, RetrievedChunk, Role, SourceType,
  Subscription, SubscriptionStatus, TeamInvitation, UnansweredQuestion, UnansweredReason, UsageEvent, Website,
  WidgetSettings,
} from "@webassist/types";

/**
 * Persistence port. Every tenant-owned read/write takes `orgId` explicitly so tenant scoping is enforced at the
 * repository boundary (and again by Postgres RLS for any direct client access). The ONLY un-scoped lookup is
 * `getWebsiteByPublicKey`, used by the public widget API to resolve the tenant from a public identifier.
 */
export interface DataStore {
  readonly kind: "memory" | "postgres";

  // Tenancy & Team
  getOrganization(orgId: string): Promise<Organization | null>;
  updateOrganizationPlan(orgId: string, planId: PlanId): Promise<Organization | null>;
  getMembershipsForUser(userId: string): Promise<Membership[]>;
  listOrganizationMembers(orgId: string): Promise<Membership[]>;
  countOrganizationMembers(orgId: string): Promise<number>;
  updateOrganizationMemberRole(orgId: string, userId: string, role: Exclude<Role, "owner">): Promise<Membership | null>;
  removeOrganizationMember(orgId: string, userId: string): Promise<boolean>;
  listTeamInvitations(orgId: string): Promise<TeamInvitation[]>;
  createTeamInvitation(orgId: string, input: {
    email: string;
    role: Exclude<Role, "owner">;
    invitedBy: string;
  }, maxSeats: number): Promise<TeamInvitation>;
  revokeTeamInvitation(orgId: string, invitationId: string): Promise<boolean>;
  createOrganizationWithOwner(input: { name: string; userId: string; planId?: PlanId }): Promise<Organization>;

  // API Access & Advanced Controls
  listApiKeys(orgId: string): Promise<ApiKeyRecord[]>;
  createApiKey(orgId: string, input: {
    name: string;
    keyPrefix: string;
    keyHash: string;
    scopes: ApiKeyScope[];
  }): Promise<ApiKeyRecord>;
  revokeApiKey(orgId: string, keyId: string): Promise<boolean>;
  authenticateApiKey(keyHash: string): Promise<{ keyId: string; organizationId: string; scopes: ApiKeyScope[] } | null>;
  getOrganizationControls(orgId: string): Promise<OrganizationControls>;
  upsertOrganizationControls(orgId: string, input: {
    dataRetentionDays: number;
    strictOriginCheck: boolean;
    customRateLimitPerMin: number;
    handoverWebhookUrl: string | null;
  }): Promise<OrganizationControls>;

  // Billing
  getSubscription(orgId: string): Promise<Subscription | null>;
  upsertSubscription(orgId: string, input: {
    planId: PlanId;
    billingCycle: BillingCycle;
    status: SubscriptionStatus;
    providerId: string | null;
    providerCustomerId?: string | null;
    providerSubscriptionId?: string | null;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    cancelAtPeriodEnd?: boolean;
  }): Promise<Subscription>;
  createBillingTransaction(orgId: string, input: {
    planId: PlanId;
    billingCycle: BillingCycle;
    amountBdt: number;
    currency?: string;
    providerId: string;
    providerReference?: string | null;
    status: BillingTransactionStatus;
    description: string;
    paidAt?: string | null;
  }): Promise<BillingTransaction>;
  getBillingTransaction(orgId: string, transactionId: string): Promise<BillingTransaction | null>;
  getBillingTransactionByReference(providerReference: string): Promise<BillingTransaction | null>;
  updateBillingTransactionStatus(
    orgId: string,
    transactionId: string,
    status: BillingTransactionStatus,
    patch?: { paidAt?: string | null; providerReference?: string | null },
  ): Promise<BillingTransaction | null>;
  listBillingTransactions(orgId: string, limit?: number): Promise<BillingTransaction[]>;

  // Websites
  listWebsites(orgId: string): Promise<Website[]>;
  getWebsite(orgId: string, websiteId: string): Promise<Website | null>;
  getWebsiteByPublicKey(publicKey: string): Promise<Website | null>;
  createWebsite(orgId: string, input: { domain: string; allowedOrigins: string[]; settings: WidgetSettings }, maxWebsites: number): Promise<Website>;
  updateWebsite(orgId: string, websiteId: string, patch: { allowedOrigins?: string[]; settings?: WidgetSettings }): Promise<Website | null>;
  deleteWebsite(orgId: string, websiteId: string): Promise<boolean>;

  // Knowledge
  listDocuments(orgId: string, websiteId?: string): Promise<KnowledgeDocument[]>;
  getDocument(orgId: string, documentId: string): Promise<KnowledgeDocument | null>;
  createDocument(orgId: string, input: {
    websiteId: string; title: string | null; sourceType: SourceType; sourceUri: string | null; rawText: string | null;
  }, maxDocuments?: number): Promise<KnowledgeDocument>;
  updateDocument(orgId: string, documentId: string, patch: Partial<Pick<KnowledgeDocument,
    "status" | "error" | "title" | "contentHash" | "version" | "chunkCount" | "lastSyncedAt">>): Promise<void>;
  deleteDocument(orgId: string, documentId: string): Promise<boolean>;
  setDocumentStatus(orgId: string, documentId: string, status: DocumentStatus, error?: string | null): Promise<void>;
  createKnowledgeJob(orgId: string, websiteId: string, documentId: string): Promise<KnowledgeJob>;
  updateKnowledgeJobStatus(orgId: string, jobId: string, status: KnowledgeJobStatus, error?: string | null): Promise<void>;
  /** Marks stuck processing jobs older than `olderThanMinutes` as failed so documents can be re-synced. */
  recoverStaleKnowledgeJobs(olderThanMinutes?: number): Promise<number>;

  /** Writes chunks for a new document version, then atomically activates them and retires older versions. */
  replaceChunks(orgId: string, websiteId: string, documentId: string, version: number, chunks: ChunkInput[]): Promise<void>;
  /** Hybrid (vector + keyword) retrieval with tenant filters applied inside the query. */
  matchChunks(orgId: string, websiteId: string, embedding: number[], query: string, limit?: number): Promise<RetrievedChunk[]>;

  // Conversations
  createConversation(orgId: string, websiteId: string, visitorId: string): Promise<Conversation>;
  getConversation(orgId: string, conversationId: string): Promise<Conversation | null>;
  listConversations(orgId: string, opts?: { websiteId?: string; status?: ConversationStatus; limit?: number }): Promise<Conversation[]>;
  setConversationStatus(orgId: string, conversationId: string, status: ConversationStatus): Promise<void>;
  dailyConversationCounts(orgId: string, days: number): Promise<{ date: string; conversations: number; handovers: number }[]>;
  conversationMetrics(orgId: string, since: Date): Promise<{ conversations: number; handovers: number; activeHandovers: number }>;
  listVisitorQuestions(orgId: string, since: Date, limit?: number): Promise<{ id: string; question: string; createdAt: string }[]>;
  addMessage(orgId: string, input: {
    conversationId: string; role: MessageRole; content: string; sources?: MessageSource[];
    confidence?: number | null; status?: Message["status"]; latencyMs?: number | null;
  }): Promise<Message>;
  listMessages(orgId: string, conversationId: string, limit?: number): Promise<Message[]>;
  getMessage(orgId: string, messageId: string): Promise<Message | null>;
  setMessageFeedback(orgId: string, messageId: string, feedback: "up" | "down"): Promise<void>;

  // Usage & intelligence
  recordUsage(e: UsageEvent): Promise<void>;
  countBillableMessages(orgId: string, since: Date): Promise<number>;
  reserveMonthlyUsage(orgId: string, websiteId: string, since: Date, limit: number): Promise<string | null>;
  completeMonthlyUsage(reservationId: string, event: UsageEvent): Promise<void>;
  releaseMonthlyUsage(reservationId: string): Promise<void>;
  dailyMessageCounts(orgId: string, days: number): Promise<{ date: string; messages: number; fallbacks: number }[]>;
  recordUnanswered(input: { organizationId: string; websiteId: string; conversationId: string | null; question: string; reason: UnansweredReason }): Promise<void>;
  listUnanswered(orgId: string, opts?: { websiteId?: string; limit?: number }): Promise<UnansweredQuestion[]>;
  resolveUnanswered(orgId: string, id: string): Promise<void>;
  resolveUnansweredMany(orgId: string, ids: string[]): Promise<void>;

  audit(input: { organizationId: string | null; actorId: string | null; action: string; resource?: string; metadata?: Record<string, unknown> }): Promise<void>;
}

export class PlanLimitError extends Error {
  readonly code = "PLAN_LIMIT_EXCEEDED";

  constructor(readonly resource: string, readonly limit: number) {
    super(`The plan limit for ${resource} (${limit}) has been reached`);
    this.name = "PlanLimitError";
  }
}

export class ActiveKnowledgeJobError extends Error {
  readonly code = "ACTIVE_JOB_EXISTS";

  constructor(readonly existingJobId: string) {
    super("An indexing job is already active for this document");
    this.name = "ActiveKnowledgeJobError";
  }
}
