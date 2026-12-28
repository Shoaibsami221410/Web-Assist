import type {
  ChunkInput, Conversation, ConversationStatus, DocumentStatus, KnowledgeDocument, KnowledgeJob, KnowledgeJobStatus, Membership, Message, MessageRole,
  MessageSource, Organization, PlanId, RetrievedChunk, SourceType, UnansweredQuestion, UnansweredReason, UsageEvent, Website,
  WidgetSettings,
} from "@webassist/types";

/**
 * Persistence port. Every tenant-owned read/write takes `orgId` explicitly so tenant scoping is enforced at the
 * repository boundary (and again by Postgres RLS for any direct client access). The ONLY un-scoped lookup is
 * `getWebsiteByPublicKey`, used by the public widget API to resolve the tenant from a public identifier.
 */
export interface DataStore {
  readonly kind: "memory" | "postgres";

  // Tenancy
  getOrganization(orgId: string): Promise<Organization | null>;
  getMembershipsForUser(userId: string): Promise<Membership[]>;
  createOrganizationWithOwner(input: { name: string; userId: string; planId?: PlanId }): Promise<Organization>;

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
  }): Promise<KnowledgeDocument>;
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
