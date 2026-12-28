"use server";

import { createStore } from "@webassist/database";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  authenticateLocalUser,
  getLocalDemoUser,
  LOCAL_SESSION_COOKIE,
  registerLocalUser,
  signInLocalGoogleAccount,
  signLocalSession,
  type LocalUser,
} from "../../lib/local-auth";
import { getSupabaseConfig } from "../../lib/supabase/config";
import { createSupabaseServerClient } from "../../lib/supabase/server";

const activeOrganizationCookie = "webassist-active-org";
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function setLocalSessionCookie(user: LocalUser) {
  const cookieStore = await cookies();
  const token = signLocalSession({
    uid: user.id,
    oid: user.organizationId,
    role: user.role,
    name: user.displayName,
    email: user.email,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 14,
  });
  cookieStore.set(LOCAL_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
}

async function resolveOrigin(): Promise<string> {
  const headerStore = await headers();
  const origin = headerStore.get("origin");
  if (origin) return origin.replace(/\/$/, "");
  const host = headerStore.get("x-forwarded-host") || headerStore.get("host");
  const proto = headerStore.get("x-forwarded-proto") || "http";
  if (host) return `${proto}://${host}`;
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (email.length > 254 || !emailRegex.test(email) || password.length < 1 || password.length > 1024) {
    redirect("/login?error=credentials");
  }

  // Local multi-tenant auth when Supabase is not configured in development
  if (process.env.NODE_ENV !== "production" && !getSupabaseConfig()) {
    const user = authenticateLocalUser(email, password);
    if (!user) redirect("/login?error=credentials");
    await setLocalSessionCookie(user);
    redirect("/dashboard");
  }

  if (!getSupabaseConfig()) redirect("/login?error=configuration");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) redirect("/login?error=credentials");

  const store = createStore();
  let memberships = await store.getMembershipsForUser(data.user.id);
  if (!memberships.length) {
    await store.createOrganizationWithOwner({
      name: `${data.user.email?.split("@")[0] ?? "My"} workspace`,
      userId: data.user.id,
      planId: "free",
    });
    memberships = await store.getMembershipsForUser(data.user.id);
  }
  if (!memberships.length) {
    const signOutResult = await supabase.auth.signOut();
    if (signOutResult.error) {
      throw new Error("Could not end the unassigned Supabase session", { cause: signOutResult.error });
    }
    redirect("/login?error=membership");
  }

  const cookieStore = await cookies();
  const requestedOrganizationId = cookieStore.get(activeOrganizationCookie)?.value;
  const membership = memberships.find((item) => item.organizationId === requestedOrganizationId) ?? memberships[0]!;
  cookieStore.set(activeOrganizationCookie, membership.organizationId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect("/dashboard");
}

export async function signUp(formData: FormData) {
  const fullName = String(formData.get("fullName") ?? "").trim();
  const organizationName = String(formData.get("organizationName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (
    fullName.length < 1 ||
    fullName.length > 80 ||
    organizationName.length < 1 ||
    organizationName.length > 80 ||
    email.length > 254 ||
    !emailRegex.test(email) ||
    password.length < 8 ||
    password.length > 1024
  ) {
    redirect("/login?mode=signup&error=invalid_signup");
  }

  if (process.env.NODE_ENV !== "production" && !getSupabaseConfig()) {
    const result = await registerLocalUser({ email, password, fullName, organizationName });
    if ("error" in result) redirect("/login?mode=signup&error=exists");
    await setLocalSessionCookie(result.user);
    redirect("/dashboard");
  }

  if (!getSupabaseConfig()) redirect("/login?mode=signup&error=configuration");

  const supabase = await createSupabaseServerClient();
  const origin = await resolveOrigin();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback`,
      data: { full_name: fullName, organization_name: organizationName },
    },
  });
  if (error || !data.user) {
    redirect("/login?mode=signup&error=signup_failed");
  }

  const store = createStore();
  const existing = await store.getMembershipsForUser(data.user.id);
  const org = existing.length
    ? await store.getOrganization(existing[0]!.organizationId)
    : await store.createOrganizationWithOwner({
        name: organizationName,
        userId: data.user.id,
        planId: "free",
      });

  if (data.session && org) {
    const cookieStore = await cookies();
    cookieStore.set(activeOrganizationCookie, org.id, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    redirect("/dashboard");
  }

  redirect("/login?notice=check_email");
}

export async function signInWithGoogle(formData: FormData) {
  // Real Google OAuth via Supabase whenever Supabase is configured
  if (getSupabaseConfig()) {
    const supabase = await createSupabaseServerClient();
    const origin = await resolveOrigin();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${origin}/auth/callback`,
        queryParams: { access_type: "offline", prompt: "select_account" },
      },
    });
    if (error || !data.url) redirect("/login?error=oauth_failed");
    redirect(data.url);
  }

  if (process.env.NODE_ENV === "production") {
    redirect("/login?error=configuration");
  }

  // Local dev multi-account Google simulation
  const email = String(formData.get("email") ?? "").trim();
  const fullName = String(formData.get("fullName") ?? "").trim();
  const organizationName = String(formData.get("organizationName") ?? "").trim();
  if (!emailRegex.test(email)) redirect("/login?error=invalid_google");

  const user = await signInLocalGoogleAccount({
    email,
    fullName: fullName || email.split("@")[0] || "Owner",
    organizationName: organizationName || undefined,
  });
  await setLocalSessionCookie(user);
  redirect("/dashboard");
}

export async function signInDemo() {
  if (process.env.NODE_ENV === "production") redirect("/login");
  const demoUser = getLocalDemoUser();
  const store = createStore();
  let organizationId = demoUser.organizationId;
  const existingOrg = await store.getOrganization(organizationId);
  if (!existingOrg) {
    const memberships = await store.getMembershipsForUser(demoUser.id);
    if (memberships[0]) {
      organizationId = memberships[0].organizationId;
    } else {
      const created = await store.createOrganizationWithOwner({
        name: "Dhaka Threads (Demo)",
        userId: demoUser.id,
        planId: "starter",
      });
      organizationId = created.id;
    }
  }
  await setLocalSessionCookie({ ...demoUser, organizationId });
  redirect("/dashboard");
}

export async function signOut() {
  if (getSupabaseConfig()) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error("Could not sign out", { cause: error });
  }

  const cookieStore = await cookies();
  cookieStore.delete(activeOrganizationCookie);
  cookieStore.delete(LOCAL_SESSION_COOKIE);
  redirect("/login");
}
