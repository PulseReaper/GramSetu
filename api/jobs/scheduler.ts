import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { jobRuns } from "@db/schema";
import { cleanupOtpChallenges } from "../auth/otp-service";
import { log } from "../lib/logger";
import { getDb } from "../queries/connection";
import { processNotifications } from "./notification-processor";
import { processOutboxEvents } from "./outbox-processor";
import { ensureDashboardRollupRows, refreshDashboardRollups } from "./rollup";

const OUTBOX_INTERVAL_MS = 60_000;
const NOTIFICATION_INTERVAL_MS = 60_000;
const OTP_CLEANUP_INTERVAL_MS = 6 * 60 * 60_000;
const ROLLUP_INTERVAL_MS = 15 * 60_000;

const timers: NodeJS.Timeout[] = [];
const running = new Set<string>();

function errorText(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).replaceAll(/\s+/g, " ").slice(0, 2000);
}

async function trackedJob(jobName: string, task: () => Promise<number>): Promise<void> {
  const db = getDb();
  const id = randomUUID();
  await db.insert(jobRuns).values({
    id,
    jobName,
    status: "running",
    startedAt: new Date(),
    processedCount: 0,
    stateCode: "21",
  });
  try {
    const processedCount = await task();
    await db.update(jobRuns).set({ status: "completed", finishedAt: new Date(), processedCount, error: null })
      .where(eq(jobRuns.id, id));
  } catch (error) {
    await db.update(jobRuns).set({
      status: "failed",
      finishedAt: new Date(),
      error: errorText(error),
    }).where(eq(jobRuns.id, id));
    throw error;
  }
}

function runSafely(jobName: string, task: () => Promise<number>): void {
  if (running.has(jobName)) {
    log.warn("background job skipped because previous run is active", { jobName });
    return;
  }
  running.add(jobName);
  void trackedJob(jobName, task)
    .catch((error) => {
      log.error("background job failed", { jobName, error: errorText(error) });
    })
    .finally(() => running.delete(jobName));
}

function every(intervalMs: number, callback: () => void): void {
  const timer = setInterval(callback, intervalMs);
  timer.unref();
  timers.push(timer);
}

/** Idempotent registration for the Node server; timers never keep it alive. */
export function startBackgroundJobs(): void {
  if (timers.length) return;
  every(OUTBOX_INTERVAL_MS, () => runSafely("outbox.process", async () => {
    const result = await processOutboxEvents(50);
    return result.processed + result.retries + result.deadLetters;
  }));
  every(NOTIFICATION_INTERVAL_MS, () => runSafely("notification.process", async () => {
    const result = await processNotifications(50);
    return result.sent + result.failed + result.unconfigured;
  }));
  every(OTP_CLEANUP_INTERVAL_MS, () => runSafely("otp.cleanup", () => cleanupOtpChallenges()));
  every(ROLLUP_INTERVAL_MS, () => runSafely("dashboard.rollup-refresh", async () => {
    await ensureDashboardRollupRows();
    return refreshDashboardRollups();
  }));
}

export function stopBackgroundJobs(): void {
  for (const timer of timers.splice(0)) clearInterval(timer);
}
