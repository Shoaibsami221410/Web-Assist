import { NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { getDashboardSession } from "../../../lib/session";

export async function GET() {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const organization = await createStore().getOrganization(session.organizationId);
  if (!organization) return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  return NextResponse.json({ organization });
}
