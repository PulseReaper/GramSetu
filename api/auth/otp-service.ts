import { randomUUID } from "node:crypto";
import { and, desc, eq, isNull, lt, or } from "drizzle-orm";
import { auditLogs, otpChallenges, users } from "@db/schema";
import type { AuthUser } from "../../server/authz";
import { getDb } from "../queries/connection";
import { HttpError } from "../routes/http";
import { auditValues } from "./audit";
import { demoModeEnabled } from "./config";
import { authSecret, hashIdentifier, hashIp, normalizeIdentifier, requestIp, type ContactChannel } from "./identifiers";
import {
  DEMO_PHONE_OTP,
  generateOtpCode,
  hashOtp,
  isDemoPhone,
  isDemoPhoneOtp,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_MS,
  OTP_TTL_MS,
  verifyOtp,
} from "./otp";
import { DemoSmsProvider, Msg91SmsProvider, ResendEmailProvider, type DeliveryResult, type EmailProvider, type SmsProvider } from "./providers";
import { enforceRateLimit } from "./rate-limit";
import { createSession, loadAuthUser, toAuthUser } from "./session-service";

export type OtpPurpose = "login" | "sign_up";

export interface OtpProviders {
  email: EmailProvider;
  sms: SmsProvider;
}

export const defaultOtpProviders: OtpProviders = {
  email: new ResendEmailProvider(),
  sms: new Msg91SmsProvider(),
};

function contactWhere(channel: ContactChannel, identifier: string) {
  return channel === "email" ? eq(users.email, identifier) : eq(users.phone, identifier);
}

function deliveryError(error: unknown): never {
  const message = error instanceof Error ? error.message : "DELIVERY_FAILED";
  if (message === "DEMO_SMS_NOT_ALLOWED" || message === "DEMO_NUMBERS_CANNOT_RECEIVE_LIVE_SMS") {
    throw new HttpError(400, message);
  }
  if (message === "EMAIL_NOT_CONFIGURED" || message === "SMS_NOT_CONFIGURED") {
    throw new HttpError(503, message);
  }
  throw new HttpError(503, "OTP_DELIVERY_UNAVAILABLE");
}

export async function requestOtp(input: {
  channel: ContactChannel;
  identifier: string;
  purpose: OtpPurpose;
  req: Request;
  providers?: OtpProviders;
}): Promise<{
  challengeId: string;
  expiresAt: Date;
  resendAfter: Date;
  delivery: DeliveryResult["delivery"];
  provider: DeliveryResult["provider"];
  demoCode?: string;
}> {
  const identifier = normalizeIdentifier(input.channel, input.identifier);
  const ip = requestIp(input.req);
  await enforceRateLimit("otp.request", [
    { kind: "identifier", value: `${input.channel}:${identifier}`, limit: 5, windowMs: 15 * 60_000 },
    { kind: "ip", value: ip, limit: 30, windowMs: 15 * 60_000 },
  ]);

  const db = getDb();
  const identifierHash = hashIdentifier(input.channel, identifier);
  const isDemo = input.channel === "phone" && demoModeEnabled() && isDemoPhone(identifier);
  const code = isDemo ? DEMO_PHONE_OTP : generateOtpCode();
  const challengeId = randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
  const resendAfter = new Date(now.getTime() + OTP_RESEND_MS);
  await db.transaction(async (tx) => {
    const [user] = await tx.select().from(users).where(contactWhere(input.channel, identifier)).limit(1).for("update");
    if (!user) throw new HttpError(404, "CONTACT_NOT_REGISTERED");
    if (input.purpose === "login" && user.status !== "active") throw new HttpError(403, "ACCOUNT_NOT_ACTIVE");
    if (input.purpose === "sign_up" && (user.status !== "pending" || user.contactVerifiedAt)) {
      throw new HttpError(409, "SIGN_UP_VERIFICATION_NOT_REQUIRED");
    }
    const [latest] = await tx.select().from(otpChallenges)
      .where(and(
        eq(otpChallenges.identifierHash, identifierHash),
        eq(otpChallenges.channel, input.channel),
        eq(otpChallenges.purpose, input.purpose),
      ))
      .orderBy(desc(otpChallenges.createdAt))
      .limit(1);
    if (latest && latest.resendAfter.getTime() > now.getTime()) {
      throw new HttpError(429, "OTP_RESEND_COOLDOWN", {
        retryAfterSeconds: Math.max(1, Math.ceil((latest.resendAfter.getTime() - now.getTime()) / 1000)),
        resendAfter: latest.resendAfter.toISOString(),
      });
    }
    await tx.update(otpChallenges).set({ consumedAt: now }).where(and(
      eq(otpChallenges.identifierHash, identifierHash),
      eq(otpChallenges.channel, input.channel),
      eq(otpChallenges.purpose, input.purpose),
      isNull(otpChallenges.consumedAt),
    ));
    await tx.insert(otpChallenges).values({
      id: challengeId,
      userId: user.id,
      identifierHash,
      channel: input.channel,
      purpose: input.purpose,
      codeHash: hashOtp(identifier, code, authSecret()),
      attempts: 0,
      expiresAt,
      resendAfter,
      consumedAt: null,
      requestIpHash: hashIp(ip),
      stateCode: user.stateCode,
      districtCode: user.districtCode,
      blockCode: user.blockCode,
      gpCode: user.gpCode,
      villageCode: user.villageCode,
    });
  });

  let result: DeliveryResult;
  try {
    result = input.channel === "email"
      ? await (input.providers?.email ?? defaultOtpProviders.email).sendOtp(identifier, code, challengeId)
      : isDemo
        ? await new DemoSmsProvider().sendOtp(identifier, code, challengeId)
        : await (input.providers?.sms ?? defaultOtpProviders.sms).sendOtp(identifier, code, challengeId);
  } catch (error) {
    deliveryError(error);
  }

  return {
    challengeId,
    expiresAt,
    resendAfter,
    delivery: result.delivery,
    provider: result.provider,
    ...(isDemo ? { demoCode: DEMO_PHONE_OTP } : {}),
  };
}

export async function verifyOtpChallenge(input: {
  challengeId: string;
  code: string;
  req: Request;
}): Promise<{
  user: AuthUser;
  cookie: string | null;
  expiresAt: Date | null;
  staffApprovalRequired: boolean;
}> {
  const db = getDb();
  const [initial] = await db.select({ challenge: otpChallenges, user: users })
    .from(otpChallenges)
    .innerJoin(users, eq(users.id, otpChallenges.userId))
    .where(eq(otpChallenges.id, input.challengeId))
    .limit(1);
  if (!initial) throw new HttpError(404, "OTP_CHALLENGE_NOT_FOUND");
  const identifier = initial.challenge.channel === "email" ? initial.user.email : initial.user.phone;
  if (!identifier) throw new HttpError(409, "ACCOUNT_CONTACT_MISSING");
  const ip = requestIp(input.req);
  await enforceRateLimit("otp.verify", [
    { kind: "identifier", value: initial.challenge.identifierHash, limit: 20, windowMs: 15 * 60_000 },
    { kind: "ip", value: ip, limit: 60, windowMs: 15 * 60_000 },
  ]);

  let invalidAttempts: number | null = null;
  const verified = await db.transaction(async (tx) => {
    const [row] = await tx.select({ challenge: otpChallenges, user: users })
      .from(otpChallenges)
      .innerJoin(users, eq(users.id, otpChallenges.userId))
      .where(eq(otpChallenges.id, input.challengeId))
      .limit(1)
      .for("update");
    if (!row) throw new HttpError(404, "OTP_CHALLENGE_NOT_FOUND");
    const now = new Date();
    if (row.challenge.consumedAt) throw new HttpError(400, "OTP_ALREADY_USED");
    if (row.challenge.expiresAt.getTime() <= now.getTime()) throw new HttpError(400, "OTP_EXPIRED");
    if (row.challenge.attempts >= OTP_MAX_ATTEMPTS) throw new HttpError(429, "OTP_ATTEMPTS_EXCEEDED");

    const reservedDemoNumber = row.challenge.channel === "phone" && isDemoPhone(identifier);
    const demoValid = reservedDemoNumber && isDemoPhoneOtp(identifier, input.code, demoModeEnabled());
    const hashValid = !reservedDemoNumber && verifyOtp(identifier, input.code, authSecret(), row.challenge.codeHash);
    if (!demoValid && !hashValid) {
      invalidAttempts = row.challenge.attempts + 1;
      await tx.update(otpChallenges).set({ attempts: invalidAttempts }).where(eq(otpChallenges.id, row.challenge.id));
      return null;
    }

    await tx.update(otpChallenges).set({ consumedAt: now }).where(eq(otpChallenges.id, row.challenge.id));
    const activateCitizen = row.challenge.purpose === "sign_up" && row.user.role === "citizen";
    await tx.update(users).set({
      contactVerifiedAt: row.user.contactVerifiedAt ?? now,
      status: activateCitizen ? "active" : row.user.status,
    }).where(eq(users.id, row.user.id));
    if (!activateCitizen) {
      await tx.insert(auditLogs).values(auditValues({
        actor: row.user,
        action: "auth.contact_verified",
        resourceType: "user",
        resourceId: row.user.id,
        metadata: { channel: row.challenge.channel, purpose: row.challenge.purpose },
        ipHash: hashIp(ip),
      }));
    }
    return { ...row.user, status: activateCitizen ? "active" as const : row.user.status, contactVerifiedAt: row.user.contactVerifiedAt ?? now };
  });

  if (invalidAttempts !== null) {
    throw new HttpError(400, "OTP_INVALID", { attemptsRemaining: Math.max(0, OTP_MAX_ATTEMPTS - invalidAttempts) });
  }
  if (!verified) throw new HttpError(500, "OTP_VERIFICATION_FAILED");
  if (verified.status !== "active") {
    return { user: toAuthUser(verified), cookie: null, expiresAt: null, staffApprovalRequired: true };
  }
  const user = await loadAuthUser(verified.id) ?? toAuthUser(verified);
  const session = await createSession(user, input.req);
  return { user, cookie: session.cookie, expiresAt: session.expiresAt, staffApprovalRequired: false };
}

export async function cleanupOtpChallenges(olderThan = new Date(Date.now() - 24 * 60 * 60_000)): Promise<number> {
  const result = await getDb().delete(otpChallenges).where(or(
    lt(otpChallenges.expiresAt, olderThan),
    lt(otpChallenges.consumedAt, olderThan),
  ));
  return Number(result[0]?.affectedRows ?? 0);
}
