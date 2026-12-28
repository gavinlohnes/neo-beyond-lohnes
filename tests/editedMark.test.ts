import { expect, it } from "vitest";
import { editedValues } from "../src/domain/editedMark";
import type { DomainEvent } from "../src/domain/common/types";

/** GRAYSON-EDITED-MARK-001: which values he fixed, each fix oldest first; Garmin's own updates don't count. */
let seq = 0;
const ev = (id: string, type: string, payload: object, at: string, source: "USER" | "SYSTEM" = "USER") =>
  ({ id, type, payload, occurredAt: at, recordedAt: at, source, seq: ++seq, beyondDayId: "d1", correlationId: id }) as unknown as DomainEvent;

it("marks a fixed weight, meal, run and photo, oldest fix first; ignores Garmin's update and an unfixed entry", () => {
  const events = [
    ev("w1", "BODYWEIGHT_LOGGED", { weightLbs: 204 }, "2026-11-10T18:00:00Z"),
    ev("w1c2", "BODYWEIGHT_LOG_CORRECTED", { originalEventId: "w1", supersedesEventId: "w1c1" }, "2026-11-10T19:30:00Z"),
    ev("w1c1", "BODYWEIGHT_LOG_CORRECTED", { originalEventId: "w1", supersedesEventId: "w1" }, "2026-11-10T19:00:00Z"),
    ev("s1", "SLEEP_LOGGED", { durationMinutes: 400 }, "2026-11-10T14:00:00Z"),
    ev("s1g", "SLEEP_LOG_CORRECTED", { originalEventId: "s1", supersedesEventId: "s1" }, "2026-11-10T15:00:00Z", "SYSTEM"),
    ev("m1", "MEAL_LOGGED", {}, "2026-11-10T17:00:00Z"),
    ev("m1c", "MEAL_LOG_CORRECTED", { originalEventId: "m1", supersedesEventId: "m1" }, "2026-11-10T17:10:00Z"),
    ev("r1", "RUNNING_SESSION_ENDED", { runningSessionId: "run-1" }, "2026-11-10T20:00:00Z"),
    ev("r1c", "RUNNING_SESSION_CORRECTED", { runningSessionId: "run-1" }, "2026-11-10T20:30:00Z"),
    ev("p1", "PROGRESS_PHOTO_ADDED", { photoId: "ph-1" }, "2026-11-10T21:00:00Z"),
    ev("p1c", "PROGRESS_PHOTO_CORRECTED", { photoId: "ph-1" }, "2026-11-10T21:05:00Z"),
    ev("x1", "SHOT_LOG_CORRECTED", { rootEventId: "missing", supersedesEventId: "missing" }, "2026-11-10T22:00:00Z"),
    ev("water", "WATER_LOGGED", { amountOz: 16 }, "2026-11-10T18:30:00Z"),
  ];
  const edited = editedValues(events);
  expect([...edited.keys()].sort()).toEqual(["m1", "p1", "r1", "w1"]);
  expect(edited.get("w1")).toMatchObject({ kind: "weight" });
  expect(edited.get("w1")!.fixes.map((f) => f.id)).toEqual(["w1c1", "w1c2"]);
  expect(edited.get("r1")!.kind).toBe("run");
  expect(edited.get("p1")!.kind).toBe("photo");
  expect(edited.has("s1")).toBe(false);
  expect(edited.has("water")).toBe(false);
});
