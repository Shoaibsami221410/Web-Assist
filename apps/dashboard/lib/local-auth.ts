import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { configFromEnv } from "@webassist/core";
import { createStore, DEMO } from "@webassist/database";
import type { Role } from "@webassist/types";

export const LOCAL_SESSION_COOKIE = "webassist-local-session";

export interface LocalUser {
  id: string;
  email: string;
  displayName: string;
  provider: "email" | "google";
  passwordSalt: string | null;
  passwordHash: string | null;
  organizationId: string;
  role: Role;
}

export interface LocalSessionPayload {
  uid: string;
  oid: string;
  role: Role;
  name: string;
  email: string;
  exp: number;
}

const g = globalThis as unknown as { __webassistLocalUsers?: Map<string, LocalUser> };

function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, 32).toString("hex");
}

function getLocalUsers(): Map<string, LocalUser> {
  if (!g.__webassistLocalUsers) {
    const map = new Map<string, LocalUser>();
    const demoSalt = "webassist-demo-salt";
    map.set("demo@dhakathreads.example", {
      id: DEMO.userId,
      email: "demo@dhakathreads.example",
      displayName: "Rahim",
      provider: "email",
      passwordSalt: demoSalt,
      passwordHash: hashPassword("demo1234", demoSalt),
      organizationId: DEMO.orgId,
      role: "owner",
    });
    g.__webassistLocalUsers = map;
  }
  return g.__webassistLocalUsers;
}

function assertLocalAuthAllowed() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Local development auth is disabled in production.");
  }
}

export function signLocalSession(payload: LocalSessionPayload): string {
  const secret = configFromEnv().sessionSecret;
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyLocalSession(token: string | undefined): LocalSessionPayload | null {
  if (!token) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;
  const secret = configFromEnv().sessionSecret;
  const expected = createHmac("sha256", secret).update(encoded).digest();
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString()) as LocalSessionPayload;
    if (typeof parsed.exp !== "number" || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (!parsed.uid || !parsed.oid || !parsed.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function registerLocalUser(input: {
  email: string;
  password: string;
  fullName: string;
  organizationName: string;
}): Promise<{ user: LocalUser } | { error: string }> {
  assertLocalAuthAllowed();
  const users = getLocalUsers();
  const email = input.email.trim().toLowerCase();
  if (users.has(email)) {
    return { error: "An account with this email already exists. Sign in instead." };
  }

  const userId = randomUUID();
  const store = createStore();
  const org = await store.createOrganizationWithOwner({
    name: input.organizationName.trim() || `${input.fullName.trim()}'s workspace`,
    userId,
    planId: "free",
  });

  const salt = randomBytes(16).toString("hex");
  const user: LocalUser = {
    id: userId,
    email,
    displayName: input.fullName.trim() || email.split("@")[0] || "Owner",
    provider: "email",
    passwordSalt: salt,
    passwordHash: hashPassword(input.password, salt),
    organizationId: org.id,
    role: "owner",
  };
  users.set(email, user);
  return { user };
}

export function authenticateLocalUser(emailRaw: string, password: string): LocalUser | null {
  assertLocalAuthAllowed();
  const email = emailRaw.trim().toLowerCase();
  const user = getLocalUsers().get(email);
  if (!user || !user.passwordSalt || !user.passwordHash) return null;
  const computed = Buffer.from(hashPassword(password, user.passwordSalt), "hex");
  const stored = Buffer.from(user.passwordHash, "hex");
  if (computed.length !== stored.length || !timingSafeEqual(computed, stored)) return null;
  return user;
}

export async function signInLocalGoogleAccount(input: {
  email: string;
  fullName: string;
  organizationName?: string;
}): Promise<LocalUser> {
  assertLocalAuthAllowed();
  const users = getLocalUsers();
  const email = input.email.trim().toLowerCase();
  const existing = users.get(email);
  if (existing) return existing;

  const userId = randomUUID();
  const displayName = input.fullName.trim() || email.split("@")[0] || "Owner";
  const store = createStore();
  const org = await store.createOrganizationWithOwner({
    name: input.organizationName?.trim() || `${displayName}'s workspace`,
    userId,
    planId: "free",
  });

  const user: LocalUser = {
    id: userId,
    email,
    displayName,
    provider: "google",
    passwordSalt: null,
    passwordHash: null,
    organizationId: org.id,
    role: "owner",
  };
  users.set(email, user);
  return user;
}

export function getLocalDemoUser(): LocalUser {
  assertLocalAuthAllowed();
  return getLocalUsers().get("demo@dhakathreads.example")!;
}
