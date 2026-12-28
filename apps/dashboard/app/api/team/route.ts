import { NextRequest, NextResponse } from "next/server";
import { createStore, PlanLimitError } from "@webassist/database";
import { getPlan } from "@webassist/core";
import { teamInviteSchema, updateMemberRoleSchema } from "@webassist/validation";
import { getDashboardSession } from "../../../lib/session";
import { takeRateLimit } from "../../../lib/rate-limit";
import { parseJsonBody } from "../../../lib/http";

export async function GET() {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const store = createStore();
  const [organization, members, invitations] = await Promise.all([
    store.getOrganization(session.organizationId),
    store.listOrganizationMembers(session.organizationId),
    store.listTeamInvitations(session.organizationId),
  ]);
  const plan = getPlan(organization?.planId);
  const pendingInvitations = invitations.filter((inv) => inv.status === "pending");

  return NextResponse.json(
    {
      members,
      invitations,
      seatLimit: plan.teamMembers,
      seatsUsed: members.length + pendingInvitations.length,
      planId: plan.id,
      planName: plan.name,
    },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (session.role !== "owner" && session.role !== "admin") {
    return NextResponse.json({ error: "Only owners or admins can invite team members." }, { status: 403 });
  }
  if (!(await takeRateLimit(`team:invite:${session.userId}`, 15))) {
    return NextResponse.json({ error: "Too many invitation requests. Try again shortly." }, { status: 429 });
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  const parsed = teamInviteSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Enter a valid email address and role." },
      { status: 400 },
    );
  }

  const store = createStore();
  const organization = await store.getOrganization(session.organizationId);
  const plan = getPlan(organization?.planId);

  try {
    const invitation = await store.createTeamInvitation(
      session.organizationId,
      {
        email: parsed.data.email,
        role: parsed.data.role,
        invitedBy: session.email ?? session.userId,
      },
      plan.teamMembers,
    );

    await store.audit({
      organizationId: session.organizationId,
      actorId: session.userId,
      action: "team.invitation_created",
      resource: invitation.id,
      metadata: { email: invitation.email, role: invitation.role },
    });

    return NextResponse.json({ invitation }, { status: 201 });
  } catch (error) {
    if (error instanceof PlanLimitError) {
      return NextResponse.json(
        {
          error: `Your ${plan.name} plan includes ${plan.teamMembers} team seat${plan.teamMembers === 1 ? "" : "s"}. Upgrade your plan to invite more teammates.`,
          code: "PLAN_LIMIT_EXCEEDED",
          limit: plan.teamMembers,
        },
        { status: 403 },
      );
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not send team invitation." },
      { status: 409 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (session.role !== "owner" && session.role !== "admin") {
    return NextResponse.json({ error: "Only owners or admins can change member roles." }, { status: 403 });
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  const parsed = updateMemberRoleSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid member role update." }, { status: 400 });
  }

  const store = createStore();
  const updated = await store.updateOrganizationMemberRole(
    session.organizationId,
    parsed.data.userId,
    parsed.data.role,
  );
  if (!updated) {
    return NextResponse.json({ error: "Member not found or cannot modify workspace owner." }, { status: 404 });
  }

  await store.audit({
    organizationId: session.organizationId,
    actorId: session.userId,
    action: "team.member_role_updated",
    resource: parsed.data.userId,
    metadata: { role: parsed.data.role },
  });

  return NextResponse.json({ member: updated });
}

export async function DELETE(request: NextRequest) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (session.role !== "owner" && session.role !== "admin") {
    return NextResponse.json({ error: "Only owners or admins can remove team members or invites." }, { status: 403 });
  }

  const invitationId = request.nextUrl.searchParams.get("invitationId");
  const userId = request.nextUrl.searchParams.get("userId");
  const store = createStore();

  if (invitationId) {
    const revoked = await store.revokeTeamInvitation(session.organizationId, invitationId);
    if (!revoked) return NextResponse.json({ error: "Invitation not found" }, { status: 404 });
    await store.audit({
      organizationId: session.organizationId,
      actorId: session.userId,
      action: "team.invitation_revoked",
      resource: invitationId,
    });
    return NextResponse.json({ ok: true });
  }

  if (userId) {
    if (userId === session.userId) {
      return NextResponse.json({ error: "You cannot remove yourself from the workspace." }, { status: 400 });
    }
    const removed = await store.removeOrganizationMember(session.organizationId, userId);
    if (!removed) return NextResponse.json({ error: "Member not found or cannot remove owner." }, { status: 404 });
    await store.audit({
      organizationId: session.organizationId,
      actorId: session.userId,
      action: "team.member_removed",
      resource: userId,
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Provide invitationId or userId to remove." }, { status: 400 });
}
