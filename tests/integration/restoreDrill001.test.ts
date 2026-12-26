import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Dexie from "dexie";
import "dexie-export-import";
import { db, BeyondDB } from "../../src/persistence/db";
import { exportNativeBackup } from "../../src/persistence/backup";
import { RESTORE_DRILL_DB_NAME, restoreDrillCopyExists, runRestoreDrillOnFile, type RestoreDrillResult } from "../../src/persistence/restoreDrill";
import { runRestoreDrill } from "../../src/application/autoBackupQueries";
import { logBodyweight, logWater, startDay } from "../../src/application/commands";
import { describeRestoreDrill, describeRestoreDrillDetails, tableLabel } from "../../src/ui/components/restoreCheckCopy";
import { GARMIN_WORKOUT_SYNC_KEY } from "../../src/persistence/settingsTransfer";

/**
 * GRAYSON-RESTORE-DRILL-001 (C8.2): a full trial restore into a scratch copy that is then deleted. His own database is
 * only counted and never written; this phone's preferences are never changed.
 */

type ExportJson = {
  formatName: string;
  beyondSettings?: unknown;
  data: {
    databaseVersion: number;
    tables: { name: string; schema: string; rowCount: number }[];
    data: { tableName: string; inbound: boolean; rows: Record<string, unknown>[] }[];
  };
};

const asFile = (json: unknown, name = "beyond-backup.json") => new File([JSON.stringify(json)], name, { type: "application/json" });
const plenty = { freeBytes: async () => 1e12 };

async function backupJson(inner: "include" | "leave-out" = "include"): Promise<ExportJson> {
  return JSON.parse(await (await exportNativeBackup(false, { inner })).text()) as ExportJson;
}

/** His database and preferences, as a string to compare before and after. */
async function liveSnapshot(): Promise<string> {
  const tables = await Promise.all(db.tables.map(async (t) => [t.name, await t.toArray()] as const));
  const storage = Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)]);
  return JSON.stringify({ tables, storage });
}

async function someData() {
  const day = await startDay();
  await logWater(day.id, 16);
  await logBodyweight(day.id, 204);
  localStorage.setItem("beyond.brisk.v1", JSON.stringify({ goal: 25 }));
  localStorage.setItem(GARMIN_WORKOUT_SYNC_KEY, "kept");
}

beforeEach(async () => {
  localStorage.clear();
  await db.open();
});
afterEach(async () => {
  db.close();
  await Dexie.delete(RESTORE_DRILL_DB_NAME);
  localStorage.clear();
});

describe("a good backup", () => {
  it("passes, counts every record and area, and leaves no scratch copy", async () => {
    await someData();
    const json = await backupJson();
    const total = json.data.tables.reduce((sum, t) => sum + t.rowCount, 0);
    const result = await runRestoreDrillOnFile(asFile(json), plenty);
    expect(result).toMatchObject({ kind: "PASSED", format: "NATIVE", totalRecords: total });
    if (result.kind !== "PASSED") throw new Error("expected a pass");
    expect(result.areas).toBe(json.data.tables.filter((t) => t.rowCount > 0).length);
    expect(result.tables.every((t) => t.restored === t.inBackup)).toBe(true);
    expect(result.settingsCount).toBeGreaterThan(0);
    expect(result.copyDeleted).toBe(true);
    expect(await restoreDrillCopyExists()).toBe(false);
  });

  it("leaves his database and preferences exactly as they were, after a pass and after a failure", async () => {
    await someData();
    const json = await backupJson();
    // The file carries other preferences than this phone has now: the drill must not apply them.
    localStorage.setItem("beyond.brisk.v1", JSON.stringify({ goal: 40 }));
    const before = await liveSnapshot();
    expect((await runRestoreDrillOnFile(asFile(json), plenty)).kind).toBe("PASSED");
    expect(await liveSnapshot()).toBe(before);
    const broken = structuredClone(json);
    broken.data.data.find((d) => d.tableName === "events")!.rows.push({ type: "NO_ID" });
    broken.data.tables.find((t) => t.name === "events")!.rowCount += 1;
    expect((await runRestoreDrillOnFile(asFile(broken), plenty)).kind).toBe("FAILED");
    expect(await liveSnapshot()).toBe(before);
    expect(await restoreDrillCopyExists()).toBe(false);
  });

  it("opens the scratch copy under its own name, never his, and leaves his database closed", async () => {
    await someData();
    const file = asFile(await backupJson());
    db.close();
    const names: string[] = [];
    const open = BeyondDB.prototype.open;
    BeyondDB.prototype.open = function (this: BeyondDB) { names.push(this.name); return open.call(this); } as typeof open;
    try {
      expect((await runRestoreDrillOnFile(file, plenty)).kind).toBe("PASSED");
    } finally {
      BeyondDB.prototype.open = open;
    }
    expect(names).toContain(RESTORE_DRILL_DB_NAME);
    expect(names).not.toContain("beyond");
    expect(db.isOpen()).toBe(false);
  });
});

describe("a bad backup fails as a real restore would, naming the step and area", () => {
  it("a record the file lists but doesn't hold", async () => {
    await someData();
    const json = await backupJson();
    json.data.tables.find((t) => t.name === "beyondDays")!.rowCount += 1;
    const result = await runRestoreDrillOnFile(asFile(json), plenty);
    expect(result).toMatchObject({ kind: "FAILED", step: "RECORDS", area: "beyondDays" });
    expect(describeRestoreDrill(result)).toBe(
      "Full restore didn't pass: some records in days were missing after the restore. The trial copy was deleted, and nothing on this phone changed.",
    );
  });

  it("a broken row the import can't take", async () => {
    await someData();
    const json = await backupJson();
    json.data.data.find((d) => d.tableName === "events")!.rows.push({ type: "NO_ID" });
    const result = await runRestoreDrillOnFile(asFile(json), plenty);
    expect(result).toMatchObject({ kind: "FAILED", step: "IMPORT" });
    expect(await restoreDrillCopyExists()).toBe(false);
  });

  it("a malformed row list fails at the import instead of stopping the drill", async () => {
    await someData();
    const json = await backupJson();
    (json.data.data.find((d) => d.tableName === "events")!.rows as unknown[]).push(null);
    const result = await runRestoreDrillOnFile(asFile(json), plenty);
    expect(result).toMatchObject({ kind: "FAILED", step: "IMPORT" });
    expect(await restoreDrillCopyExists()).toBe(false);
  });

  it("a file made under another database name, which the real restore refuses too", async () => {
    await someData();
    const json = await backupJson() as ExportJson & { data: { databaseName: string } };
    json.data.databaseName = RESTORE_DRILL_DB_NAME;
    const result = await runRestoreDrillOnFile(asFile(json), plenty);
    expect(result).toMatchObject({ kind: "FAILED", step: "FILE" });
  });

  it("a table this version doesn't have", async () => {
    await someData();
    const json = await backupJson();
    json.data.tables.push({ name: "notATable", schema: "id", rowCount: 1 });
    json.data.data.push({ tableName: "notATable", inbound: true, rows: [{ id: "x" }] });
    const result = await runRestoreDrillOnFile(asFile(json), plenty);
    expect(result).toMatchObject({ kind: "FAILED", step: "IMPORT", area: "notATable" });
  });

  it("a backup from a newer app stops at the file, before anything is made", async () => {
    await someData();
    const json = await backupJson();
    json.data.databaseVersion = db.verno + 1;
    const result = await runRestoreDrillOnFile(asFile(json), plenty);
    expect(result).toMatchObject({ kind: "FAILED", step: "FILE" });
    expect(describeRestoreDrill(result)).toBe(
      "Full restore didn't start: this backup is from a newer version of BEYOND. Update the app, then try again. Nothing was imported.",
    );
    expect(describeRestoreDrill(await runRestoreDrillOnFile(asFile({ not: "a backup" }), plenty)))
      .toBe("Full restore didn't start: this file couldn't be read as a backup. Nothing was imported.");
    expect(await restoreDrillCopyExists()).toBe(false);
  });

  it("preferences the file can't read", async () => {
    await someData();
    const json = await backupJson();
    json.beyondSettings = { version: "not a version" };
    const result = await runRestoreDrillOnFile(asFile(json), plenty);
    expect(result).toMatchObject({ kind: "FAILED", step: "SETTINGS" });
  });
});

describe("older and other backups", () => {
  it("an older schema's backup restores, with the tables it predates empty", async () => {
    await someData();
    const json = await backupJson();
    const missing = ["exercisePhotos", "sessionNotes"];
    json.data.databaseVersion = db.verno - 2;
    json.data.tables = json.data.tables.filter((t) => !missing.includes(t.name));
    json.data.data = json.data.data.filter((d) => !missing.includes(d.tableName));
    const result = await runRestoreDrillOnFile(asFile(json), plenty);
    expect(result.kind).toBe("PASSED");
    expect(result.tables.find((t) => t.name === "exercisePhotos")).toBeUndefined();
  });

  it("a plain file that left inner records out passes, and says a restore keeps this phone's", async () => {
    await someData();
    const result = await runRestoreDrillOnFile(asFile(await backupJson("leave-out")), plenty);
    expect(result.kind).toBe("PASSED");
    if (result.kind !== "PASSED") return;
    expect(result.innerKept.length).toBeGreaterThan(0);
    expect(describeRestoreDrillDetails(result)).toContain("Inner records were left out of this file, so a restore keeps this phone's.");
  });

  it("an older BEYOND_BACKUP file drills through the legacy import, leaving his data and preferences alone", async () => {
    await someData();
    const before = await liveSnapshot();
    const legacy = {
      format: "BEYOND_BACKUP", formatVersion: 1, exportedAt: "2026-08-18T00:00:00.000Z", appVersion: "0.2.0", dataSchemaVersion: 3,
      payload: {
        meta: [{ key: "schemaVersion", value: 3 }],
        beyondDays: [{ id: "legacy-day-1", startedAt: "2026-08-18T00:00:00.000Z", timezoneId: "America/Chicago", workContext: "UNKNOWN", status: "ACTIVE", createdAt: "2026-08-18T00:00:00.000Z", updatedAt: "2026-08-18T00:00:00.000Z" }],
        events: [], recommendations: [], outcomes: [], workoutSessions: [], performedSets: [],
      },
    };
    const result = await runRestoreDrillOnFile(asFile(legacy), plenty);
    expect(result).toMatchObject({ kind: "PASSED", format: "LEGACY", totalRecords: 1, areas: 1 });
    expect(localStorage.getItem(GARMIN_WORKOUT_SYNC_KEY)).toBe("kept");
    expect(await liveSnapshot()).toBe(before);
  });
});

describe("safety", () => {
  it("clears a scratch copy a crash left before it starts", async () => {
    await someData();
    // Left in a table this older backup doesn't have, so the import's own clearing can't be what removes it.
    const leftover = new BeyondDB(RESTORE_DRILL_DB_NAME);
    await leftover.exercisePhotos.add({ id: "left-behind", addedAt: "2026-12-01T00:00:00.000Z" } as never);
    leftover.close();
    const json = await backupJson();
    json.data.databaseVersion = db.verno - 1;
    json.data.tables = json.data.tables.filter((t) => t.name !== "exercisePhotos");
    json.data.data = json.data.data.filter((d) => d.tableName !== "exercisePhotos");
    const result = await runRestoreDrillOnFile(asFile(json), plenty);
    expect(result.kind).toBe("PASSED");
    expect(result.tables.find((t) => t.name === "exercisePhotos")).toBeUndefined();
    expect(await restoreDrillCopyExists()).toBe(false);
  });

  it("runs one drill at a time, so two at once never report a good backup as broken", async () => {
    await someData();
    const big = await backupJson();
    const events = big.data.data.find((d) => d.tableName === "events")!;
    const template = events.rows[0]!;
    for (let i = 0; i < 300; i += 1) events.rows.push({ ...template, id: `extra-${i}` });
    big.data.tables.find((t) => t.name === "events")!.rowCount += 300;
    const small = await backupJson();
    const later = (ms: number, json: ExportJson) => new Promise<RestoreDrillResult>((resolve) =>
      setTimeout(() => resolve(runRestoreDrillOnFile(asFile(json), plenty)), ms));
    for (const gap of [0, 1, 5, 20]) {
      const results = await Promise.all([runRestoreDrillOnFile(asFile(big), plenty), later(gap, small)]);
      expect(results.map((r) => r.kind), `second drill ${gap} ms later`).toEqual(["PASSED", "PASSED"]);
    }
    expect(await restoreDrillCopyExists()).toBe(false);
  });

  it("stops before importing when the phone is short of room", async () => {
    await someData();
    const file = asFile(await backupJson());
    const result = await runRestoreDrillOnFile(file, { freeBytes: async () => file.size });
    expect(result).toMatchObject({ kind: "FAILED", step: "STORAGE" });
    expect(describeRestoreDrill(result)).toBe("Full restore didn't start: this phone doesn't have room for a trial copy of this backup. Nothing was imported.");
    if (result.kind === "FAILED") expect(result.detail).toMatch(/MB free; the drill needs about .* MB\./);
    expect(await restoreDrillCopyExists()).toBe(false);
  });

  it("clears a leftover copy before the room check, so it can't take the room the drill needs", async () => {
    await someData();
    const leftover = new BeyondDB(RESTORE_DRILL_DB_NAME);
    await leftover.beyondDays.add({ id: "left-behind" } as never);
    leftover.close();
    const file = asFile(await backupJson());
    const result = await runRestoreDrillOnFile(file, { freeBytes: async () => file.size });
    expect(result).toMatchObject({ kind: "FAILED", step: "STORAGE", copyDeleted: true });
    expect(await restoreDrillCopyExists()).toBe(false);
    // Stopped before importing: Details says what the backup holds, without the code word, and no empty areas.
    const details = describeRestoreDrillDetails(result);
    expect(details[0]).toMatch(/^This phone has .* MB free/);
    expect(details).toContain("Days: 1 in the backup");
    expect(details.some((line) => / 0 in the backup$/.test(line))).toBe(false);
  });

  it("an unknown amount of room doesn't stop the drill", async () => {
    await someData();
    expect((await runRestoreDrillOnFile(asFile(await backupJson()), { freeBytes: async () => null })).kind).toBe("PASSED");
  });
});

describe("the monthly check and the result line", () => {
  it("names areas in his words", () => {
    expect(tableLabel("checkIns")).toBe("check-ins");
    expect(tableLabel("alfredMemories")).toBe("Delta memories");
    expect(tableLabel("performedSets")).toBe("performed sets");
    expect(tableLabel("beyondDays")).toBe("days");
  });

  it("a drill counts as this month's restore check, but a file it couldn't read doesn't", async () => {
    await someData();
    const now = new Date("2026-12-26T12:00:00Z");
    await runRestoreDrill(asFile({ not: "a backup" }), now, plenty);
    expect(localStorage.getItem("beyond:lastRestoreCheckAt")).toBeNull();
    await runRestoreDrill(asFile(await backupJson()), now, plenty);
    expect(localStorage.getItem("beyond:lastRestoreCheckAt")).not.toBeNull();
  });

  it("says what passed in one line, with each area's count behind Details", async () => {
    await someData();
    const result = await runRestoreDrillOnFile(asFile(await backupJson()), plenty);
    if (result.kind !== "PASSED") throw new Error("expected a pass");
    expect(describeRestoreDrill(result)).toBe(
      `Full restore passed: ${result.totalRecords.toLocaleString()} records in ${result.areas} areas read back in this version. The trial copy was deleted, and nothing on this phone changed.`,
    );
    expect(describeRestoreDrill({ ...result, copyDeleted: false })).toBe(
      `Full restore passed: ${result.totalRecords.toLocaleString()} records in ${result.areas} areas read back in this version. The trial copy couldn't be deleted just now; the next try deletes it first. Nothing else on this phone changed.`,
    );
    const details = describeRestoreDrillDetails(result);
    expect(details).toContain(`Days: ${result.tables.find((t) => t.name === "beyondDays")!.restored} of ${result.tables.find((t) => t.name === "beyondDays")!.inBackup}`);
  });
});
