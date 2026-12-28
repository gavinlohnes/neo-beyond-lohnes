import { describe, expect, it } from "vitest";
import { runCuePayload } from "../src/application/runCueBridge";
import { DEFAULT_RUN_CUE_PREFS } from "../src/application/runCuePrefs";
import type { RunningSession } from "../src/domain/common/types";
import { parseRunningSession } from "../src/persistence/runningSessionValidation";
import { runningCueTimeline } from "../src/domain/workout/runningCues";
import { describeFastPace, runningFastPace, type PaceWorkout } from "../src/domain/workout/runningPace";
import {
  defaultRunningPlanVersion, describeRunningRunType, longestRunInWeek, nextRunningPosition, RUNNING_PLAN_PHASE_TWO,
  startPhaseTwoWeekForMinutes, timedPartStart, validateRunningPlanVersion,
} from "../src/domain/workout/runningPlan";

const plan = defaultRunningPlanVersion("SPECIFIC");
const fastSeconds = (week: number) => RUNNING_PLAN_PHASE_TWO.weeks[week - 1]!.flat().filter((s) => s.effort === "FAST").reduce((t, s) => t + s.seconds, 0);

describe("TDP-1 phase two's plan", () => {
  it("is eight usable weeks after the nine, and the easy run grows by 10% a week or less outside the lighter weeks", () => {
    expect(validateRunningPlanVersion(plan)).toBeNull();
    expect(plan.weeks).toHaveLength(17);
    const easy = RUNNING_PLAN_PHASE_TWO.weeks.map((runs) => runs[0]!.find((s) => s.kind === "RUN")!.seconds);
    const full = [0, 1, 2, 4, 5, 6].map((i) => easy[i]!);
    full.slice(1).forEach((s, i) => { expect(s / full[i]!).toBeGreaterThanOrEqual(1); expect(s / full[i]!).toBeLessThanOrEqual(1.1); });
    expect(easy[3]).toBeLessThan(easy[2]!);
    expect(easy[7]).toBeLessThan(easy[6]!);
    expect(fastSeconds(4)).toBeLessThan(fastSeconds(3));
  });

  it("goes past the optional steady run at two runs a week, never at three, and keeps a run he added", () => {
    expect(nextRunningPosition(plan, { week: 10, run: 2 })).toEqual({ week: 11, run: 1 });
    expect(nextRunningPosition({ ...plan, runsPerWeek: 3 }, { week: 10, run: 2 })).toEqual({ week: 10, run: 3 });
    expect(nextRunningPosition(plan, { week: 9, run: 2 })).toEqual({ week: 9, run: 3 });
    const added = structuredClone(plan);
    added.weeks[9]!.push(added.weeks[9]![0]!);
    expect(nextRunningPosition(added, { week: 10, run: 2 })).toEqual({ week: 10, run: 4 });
    expect(nextRunningPosition(plan, { week: 17, run: 2 })).toBeNull();
  });

  it("starts at a week whose runs he can do, never at the check", () => {
    expect([0, 30, 35, 40, 90].map((min) => startPhaseTwoWeekForMinutes(plan, min))).toEqual([10, 10, 11, 15, 16]);
    expect(longestRunInWeek(plan, 15)).toBeLessThanOrEqual(40 * 60);
  });

  it("says fast, easy and steady in the cues, with the same cue kinds, and has no halfway in the check", () => {
    const cues = runningCueTimeline(plan.weeks[9]![1]!);
    expect(cues.slice(0, 4).map((c) => [c.cue, c.text])).toEqual([
      ["WARMUP", "Warm-up walk, 5 minutes"], ["RUN", "Easy jog for 5 minutes"], ["RUN", "Fast for 1 minute"], ["RUN", "Easy jog for 1 minute 30 seconds"],
    ]);
    expect(cues.filter((c) => c.cue === "HALFWAY")).toHaveLength(1);
    const check = plan.weeks[16]![1]!;
    expect(runningCueTimeline(check).map((c) => c.cue)).toEqual(["WARMUP", "RUN", "RUN", "FINISH"]);
    // Edited to hold two timed parts, it's timed from the one he tapped in, as the live clock shows it.
    const two = [{ kind: "WARMUP", seconds: 300 }, { kind: "RUN", seconds: 300, effort: "TIMED" }, { kind: "RUN", seconds: 1500, effort: "TIMED" }] as const;
    expect([timedPartStart(two), timedPartStart(two, 600), timedPartStart(two, 1020)]).toEqual([300, 300, 600]);
    expect([timedPartStart(check), describeRunningRunType(check), describeRunningRunType(plan.weeks[0]![0]!)]).toEqual([600, "1.5-mile check", null]);
  });

  it("lets his own words for Run win, and stores each part's pace word with the run", () => {
    const segments = plan.weeks[9]![1]!;
    const session: RunningSession = {
      id: "s", beyondDayId: "d", schemaVersion: 1, kind: "PLAN_RUN", planId: "p", phase: "SPECIFIC", week: 10, run: 2, segments,
      status: "ACTIVE", startedAt: "2026-11-16T18:00:00.000Z", pausedMs: 0, completedSeconds: 0,
    };
    const texts = (words: object) => runCuePayload(session, runningCueTimeline(segments), { ...DEFAULT_RUN_CUE_PREFS, words }).cues.slice(1, 3).map((c) => c.text);
    expect(texts({})).toEqual(["Easy jog for 5 minutes", "Fast for 1 minute"]);
    expect(texts({ RUN: "Go {minutes}" })).toEqual(["Go 5", "Go 1"]);
    expect(parseRunningSession(session)!.segments).toEqual(segments);
    // A pace word from a newer version is dropped, not the run.
    const newer = { ...session, segments: [{ kind: "RUN", seconds: 60, effort: "HILL" }] };
    expect(parseRunningSession(newer)!.segments).toEqual([{ kind: "RUN", seconds: 60 }]);
  });
});

describe("TDP-1 pace words", () => {
  const now = new Date("2026-11-16T18:00:00Z");
  const garmin = (over: Partial<PaceWorkout> = {}): PaceWorkout => ({
    kind: "RUN", startTime: "2026-11-10T18:00:00Z", endTime: "2026-11-10T18:20:00Z", distanceMeters: 3218.688, averageSpeedMetersPerSecond: null, ...over,
  });
  it("comes from his target first, then his quickest recent Garmin run, else nothing", () => {
    expect(describeFastPace(runningFastPace(720, [garmin()], now)!)).toBe("Fast is about 8:00 a mile, your 1.5-mile target's pace.");
    expect(describeFastPace(runningFastPace(undefined, [garmin(), garmin({ endTime: "2026-11-10T18:24:00Z" })], now)!))
      .toBe("Fast is about 10:00 a mile or a touch quicker, from your quickest recent Garmin run.");
    expect(runningFastPace(undefined, [], now)).toBeNull();
  });
  it("leaves out walks, hidden, old, short and unmeasured workouts, and reads his own kind fix", () => {
    const rows = [
      garmin({ kind: "WALK" }), garmin({ edit: { hidden: true } }), garmin({ startTime: "2026-08-01T18:00:00Z", endTime: "2026-08-01T18:20:00Z" }),
      garmin({ distanceMeters: 800 }), garmin({ distanceMeters: null, averageSpeedMetersPerSecond: 3 }), garmin({ averageSpeedMetersPerSecond: 20 }),
    ];
    expect(runningFastPace(undefined, rows, now)).toBeNull();
    expect(runningFastPace(undefined, [garmin({ kind: "OTHER", edit: { kind: "RUN" } })], now)?.from).toBe("GARMIN");
  });
});
