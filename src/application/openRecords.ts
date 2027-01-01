import { db } from "../persistence/db";

/** Waits between the tries: Chrome sometimes fails to open storage once and opens it a moment later. */
const RETRY_AFTER_MS = [300, 1_000] as const;

export type OpenRecordsResult = { open: true } | { open: false; reason: string };

/**
 * GRAYSON-DATA-WONT-OPEN-001 (EVOLUTION-BACKLOG R8): can his records be opened at all? Every screen treats a failed
 * read as "nothing there", so a phone whose storage won't open would look like one with no records. Opens only: it
 * never deletes, repairs or clears anything. `reason` is the browser's own error name, for the screen's small print;
 * `onRetry` fires at each failed try that will be tried again.
 */
export async function openRecords(onRetry: () => void = () => {}, waits: readonly number[] = RETRY_AFTER_MS): Promise<OpenRecordsResult> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await db.open();
      return { open: true };
    } catch (error) {
      if (attempt >= waits.length) return { open: false, reason: error instanceof Error && error.name ? error.name : "Unknown" };
      onRetry();
      await new Promise((resolve) => setTimeout(resolve, waits[attempt]));
    }
  }
}
