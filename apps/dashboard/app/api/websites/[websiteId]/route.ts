import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { updateWebsiteSchema } from "@webassist/validation";
import { getDashboardSession } from "../../../../lib/session";
import { takeRateLimit } from "../../../../lib/rate-limit";
import { isUuid, parseJsonBody } from "../../../../lib/http";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ websiteId: string }> },
) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (session.role !== "owner" && session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!(await takeRateLimit(`websites:patch:${session.userId}`, 30))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const { websiteId } = await context.params;
  if (!isUuid(websiteId)) {
    return NextResponse.json({ error: "Invalid website id" }, { status: 400 });
  }
  const body = await parseJsonBody(request);
  if (!body.ok) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = updateWebsiteSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check your customization fields and try again.", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const store = createStore();
  const existing = await store.getWebsite(session.organizationId, websiteId);
  if (!existing) {
    return NextResponse.json({ error: "Website not found" }, { status: 404 });
  }

  const mergedSettings = parsed.data.settings
    ? { ...existing.settings, ...parsed.data.settings }
    : existing.settings;

  const updated = await store.updateWebsite(session.organizationId, websiteId, {
    ...(parsed.data.allowedOrigins ? { allowedOrigins: parsed.data.allowedOrigins } : {}),
    settings: mergedSettings,
  });

  if (!updated) {
    return NextResponse.json({ error: "Website could not be updated" }, { status: 404 });
  }

  await store.audit({
    organizationId: session.organizationId,
    actorId: session.userId,
    action: "website.updated",
    resource: websiteId,
    metadata: {
      assistantName: updated.settings.assistantName,
      widgetTheme: updated.settings.widgetTheme,
      launcherIcon: updated.settings.launcherIcon,
    },
  });

  return NextResponse.json({ website: updated });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ websiteId: string }> },
) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (session.role !== "owner" && session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!(await takeRateLimit(`websites:delete:${session.userId}`, 20))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const { websiteId } = await context.params;
  if (!isUuid(websiteId)) {
    return NextResponse.json({ error: "Invalid website id" }, { status: 400 });
  }
  const store = createStore();
  const deleted = await store.deleteWebsite(session.organizationId, websiteId);
  if (!deleted) {
    return NextResponse.json({ error: "Website not found" }, { status: 404 });
  }

  await store.audit({
    organizationId: session.organizationId,
    actorId: session.userId,
    action: "website.deleted",
    resource: websiteId,
  });

  return NextResponse.json({ deleted: true });
}
