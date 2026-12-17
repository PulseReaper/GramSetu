import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { auditLogs, households, locations, staffRequests, users } from "@db/schema";
import type { AuthUser, LocationScope, UserRole } from "../../server/authz";
import { getDb } from "../queries/connection";
import { HttpError } from "../routes/http";
import { auditValues } from "./audit";
import { hashIp, normalizeIdentifier, requestIp, type ContactChannel } from "./identifiers";
import { normalizeEmail } from "./otp";
import { hashPassword, verifyPassword } from "./password";
import { assertRateLimitNotBlocked, enforceRateLimit, resetRateLimit } from "./rate-limit";
import { createSession, loadAuthUser } from "./session-service";

export type SignUpRole = Exclude<UserRole, "super_admin">;

export interface SignUpInput {
  fullName: string;
  channel: ContactChannel;
  identifier: string;
  password?: string;
  role: SignUpRole;
  districtCode?: string;
  blockCode?: string;
  gpCode?: string;
  villageCode?: string;
  householdId?: string;
  facilityId?: string;
  schoolId?: string;
  reason?: string;
  consentAccepted: true;
}

type LocationRow = typeof locations.$inferSelect;

async function location(level: LocationRow["level"], code: string | undefined): Promise<LocationRow> {
  if (!code) throw new HttpError(400, "LOCATION_REQUIRED", { level });
  const db = getDb();
  const [row] = await db.select().from(locations).where(eq(locations.code, code)).limit(1);
  if (!row || row.level !== level || row.stateCode !== "21") throw new HttpError(400, "INVALID_LOCATION", { level, code });
  return row;
}

export async function signUpScope(input: Pick<SignUpInput, "role" | "districtCode" | "blockCode" | "gpCode" | "villageCode">): Promise<LocationScope> {
  if (input.role === "district_officer") {
    const row = await location("district", input.districtCode);
    return { stateCode: "21", districtCode: row.code };
  }
  if (input.role === "block_officer") {
    const row = await location("block", input.blockCode);
    if (input.districtCode && input.districtCode !== row.districtCode) throw new HttpError(400, "LOCATION_HIERARCHY_MISMATCH");
    return { stateCode: "21", districtCode: row.districtCode, blockCode: row.code };
  }
  if (input.role === "panchayat_officer") {
    const row = await location("gp", input.gpCode);
    if ((input.districtCode && input.districtCode !== row.districtCode) || (input.blockCode && input.blockCode !== row.blockCode)) {
      throw new HttpError(400, "LOCATION_HIERARCHY_MISMATCH");
    }
    return { stateCode: "21", districtCode: row.districtCode, blockCode: row.blockCode, gpCode: row.code };
  }

  const row = await location("village", input.villageCode);
  if ((input.districtCode && input.districtCode !== row.districtCode)
    || (input.blockCode && input.blockCode !== row.blockCode)
    || (input.gpCode && input.gpCode !== row.gpCode)) {
    throw new HttpError(400, "LOCATION_HIERARCHY_MISMATCH");
  }
  return {
    stateCode: "21",
    districtCode: row.districtCode,
    blockCode: row.blockCode,
    gpCode: row.gpCode,
    villageCode: row.code,
  };
}

function duplicate(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ER_DUP_ENTRY";
}

export async function signUp(input: SignUpInput, req: Request): Promise<{ userId: string; status: "pending"; staffRequestId: string | null }> {
  const identifier = normalizeIdentifier(input.channel, input.identifier);
  const ip = requestIp(req);
  await enforceRateLimit("auth.sign_up", [
    { kind: "identifier", value: `${input.channel}:${identifier}`, limit: 4, windowMs: 60 * 60_000 },
    { kind: "ip", value: ip, limit: 20, windowMs: 60 * 60_000 },
  ]);
  const scope = await signUpScope(input);
  const db = getDb();

  if (input.role === "citizen" && input.householdId) {
    const [household] = await db.select().from(households).where(eq(households.id, input.householdId)).limit(1);
    if (!household || household.villageCode !== scope.villageCode) throw new HttpError(400, "INVALID_HOUSEHOLD_LINK");
  }
  const [existing] = await db.select({ id: users.id }).from(users).where(
    input.channel === "email" ? eq(users.email, identifier) : eq(users.phone, identifier),
  ).limit(1);
  if (existing) throw new HttpError(409, "CONTACT_ALREADY_REGISTERED");

  const userId = randomUUID();
  const staffRequestId = input.role === "citizen" ? null : randomUUID();
  const now = new Date();
  const provisionalUser: AuthUser = {
    id: userId,
    role: input.role,
    status: "pending",
    householdId: input.role === "citizen" ? input.householdId ?? null : null,
    facilityId: input.role === "doctor" ? input.facilityId ?? null : null,
    schoolId: input.role === "teacher" ? input.schoolId ?? null : null,
    ...scope,
  };
  try {
    await db.transaction(async (tx) => {
      await tx.insert(users).values({
        id: userId,
        fullName: input.fullName,
        email: input.channel === "email" ? identifier : null,
        phone: input.channel === "phone" ? identifier : null,
        passwordHash: input.password ? hashPassword(input.password) : null,
        role: input.role,
        status: "pending",
        householdId: provisionalUser.householdId,
        facilityId: provisionalUser.facilityId,
        schoolId: provisionalUser.schoolId,
        contactVerifiedAt: null,
        consentAt: now,
        consentPurpose: "Create and maintain this GramSetu account, verify contact details, enforce role and location access, and provide the services requested by the user.",
        lastActiveAt: null,
        stateCode: scope.stateCode ?? "21",
        districtCode: scope.districtCode ?? null,
        blockCode: scope.blockCode ?? null,
        gpCode: scope.gpCode ?? null,
        villageCode: scope.villageCode ?? null,
      });
      if (staffRequestId) {
        await tx.insert(staffRequests).values({
          id: staffRequestId,
          userId,
          requestedRole: input.role,
          reason: input.reason ?? null,
          stateCode: scope.stateCode ?? "21",
          districtCode: scope.districtCode ?? null,
          blockCode: scope.blockCode ?? null,
          gpCode: scope.gpCode ?? null,
          villageCode: scope.villageCode ?? null,
        });
      }
      await tx.insert(auditLogs).values(auditValues({
        actor: provisionalUser,
        action: "auth.sign_up",
        resourceType: "user",
        resourceId: userId,
        metadata: { channel: input.channel, role: input.role, staffRequestId },
        ipHash: hashIp(ip),
      }));
    });
  } catch (error) {
    if (duplicate(error)) throw new HttpError(409, "CONTACT_ALREADY_REGISTERED");
    throw error;
  }
  return { userId, status: "pending", staffRequestId };
}

const dummyPasswordHash = hashPassword("not-a-real-user-password");

export async function passwordLogin(input: { email: string; password: string; req: Request }): Promise<{
  user: AuthUser;
  cookie: string;
  expiresAt: Date;
}> {
  const email = normalizeEmail(input.email);
  const ip = requestIp(input.req);
  const buckets = [
    { kind: "identifier", value: email, limit: 10, windowMs: 15 * 60_000 },
    { kind: "ip", value: ip, limit: 40, windowMs: 15 * 60_000 },
  ] as const;
  await assertRateLimitNotBlocked("auth.password_login", [...buckets]);
  const [row] = await getDb().select().from(users).where(eq(users.email, email)).limit(1);
  if (!verifyPassword(input.password, row?.passwordHash ?? dummyPasswordHash)) {
    await enforceRateLimit("auth.password_login", [...buckets]);
    throw new HttpError(401, "INVALID_LOGIN");
  }
  if (row.status !== "active") throw new HttpError(403, "ACCOUNT_NOT_ACTIVE");
  const user = await loadAuthUser(row.id);
  if (!user) throw new HttpError(401, "INVALID_LOGIN");
  await resetRateLimit("auth.password_login", [...buckets]);
  const session = await createSession(user, input.req, "password");
  return { user, cookie: session.cookie, expiresAt: session.expiresAt };
}
