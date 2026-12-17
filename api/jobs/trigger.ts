import { log } from "../lib/logger";
import { processOutboxEvent } from "./outbox-processor";

/** Runs the committed event before the write response without hiding the saved write on handler failure. */
export async function triggerOutboxAfterWrite(eventId: string): Promise<void> {
  try {
    await processOutboxEvent(eventId);
  } catch (error) {
    log.error("immediate outbox processing failed", {
      eventId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
