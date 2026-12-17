import { randomUUID } from "node:crypto";
import { and, asc, eq, isNull, lte, or } from "drizzle-orm";
import { eventDeliveries, outbox } from "@db/schema";
import { log } from "../lib/logger";
import { getDb } from "../queries/connection";
import { runOutboxHandler } from "./outbox-handlers";
import {
  handlersForEvent,
  isDeadLetter,
  isStaleOutboxLock,
  nextRetryAt,
  normalizeOutboxLimit,
  OUTBOX_LOCK_TIMEOUT_MS,
} from "./outbox-policy";

export type OutboxEventStatus =
  | "processed"
  | "already_processed"
  | "not_found"
  | "not_ready"
  | "locked"
  | "retry_scheduled"
  | "dead_letter";

export interface OutboxEventResult {
  eventId: string;
  status: OutboxEventStatus;
  attempts?: number;
  handlerCount?: number;
}

export interface OutboxBatchResult {
  selected: number;
  processed: number;
  retries: number;
  deadLetters: number;
  skipped: number;
  results: OutboxEventResult[];
}

function errorText(error: unknown): string {
  return (error instanceof Error ? error.message : String(error))
    .replaceAll(/\s+/g, " ")
    .slice(0, 2000);
}

async function recordFailure(eventId: string, error: unknown): Promise<OutboxEventResult> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [event] = await tx.select().from(outbox).where(eq(outbox.id, eventId)).limit(1).for("update");
    if (!event) return { eventId, status: "not_found" };
    if (event.status === "processed") return { eventId, status: "already_processed" };
    if (event.status === "dead_letter") return { eventId, status: "dead_letter", attempts: event.attempts };

    const attempts = event.attempts + 1;
    const dead = isDeadLetter(attempts);
    const now = new Date();
    await tx.update(outbox).set({
      status: dead ? "dead_letter" : "pending",
      attempts,
      availableAt: dead ? now : nextRetryAt(attempts, now),
      lockedAt: null,
      processedAt: null,
      lastError: errorText(error),
    }).where(eq(outbox.id, eventId));
    return { eventId, status: dead ? "dead_letter" : "retry_scheduled", attempts };
  });
}

/**
 * Processes one event atomically. Handler effects and their delivery markers
 * commit together, so a retry can never duplicate a completed handler.
 */
export async function processOutboxEvent(eventId: string): Promise<OutboxEventResult> {
  const db = getDb();
  try {
    return await db.transaction(async (tx) => {
      const [event] = await tx.select().from(outbox)
        .where(eq(outbox.id, eventId)).limit(1).for("update", { skipLocked: true });
      if (!event) {
        const [existing] = await tx.select({ id: outbox.id }).from(outbox).where(eq(outbox.id, eventId)).limit(1);
        return { eventId, status: existing ? "locked" : "not_found" };
      }
      if (event.status === "processed") return { eventId, status: "already_processed" };
      if (event.status === "dead_letter") return { eventId, status: "dead_letter", attempts: event.attempts };

      const now = new Date();
      if (event.availableAt.getTime() > now.getTime()) {
        return { eventId, status: "not_ready", attempts: event.attempts };
      }
      if (event.status === "processing" && !isStaleOutboxLock(event.lockedAt, now)) {
        return { eventId, status: "locked", attempts: event.attempts };
      }

      const handlers = handlersForEvent(event.eventType);
      if (!handlers.length) throw new Error("OUTBOX_EVENT_TYPE_UNSUPPORTED");
      await tx.update(outbox).set({ status: "processing", lockedAt: now, lastError: null })
        .where(eq(outbox.id, eventId));

      for (const handler of handlers) {
        const [delivery] = await tx.select({ id: eventDeliveries.id }).from(eventDeliveries).where(and(
          eq(eventDeliveries.eventId, event.id),
          eq(eventDeliveries.handler, handler),
        )).limit(1);
        if (delivery) continue;
        await runOutboxHandler(tx, event, handler);
        await tx.insert(eventDeliveries).values({
          id: randomUUID(),
          eventId: event.id,
          handler,
          deliveredAt: now,
          stateCode: event.stateCode,
          districtCode: event.districtCode,
          blockCode: event.blockCode,
          gpCode: event.gpCode,
          villageCode: event.villageCode,
        });
      }

      await tx.update(outbox).set({
        status: "processed",
        processedAt: now,
        lockedAt: null,
        lastError: null,
      }).where(eq(outbox.id, eventId));
      return { eventId, status: "processed", attempts: event.attempts, handlerCount: handlers.length };
    });
  } catch (error) {
    const result = await recordFailure(eventId, error);
    if (result.status === "retry_scheduled" || result.status === "dead_letter") {
      log.error("outbox event processing failed", {
        eventId,
        attempts: result.attempts,
        deadLetter: result.status === "dead_letter",
        error: errorText(error),
      });
    }
    return result;
  }
}

/** Processes a bounded, FIFO batch; one bad event does not block the batch. */
export async function processOutboxEvents(limit?: number): Promise<OutboxBatchResult> {
  const db = getDb();
  const boundedLimit = normalizeOutboxLimit(limit);
  const now = new Date();
  const staleBefore = new Date(now.getTime() - OUTBOX_LOCK_TIMEOUT_MS);
  const rows = await db.select({ id: outbox.id }).from(outbox).where(or(
    and(eq(outbox.status, "pending"), lte(outbox.availableAt, now)),
    and(
      eq(outbox.status, "processing"),
      lte(outbox.availableAt, now),
      or(isNull(outbox.lockedAt), lte(outbox.lockedAt, staleBefore)),
    ),
  )).orderBy(asc(outbox.availableAt), asc(outbox.createdAt)).limit(boundedLimit);

  const summary: OutboxBatchResult = {
    selected: rows.length,
    processed: 0,
    retries: 0,
    deadLetters: 0,
    skipped: 0,
    results: [],
  };
  for (const row of rows) {
    try {
      const result = await processOutboxEvent(row.id);
      summary.results.push(result);
      if (result.status === "processed") summary.processed += 1;
      else if (result.status === "retry_scheduled") summary.retries += 1;
      else if (result.status === "dead_letter") summary.deadLetters += 1;
      else summary.skipped += 1;
    } catch (error) {
      // Usually a failure to read/update the event itself, rather than a domain
      // handler error. Keep draining independent events and let the scheduler
      // record the batch-level failure through its logs.
      summary.retries += 1;
      summary.results.push({ eventId: row.id, status: "retry_scheduled" });
      log.error("outbox event failure could not be recorded", { eventId: row.id, error: errorText(error) });
    }
  }
  return summary;
}
