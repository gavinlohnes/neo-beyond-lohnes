import { describe, expect, it } from "vitest";
import { effectiveSleep, effectiveSleeps, ownTimesProblem, sleepDurations, sleepMarks, type ExternalSleepRevision, type GarminSleepOverridePayload } from "../src/domain/health/sleepImport";
import { parseGarminSleepOverridePayload } from "../src/persistence/garminSleepOverrideValidation";

const own = { startTime: "2026-10-18T08:00:00Z", endTime: "2026-10-18T13:00:00Z", asleepMinutes: 270 };
const revision = (key: string): ExternalSleepRevision => ({
  id: `r-${key}`, recordKey: key, sourceVersion: "2026-10-18T12:00:00Z", importedAt: "2026-10-18T12:00:00Z", receiptId: "x", associatedDayId: null,
  evidence: { id: key, dataOriginPackage: "com.garmin.android.apps.connectmobile", lastModifiedTime: "2026-10-18T12:00:00Z",
    startTime: "2026-10-18T07:00:00Z", endTime: "2026-10-18T13:00:00Z", startZoneOffsetSeconds: null, endZoneOffsetSeconds: null,
    stages: [{ startTime: "2026-10-18T07:00:00Z", endTime: "2026-10-18T13:00:00Z", type: "LIGHT" }] },
});
const row = (eventId: string, payload: Partial<GarminSleepOverridePayload>) =>
  ({ eventId, payload: { commandId: eventId, recordKey: "a", sourceVersion: "v1", mode: "SET_ASIDE", ...payload } as GarminSleepOverridePayload });

describe("GRAYSON-SLEEP-WRONG-001 marks", () => {
  it("checks his own times", () => {
    expect(ownTimesProblem(own)).toBeNull();
    expect(ownTimesProblem({ ...own, startTime: "" })).toBe("Enter a start and an end.");
    expect(ownTimesProblem({ ...own, endTime: own.startTime })).toBe("The end comes after the start.");
    expect(ownTimesProblem({ ...own, endTime: "2026-10-19T00:00:00Z" })).toBe("A night is under 16 hours.");
    expect(ownTimesProblem({ ...own, asleepMinutes: 1.5 })).toBe("Enter the minutes asleep.");
    expect(ownTimesProblem({ ...own, asleepMinutes: 301 })).toBe("Asleep can't be longer than the night.");
    expect(ownTimesProblem({ ...own, asleepMinutes: 300 })).toBeNull();
  });

  it("keeps the latest mark per night, and USE GARMIN AGAIN clears it", () => {
    const marks = sleepMarks([row("1", {}), row("2", { mode: "OWN_TIMES", own }), row("3", { recordKey: "b" }), row("4", { recordKey: "b", mode: "GARMIN" })]);
    expect([...marks.keys()]).toEqual(["a"]);
    expect(marks.get("a")).toEqual({ eventId: "2", mode: "OWN_TIMES", sourceVersion: "v1", own });
  });

  it("leaves a set-aside night out and puts his times in place of Garmin's", () => {
    const marks = sleepMarks([row("1", { recordKey: "a" }), row("2", { recordKey: "b", mode: "OWN_TIMES", own })]);
    expect(effectiveSleep(revision("a"), marks.get("a"))).toBeNull();
    expect(effectiveSleep(revision("c"), undefined)).toEqual(revision("c"));
    const mine = effectiveSleep(revision("b"), marks.get("b"))!;
    expect(mine).toMatchObject({ ownerTimes: true, evidence: { startTime: own.startTime, endTime: own.endTime, stages: [] } });
    expect(sleepDurations(mine.evidence)).toEqual({ spanMinutes: 300, asleepMinutes: 270 });
    expect(effectiveSleeps([revision("a"), revision("b"), revision("c")], marks).map((r) => r.recordKey)).toEqual(["b", "c"]);
  });

  it("stores only a well-formed mark", () => {
    const ok = { commandId: "c", recordKey: "a", sourceVersion: "v", mode: "OWN_TIMES", own };
    expect(parseGarminSleepOverridePayload(ok)).toEqual(ok);
    expect(parseGarminSleepOverridePayload({ ...ok, mode: "SET_ASIDE" })).toBeNull();
    expect(parseGarminSleepOverridePayload({ ...ok, own: { ...own, asleepMinutes: 999 } })).toBeNull();
    expect(parseGarminSleepOverridePayload({ ...ok, mode: "WRONG" })).toBeNull();
    expect(parseGarminSleepOverridePayload({ ...ok, mode: "GARMIN", own: undefined })).toMatchObject({ mode: "GARMIN" });
  });
});

describe("GRAYSON-SLEEP-WRONG-001: one effective read", () => {
  it("only the files that apply his marks read Garmin's raw sleep tables", async () => {
    const { readdirSync, readFileSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : /\.tsx?$/.test(name) ? [path] : [];
    });
    const readers = walk("src").filter((file) => /externalSleep(Records|Revisions)/.test(readFileSync(file, "utf8")))
      .map((file) => file.replaceAll("\\", "/")).sort();
    // Everything else reads the nights as he left them through getImportedSleep.
    expect(readers).toEqual([
      "src/application/externalSleepCommands.ts", "src/application/externalSleepQueries.ts", "src/application/garminSleep.ts",
      "src/application/measuredQueries.ts", "src/application/wholePictureQueries.ts",
      "src/persistence/compat/legacyBackup.ts", "src/persistence/db.ts",
    ]);
  });
});
