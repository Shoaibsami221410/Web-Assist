import type { Role } from "@webassist/types";

export type ErrorCode =
  | "bad_request" | "unauthorized" | "forbidden" | "not_found" | "conflict" | "rate_limited" | "quota_exceeded" | "internal";

const STATUS: Record<ErrorCode, number> = {
  bad_request: 400, unauthorized: 401, forbidden: 403, not_found: 404, conflict: 409, rate_limited: 429, quota_exceeded: 402, internal: 500,
};

/** Typed application error; route handlers turn it into an HTTP response. */
export class AppError extends Error {
  readonly status: number;
  constructor(readonly code: ErrorCode, message: string, readonly details?: Record<string, string>) {
    super(message);
    this.name = "AppError";
    this.status = STATUS[code];
  }
}

/** Authenticated dashboard caller. Produced by the auth layer (Supabase session in production). */
export interface Actor {
  userId: string;
  orgId: string;
  role: Role;
}

const RANK: Record<Role, number> = { viewer: 0, agent: 1, admin: 2, owner: 3 };

/** Least-privilege check: throws unless the actor has at least `min` role. */
export function requireRole(actor: Actor, min: Role): void {
  if (RANK[actor.role] < RANK[min]) throw new AppError("forbidden", `Requires ${min} role`);
}
