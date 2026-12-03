import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { endDay, recordRecommendation, setPlannedWork, startDay, submitCheckIn } from "../../src/application/commands";
import { getRecommendationHandoff, hasActivePlannedWork } from "../../src/application/queries";
import { completeRecoverySession, completeWorkout, logPastWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { removeWorkout, retimeWorkout, undoWorkoutFix } from "../../src/application/workoutFixCommands";
import { getCoachCards } from "../../src/application/coachCards";
import { getWorkoutEventsAsCounted } from "../../src/application/effectiveSessions";
import type { BeyondDay, Recommendation, StateCheckIn } from "../../src/domain/common/types";
import { db } from "../../src/persistence/db";

/**
 * GRAYSON-REMOVED-COUNTS-001 (L9d): a removed workout stops counting on TODAY's two checks (planned work resolved, an
 * accepted recommendation followed); a moved one counts on its new lived day; UNDO restores the old counting. Every
 * time is local, so the file runs the same in UTC and America/Chicago. November 2026: the 17th is a Tuesday.
 */
const CHEST = "machine-chest-press";
type CheckInInput = Omit<StateCheckIn, "id" | "beyondDayId" | "recordedAt" | "seq">;
const GREEN: CheckInInput = { energy: 4, stress: 2, mood: 4, soreness: 0, alcoholUrge: 0 };
const SORE: CheckInInput = { ...GREEN, energy: 3, stress: 3, mood: 3, soreness: 4 };
const at = (day: number, hour: number, minute = 0) => new Date(2026, 10, day, hour, minute);
const go = (d: Date) => vi.setSystemTime(d);
const iso = (d: Date) => d.toISOString();

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  go(at(17, 16, 30));
  localStorage.clear();
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => vi.useRealTimers());

/** The lived day starting `day` 16:30: planned work declared at 17:00 and a GREEN check-in, its recommendation accepted. */
async function plannedDay(day: number): Promise<{ day: BeyondDay; rec: Recommendation }> {
  go(at(day, 16, 30));
  const d = await startDay(at(day, 16, 30).toISOString());
  go(at(day, 17));
  await setPlannedWork(d.id, true);
  go(at(day, 17, 1));
  const { recommendation } = await submitCheckIn(d.id, GREEN);
  expect(recommendation.kind).toBe("EXECUTE_PLANNED_WORK");
  go(at(day, 17, 2));
  await recordRecommendation(d.id, recommendation);
  return { day: d, rec: recommendation };
}
/** A finished A workout on `dayId` from `day` `hour`:00 to :30, one chest press set. */
async function workout(dayId: string, day: number, hour = 18) {
  go(at(day, hour));
  const s = await startWorkout(dayId, "A", "STANDARD", { overrideConfirmed: true });
  go(at(day, hour, 1));
  await logSet(dayId, s.id, CHEST, 1, 135, 10);
  go(at(day, hour, 30));
  await completeWorkout(dayId, s.id, "STANDARD", "COMPLETED");
  return s;
}
/** What TODAY's checks say about one day, read whole so before and after compare field by field. */
async function counts(dayId: string, rec: Recommendation, now = new Date()) {
  return { planned: await hasActivePlannedWork(dayId), handoff: await getRecommendationHandoff(rec), cards: await getCoachCards(now) };
}
const endTue = async (tue: BeyondDay) => { go(at(18, 16, 29)); await endDay(tue.id); };

describe("GRAYSON-REMOVED-COUNTS-001 (L9d) removed workouts stop counting on TODAY", () => {
  it("1 and 2: REMOVE today brings planned work, the coach card and OPEN WORKOUT ON TRAIN back; UNDO and PUT IT BACK restore every value", async () => {
    const { day, rec } = await plannedDay(17);
    go(at(17, 17, 30));
    const before = await counts(day.id, rec, at(17, 22));
    expect(before.planned).toBe(true);
    expect(before.handoff).toBe("WORKOUT");

    const s = await workout(day.id, 17);
    const done = await counts(day.id, rec, at(17, 22));
    expect(done.planned).toBe(false);
    expect(done.handoff).toBeUndefined();

    go(at(17, 21));
    const removal = await removeWorkout(s.id);
    expect(await counts(day.id, rec, at(17, 22))).toEqual(before);

    await undoWorkoutFix(removal.fixEventId);
    expect(await counts(day.id, rec, at(17, 22))).toEqual(done);

    // Removed again later, then PUT IT BACK (the same undo of the newest removal).
    go(at(17, 21, 30));
    const again = await removeWorkout(s.id);
    expect(await counts(day.id, rec, at(17, 22))).toEqual(before);
    go(at(17, 21, 45));
    await undoWorkoutFix(again.fixEventId);
    expect(await counts(day.id, rec, at(17, 22))).toEqual(done);
  });

  it("3: a removal on a past day changes that day's checks and rewrites nothing stored", async () => {
    const { day: tue, rec } = await plannedDay(17);
    const s = await workout(tue.id, 17);
    await endTue(tue);
    go(at(18, 16, 30));
    await startDay(at(18, 16, 30).toISOString());
    go(at(18, 20));
    const stored = { recs: await db.recommendations.toArray(), decisions: await db.events.where("type").anyOf(["RECOMMENDATION_ACCEPTED", "RECOMMENDATION_DECLINED"]).toArray() };
    expect(await hasActivePlannedWork(tue.id)).toBe(false);
    await removeWorkout(s.id);
    expect(await hasActivePlannedWork(tue.id)).toBe(true);
    expect(await getRecommendationHandoff(rec)).toBe("WORKOUT");
    expect(await db.recommendations.toArray()).toEqual(stored.recs);
    expect(await db.events.where("type").anyOf(["RECOMMENDATION_ACCEPTED", "RECOMMENDATION_DECLINED"]).toArray()).toEqual(stored.decisions);
  });

  it("4: two workouts, one removed: the other still resolves planned work and still counts as followed", async () => {
    const { day, rec } = await plannedDay(17);
    const first = await workout(day.id, 17, 18);
    await workout(day.id, 17, 19);
    go(at(17, 21));
    await removeWorkout(first.id);
    expect(await hasActivePlannedWork(day.id)).toBe(false);
    expect(await getRecommendationHandoff(rec)).toBeUndefined();
  });

  it("5: a removed RECOVERY session brings OPEN RECOVERY ON TRAIN back for an accepted RECOVER", async () => {
    go(at(17, 16, 30));
    const day = await startDay(at(17, 16, 30).toISOString());
    go(at(17, 17));
    const { recommendation } = await submitCheckIn(day.id, SORE);
    expect(recommendation).toMatchObject({ kind: "RECOVER", suggestedCommand: "RECOVERY_SESSION" });
    await recordRecommendation(day.id, recommendation);
    expect(await getRecommendationHandoff(recommendation)).toBe("RECOVERY");
    go(at(17, 18));
    const s = await startWorkout(day.id, null, "RECOVERY");
    go(at(17, 18, 20));
    await completeRecoverySession(day.id, s.id, 20);
    expect(await getRecommendationHandoff(recommendation)).toBeUndefined();
    go(at(17, 19));
    const removal = await removeWorkout(s.id);
    expect(await getRecommendationHandoff(recommendation)).toBe("RECOVERY");
    await undoWorkoutFix(removal.fixEventId);
    expect(await getRecommendationHandoff(recommendation)).toBeUndefined();
  });

  it("6 and 7: moved off Tuesday it stops resolving Tuesday; moved onto Wednesday after the declaration it resolves Wednesday", async () => {
    const { day: tue, rec: tueRec } = await plannedDay(17);
    const s = await workout(tue.id, 17);
    await endTue(tue);
    const { day: wed, rec: wedRec } = await plannedDay(18);
    expect(await hasActivePlannedWork(wed.id)).toBe(true);
    go(at(18, 20));
    await retimeWorkout(s.id, { beyondDayId: wed.id, startedAt: iso(at(18, 18)), endedAt: iso(at(18, 18, 40)) });
    expect(await hasActivePlannedWork(tue.id)).toBe(true);
    expect(await getRecommendationHandoff(tueRec)).toBe("WORKOUT");
    expect(await hasActivePlannedWork(wed.id)).toBe(false);
    expect(await getRecommendationHandoff(wedRec)).toBeUndefined();
  });

  it("7: moved onto Wednesday but finished before the declaration: neither resolves nor counts as followed", async () => {
    const { day: tue } = await plannedDay(17);
    const s = await workout(tue.id, 17);
    await endTue(tue);
    const { day: wed, rec: wedRec } = await plannedDay(18);
    go(at(18, 20));
    await retimeWorkout(s.id, { beyondDayId: wed.id, startedAt: iso(at(18, 16, 35)), endedAt: iso(at(18, 16, 55)) });
    expect(await hasActivePlannedWork(wed.id)).toBe(true);
    expect(await getRecommendationHandoff(wedRec)).toBe("WORKOUT");
  });

  it("8: moved earlier within the same day, before the declaration: it no longer resolves it", async () => {
    const { day, rec } = await plannedDay(17);
    const s = await workout(day.id, 17);
    go(at(17, 21));
    await retimeWorkout(s.id, { beyondDayId: day.id, startedAt: iso(at(17, 16, 35)), endedAt: iso(at(17, 16, 55)) });
    expect(await hasActivePlannedWork(day.id)).toBe(true);
    expect(await getRecommendationHandoff(rec)).toBe("WORKOUT");
  });

  it("ties: a moved ending at the declaration's exact instant resolves it; a moved start at issuedAt counts as started", async () => {
    const { day, rec } = await plannedDay(17);
    const s = await workout(day.id, 17);
    go(at(17, 21));
    const declaredAt = (await db.events.where("type").equals("PLANNED_WORK_SET").first())!.occurredAt;
    await retimeWorkout(s.id, { beyondDayId: day.id, startedAt: iso(new Date(Date.parse(declaredAt) - 60_000)), endedAt: declaredAt });
    expect(await hasActivePlannedWork(day.id)).toBe(false);
    await retimeWorkout(s.id, { beyondDayId: day.id, startedAt: rec.issuedAt, endedAt: iso(new Date(Date.parse(rec.issuedAt) + 60_000)) });
    expect(await getRecommendationHandoff(rec)).toBeUndefined();
  });

  it("9: moved then removed, removal wins; UNDO of the removal with the move standing counts it on the moved day", async () => {
    const { day: tue, rec: tueRec } = await plannedDay(17);
    const s = await workout(tue.id, 17);
    await endTue(tue);
    const { day: wed, rec: wedRec } = await plannedDay(18);
    go(at(18, 20));
    await retimeWorkout(s.id, { beyondDayId: wed.id, startedAt: iso(at(18, 18)), endedAt: iso(at(18, 18, 40)) });
    go(at(18, 20, 5));
    const removal = await removeWorkout(s.id);
    expect(await hasActivePlannedWork(wed.id)).toBe(true);
    expect(await hasActivePlannedWork(tue.id)).toBe(true);
    expect(await getRecommendationHandoff(wedRec)).toBe("WORKOUT");
    await undoWorkoutFix(removal.fixEventId);
    expect(await hasActivePlannedWork(wed.id)).toBe(false);
    expect(await getRecommendationHandoff(wedRec)).toBeUndefined();
    expect(await hasActivePlannedWork(tue.id)).toBe(true);
    expect(await getRecommendationHandoff(tueRec)).toBe("WORKOUT");
  });

  it("10: a back-logged workout (L9c), then removed, stops counting like any other", async () => {
    const { day, rec } = await plannedDay(17);
    go(at(17, 21));
    const { sessionId } = await logPastWorkout({
      beyondDayId: day.id, templateId: "A", startedAt: iso(at(17, 18)), endedAt: iso(at(17, 18, 40)),
      exercises: [{ exerciseId: CHEST, name: "Machine Chest Press", sets: [{ weight: 135, reps: 10 }] }],
    }, at(17, 21));
    expect(await hasActivePlannedWork(day.id)).toBe(false);
    expect(await getRecommendationHandoff(rec)).toBeUndefined();
    go(at(17, 21, 5));
    await removeWorkout(sessionId);
    expect(await hasActivePlannedWork(day.id)).toBe(true);
    expect(await getRecommendationHandoff(rec)).toBe("WORKOUT");
  });

  it("11: with no fixes the day's events come back unchanged, and both checks read as before", async () => {
    const { day, rec } = await plannedDay(17);
    await workout(day.id, 17);
    const events = await db.events.where("beyondDayId").equals(day.id).toArray();
    expect(await getWorkoutEventsAsCounted(day.id, events)).toEqual(events);
    expect(await hasActivePlannedWork(day.id)).toBe(false);
    expect(await getRecommendationHandoff(rec)).toBeUndefined();
  });

  it("12: a live workout counts exactly as before, while another workout's fix stands", async () => {
    const { day, rec } = await plannedDay(17);
    const first = await workout(day.id, 17, 18);
    go(at(17, 19));
    await removeWorkout(first.id);
    expect(await getRecommendationHandoff(rec)).toBe("WORKOUT");
    go(at(17, 20));
    await startWorkout(day.id, "B", "STANDARD", { overrideConfirmed: true });
    expect(await getRecommendationHandoff(rec)).toBeUndefined();
    expect(await hasActivePlannedWork(day.id)).toBe(true);
  });
});
