import { useSyncExternalStore } from "react";
import { offlinePendingSnapshot, subscribeOfflineQueue } from "../../lib/offline-queue";

export function usePendingOfflineMutations(): number {
  return useSyncExternalStore(subscribeOfflineQueue, offlinePendingSnapshot, () => 0);
}
