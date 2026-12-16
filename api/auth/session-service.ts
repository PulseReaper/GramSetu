import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { env } from "../lib/env";
import { getDb } from "../queries/connection";
import { auditLogs, sessions, users, userVillageAssignments } from "@db/schema";
import type { AuthUser } from "../../server/authz";
import { auditValues } from "./audit";
import { authSecret, hashIp, requestIp } from "./identifiers";
import {
  clearSessionCookie,
  generateSessionToken,
  hashSessionToken,
  isSessionExpired,
  readSessionToken,
  sessionCookie,
  sessionExpiry,
} from "./session";

export interface AuthenticatedRequest {
  sessionId: string;
  user: AuthUser;
}

interface UserRow {
  id: string;
  fullName?: string | null;
  email?: string | null;
  role: AuthUser["role"];
  status: AuthUser["status"];
  householdId: string | null;
  facilityId: string | null;
  schoolId: string | null;
  stateCode: string;
  districtCode: string | null;
  blockCode: string | null;
  gpCode: string | null;
  villageCode: string | null;
}

export function toAuthUser(row: UserRow, assignedVillageCodes: string[] = []): AuthUser {
  return {
    id: row.id,
    fullName: row.fullName ?? null,
    email: row.email ?? null,
    role: row.role,
    status: row.status,
    householdId: row.householdId,
    facilityId: row.facilityId,
    schoolId: row.schoolId,
    stateCode: row.stateCode,
    districtCode: row.districtCode,
    blockCode: row.blockCode,
    gpCode: row.gpCode,
    villageCode: row.villageCode,
    assignedVillageCodes: row.role === "asha" ? assignedVillageCodes : undefined,
  };
}

async function assignedVillages(userId: string, role: AuthUser["role"]): Promise<string[]> {
  if (role !== "asha") return [];
  const rows = await getDb()
    .select({ villageCode: userVillageAssignments.villageCode })
    .from(userVillageAssignments)
    .where(eq(userVillageAssignments.userId, userId));
  return rows.flatMap((row) => row.villageCode ? [row.villageCode] : []);
}

export async function loadAuthUser(userId: string): Promise<AuthUser | null> {
  const [row] = await getDb().select().from(users).where(eq(users.id, userId)).limit(1);
  if (!row) return null;
  return toAuthUser(row, await assignedVillages(row.id, row.role));
}

export async function authenticateRequest(req: Request): Promise<AuthenticatedRequest | null> {
  const token = readSessionToken(req.headers.get("cookie"), env.isProduction);
  if (!token) return null;
  const db = getDb();
  const tokenHash = hashSessionToken(token, authSecret());
  const [row] = await db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.tokenHash, tokenHash))
    .limit(1);
  if (!row) return null;

  const now = new Date();
  if (isSessionExpired(row.user.role, row.session.expiresAt, row.session.lastSeenAt, now)) {
    await db.delete(sessions).where(eq(sessions.id, row.session.id));
    return null;
  }

  if (now.getTime() - row.session.lastSeenAt.getTime() >= 60_000) {
    await Promise.all([
      db.update(sessions).set({ lastSeenAt: now }).where(eq(sessions.id, row.session.id)),
      db.update(users).set({ lastActiveAt: now }).where(eq(users.id, row.user.id)),
    ]);
  }
  return {
    sessionId: row.session.id,
    user: toAuthUser(row.user, await assignedVillages(row.user.id, row.user.role)),
  };
}

export async function createSession(user: AuthUser, req: Request, method: "password" | "otp" = "otp"): Promise<{ cookie: string; expiresAt: Date; sessionId: string }> {
  const db = getDb();
  const token = generateSessionToken();
  const expiresAt = sessionExpiry(user.role);
  const sessionId = randomUUID();
  const now = new Date();
  const ipHash = hashIp(requestIp(req));
  await db.transaction(async (tx) => {
    await tx.insert(sessions).values({
      id: sessionId,
      tokenHash: hashSessionToken(token, authSecret()),
      userId: user.id,
      expiresAt,
      lastSeenAt: now,
      stateCode: user.stateCode ?? "21",
      districtCode: user.districtCode ?? null,
      blockCode: user.blockCode ?? null,
      gpCode: user.gpCode ?? null,
      villageCode: user.villageCode ?? null,
    });
    await tx.update(users).set({ lastActiveAt: now }).where(eq(users.id, user.id));
    await tx.insert(auditLogs).values(auditValues({
      actor: user,
      action: "auth.login",
      resourceType: "session",
      resourceId: sessionId,
      metadata: { method },
      ipHash,
    }));
  });
  return { cookie: sessionCookie(token, expiresAt, env.isProduction), expiresAt, sessionId };
}

export async function destroySession(auth: AuthenticatedRequest, req: Request): Promise<string> {
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.delete(sessions).where(and(eq(sessions.id, auth.sessionId), eq(sessions.userId, auth.user.id)));
    await tx.insert(auditLogs).values(auditValues({
      actor: auth.user,
      action: "auth.logout",
      resourceType: "session",
      resourceId: auth.sessionId,
      ipHash: hashIp(requestIp(req)),
    }));
  });
  return clearSessionCookie(env.isProduction);
}

export function expiredSessionCookie(): string {
  return clearSessionCookie(env.isProduction);
}
