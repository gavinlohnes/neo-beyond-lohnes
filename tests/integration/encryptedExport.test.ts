import { afterEach, beforeEach, expect, it, vi } from "vitest";
import "dexie-export-import";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { recordInside } from "../../src/application/insideCommands";
import { saveSessionNote } from "../../src/application/sessionNoteCommands";
import { encryptedBackupFile, forgetBackupKey, isEncryptedBackupFile, setUpBackupKey, unlockBackup } from "../../src/application/driveBackup/backupKeys";
import { exportNativeBackup } from "../../src/persistence/backup";
import { previewAnyRestore } from "../../src/persistence/restore";

/** INSIDE-009: the whole backup, Inside included, in a file locked with the Drive backup key. Invented data only. */
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 3, 17));
  await db.open(); await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); });
});
afterEach(async () => { vi.useRealTimers(); await forgetBackupKey(); });

it("can't be made without the Drive backup key", async () => {
  await expect(encryptedBackupFile()).rejects.toThrow("BACKUP_KEY_NOT_SET_UP");
});

it("carries Inside records and notes, opens only with the passphrase or recovery code, and restores whole", async () => {
  const day = await startDay();
  await recordInside("START", { anxiety: 2 }, day.id);
  await saveSessionNote({ sessionOn: "2026-11-02", text: "Placeholder locked note" });
  const { recoveryCode } = await setUpBackupKey("placeholder pass phrase", 1_000);
  const file = await encryptedBackupFile(new Date(2026, 10, 3, 18));
  expect(file.name).toMatch(/^beyond-backup-2026-11-0\dT.*-encrypted\.beyond$/);
  expect(await isEncryptedBackupFile(file)).toBe(true);
  expect(await isEncryptedBackupFile(new File([await exportNativeBackup(false)], "plain.json"))).toBe(false);
  const raw = new Uint8Array(await file.arrayBuffer());
  expect(new TextDecoder("latin1").decode(raw)).not.toContain("Placeholder locked note");
  await expect(unlockBackup(raw, "wrong words", "passphrase")).rejects.toThrow("WRONG_SECRET");
  for (const [secret, kind] of [["placeholder pass phrase", "passphrase"], [recoveryCode, "recovery"]] as const) {
    const opened = await unlockBackup(raw, secret, kind, "x.json");
    const preview = await previewAnyRestore(opened);
    expect(preview.format).toBe("NATIVE");
    expect(preview.format === "NATIVE" && preview.innerKept).toEqual([]);
    const text = await opened.text();
    expect(text).toContain("Placeholder locked note");
    expect(text).toContain("insideEntries");
  }
});
