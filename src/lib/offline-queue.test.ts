import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  apiFetchWithOfflineQueue,
  enqueueOfflineMutation,
  offlineQueueInternals,
  syncOfflineMutations,
} from "./offline-queue";

const payload = { waterSourceId: "source-1", idempotencyKey: "offline-test-key-1" };

beforeEach(async () => {
  await offlineQueueInternals.database.mutations.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("IndexedDB offline mutation queue", () => {
  it("deduplicates a retry and rejects reuse with a different payload", async () => {
    await enqueueOfflineMutation("/api/water/tests", "POST", payload);
    await enqueueOfflineMutation("/api/water/tests", "POST", payload);
    expect(await offlineQueueInternals.database.mutations.count()).toBe(1);
    await expect(enqueueOfflineMutation("/api/water/tests", "POST", {
      ...payload,
      waterSourceId: "source-2",
    })).rejects.toThrow("OFFLINE_IDEMPOTENCY_KEY_REUSED");
  });

  it("queues a network failure without claiming server delivery", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    const result = await apiFetchWithOfflineQueue("/api/water/tests", "POST", payload);
    expect(result).toMatchObject({ queued: true });
    const stored = await offlineQueueInternals.database.mutations.toArray();
    expect(stored).toHaveLength(1);
    expect(stored[0].status).toBe("queued");
  });

  it("queues immediately when the browser is already offline", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("navigator", { onLine: false });
    const result = await apiFetchWithOfflineQueue("/api/water/tests", "POST", payload);
    expect(result).toMatchObject({ queued: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await offlineQueueInternals.database.mutations.count()).toBe(1);
  });

  it("removes a mutation only after a successful server acknowledgement", async () => {
    await enqueueOfflineMutation("/api/water/tests", "POST", payload);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", {
      status: 200,
      headers: { "content-type": "application/json" },
    })));
    await expect(syncOfflineMutations()).resolves.toMatchObject({ sent: 1, remaining: 0 });
    expect(await offlineQueueInternals.database.mutations.count()).toBe(0);
  });

  it("retains rejected and unauthorized writes for resolution", async () => {
    await enqueueOfflineMutation("/api/water/tests", "POST", payload);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "INVALID_INPUT" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    })));
    await expect(syncOfflineMutations()).resolves.toMatchObject({ failed: 1, remaining: 1 });
    expect((await offlineQueueInternals.database.mutations.toArray())[0].status).toBe("failed");
  });
});
