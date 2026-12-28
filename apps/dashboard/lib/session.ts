import { createStore, DEMO } from "@webassist/database";
import type { Role } from "@webassist/types";
import { cookies } from "next/headers";
import { LOCAL_SESSION_COOKIE, verifyLocalSession } from "./local-auth";
import { getSupabaseConfig } from "./supabase/config";
import { createSupabaseServerClient } from "./supabase/server";

export interface DemoSession {
  userId: string;
  organizationId: string;
  role: Role;
  displayName?: string;
  email?: string;
}

export function getDemoSession(): DemoSession {
  if (process.env.NODE_ENV === "production") {
    throw new Error("The demo session is disabled in production. Configure authenticated dashboard sessions before launch.");
  }
  return {
    userId: DEMO.userId,
    organizationId: DEMO.orgId,
    role: "owner",
    displayName: "Rahim",
    email: "demo@dhakathreads.example",
  };
}

export async function getDashboardSession(): Promise<DemoSession | null> {
  // Unit/route tests call handlers outside a Next.js request context; preserve demo session in test mode.
  if (process.env.NODE_ENV === "test") return getDemoSession();

  // Prefer a valid signed local session in development (e.g. Demo Store),
  // and fall through to Supabase auth when no local cookie is present.
  if (process.env.NODE_ENV !== "production") {
    try {
      const cookieStore = await cookies();
      const token = cookieStore.get(LOCAL_SESSION_COOKIE)?.value;
      const verified = verifyLocalSession(token);
      if (verified) {
        const store = createStore();
        const org = await store.getOrganization(verified.oid);
        if (org && org.status === "active") {
          return {
            userId: verified.uid,
            organizationId: verified.oid,
            role: verified.role,
            displayName: verified.name,
            email: verified.email,
          };
        }
      }
    } catch {
      // Ignore local cookie read errors and fall through to Supabase auth if configured.
    }
    if (!getSupabaseConfig()) return null;
  }

  if (!getSupabaseConfig()) return null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error && error.name !== "AuthSessionMissingError") {
    throw new Error("Could not validate the dashboard session", { cause: error });
  }
  if (!data.user) return null;

  const store = createStore();
  let memberships = await store.getMembershipsForUser(data.user.id);
  if (!memberships.length) {
    // Auto-provision an isolated workspace on first sign in (e.g. Google OAuth or newly confirmed email account)
    const fallbackName =
      typeof data.user.user_metadata?.organization_name === "string" &&
      data.user.user_metadata.organization_name.trim()
        ? data.user.user_metadata.organization_name.trim()
        : typeof data.user.user_metadata?.full_name === "string" && data.user.user_metadata.full_name.trim()
          ? `${data.user.user_metadata.full_name.trim()}'s workspace`
          : `${data.user.email?.split("@")[0] ?? "My"} workspace`;
    await store.createOrganizationWithOwner({
      name: fallbackName,
      userId: data.user.id,
      planId: "free",
    });
    memberships = await store.getMembershipsForUser(data.user.id);
  }
  if (!memberships.length) return null;

  const cookieStore = await cookies();
  const activeOrganizationId = cookieStore.get("webassist-active-org")?.value;
  const membership = memberships.find((item) => item.organizationId === activeOrganizationId) ?? memberships[0]!;
  const organization = await store.getOrganization(membership.organizationId);
  if (!organization || organization.status !== "active") return null;

  const rawName =
    typeof data.user.user_metadata?.full_name === "string"
      ? data.user.user_metadata.full_name.trim()
      : data.user.email?.split("@")[0];

  return {
    userId: data.user.id,
    organizationId: membership.organizationId,
    role: membership.role,
    displayName: rawName || undefined,
    email: data.user.email ?? undefined,
  };
}
