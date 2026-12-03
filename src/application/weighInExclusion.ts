import { z } from "zod";
import { db } from "../persistence/db";
import { logEvent, newId } from "./commands";
import { writeAtomically } from "./atomicWrite";

const exclusionSchema = z.object({ commandId: z.string().min(1), loggedEventId: z.string().min(1), excluded: z.boolean() }).strict();

async function marks() {
  const events = await db.events.where("type").equals("BODYWEIGHT_EXCLUDED_SET").toArray();
  const newest = new Map<string, { eventId: string; dayId: string; excluded: boolean }>();
  for (const event of events.sort((a, b) => a.recordedAt.localeCompare(b.recordedAt) || (a.seq ?? 0) - (b.seq ?? 0))) {
    const parsed = exclusionSchema.safeParse(event.payload);
    if (parsed.success && event.beyondDayId) newest.set(parsed.data.loggedEventId, { eventId: event.id, dayId: event.beyondDayId, excluded: parsed.data.excluded });
  }
  return newest;
}

export async function getWeighInExclusions() { return marks(); }

/** Mark the original record, so corrections keep the operator's choice. */
export async function setWeighInExcluded(loggedEventId: string, excluded: boolean): Promise<{ undo: () => Promise<boolean> }> {
  return writeAtomically([], async () => {
    const root = await db.events.get(loggedEventId);
    if (root?.type !== "BODYWEIGHT_LOGGED" || !root.beyondDayId) throw new Error("That weigh-in is unavailable.");
    const dayId = root.beyondDayId;
    const prior = (await marks()).get(loggedEventId)?.excluded ?? false;
    async function set(value: boolean) {
      const commandId = newId();
      return logEvent(dayId, "BODYWEIGHT_EXCLUDED_SET", exclusionSchema.parse({ commandId, loggedEventId, excluded: value }), "USER", commandId);
    }
    const written = await set(excluded);
    return { undo: () => writeAtomically([], async () => {
      if ((await marks()).get(loggedEventId)?.eventId !== written) return false;
      await set(prior);
      return true;
    }) };
  });
}
