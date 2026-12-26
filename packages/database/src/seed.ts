import { randomUUID } from "node:crypto";
import type { Conversation, KnowledgeDocument, Message, Website, WidgetSettings } from "@webassist/types";
import type { MemoryStore } from "./memory";

export const DEMO = {
  orgId: "00000000-0000-4000-8000-0000000000a1",
  userId: "00000000-0000-4000-8000-00000000000a",
  websiteId: "00000000-0000-4000-8000-0000000000a2",
  publicKey: "wa_demo_dhakathreads",
  otherOrgId: "00000000-0000-4000-8000-0000000000b1",
  otherWebsiteId: "00000000-0000-4000-8000-0000000000b2",
  otherPublicKey: "wa_demo_acmetutors",
} as const;

export const DEMO_SETTINGS: WidgetSettings = {
  assistantName: "Support Desk",
  businessName: "Dhaka Threads",
  welcomeMessage: "Hi. Ask us about delivery charges, payment options, sizes, or returns.",
  brandColor: "#E8C547",
  position: "bottom-right",
  launcherLabel: "Ask Dhaka Threads",
  launcherSubtext: "Replies in seconds",
  launcherIcon: "chat",
  widgetTheme: "auto",
  suggestedQuestions: ["How much is delivery outside Dhaka?", "What is your return policy?", "Do you accept bKash?"],
  language: "auto",
  tone: "friendly",
  length: "balanced",
  fallbackMessage: "I don't have that information yet. Would you like to contact our team?",
  handoverEnabled: true,
  handoverContact: "WhatsApp +880 1700-000000 (10am–8pm)",
};

const DELIVERY_POLICY = `# Delivery and Payment

## Delivery inside Dhaka
Delivery inside Dhaka city costs 60 taka and usually arrives within 1-2 working days.

## Delivery outside Dhaka
Delivery outside Dhaka costs 120 taka and usually arrives within 3-5 working days through our courier partner.

## Payment methods
We accept cash on delivery, bKash, Nagad and Visa/Mastercard cards. For bKash, send money to our merchant number shown at checkout.

## Order tracking
After your order ships you receive an SMS with a courier tracking link.`;

const RETURNS_POLICY = `# Returns and Exchanges

## Return window
You can return or exchange unused items with tags within 7 days of delivery.

## How to return
Contact our support team with your order number. A courier will collect the item. Refunds go back to the original payment method within 5-7 working days.

## Non-returnable items
Innerwear, discounted clearance items and custom-tailored orders cannot be returned.`;

const SIZE_GUIDE = `# Size guide

## Panjabi sizes
Our panjabis come in S (chest 38"), M (chest 40"), L (chest 42") and XL (chest 44"). If you are between sizes, choose the larger size.`;

const ACME_DOC = `# Acme Tutors fees
SECRET: Admission fee for Acme Tutors is 5000 taka. This content belongs to another tenant.`;

const iso = (msAgo: number) => new Date(Date.now() - msAgo).toISOString();
const HOUR = 3_600_000, DAY = 24 * HOUR;

/** Synchronous demo seed. Documents are inserted as "queued"; the app bootstrap runs them through ingestion. */
export function seedMemoryStore(s: MemoryStore): void {
  s.orgs.set(DEMO.orgId, { id: DEMO.orgId, name: "Dhaka Threads", planId: "starter", status: "active", createdAt: iso(30 * DAY) });
  s.orgs.set(DEMO.otherOrgId, { id: DEMO.otherOrgId, name: "Acme Tutors", planId: "free", status: "active", createdAt: iso(20 * DAY) });
  s.members.push({ organizationId: DEMO.orgId, userId: DEMO.userId, role: "owner" });

  const site: Website = {
    id: DEMO.websiteId, organizationId: DEMO.orgId, domain: "dhakathreads.example",
    allowedOrigins: ["https://dhakathreads.example"], publicKey: DEMO.publicKey, settings: DEMO_SETTINGS,
    verifiedAt: iso(20 * DAY), createdAt: iso(29 * DAY),
  };
  const other: Website = {
    id: DEMO.otherWebsiteId, organizationId: DEMO.otherOrgId, domain: "acmetutors.example", allowedOrigins: [],
    publicKey: DEMO.otherPublicKey, settings: { ...DEMO_SETTINGS, assistantName: "Tutor Bot", businessName: "Acme Tutors" },
    verifiedAt: null, createdAt: iso(19 * DAY),
  };
  s.websites.set(site.id, site);
  s.websites.set(other.id, other);

  const doc = (orgId: string, websiteId: string, title: string, sourceType: KnowledgeDocument["sourceType"], text: string, uri: string | null): KnowledgeDocument => ({
    id: randomUUID(), organizationId: orgId, websiteId, title, sourceType, sourceUri: uri, rawText: text, contentHash: null,
    status: "queued", error: null, version: 0, chunkCount: 0, lastSyncedAt: null, createdAt: iso(10 * DAY),
  });
  for (const d of [
    doc(DEMO.orgId, DEMO.websiteId, "Delivery and Payment", "txt", DELIVERY_POLICY, "https://dhakathreads.example/delivery"),
    doc(DEMO.orgId, DEMO.websiteId, "Returns and Exchanges", "txt", RETURNS_POLICY, "https://dhakathreads.example/returns"),
    doc(DEMO.orgId, DEMO.websiteId, "Size guide", "faq", SIZE_GUIDE, null),
    doc(DEMO.otherOrgId, DEMO.otherWebsiteId, "Acme fees", "txt", ACME_DOC, null),
  ]) s.documents.set(d.id, d);

  // ---- Demo conversations (clearly synthetic) ----
  const conv = (visitor: string, agoMs: number, status: Conversation["status"], turns: [Message["role"], string][]) => {
    const c: Conversation = {
      id: randomUUID(), organizationId: DEMO.orgId, websiteId: DEMO.websiteId, visitorId: visitor, status,
      handoverAt: status === "waiting_human" ? iso(agoMs) : null,
      language: null, createdAt: iso(agoMs), lastMessageAt: iso(agoMs - turns.length * 60_000), messageCount: turns.length,
      preview: turns[0]?.[1] ?? "",
    };
    s.conversations.set(c.id, c);
    turns.forEach(([role, content], i) => {
      const m: Message = {
        id: randomUUID(), organizationId: DEMO.orgId, conversationId: c.id, role, content, sources: [], confidence: null,
        status: "complete", latencyMs: role === "assistant" ? 900 + i * 40 : null, feedback: null, createdAt: iso(agoMs - i * 60_000),
      };
      s.messages.set(m.id, m);
    });
  };
  conv("v_demo_rahim", 2 * HOUR, "ai", [
    ["visitor", "Delivery charge outside Dhaka koto?"],
    ["assistant", "Delivery outside Dhaka costs 120 taka and usually arrives within 3-5 working days."],
  ]);
  conv("v_demo_nusrat", 5 * HOUR, "waiting_human", [
    ["visitor", "Is the blue panjabi available in XL?"],
    ["assistant", "I can't check live stock. Would you like to contact our team?"],
    ["visitor", "Yes please"],
  ]);
  conv("v_demo_tanvir", 1 * DAY, "closed", [
    ["visitor", "Can I return a discounted item?"],
    ["assistant", "Discounted clearance items cannot be returned."],
  ]);

  // ---- Usage history for analytics charts ----
  for (let d = 13; d >= 0; d--) {
    const n = 6 + ((d * 7) % 11) + (13 - d);
    for (let i = 0; i < n; i++) {
      s.usage.push({
        organizationId: DEMO.orgId, websiteId: DEMO.websiteId, messageId: null, model: "mock-extractive-v1",
        inputTokens: 900, outputTokens: 120, costMicros: 0, billable: i % 6 !== 0,
        status: i % 6 === 0 ? "fallback" : "ok", createdAt: iso(d * DAY + i * 10 * 60_000),
      });
    }
  }
  for (const [q, ago] of [["Do you ship to India?", 3 * HOUR], ["Is the blue panjabi available in XL?", 5 * HOUR], ["Do you have a physical shop in Chittagong?", 2 * DAY], ["Do you ship to India?", 3 * DAY]] as const) {
    s.unanswered.push({
      id: randomUUID(), organizationId: DEMO.orgId, websiteId: DEMO.websiteId, conversationId: null, question: q,
      reason: "no_evidence", resolved: false, createdAt: iso(ago),
    });
  }
}
