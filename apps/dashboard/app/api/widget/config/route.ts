import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { configFromEnv, hasPlanFeature, signSession } from "@webassist/core";
import { widgetConfigQuerySchema } from "@webassist/validation";
import { getWidgetOriginAccess, isWidgetOriginAllowed, widgetCorsHeaders } from "../../../../lib/widget-cors";
import { takeRateLimit } from "../../../../lib/rate-limit";

export async function GET(request: NextRequest) {
  const parsed = widgetConfigQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", issues: parsed.error.flatten() }, { status: 400 });
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!await takeRateLimit(`widget:${ip}:${parsed.data.key}`, 60)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const store = createStore();
  const website = await store.getWebsiteByPublicKey(parsed.data.key);
  if (!website) return NextResponse.json({ error: "Unknown website" }, { status: 404 });
  const organization = await store.getOrganization(website.organizationId);

  const origin = request.headers.get("origin")
    ?? (process.env.NODE_ENV !== "production" ? request.nextUrl.origin : null);
  if (!isWidgetOriginAllowed(website, origin)) {
    return NextResponse.json({ error: "Origin is not allowed" }, { status: 403 });
  }

  const config = configFromEnv();
  const visitorId = parsed.data.visitorId ?? crypto.randomUUID();
  const expiresAt = Math.floor(Date.now() / 1000) + config.sessionTtlSeconds;
  const sessionToken = signSession(
    { wid: website.id, oid: website.organizationId, vid: visitorId, exp: expiresAt },
    config.sessionSecret,
  );

  return NextResponse.json({
    websiteKey: website.publicKey,
    assistantName: website.settings.assistantName,
    welcomeMessage: website.settings.welcomeMessage,
    brandColor: website.settings.brandColor,
    position: website.settings.position,
    launcherLabel: website.settings.launcherLabel ?? "",
    launcherSubtext: website.settings.launcherSubtext ?? "Replies in seconds",
    launcherIcon: website.settings.launcherIcon ?? "chat",
    widgetTheme: website.settings.widgetTheme ?? "auto",
    suggestedQuestions: website.settings.suggestedQuestions,
    handoverEnabled: website.settings.handoverEnabled && hasPlanFeature(organization?.planId, "humanHandover"),
    showBranding: !hasPlanFeature(organization?.planId, "removeBranding"),
    sessionToken,
    sessionExpiresAt: expiresAt * 1000,
  }, { headers: widgetCorsHeaders(origin) });
}

export async function OPTIONS(request: NextRequest) {
  const access = await getWidgetOriginAccess(
    request.nextUrl.searchParams.get("key"),
    request.headers.get("origin"),
  );
  if (!access) return NextResponse.json({ error: "Origin is not allowed" }, { status: 403 });
  return new NextResponse(null, { status: 204, headers: access.headers });
}
