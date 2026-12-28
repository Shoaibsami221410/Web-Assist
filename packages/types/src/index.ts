/**
 * Domain entities shared by every app (dashboard, API, worker, widget).
 * Mirrors supabase/migrations. Field names are camelCase; the Postgres adapter maps snake_case.
 */

export type Role = "owner" | "admin" | "agent" | "viewer";
export type PlanId = "free" | "starter" | "growth" | "business";
export type BillingCycle = "monthly" | "annual";
export type SubscriptionStatus = "active" | "pending" | "past_due" | "canceled";
export type BillingTransactionStatus = "pending" | "paid" | "failed" | "refunded" | "canceled";
export type PlanFeatureKey =
  | "websiteCrawling"
  | "fileUpload"
  | "humanHandover"
  | "advancedAnalytics"
  | "removeBranding"
  | "apiAccess"
  | "advancedControls";
export type ApiKeyScope = "conversations:read" | "knowledge:read" | "usage:read";
export type TeamInvitationStatus = "pending" | "accepted" | "revoked";

export interface Organization {
  id: string;
  name: string;
  planId: PlanId;
  status: "active" | "suspended";
  createdAt: string;
}

export interface Subscription {
  id: string;
  organizationId: string;
  planId: PlanId;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  providerId: string | null;
  providerCustomerId: string | null;
  providerSubscriptionId: string | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BillingTransaction {
  id: string;
  organizationId: string;
  planId: PlanId;
  billingCycle: BillingCycle;
  amountBdt: number;
  currency: string;
  providerId: string;
  providerReference: string | null;
  status: BillingTransactionStatus;
  description: string;
  paidAt: string | null;
  createdAt: string;
}

export interface Membership {
  organizationId: string;
  userId: string;
  role: Role;
  createdAt?: string;
}

export interface TeamInvitation {
  id: string;
  organizationId: string;
  email: string;
  role: Exclude<Role, "owner">;
  status: TeamInvitationStatus;
  invitedBy: string;
  createdAt: string;
  expiresAt: string;
}

export interface ApiKeyRecord {
  id: string;
  organizationId: string;
  name: string;
  keyPrefix: string;
  scopes: ApiKeyScope[];
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface OrganizationControls {
  organizationId: string;
  dataRetentionDays: number;
  strictOriginCheck: boolean;
  customRateLimitPerMin: number;
  handoverWebhookUrl: string | null;
  updatedAt: string;
}

export type LauncherIcon = "chat" | "sparkle" | "headset" | "robot" | "store";
export type WidgetTheme = "auto" | "light" | "dark";

export interface WidgetSettings {
  assistantName: string;
  businessName: string;
  welcomeMessage: string;
  brandColor: string;
  position: "bottom-right" | "bottom-left";
  launcherLabel?: string;
  launcherSubtext?: string;
  launcherIcon?: LauncherIcon;
  widgetTheme?: WidgetTheme;
  suggestedQuestions: string[];
  language: "auto" | "bn" | "en";
  tone: "friendly" | "professional" | "formal";
  length: "short" | "balanced" | "detailed";
  fallbackMessage: string;
  handoverEnabled: boolean;
  handoverContact: string;
}

export interface Website {
  id: string;
  organizationId: string;
  domain: string;
  allowedOrigins: string[];
  /** Public identifier embedded in the snippet. NOT a secret. */
  publicKey: string;
  settings: WidgetSettings;
  verifiedAt: string | null;
  createdAt: string;
}

export type SourceType = "url" | "pdf" | "docx" | "txt" | "faq";
export type DocumentStatus = "queued" | "processing" | "indexed" | "failed" | "stale";
export type KnowledgeJobStatus = "queued" | "processing" | "completed" | "failed";

export interface KnowledgeJob {
  id: string;
  organizationId: string;
  websiteId: string;
  documentId: string;
  status: KnowledgeJobStatus;
  error: string | null;
  queuedAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

export interface KnowledgeDocument {
  id: string;
  organizationId: string;
  websiteId: string;
  title: string | null;
  sourceType: SourceType;
  sourceUri: string | null;
  /** Raw text for FAQ / TXT sources (files live in object storage in production). */
  rawText: string | null;
  contentHash: string | null;
  status: DocumentStatus;
  error: string | null;
  version: number;
  chunkCount: number;
  lastSyncedAt: string | null;
  createdAt: string;
}

export interface ChunkInput {
  content: string;
  headingPath: string;
  tokenCount: number;
  embedding: number[];
  embeddingModel: string;
  pageNumber?: number | null;
}

export interface RetrievedChunk {
  id: string;
  documentId: string;
  content: string;
  headingPath: string | null;
  source: string;
  /** Cosine similarity in [0,1] (1 = identical). */
  similarity: number;
  /** True when the chunk also matched the keyword (full-text) leg of hybrid search. */
  keywordMatch: boolean;
  score: number;
}

export type ConversationStatus = "ai" | "waiting_human" | "human" | "closed";

export interface Conversation {
  id: string;
  organizationId: string;
  websiteId: string;
  visitorId: string;
  status: ConversationStatus;
  handoverAt: string | null;
  language: string | null;
  createdAt: string;
  lastMessageAt: string;
  messageCount: number;
  preview: string;
}

export type MessageRole = "visitor" | "assistant" | "agent" | "system";

export interface MessageSource { id: string; title: string; url: string | null }

export interface Message {
  id: string;
  organizationId: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  sources: MessageSource[];
  confidence: number | null;
  status: "complete" | "partial" | "failed";
  latencyMs: number | null;
  feedback: "up" | "down" | null;
  createdAt: string;
}

export interface UsageEvent {
  organizationId: string;
  websiteId: string | null;
  messageId: string | null;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
  billable: boolean;
  status: "ok" | "fallback" | "error";
}

export type UnansweredReason = "no_evidence" | "low_score" | "user_dislike";

export interface UnansweredQuestion {
  id: string;
  organizationId: string;
  websiteId: string;
  conversationId: string | null;
  question: string;
  reason: UnansweredReason;
  resolved: boolean;
  createdAt: string;
}

/** Server-Sent Event payloads streamed from POST /api/chat. */
export type ChatEvent =
  | { type: "start"; conversationId: string; messageId: string }
  | { type: "sources"; sources: MessageSource[] }
  | { type: "delta"; text: string }
  | { type: "done"; messageId: string; fallback: boolean; handover: boolean }
  | { type: "error"; code: ChatErrorCode; message: string };

export type ChatErrorCode =
  | "invalid_request"
  | "unknown_website"
  | "origin_not_allowed"
  | "invalid_session"
  | "rate_limited"
  | "quota_exceeded"
  | "provider_error";

/** Safe, public subset of settings returned to the widget. */
export interface PublicWidgetConfig {
  websiteKey: string;
  assistantName: string;
  welcomeMessage: string;
  brandColor: string;
  position: WidgetSettings["position"];
  launcherLabel: string;
  launcherSubtext: string;
  launcherIcon: LauncherIcon;
  widgetTheme: WidgetTheme;
  suggestedQuestions: string[];
  handoverEnabled: boolean;
  showBranding: boolean;
  sessionToken: string;
  sessionExpiresAt: number;
}
