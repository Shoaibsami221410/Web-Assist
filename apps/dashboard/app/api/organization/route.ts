import { NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { getDashboardSession } from "../../../lib/session";
import { takeRateLimit } from "../../../lib/rate-limit";

export async function GET() {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (!(await takeRateLimit(`organization:get:${session.userId}`, 60))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }
  const organization = await createStore().getOrganization(session.organizationId);
  if (!organization) return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  return NextResponse.json({ organization }, { headers: { "cache-control": "no-store" } });
}
