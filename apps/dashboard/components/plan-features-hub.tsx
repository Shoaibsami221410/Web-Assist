"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  Key,
  LockSimple,
  Plus,
  SlidersHorizontal,
  Trash,
  Users,
} from "@phosphor-icons/react";
import type {
  ApiKeyRecord,
  ApiKeyScope,
  Membership,
  OrganizationControls,
  PlanId,
  Role,
  TeamInvitation,
} from "@webassist/types";
import type { Plan } from "@webassist/core";

type FeatureTab = "team" | "api" | "controls";

const ALL_SCOPES: { id: ApiKeyScope; label: string; description: string }[] = [
  { id: "usage:read", label: "usage:read", description: "Monthly AI message and website usage stats" },
  { id: "conversations:read", label: "conversations:read", description: "Read recent visitor conversations" },
  { id: "knowledge:read", label: "knowledge:read", description: "List indexed knowledge sources" },
];

interface Props {
  plan: Plan;
  userRole: Role;
  onUpgradePlan: (planId: PlanId) => void;
  onSeatsChanged?: () => void;
}

export function PlanFeaturesHub({ plan, userRole, onUpgradePlan, onSeatsChanged }: Props) {
  const [tab, setTab] = useState<FeatureTab>("team");
  const canManage = userRole === "owner" || userRole === "admin";

  // Team state
  const [members, setMembers] = useState<Membership[]>([]);
  const [invitations, setInvitations] = useState<TeamInvitation[]>([]);
  const [seatsUsed, setSeatsUsed] = useState(1);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"admin" | "agent" | "viewer">("agent");
  const [teamBusy, setTeamBusy] = useState(false);
  const [teamMsg, setTeamMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  // API keys state
  const [apiKeys, setApiKeys] = useState<ApiKeyRecord[]>([]);
  const [keyName, setKeyName] = useState("");
  const [keyScopes, setKeyScopes] = useState<ApiKeyScope[]>(["usage:read", "conversations:read"]);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [apiBusy, setApiBusy] = useState(false);
  const [apiMsg, setApiMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  // Advanced controls state
  const [controls, setControls] = useState<OrganizationControls | null>(null);
  const [retentionDays, setRetentionDays] = useState(90);
  const [strictOrigin, setStrictOrigin] = useState(true);
  const [rateLimitPerMin, setRateLimitPerMin] = useState(60);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [controlsBusy, setControlsBusy] = useState(false);
  const [controlsMsg, setControlsMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const loadTeam = useCallback(async () => {
    const res = await fetch("/api/team", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setMembers(data.members ?? []);
    setInvitations(data.invitations ?? []);
    setSeatsUsed(data.seatsUsed ?? 1);
  }, []);

  const loadApiKeys = useCallback(async () => {
    const res = await fetch("/api/api-keys", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setApiKeys(data.keys ?? []);
  }, []);

  const loadControls = useCallback(async () => {
    const res = await fetch("/api/organization/controls", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    if (data.controls) {
      setControls(data.controls);
      setRetentionDays(data.controls.dataRetentionDays);
      setStrictOrigin(data.controls.strictOriginCheck);
      setRateLimitPerMin(data.controls.customRateLimitPerMin);
      setWebhookUrl(data.controls.handoverWebhookUrl ?? "");
    }
  }, []);

  useEffect(() => {
    void loadTeam();
    void loadApiKeys();
    void loadControls();
  }, [plan.id, loadTeam, loadApiKeys, loadControls]);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    setTeamBusy(true);
    setTeamMsg(null);
    try {
      const res = await fetch("/api/team", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTeamMsg({ tone: "err", text: data.error ?? "Could not send invitation." });
        return;
      }
      setInviteEmail("");
      setTeamMsg({ tone: "ok", text: `Invitation created for ${data.invitation.email} (${data.invitation.role}).` });
      await loadTeam();
      onSeatsChanged?.();
    } finally {
      setTeamBusy(false);
    }
  }

  async function handleRevokeInvite(invitationId: string) {
    setTeamBusy(true);
    setTeamMsg(null);
    try {
      const res = await fetch(`/api/team?invitationId=${encodeURIComponent(invitationId)}`, { method: "DELETE" });
      if (res.ok) {
        setTeamMsg({ tone: "ok", text: "Invitation revoked." });
        await loadTeam();
        onSeatsChanged?.();
      }
    } finally {
      setTeamBusy(false);
    }
  }

  async function handleCreateKey(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    setApiBusy(true);
    setApiMsg(null);
    setCreatedSecret(null);
    try {
      const res = await fetch("/api/api-keys", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: keyName, scopes: keyScopes }),
      });
      const data = await res.json();
      if (!res.ok) {
        setApiMsg({ tone: "err", text: data.error ?? "Could not create API key." });
        return;
      }
      setKeyName("");
      setCreatedSecret(data.secret);
      setApiMsg({ tone: "ok", text: "API key generated. Copy it now—it will not be shown again." });
      await loadApiKeys();
    } finally {
      setApiBusy(false);
    }
  }

  async function handleRevokeKey(id: string) {
    setApiBusy(true);
    setApiMsg(null);
    try {
      const res = await fetch(`/api/api-keys?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (res.ok) {
        setApiMsg({ tone: "ok", text: "API key revoked." });
        await loadApiKeys();
      }
    } finally {
      setApiBusy(false);
    }
  }

  async function handleSaveControls(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    setControlsBusy(true);
    setControlsMsg(null);
    try {
      const res = await fetch("/api/organization/controls", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          dataRetentionDays: Number(retentionDays),
          strictOriginCheck: strictOrigin,
          customRateLimitPerMin: Number(rateLimitPerMin),
          handoverWebhookUrl: webhookUrl.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setControlsMsg({ tone: "err", text: data.error ?? "Could not save controls." });
        return;
      }
      setControls(data.controls);
      setControlsMsg({ tone: "ok", text: "Advanced workspace controls saved." });
    } finally {
      setControlsBusy(false);
    }
  }

  const pendingInvites = invitations.filter((i) => i.status === "pending");
  const seatLimitReached = seatsUsed >= plan.teamMembers;

  return (
    <section
      id="plan-features"
      aria-labelledby="plan-features-heading"
      className="rounded-3xl border border-[#313131] bg-[#181818] p-6 grid gap-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Plan Capabilities</p>
          <h2 id="plan-features-heading" className="heading-5 mt-1 text-[#FFFFFF]">
            Team, API access &amp; workspace controls
          </h2>
          <p className="caption-2 mt-1 text-[#A1A1AA]">
            Manage the features unlocked by your <span className="text-[#FFFFFF] font-medium">{plan.name}</span>{" "}
            subscription.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Workspace feature sections"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#313131] bg-[#131209] p-1"
        >
          {(
            [
              { id: "team", label: `Team (${seatsUsed}/${plan.teamMembers})`, Icon: Users, locked: false },
              { id: "api", label: "API access", Icon: Key, locked: !plan.entitlements.apiAccess },
              { id: "controls", label: "Advanced controls", Icon: SlidersHorizontal, locked: !plan.entitlements.advancedControls },
            ] as const
          ).map(({ id, label, Icon, locked }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`rounded-lg px-3.5 py-2 caption-1 flex items-center gap-2 transition-colors ${
                tab === id
                  ? "bg-[#E8C547] text-[#000000] font-semibold"
                  : "text-[#A1A1AA] hover:text-[#FFFFFF]"
              }`}
            >
              <Icon size={15} weight={tab === id ? "bold" : "regular"} aria-hidden="true" />
              <span>{label}</span>
              {locked ? <LockSimple size={12} aria-hidden="true" /> : null}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: TEAM MEMBERS */}
      {tab === "team" ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] items-start">
          <div className="grid gap-4">
            <div>
              <h3 className="title-3 text-[#FFFFFF]">Active members ({members.length})</h3>
              <ul className="mt-3 grid gap-2 list-none p-0 m-0">
                {members.map((m) => (
                  <li
                    key={m.userId}
                    className="rounded-2xl border border-[#313131] bg-[#131209] px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="caption-1 font-mono text-[#FFFFFF] truncate">{m.userId}</p>
                      <p className="caption-5 text-[#A1A1AA] capitalize">{m.role}</p>
                    </div>
                    <span className="rounded-full border border-[#E8C547]/40 bg-[#E8C547]/10 px-2.5 py-0.5 caption-5 font-mono uppercase text-[#E8C547]">
                      {m.role}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {pendingInvites.length > 0 ? (
              <div>
                <h3 className="title-3 text-[#FFFFFF]">Pending invitations ({pendingInvites.length})</h3>
                <ul className="mt-3 grid gap-2 list-none p-0 m-0">
                  {pendingInvites.map((inv) => (
                    <li
                      key={inv.id}
                      className="rounded-2xl border border-[#313131] bg-[#131209] px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="caption-1 text-[#FFFFFF] truncate">{inv.email}</p>
                        <p className="caption-5 text-[#A1A1AA]">
                          Role: <span className="capitalize text-[#E4E4E7]">{inv.role}</span> · Pending
                        </p>
                      </div>
                      {canManage ? (
                        <button
                          type="button"
                          disabled={teamBusy}
                          onClick={() => handleRevokeInvite(inv.id)}
                          className="btn-secondary button-xsm inline-flex items-center gap-1 text-[#F87171]"
                        >
                          <Trash size={13} aria-hidden="true" />
                          Revoke
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          <div className="rounded-2xl border border-[#313131] bg-[#131209] p-5 grid gap-4">
            <div>
              <h3 className="title-3 text-[#FFFFFF]">Invite a teammate</h3>
              <p className="caption-4 mt-1 text-[#A1A1AA]">
                Seats used: <span className="font-mono text-[#FFFFFF]">{seatsUsed} / {plan.teamMembers}</span> on{" "}
                {plan.name}.
              </p>
            </div>

            {seatLimitReached ? (
              <div className="rounded-xl border border-[#E8C547]/40 bg-[#181818] p-4 grid gap-3">
                <p className="caption-2 text-[#E8C547]">
                  You&apos;ve reached your {plan.name} limit of {plan.teamMembers} seat
                  {plan.teamMembers === 1 ? "" : "s"}.
                </p>
                <p className="caption-4 text-[#A1A1AA]">
                  Upgrade to add support agents who can reply to live chats and manage your knowledge base.
                </p>
                {plan.id !== "business" ? (
                  <button
                    type="button"
                    onClick={() =>
                      onUpgradePlan(
                        plan.id === "free" ? "starter" : plan.id === "starter" ? "growth" : "business",
                      )
                    }
                    className="btn-primary button-sm w-full"
                  >
                    Upgrade for more seats
                  </button>
                ) : null}
              </div>
            ) : (
              <form onSubmit={handleInvite} className="grid gap-3">
                <div className="grid gap-1.5">
                  <label htmlFor="invite-email" className="caption-4 text-[#A1A1AA]">
                    Teammate email
                  </label>
                  <input
                    id="invite-email"
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="agent@yourstore.com"
                    className="field-input body-6"
                  />
                </div>
                <div className="grid gap-1.5">
                  <label htmlFor="invite-role" className="caption-4 text-[#A1A1AA]">
                    Role
                  </label>
                  <select
                    id="invite-role"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as "admin" | "agent" | "viewer")}
                    className="field-input body-6"
                  >
                    <option value="agent" className="bg-[#181818]">Agent (inbox &amp; knowledge)</option>
                    <option value="admin" className="bg-[#181818]">Admin (full workspace + billing)</option>
                    <option value="viewer" className="bg-[#181818]">Viewer (read-only)</option>
                  </select>
                </div>
                <button type="submit" disabled={!canManage || teamBusy} className="btn-primary button-sm w-full">
                  <Plus size={15} weight="bold" aria-hidden="true" />
                  {teamBusy ? "Sending..." : "Send invitation"}
                </button>
              </form>
            )}

            {teamMsg ? (
              <p className={`caption-4 m-0 ${teamMsg.tone === "ok" ? "text-[#34D399]" : "text-[#F87171]"}`}>
                {teamMsg.text}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* TAB 2: API ACCESS (BUSINESS) */}
      {tab === "api" ? (
        !plan.entitlements.apiAccess ? (
          <div className="rounded-2xl border border-[#E8C547]/40 bg-[#131209] p-6 grid gap-3">
            <div className="flex items-center gap-2 text-[#E8C547]">
              <LockSimple size={18} weight="bold" aria-hidden="true" />
              <span className="caption-3 uppercase tracking-wider">Business plan feature</span>
            </div>
            <h3 className="title-2 text-[#FFFFFF]">Programmatic REST API &amp; scoped keys</h3>
            <p className="body-6 text-[#A1A1AA] max-w-[640px]">
              Generate SHA-256 hashed Bearer API keys with granular scopes (<code>usage:read</code>,{" "}
              <code>conversations:read</code>, <code>knowledge:read</code>) to sync WebAssist AI with your CRM, ERP,
              or custom internal dashboards via <code>GET /api/v1/workspace</code>.
            </p>
            <div>
              <button type="button" onClick={() => onUpgradePlan("business")} className="btn-primary button-sm">
                Upgrade to Business
              </button>
            </div>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] items-start">
            <div className="grid gap-4">
              {createdSecret ? (
                <div className="rounded-2xl border border-[#34D399]/50 bg-[#0D1A14] p-4 grid gap-3">
                  <p className="caption-1 text-[#34D399]">New API key created — copy it now:</p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 rounded-lg bg-[#000000] px-3 py-2 font-mono caption-4 text-[#FFFFFF] overflow-x-auto">
                      {createdSecret}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(createdSecret);
                        setCopiedSecret(true);
                        setTimeout(() => setCopiedSecret(false), 2000);
                      }}
                      className="btn-secondary button-xsm inline-flex items-center gap-1.5"
                    >
                      {copiedSecret ? <Check size={14} /> : <Copy size={14} />}
                      {copiedSecret ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <p className="caption-5 font-mono text-[#A1A1AA] overflow-x-auto">
                    curl -H &quot;Authorization: Bearer {createdSecret}&quot; /api/v1/workspace
                  </p>
                </div>
              ) : null}

              <h3 className="title-3 text-[#FFFFFF]">API keys ({apiKeys.filter((k) => !k.revokedAt).length} active)</h3>
              {apiKeys.length ? (
                <ul className="grid gap-2 list-none p-0 m-0">
                  {apiKeys.map((k) => (
                    <li
                      key={k.id}
                      className="rounded-2xl border border-[#313131] bg-[#131209] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="caption-1 text-[#FFFFFF]">
                          {k.name}{" "}
                          <span className="font-mono caption-5 text-[#A1A1AA] ml-1">{k.keyPrefix}</span>
                        </p>
                        <p className="caption-5 text-[#71717A] mt-0.5">
                          Scopes: {k.scopes.join(", ")}
                          {k.revokedAt ? " · Revoked" : k.lastUsedAt ? " · Used recently" : " · Never used"}
                        </p>
                      </div>
                      {!k.revokedAt && canManage ? (
                        <button
                          type="button"
                          disabled={apiBusy}
                          onClick={() => handleRevokeKey(k.id)}
                          className="btn-secondary button-xsm text-[#F87171]"
                        >
                          Revoke
                        </button>
                      ) : (
                        <span className="caption-5 font-mono uppercase text-[#71717A]">
                          {k.revokedAt ? "Revoked" : "Active"}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="caption-2 text-[#A1A1AA]">
                  No API keys yet. Create your first key to query <code>GET /api/v1/workspace</code>.
                </p>
              )}
            </div>

            <form onSubmit={handleCreateKey} className="rounded-2xl border border-[#313131] bg-[#131209] p-5 grid gap-4">
              <h3 className="title-3 text-[#FFFFFF]">Create API key</h3>
              <div className="grid gap-1.5">
                <label htmlFor="api-key-name" className="caption-4 text-[#A1A1AA]">
                  Key label
                </label>
                <input
                  id="api-key-name"
                  type="text"
                  required
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  placeholder="e.g. CRM Sync Production"
                  className="field-input body-6"
                />
              </div>

              <fieldset className="grid gap-2 border-0 p-0 m-0">
                <legend className="caption-4 text-[#A1A1AA] mb-1">Scopes</legend>
                {ALL_SCOPES.map((s) => {
                  const checked = keyScopes.includes(s.id);
                  return (
                    <label key={s.id} className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setKeyScopes((prev) =>
                            checked ? prev.filter((item) => item !== s.id) : [...prev, s.id],
                          )
                        }
                        className="mt-1 accent-[#E8C547]"
                      />
                      <span>
                        <span className="caption-2 font-mono text-[#FFFFFF] block">{s.label}</span>
                        <span className="caption-5 text-[#A1A1AA]">{s.description}</span>
                      </span>
                    </label>
                  );
                })}
              </fieldset>

              <button
                type="submit"
                disabled={!canManage || apiBusy || keyScopes.length === 0}
                className="btn-primary button-sm w-full"
              >
                <Key size={15} weight="bold" aria-hidden="true" />
                {apiBusy ? "Generating..." : "Generate API key"}
              </button>

              {apiMsg ? (
                <p className={`caption-4 m-0 ${apiMsg.tone === "ok" ? "text-[#34D399]" : "text-[#F87171]"}`}>
                  {apiMsg.text}
                </p>
              ) : null}
            </form>
          </div>
        )
      ) : null}

      {/* TAB 3: ADVANCED CONTROLS (BUSINESS) */}
      {tab === "controls" ? (
        !plan.entitlements.advancedControls ? (
          <div className="rounded-2xl border border-[#E8C547]/40 bg-[#131209] p-6 grid gap-3">
            <div className="flex items-center gap-2 text-[#E8C547]">
              <LockSimple size={18} weight="bold" aria-hidden="true" />
              <span className="caption-3 uppercase tracking-wider">Business plan feature</span>
            </div>
            <h3 className="title-2 text-[#FFFFFF]">Advanced security &amp; governance controls</h3>
            <p className="body-6 text-[#A1A1AA] max-w-[640px]">
              Configure custom conversation retention windows (7–365 days), strict widget origin checks, custom API rate
              limit ceilings, and HTTPS handover webhook notifications for your operations team.
            </p>
            <div>
              <button type="button" onClick={() => onUpgradePlan("business")} className="btn-primary button-sm">
                Upgrade to Business
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSaveControls} className="grid gap-5 max-w-[680px]">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <label htmlFor="ctrl-retention" className="caption-4 text-[#A1A1AA]">
                  Data retention (days)
                </label>
                <input
                  id="ctrl-retention"
                  type="number"
                  min={7}
                  max={365}
                  value={retentionDays}
                  onChange={(e) => setRetentionDays(Number(e.target.value))}
                  className="field-input body-6 font-mono"
                />
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="ctrl-ratelimit" className="caption-4 text-[#A1A1AA]">
                  Widget rate limit (requests / min)
                </label>
                <input
                  id="ctrl-ratelimit"
                  type="number"
                  min={10}
                  max={600}
                  value={rateLimitPerMin}
                  onChange={(e) => setRateLimitPerMin(Number(e.target.value))}
                  className="field-input body-6 font-mono"
                />
              </div>
            </div>

            <div className="grid gap-1.5">
              <label htmlFor="ctrl-webhook" className="caption-4 text-[#A1A1AA]">
                Human handover webhook URL (optional HTTPS)
              </label>
              <input
                id="ctrl-webhook"
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://hooks.yourcompany.com/webassist-handover"
                className="field-input body-6"
              />
            </div>

            <label className="flex items-start gap-3 rounded-2xl border border-[#313131] bg-[#131209] p-4 cursor-pointer">
              <input
                type="checkbox"
                checked={strictOrigin}
                onChange={(e) => setStrictOrigin(e.target.checked)}
                className="mt-1 accent-[#E8C547]"
              />
              <span>
                <span className="caption-1 text-[#FFFFFF] block">Strict widget origin enforcement</span>
                <span className="caption-4 text-[#A1A1AA]">
                  Reject widget chat requests from domains not explicitly listed in your website&apos;s allowed origins.
                </span>
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-4">
              <button type="submit" disabled={!canManage || controlsBusy} className="btn-primary button-sm">
                {controlsBusy ? "Saving..." : "Save advanced controls"}
              </button>
              {controls ? (
                <span className="caption-5 font-mono text-[#71717A]">
                  Last updated: {new Date(controls.updatedAt).toLocaleDateString("en")}
                </span>
              ) : null}
            </div>

            {controlsMsg ? (
              <p className={`caption-4 m-0 ${controlsMsg.tone === "ok" ? "text-[#34D399]" : "text-[#F87171]"}`}>
                {controlsMsg.text}
              </p>
            ) : null}
          </form>
        )
      ) : null}
    </section>
  );
}
