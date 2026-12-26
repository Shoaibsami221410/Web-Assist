import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { getSupabaseConfig } from "../../../lib/supabase/config";
import { createSupabaseServerClient } from "../../../lib/supabase/server";

const activeOrganizationCookie = "webassist-active-org";

/** Completes Supabase Google OAuth / email verification PKCE callback and provisions an isolated organization on first login. */
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  if (!getSupabaseConfig()) {
    return NextResponse.redirect(`${origin}/login?error=configuration`);
  }

  const code = request.nextUrl.searchParams.get("code");
  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=oauth_failed`);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    return NextResponse.redirect(`${origin}/login?error=oauth_failed`);
  }

  const store = createStore();
  let memberships = await store.getMembershipsForUser(data.user.id);
  if (!memberships.length) {
    const orgName =
      typeof data.user.user_metadata?.organization_name === "string" &&
      data.user.user_metadata.organization_name.trim()
        ? data.user.user_metadata.organization_name.trim()
        : typeof data.user.user_metadata?.full_name === "string" && data.user.user_metadata.full_name.trim()
          ? `${data.user.user_metadata.full_name.trim()}'s workspace`
          : `${data.user.email?.split("@")[0] ?? "My"} workspace`;
    await store.createOrganizationWithOwner({
      name: orgName,
      userId: data.user.id,
      planId: "free",
    });
    memberships = await store.getMembershipsForUser(data.user.id);
  }

  const response = NextResponse.redirect(`${origin}/dashboard`);
  if (memberships[0]) {
    response.cookies.set(activeOrganizationCookie, memberships[0].organizationId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  return response;
}
