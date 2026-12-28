import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { correctCheckIn, undoCheckInCorrection } from "../../src/application/checkInCorrectionCommands";
import { getLatestCheckIn } from "../../src/application/queries";
import { getCaveTonight } from "../../src/application/caveTonight";
import { getOrientation } from "../../src/application/orientation";
import type { StateCheckIn } from "../../src/domain/common/types";

/**
 * GRAYSON D1 (EVOLUTION-BACKLOG row D1; build order row 9): one check-in, one number. MESSAGES (TODAY's comms line,
 * read through getCaveTonight), TODAY's check-in card (todayRead's getLatestCheckIn) and ORIENT's CHECK-IN row all read
 * the same check-in: after he sends one, after he fixes it, and after he undoes the fix. Invented answers.
 */
const answers: Pick<StateCheckIn, "energy" | "stress" | "mood" | "soreness" | "alcoholUrge"> = { energy: 3, stress: 2, mood: 3, soreness: 1, alcoholUrge: 0 };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
  vi.setSystemTime(new Date(2026, 10, 23, 17, 0));
});
afterEach(() => { vi.useRealTimers(); });

async function energies(dayId: string) {
  const [card, messages, orient] = await Promise.all([getLatestCheckIn(dayId), getCaveTonight(), getOrientation()]);
  return { card: card?.energy, messages: messages.checkIn?.energy, orient: orient?.checkIn.state === "DONE" ? orient.checkIn.energy : undefined };
}

describe("D1 · MESSAGES, the check-in card and ORIENT read one check-in", () => {
  it("agree after a check-in, after a fix, and after the fix is undone", async () => {
    const day = await startDay();
    vi.setSystemTime(new Date(2026, 10, 24, 3, 57));
    const { checkIn } = await submitCheckIn(day.id, answers);
    expect(await energies(day.id)).toEqual({ card: 3, messages: 3, orient: 3 });

    vi.setSystemTime(new Date(2026, 10, 24, 4, 0));
    const fixed = await correctCheckIn(checkIn.id, { ...answers, energy: 4 as const });
    expect(fixed.status).toBe("CORRECTED");
    expect(await energies(day.id)).toEqual({ card: 4, messages: 4, orient: 4 });

    if (fixed.status !== "CORRECTED") return;
    await undoCheckInCorrection(fixed.correctionEventId);
    expect(await energies(day.id)).toEqual({ card: 3, messages: 3, orient: 3 });
  });

  it("a second check-in later in the day replaces the first on all three", async () => {
    const day = await startDay();
    vi.setSystemTime(new Date(2026, 10, 24, 3, 57));
    await submitCheckIn(day.id, answers);
    vi.setSystemTime(new Date(2026, 10, 24, 4, 1));
    await submitCheckIn(day.id, { ...answers, energy: 4 as const });
    expect(await energies(day.id)).toEqual({ card: 4, messages: 4, orient: 4 });
  });
});
