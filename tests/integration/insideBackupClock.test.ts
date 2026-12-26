import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { recordInside } from "../../src/application/insideCommands";
import { countInnerRecords, getDaysSinceInnerBackup, getDaysSinceLastBackup, recordBackupExported, shareBackup } from "../../src/persistence/backup";
import { markEncryptedBackupSaved } from "../../src/application/driveBackup/backupKeys";
import { BACKUP_RECORDED_EVENT, describeInsideBackup, getInsideBackupLine } from "../../src/application/autoBackupQueries";
import { updateDriveBackupState } from "../../src/persistence/driveBackupState";

/**
 * EVOLUTION R6: Inside has its own backup clock. A plain export or share leaves Inside's records out, so it moves only
 * the "last backup" clock; a backup that carries them (Drive, the encrypted file, a restore's whole safety copy) moves
 * Inside's too. MORE says so in one calm line when Inside holds records and none has carried them for over 7 days.
 * Invented placeholder data only.
 */
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 11, 1, 17));
  localStorage.clear();
  await db.open(); await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("says nothing while Inside holds nothing, whatever the clocks", async () => {
  expect(await countInnerRecords()).toBe(0);
  expect(await getInsideBackupLine()).toBeNull();
});

it("a plain backup leaves Inside's clock alone; an encrypted one sets it", async () => {
  await startDay();
  await recordInside("START", { anxiety: 2 });
  expect(await countInnerRecords()).toBeGreaterThan(0);
  expect(await getInsideBackupLine()).toEqual({ days: null });
  expect(describeInsideBackup({ days: null })).toBe("Inside isn't in a backup yet. Only the encrypted backup carries it.");

  recordBackupExported();
  expect(getDaysSinceLastBackup()).toBe(0);
  expect(getDaysSinceInnerBackup()).toBeNull();
  expect(await getInsideBackupLine()).toEqual({ days: null });

  const heard = vi.fn();
  const page = new EventTarget();
  vi.stubGlobal("window", page);
  page.addEventListener(BACKUP_RECORDED_EVENT, heard);
  markEncryptedBackupSaved();
  expect(heard).toHaveBeenCalledTimes(1);
  expect(getDaysSinceInnerBackup()).toBe(0);
  expect(await getInsideBackupLine()).toBeNull();
});

it("shows again only after 7 full days, and a share in between doesn't clear it", async () => {
  await startDay();
  await recordInside("START", { anxiety: 2 });
  recordBackupExported(true);
  vi.setSystemTime(new Date(2026, 11, 8, 17));
  expect(await getInsideBackupLine()).toBeNull();
  vi.setSystemTime(new Date(2026, 11, 9, 17));
  expect(await getInsideBackupLine()).toEqual({ days: 8 });
  expect(describeInsideBackup({ days: 8 })).toBe("Inside was last backed up 8 days ago. Only the encrypted backup carries it.");
  vi.stubGlobal("navigator", { canShare: () => true, share: async () => undefined });
  await shareBackup();
  expect(getDaysSinceLastBackup()).toBe(0);
  expect(await getInsideBackupLine()).toEqual({ days: 8 });
});

it("a Drive backup made before Inside had its own clock still counts, since Drive always carried Inside", async () => {
  await startDay();
  await recordInside("START", { anxiety: 2 });
  updateDriveBackupState({ lastSuccessAt: new Date(2026, 10, 29, 17).toISOString(), failure: null });
  expect(getDaysSinceInnerBackup()).toBeNull();
  expect(await getInsideBackupLine()).toBeNull();
  vi.setSystemTime(new Date(2026, 11, 8, 17));
  expect(await getInsideBackupLine()).toEqual({ days: 9 });
});
