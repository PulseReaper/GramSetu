import { and, asc, eq } from "drizzle-orm";
import { alerts, notifications } from "@db/schema";
import { getDb } from "../queries/connection";

type Notification = typeof notifications.$inferSelect;
type NotificationChannel = Notification["channel"];

export type NotificationProcessStatus =
  | "sent"
  | "failed"
  | "unconfigured"
  | "already_processed"
  | "not_found"
  | "locked";

export interface NotificationResult {
  notificationId: string;
  status: NotificationProcessStatus;
  reason?: string;
}

export interface NotificationBatchResult {
  selected: number;
  sent: number;
  failed: number;
  unconfigured: number;
  skipped: number;
  results: NotificationResult[];
}

export interface NotificationDisposition {
  status: "sent" | "failed" | "unconfigured";
  reason?: string;
}

/** Pure delivery policy: only a persisted in-app alert counts as delivered. */
export function notificationDisposition(
  channel: NotificationChannel,
  alertExists: boolean,
): NotificationDisposition {
  if (channel === "in_app") {
    return alertExists
      ? { status: "sent" }
      : { status: "failed", reason: "IN_APP_ALERT_NOT_FOUND" };
  }
  return { status: "unconfigured", reason: `${channel.toUpperCase()}_PROVIDER_NOT_CONFIGURED` };
}

export function normalizeNotificationLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isFinite(limit)) return 25;
  return Math.min(100, Math.max(1, Math.floor(limit)));
}

function correspondingAlertId(notification: Notification): string {
  const linked = notification.payloadJson.alertId;
  // Explicit alertId supports fan-out; the id fallback also supports compact
  // one-alert/one-notification producers without weakening the existence check.
  return typeof linked === "string" && linked.trim() ? linked.trim() : notification.id;
}

/** Atomically locks and resolves one notification; concurrent workers skip active locks. */
export async function processNotification(notificationId: string): Promise<NotificationResult> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [notification] = await tx.select().from(notifications)
      .where(eq(notifications.id, notificationId)).limit(1).for("update", { skipLocked: true });
    if (!notification) {
      const [existing] = await tx.select({ id: notifications.id }).from(notifications)
        .where(eq(notifications.id, notificationId)).limit(1);
      return { notificationId, status: existing ? "locked" : "not_found" };
    }
    if (notification.status !== "queued") {
      return { notificationId, status: "already_processed" };
    }

    let disposition: NotificationDisposition;
    if (notification.channel === "in_app") {
      const [alert] = await tx.select({ id: alerts.id }).from(alerts)
        .where(eq(alerts.id, correspondingAlertId(notification))).limit(1).for("update");
      disposition = notificationDisposition(notification.channel, Boolean(alert));
    } else {
      disposition = notificationDisposition(notification.channel, false);
    }

    const now = new Date();
    await tx.update(notifications).set({
      status: disposition.status,
      providerMessageId: null,
      failureReason: disposition.reason ?? null,
      sentAt: disposition.status === "sent" ? now : null,
    }).where(and(eq(notifications.id, notificationId), eq(notifications.status, "queued")));
    return {
      notificationId,
      status: disposition.status,
      ...(disposition.reason ? { reason: disposition.reason } : {}),
    };
  });
}

/** Processes a bounded FIFO batch. Selection is unlocked; each row is claimed with SKIP LOCKED. */
export async function processNotifications(limit?: number): Promise<NotificationBatchResult> {
  const db = getDb();
  const rows = await db.select({ id: notifications.id }).from(notifications)
    .where(eq(notifications.status, "queued"))
    .orderBy(asc(notifications.createdAt), asc(notifications.id))
    .limit(normalizeNotificationLimit(limit));
  const summary: NotificationBatchResult = {
    selected: rows.length,
    sent: 0,
    failed: 0,
    unconfigured: 0,
    skipped: 0,
    results: [],
  };

  for (const row of rows) {
    const result = await processNotification(row.id);
    summary.results.push(result);
    if (result.status === "sent") summary.sent += 1;
    else if (result.status === "failed") summary.failed += 1;
    else if (result.status === "unconfigured") summary.unconfigured += 1;
    else summary.skipped += 1;
  }
  return summary;
}
