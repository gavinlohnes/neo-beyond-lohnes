import { db } from "../persistence/db";
import { blockReviewSavedSchema, parseBlockReviewSaved } from "../persistence/trainingBlockValidation";
import type { BlockReviewSavedPayload } from "../domain/workout/trainingBlock";
import { newId } from "./commands";
import { logIntentEvent } from "./intentCommands";
import { writeAtomically } from "./atomicWrite";

export interface SavedBlockReview {
  eventId: string;
  payload: BlockReviewSavedPayload;
}

async function latestReviews() {
  const events = await db.events.where("type").equals("BLOCK_REVIEW_SAVED").toArray();
  const latest = new Map<string, SavedBlockReview>();
  for (const event of events.filter((row) => row.source === "USER")
    .sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0) || a.recordedAt.localeCompare(b.recordedAt))) {
    const payload = parseBlockReviewSaved(event.payload);
    if (payload) latest.set(payload.blockStartDate, { eventId: event.id, payload });
  }
  return latest;
}

export async function getSavedBlockReview(blockStartDate: string) {
  return (await latestReviews()).get(blockStartDate);
}

export async function listBlockReviews() {
  return [...(await latestReviews()).values()].filter(({ payload }) => !payload.removed)
    .sort((a, b) => b.payload.blockStartDate.localeCompare(a.payload.blockStartDate));
}

type ReviewDraft = Omit<BlockReviewSavedPayload, "commandId">;

async function writeReview(draft: ReviewDraft): Promise<SavedBlockReview> {
  const commandId = newId();
  const payload = blockReviewSavedSchema.parse({ ...draft, commandId });
  const eventId = await logIntentEvent("BLOCK_REVIEW_SAVED", payload, "USER", commandId, {}, payload.undoesEventId);
  return { eventId, payload };
}

export function updateBlockReview(
  base: ReviewDraft,
  expected: string | undefined,
  edit: (current: ReviewDraft) => ReviewDraft | Promise<ReviewDraft>,
  tables: readonly string[] = [],
): Promise<SavedBlockReview> {
  return writeAtomically(tables, async () => {
    const latest = await getSavedBlockReview(base.blockStartDate);
    if (latest?.eventId !== expected) throw new Error("This review changed. Reopen it to see the latest version.");
    const current = latest?.payload ?? base;
    return writeReview(await edit(current));
  });
}
