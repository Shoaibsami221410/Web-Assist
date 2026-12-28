import { z } from "zod";

// ---------------- Public (widget) API ----------------

export const chatRequestSchema = z.object({
  websiteKey: z.string().trim().min(8).max(80),
  sessionToken: z.string().min(10).max(2000),
  conversationId: z.string().uuid().optional(),
  message: z.string().trim().min(1).max(2000),
});
export type ChatRequest = z.infer<typeof chatRequestSchema>;

export const widgetConfigQuerySchema = z.object({
  key: z.string().trim().min(8).max(80),
  visitorId: z.string().trim().min(8).max(64).regex(/^[a-zA-Z0-9_-]+$/).optional(),
});

export const feedbackSchema = z.object({
  websiteKey: z.string().trim().min(8).max(80),
  sessionToken: z.string().min(10).max(2000),
  messageId: z.string().uuid(),
  rating: z.enum(["up", "down"]),
});

// ---------------- Private (dashboard) API ----------------

export const createWebsiteSchema = z.object({
  domain: z
    .string()
    .trim()
    .toLowerCase()
    .transform(d => d.replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
    .pipe(z.string().regex(/^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/, "Enter a domain like shop.example.com")),
  businessName: z.string().trim().min(1).max(80).optional(),
});

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex color like #E8C547");

export const widgetSettingsSchema = z.object({
  assistantName: z.string().trim().min(1).max(40).default("Support Assistant"),
  businessName: z.string().trim().min(1).max(80).default("Our business"),
  welcomeMessage: z.string().trim().max(300).default("Hi. Ask me about our services, pricing, or policies."),
  brandColor: hexColor.default("#E8C547"),
  position: z.enum(["bottom-right", "bottom-left"]).default("bottom-right"),
  launcherLabel: z.string().trim().max(36).default(""),
  launcherSubtext: z.string().trim().max(48).default("Replies in seconds"),
  launcherIcon: z.enum(["chat", "sparkle", "headset", "robot", "store"]).default("chat"),
  widgetTheme: z.enum(["auto", "light", "dark"]).default("auto"),
  suggestedQuestions: z.array(z.string().trim().min(1).max(80)).max(4).default([]),
  language: z.enum(["auto", "bn", "en"]).default("auto"),
  tone: z.enum(["friendly", "professional", "formal"]).default("friendly"),
  length: z.enum(["short", "balanced", "detailed"]).default("balanced"),
  fallbackMessage: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .default("I don't have that information yet. Would you like to contact our team?"),
  handoverEnabled: z.boolean().default(true),
  handoverContact: z.string().trim().max(200).default(""),
});
export type WidgetSettingsInput = z.input<typeof widgetSettingsSchema>;

export const updateWebsiteSchema = z.object({
  allowedOrigins: z.array(z.string().url().max(200)).max(20).optional(),
  settings: widgetSettingsSchema.partial().optional(),
});

export const addKnowledgeSchema = z.discriminatedUnion("sourceType", [
  z.object({
    sourceType: z.literal("url"),
    websiteId: z.string().uuid(),
    url: z.string().trim().url().max(2000),
  }),
  z.object({
    sourceType: z.literal("faq"),
    websiteId: z.string().uuid(),
    question: z.string().trim().min(3).max(300),
    answer: z.string().trim().min(1).max(5000),
  }),
  z.object({
    sourceType: z.literal("txt"),
    websiteId: z.string().uuid(),
    title: z.string().trim().min(1).max(200),
    text: z.string().trim().min(1).max(200_000),
  }),
]);
export type AddKnowledgeInput = z.infer<typeof addKnowledgeSchema>;

export const pdfUploadMetadataSchema = z.object({
  websiteId: z.string().uuid(),
  title: z.string().trim().min(1).max(200).optional(),
});
export type PdfUploadMetadataInput = z.infer<typeof pdfUploadMetadataSchema>;

export const agentReplySchema = z.object({
  content: z.string().trim().min(1).max(4000),
});

export const conversationStatusSchema = z.object({
  status: z.enum(["ai", "waiting_human", "human", "closed"]),
});

export const handoverSchema = z.object({
  websiteKey: z.string().trim().min(8).max(80),
  sessionToken: z.string().min(10).max(2000),
  conversationId: z.string().uuid(),
  contact: z.string().trim().max(200).optional(),
});

export const resumeConversationSchema = z.object({
  websiteKey: z.string().trim().min(8).max(80),
  sessionToken: z.string().min(10).max(2000),
  conversationId: z.string().uuid(),
});

export const teachAnswerSchema = z.object({
  unansweredId: z.string().uuid().optional(),
  unansweredIds: z.array(z.string().uuid()).min(1).max(1000).optional(),
  websiteId: z.string().uuid(),
  answer: z.string().trim().min(1).max(5000),
}).refine(
  data => Boolean(data.unansweredIds?.length || data.unansweredId),
  { message: "At least one unanswered question is required", path: ["unansweredIds"] },
).refine(
  data => !data.unansweredIds || new Set(data.unansweredIds).size === data.unansweredIds.length,
  { message: "Unanswered question IDs must be unique", path: ["unansweredIds"] },
);

export const knowledgeJobPayloadSchema = z.object({
  organizationId: z.string().uuid(),
  documentId: z.string().uuid(),
  knowledgeJobId: z.string().uuid(),
});

// ---------------- Billing API ----------------

export const billingCheckoutSchema = z.object({
  planId: z.enum(["free", "starter", "growth", "business"]),
  billingCycle: z.enum(["monthly", "annual"]).default("monthly"),
});
export type BillingCheckoutInput = z.infer<typeof billingCheckoutSchema>;

export const billingSandboxConfirmSchema = z.object({
  transactionId: z.string().uuid(),
  outcome: z.enum(["paid", "canceled", "failed"]).default("paid"),
});
export type BillingSandboxConfirmInput = z.infer<typeof billingSandboxConfirmSchema>;

export const billingCancelSchema = z.object({
  cancelAtPeriodEnd: z.boolean(),
});
export type BillingCancelInput = z.infer<typeof billingCancelSchema>;

// ---------------- Team, API Keys & Advanced Controls ----------------

export const teamInviteSchema = z.object({
  email: z.string().trim().email("Enter a valid team member email").max(200).transform((v) => v.toLowerCase()),
  role: z.enum(["admin", "agent", "viewer"]).default("agent"),
});
export type TeamInviteInput = z.infer<typeof teamInviteSchema>;

export const updateMemberRoleSchema = z.object({
  userId: z.string().trim().min(1).max(120),
  role: z.enum(["admin", "agent", "viewer"]),
});
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;

export const createApiKeySchema = z.object({
  name: z.string().trim().min(2, "Enter a descriptive key name").max(80),
  scopes: z
    .array(z.enum(["conversations:read", "knowledge:read", "usage:read"]))
    .min(1, "Select at least one permission scope")
    .default(["usage:read", "conversations:read"]),
});
export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;

export const organizationControlsSchema = z.object({
  dataRetentionDays: z.number().int().min(7).max(365),
  strictOriginCheck: z.boolean(),
  customRateLimitPerMin: z.number().int().min(10).max(600),
  handoverWebhookUrl: z
    .union([
      z.literal(""),
      z.null(),
      z.string().trim().url("Enter a valid HTTPS webhook URL").refine((u) => u.startsWith("https://"), {
        message: "Webhook URL must start with https://",
      }),
    ])
    .optional()
    .transform((v) => (v ? v : null)),
});
export type OrganizationControlsInput = z.infer<typeof organizationControlsSchema>;

/** Formats a ZodError into a flat { field: message } map for forms. */
export function fieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

export * from "./upload";
