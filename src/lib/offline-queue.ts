import Dexie, { type Table } from "dexie";
import { ApiError, apiFetch } from "./api";

export interface OfflineMutation {
  id?: number;
  queueKey: string;
  path: string;
  method: "POST" | "PATCH";
  body: string;
  createdAt: string;
  attempts: number;
  status: "queued" | "failed";
  lastError?: string;
}

export interface OfflineQueueResult {
  queued: true;
  queueKey: string;
}

export interface OfflineSyncResult {
  sent: number;
  failed: number;
  remaining: number;
}

class OfflineDatabase extends Dexie {
  mutations!: Table<OfflineMutation, number>;

  constructor() {
    super("gramsetu-offline-mutations");
    this.version(1).stores({
      mutations: "++id,&queueKey,status,createdAt",
    });
  }
}

const database = new OfflineDatabase();
const changeListeners = new Set<() => void>();
let cachedPendingCount = 0;
let refreshVersion = 0;
let activeSync: Promise<OfflineSyncResult> | null = null;
let started = false;

function emitChange(): void {
  for (const listener of changeListeners) listener();
}

export async function refreshOfflinePendingCount(): Promise<number> {
  const version = ++refreshVersion;
  const count = await database.mutations.where("status").anyOf("queued", "failed").count();
  if (version === refreshVersion) {
    cachedPendingCount = count;
    emitChange();
  }
  return count;
}

export function subscribeOfflineQueue(listener: () => void): () => void {
  changeListeners.add(listener);
  void refreshOfflinePendingCount().catch(() => undefined);
  return () => changeListeners.delete(listener);
}

export function offlinePendingSnapshot(): number {
  return cachedPendingCount;
}

export async function enqueueOfflineMutation(
  path: string,
  method: "POST" | "PATCH",
  payload: Record<string, unknown>,
): Promise<OfflineQueueResult> {
  if (!path.startsWith("/api/") || path.includes("://")) throw new Error("INVALID_OFFLINE_PATH");
  const idempotencyKey = payload.idempotencyKey;
  if (typeof idempotencyKey !== "string" || idempotencyKey.trim().length < 8) {
    throw new Error("OFFLINE_IDEMPOTENCY_KEY_REQUIRED");
  }
  const body = JSON.stringify(payload);
  const queueKey = `${method}:${path}:${idempotencyKey}`;
  const existing = await database.mutations.where("queueKey").equals(queueKey).first();
  if (existing && existing.body !== body) throw new Error("OFFLINE_IDEMPOTENCY_KEY_REUSED");
  if (!existing) {
    await database.mutations.add({
      queueKey,
      path,
      method,
      body,
      createdAt: new Date().toISOString(),
      attempts: 0,
      status: "queued",
    });
  } else if (existing.status === "failed") {
    await database.mutations.update(existing.id!, { status: "queued", lastError: undefined });
  }
  await refreshOfflinePendingCount();
  return { queued: true, queueKey };
}

export function isNetworkFailure(error: unknown): boolean {
  return error instanceof TypeError || (typeof navigator !== "undefined" && !navigator.onLine);
}

export async function apiFetchWithOfflineQueue<T>(
  path: string,
  method: "POST" | "PATCH",
  payload: Record<string, unknown>,
): Promise<T | OfflineQueueResult> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return enqueueOfflineMutation(path, method, payload);
  }
  try {
    return await apiFetch<T>(path, { method, body: JSON.stringify(payload) });
  } catch (error) {
    if (!isNetworkFailure(error)) throw error;
    return enqueueOfflineMutation(path, method, payload);
  }
}

export async function syncOfflineMutations(retryFailed = false): Promise<OfflineSyncResult> {
  if (activeSync) return activeSync;
  activeSync = (async () => {
    const statuses = retryFailed ? ["queued", "failed"] : ["queued"];
    const pending = await database.mutations.where("status").anyOf(statuses).sortBy("id");
    let sent = 0;
    let failed = 0;
    for (const mutation of pending) {
      try {
        await apiFetch(mutation.path, { method: mutation.method, body: mutation.body });
        await database.mutations.delete(mutation.id!);
        sent += 1;
      } catch (error) {
        const status = error instanceof ApiError ? error.status : 0;
        const authenticationStopped = status === 401 || status === 403;
        const retryLater = isNetworkFailure(error) || status === 429 || status >= 500 || authenticationStopped;
        failed += retryLater ? 0 : 1;
        await database.mutations.update(mutation.id!, {
          attempts: mutation.attempts + 1,
          status: retryLater ? "queued" : "failed",
          lastError: error instanceof Error ? error.message : String(error),
        });
        if (retryLater) break;
      }
    }
    const remaining = await refreshOfflinePendingCount();
    return { sent, failed, remaining };
  })().finally(() => {
    activeSync = null;
    emitChange();
  });
  return activeSync;
}

export function startOfflineQueue(): () => void {
  if (started) return () => undefined;
  started = true;
  const online = () => {
    void syncOfflineMutations().catch(() => undefined);
  };
  window.addEventListener("online", online);
  void refreshOfflinePendingCount().catch(() => undefined);
  if (navigator.onLine) online();
  return () => {
    window.removeEventListener("online", online);
    started = false;
  };
}

export const offlineQueueInternals = { database };
