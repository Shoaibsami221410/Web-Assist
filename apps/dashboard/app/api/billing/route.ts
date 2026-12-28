import { NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { getDashboardSession } from "../../../lib/session";
import { takeRateLimit } from "../../../lib/rate-limit";
import { getBillingSnapshot } from "../../../lib/billing";

export async function GET() {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (!(await takeRateLimit(`billing:get:${session.userId}`, 30))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const snapshot = await getBillingSnapshot(createStore(), session.organizationId);
  if (!snapshot) return NextResponse.json({ error: "Organization not found" }, { status: 404 });

  return NextResponse.json(snapshot, { headers: { "cache-control": "no-store" } });
}
