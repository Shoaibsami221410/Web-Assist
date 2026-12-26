import { NextRequest, NextResponse } from "next/server";
import { createStore, PlanLimitError } from "@webassist/database";
import type { Website } from "@webassist/types";
import { createWebsiteSchema } from "@webassist/validation";
import { PLANS } from "@webassist/core";
import { getDashboardSession } from "../../../lib/session";
import { takeRateLimit } from "../../../lib/rate-limit";

export async function GET() {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const store = createStore();
  if (!(await takeRateLimit(`websites:get:${session.userId}`, 30))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }
  const websites = await store.listWebsites(session.organizationId);
  return NextResponse.json({ websites });
}

export async function POST(request: NextRequest) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (session.role !== "owner" && session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!(await takeRateLimit(`websites:post:${session.userId}`, 30))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const parsed = createWebsiteSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", issues: parsed.error.flatten() }, { status: 400 });
  }

  const store = createStore();
  const organization = await store.getOrganization(session.organizationId);
  if (!organization || organization.status !== "active") {
    return NextResponse.json({ error: "Organization is not active" }, { status: 403 });
  }

  const businessName = parsed.data.businessName?.trim() || organization.name;

  try {
    const website: Website = await store.createWebsite(
      session.organizationId,
      {
        domain: parsed.data.domain,
        allowedOrigins: [`https://${parsed.data.domain}`],
        settings: {
          assistantName: `${businessName} Support`,
          businessName,
          welcomeMessage: `Hi. Ask us anything about ${businessName}.`,
          brandColor: "#E8C547",
          position: "bottom-right",
          launcherLabel: `Ask ${businessName}`,
          launcherSubtext: "Replies in seconds",
          launcherIcon: "chat",
          widgetTheme: "auto",
          suggestedQuestions: [],
          language: "auto",
          tone: "friendly",
          length: "balanced",
          fallbackMessage: "I don't have that information yet. Would you like to contact our team?",
          handoverEnabled: true,
          handoverContact: "",
        },
      },
      PLANS[organization.planId].websites,
    );
    await store.audit({
      organizationId: session.organizationId,
      actorId: session.userId,
      action: "website.created",
      resource: website.id,
      metadata: { domain: website.domain },
    });
    return NextResponse.json({ website }, { status: 201 });
  } catch (error) {
    if (error instanceof PlanLimitError) {
      return NextResponse.json(
        { error: "Your plan's website limit has been reached", code: error.code, limit: error.limit },
        { status: 402 },
      );
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not create website" },
      { status: 409 },
    );
  }
}
