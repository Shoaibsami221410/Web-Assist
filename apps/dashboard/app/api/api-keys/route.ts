import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { hasPlanFeature } from "@webassist/core";
import { createApiKeySchema } from "@webassist/validation";
import { getDashboardSession } from "../../../lib/session";
import { takeRateLimit } from "../../../lib/rate-limit";
import { parseJsonBody } from "../../../lib/http";

export async function GET() {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const store = createStore();
  const [organization, keys] = await Promise.all([
    store.getOrganization(session.organizationId),
    store.listApiKeys(session.organizationId),
  ]);

  return NextResponse.json(
    {
      enabled: hasPlanFeature(organization?.planId, "apiAccess"),
      requiredPlan: "business",
      keys,
    },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (session.role !== "owner" && session.role !== "admin") {
    return NextResponse.json({ error: "Only owners or admins can create API keys." }, { status: 403 });
  }
  if (!(await takeRateLimit(`apikeys:create:${session.userId}`, 10))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const store = createStore();
  const organization = await store.getOrganization(session.organizationId);
  if (!hasPlanFeature(organization?.planId, "apiAccess")) {
    return NextResponse.json(
      {
        error: "API access and scoped keys are available on the Business plan.",
        code: "PLAN_UPGRADE_REQUIRED",
        requiredPlan: "business",
      },
      { status: 403 },
    );
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  const parsed = createApiKeySchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Provide a valid key name and scopes." },
      { status: 400 },
    );
  }

  const rawKey = `wa_sk_${randomBytes(24).toString("hex")}`;
  const keyPrefix = `${rawKey.slice(0, 14)}...`;
  const keyHash = createHash("sha256").update(rawKey).digest("hex");

  const record = await store.createApiKey(session.organizationId, {
    name: parsed.data.name,
    keyPrefix,
    keyHash,
    scopes: parsed.data.scopes,
  });

  await store.audit({
    organizationId: session.organizationId,
    actorId: session.userId,
    action: "api_key.created",
    resource: record.id,
    metadata: { name: record.name, scopes: record.scopes },
  });

  // Return rawKey once at creation time; it is never stored in plain text.
  return NextResponse.json({ key: record, secret: rawKey }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (session.role !== "owner" && session.role !== "admin") {
    return NextResponse.json({ error: "Only owners or admins can revoke API keys." }, { status: 403 });
  }

  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Provide an API key id to revoke." }, { status: 400 });

  const store = createStore();
  const revoked = await store.revokeApiKey(session.organizationId, id);
  if (!revoked) return NextResponse.json({ error: "API key not found or already revoked." }, { status: 404 });

  await store.audit({
    organizationId: session.organizationId,
    actorId: session.userId,
    action: "api_key.revoked",
    resource: id,
  });

  return NextResponse.json({ ok: true });
}
