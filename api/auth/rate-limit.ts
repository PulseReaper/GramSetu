import { createHmac, randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { authRateLimits } from "@db/schema";
import { getDb } from "../queries/connection";
import { HttpError } from "../routes/http";
import { authSecret } from "./identifiers";

export interface RateBucket {
  kind: "identifier" | "ip";
  value: string;
  limit: number;
  windowMs: number;
}

function bucketHash(action: string, bucket: RateBucket): string {
  return createHmac("sha256", authSecret())
    .update(`gramsetu:rate:${action}:${bucket.kind}:${bucket.value}`)
    .digest("hex");
}

async function consume(action: string, bucket: RateBucket, now: Date, retried = false): Promise<void> {
  const db = getDb();
  const keyHash = bucketHash(action, bucket);
  let retryAfterSeconds: number | null = null;
  try {
    await db.transaction(async (tx) => {
      const where = and(eq(authRateLimits.bucketKeyHash, keyHash), eq(authRateLimits.action, action));
      const [existing] = await tx.select().from(authRateLimits).where(where).limit(1).for("update");
      if (!existing) {
        await tx.insert(authRateLimits).values({
          id: randomUUID(),
          bucketKeyHash: keyHash,
          action,
          attempts: 1,
          windowStartedAt: now,
          blockedUntil: null,
          stateCode: "21",
        });
        return;
      }

      if (existing.blockedUntil && existing.blockedUntil.getTime() > now.getTime()) {
        throw new HttpError(429, "RATE_LIMITED", {
          retryAfterSeconds: Math.max(1, Math.ceil((existing.blockedUntil.getTime() - now.getTime()) / 1000)),
        });
      }

      const windowEndsAt = existing.windowStartedAt.getTime() + bucket.windowMs;
      if (windowEndsAt <= now.getTime() || (existing.blockedUntil && existing.blockedUntil.getTime() <= now.getTime())) {
        await tx.update(authRateLimits).set({
          attempts: 1,
          windowStartedAt: now,
          blockedUntil: null,
        }).where(eq(authRateLimits.id, existing.id));
        return;
      }

      if (existing.attempts >= bucket.limit) {
        const blockedUntil = new Date(windowEndsAt);
        retryAfterSeconds = Math.max(1, Math.ceil((windowEndsAt - now.getTime()) / 1000));
        await tx.update(authRateLimits).set({ blockedUntil }).where(eq(authRateLimits.id, existing.id));
        return;
      }

      await tx.update(authRateLimits).set({ attempts: existing.attempts + 1 }).where(eq(authRateLimits.id, existing.id));
    });
    if (retryAfterSeconds !== null) throw new HttpError(429, "RATE_LIMITED", { retryAfterSeconds });
  } catch (error) {
    const duplicate = typeof error === "object" && error !== null && "code" in error && error.code === "ER_DUP_ENTRY";
    if (duplicate && !retried) return consume(action, bucket, now, true);
    throw error;
  }
}

export async function enforceRateLimit(action: string, buckets: RateBucket[], now = new Date()): Promise<void> {
  for (const bucket of buckets) await consume(action, bucket, now);
}

export async function assertRateLimitNotBlocked(action: string, buckets: RateBucket[], now = new Date()): Promise<void> {
  const db = getDb();
  for (const bucket of buckets) {
    const keyHash = bucketHash(action, bucket);
    const [existing] = await db.select().from(authRateLimits).where(and(
      eq(authRateLimits.bucketKeyHash, keyHash),
      eq(authRateLimits.action, action),
    )).limit(1);
    if (!existing) continue;
    const retryAfterSeconds = existing.blockedUntil && existing.blockedUntil.getTime() > now.getTime()
      ? Math.max(1, Math.ceil((existing.blockedUntil.getTime() - now.getTime()) / 1000))
      : existing.windowStartedAt.getTime() + bucket.windowMs > now.getTime() && existing.attempts >= bucket.limit
        ? Math.max(1, Math.ceil((existing.windowStartedAt.getTime() + bucket.windowMs - now.getTime()) / 1000))
        : 0;
    if (retryAfterSeconds > 0) throw new HttpError(429, "RATE_LIMITED", { retryAfterSeconds });
  }
}

export async function resetRateLimit(action: string, buckets: RateBucket[], now = new Date()): Promise<void> {
  const db = getDb();
  for (const bucket of buckets) {
    await db.update(authRateLimits).set({
      attempts: 0,
      windowStartedAt: now,
      blockedUntil: null,
    }).where(and(
      eq(authRateLimits.bucketKeyHash, bucketHash(action, bucket)),
      eq(authRateLimits.action, action),
    ));
  }
}
