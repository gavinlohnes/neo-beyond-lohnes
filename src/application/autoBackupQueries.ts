import { countInnerEvents, countInnerRecords, getDaysSinceInnerBackup, getDaysSinceLastBackup, shareBackup } from "../persistence/backup";
export { BACKUP_RECORDED_EVENT } from "../persistence/backup";
import { clock24 } from "../domain/time/clock24";
import { previewAnyRestore } from "../persistence/restore";
import { runRestoreDrillOnFile, type DrillOptions, type RestoreDrillResult } from "../persistence/restoreDrill";
import { getDriveBackupState, type DriveBackupState, type DriveFailure } from "../persistence/driveBackupState";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";
import {
  AUTO_BACKUP_INTERVALS,
  clearAutoBackupSnooze,
  countLiveRows,
  getAutoBackupPreference,
  getAutoBackupSnoozedUntil,
  getLastRestoreCheckAt,
  recordRestoreCheck,
  setAutoBackupPreference,
  setAutoBackupSnoozedUntil,
  type AutoBackupPreference,
} from "../persistence/autoBackup";

/**
 * BACKUP-AUTO-001 (owner brief 2026-10-04, decision 2A): the one
 * application-layer seam for automatic backup. UI never imports
 * persistence/autoBackup.ts directly. "Automatic" means due on open: when
 * the setting is on and a backup is due, TODAY shows one line whose BACK UP
 * NOW hands the existing backup file to the share sheet. The monthly
 * restore check reads a chosen backup file and compares its row counts
 * with this device's, writing nothing to the database.
 */
export {
  AUTO_BACKUP_INTERVALS,
  getAutoBackupPreference,
  getDaysSinceLastBackup,
  getLastRestoreCheckAt,
  type AutoBackupPreference,
};
export type { DrillStep, DrillTable, RestoreDrillResult } from "../persistence/restoreDrill";

const DAY_MS = 24 * 60 * 60 * 1000;
export const RESTORE_CHECK_EVERY_DAYS = 30;

export type BackupPrompt =
  | { kind: "BACKUP_DUE"; daysSinceLastBackup: number | null }
  | { kind: "DRIVE_DUE"; failure: DriveFailure | null }
  | { kind: "RESTORE_CHECK_DUE" }
  | null;

interface PromptInputs {
  preference: AutoBackupPreference;
  daysSinceLastBackup: number | null;
  snoozedUntil: number | null;
  lastRestoreCheckAt: number | null;
  now: number;
  /** DRIVE-BACKUP-001: when Drive is set up it is the destination; missing means share sheet. */
  drive?: DriveBackupState;
}

/**
 * DRIVE-BACKUP-001, pure: a Drive backup is due at most once per lived day — on the first open after
 * the 16:30 boundary that follows the last confirmed Drive backup.
 */
export function isDriveBackupDue(state: DriveBackupState, now: Date): boolean {
  if (!state.on) return false;
  if (!state.lastSuccessAt) return true;
  return new Date(state.lastSuccessAt) < mostRecentBoundaryAtOrBefore(now);
}

/** A successful phone export never counts toward the off-device copy. */
export function isDriveBackupStale(state: DriveBackupState, everyDays: number, now: Date): boolean {
  return state.on && (state.lastSuccessAt === null || now.getTime() - Date.parse(state.lastSuccessAt) >= (everyDays + 1) * DAY_MS);
}

/** EVOLUTION R6: Inside's line shows once no backup has carried its records for more than this many days. */
export const INSIDE_BACKUP_DAYS = 7;

/**
 * EVOLUTION R6: Inside's own backup age, for one calm line in MORE. Null when Inside holds nothing, or a backup that
 * carries it (encrypted, on Drive or as a file) is 7 days old or newer; otherwise the days since one did (null days:
 * never on this device). A plain export leaves Inside out, so it never counts.
 */
export async function getInsideBackupLine(now = new Date()): Promise<{ days: number | null } | null> {
  // Every Drive backup has always carried Inside, so one made before Inside had its own clock counts too.
  const drive = getDriveBackupState().lastSuccessAt;
  const driveDays = drive === null || Number.isNaN(Date.parse(drive)) ? null : Math.max(0, Math.floor((now.getTime() - Date.parse(drive)) / DAY_MS));
  const inner = getDaysSinceInnerBackup();
  const days = inner === null ? driveDays : driveDays === null ? inner : Math.min(inner, driveDays);
  if (days !== null && days <= INSIDE_BACKUP_DAYS) return null;
  if ((await countInnerRecords()) === 0) return null;
  return { days };
}

/** EVOLUTION R6: the line's words. */
export function describeInsideBackup(line: { days: number | null }): string {
  const age = line.days === null ? "Inside isn't in a backup yet." : `Inside was last backed up ${line.days} days ago.`;
  return `${age} Only the encrypted backup carries it.`;
}

export function getBackupStatus(now = new Date()) {
  const drive = getDriveBackupState();
  const daysSinceLastBackup = getDaysSinceLastBackup();
  const stale = isDriveBackupStale(drive, getAutoBackupPreference().everyDays, now);
  const days = drive.lastSuccessAt === null ? null : Math.max(0, Math.floor((now.getTime() - Date.parse(drive.lastSuccessAt)) / DAY_MS));
  const driveWarning = !stale ? null : drive.failure === "PAUSED" ? "Drive backup paused."
    : days === null ? "No Drive backup yet." : `Drive backup ${days} days old.`;
  return { drive, stale, driveWarning, daysSinceLastBackup };
}

/** P-TIME A5 (Gavin, 2026-12-13): a Drive backup's time on the one 24-hour clock ("20:42", "Dec 25, 20:42"). */
export function formatDriveBackupAt(at: string, withDate = false): string {
  const time = clock24(at);
  return withDate ? `${new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}, ${time}` : time;
}

/**
 * Pure: which line, if any, TODAY shows. Nothing unless the setting is on.
 * A backup never made counts as due. LATER hides the line until the snooze
 * ends; a due backup outranks the restore check, which is due once a
 * month and only after at least one backup exists to check.
 */
export function decideBackupPrompt(inputs: PromptInputs): BackupPrompt {
  const { preference, daysSinceLastBackup, snoozedUntil, lastRestoreCheckAt, now, drive } = inputs;
  if (!preference.enabled) return null;
  if (snoozedUntil !== null && now < snoozedUntil) return null;
  if (drive?.on) {
    if (isDriveBackupDue(drive, new Date(now))) return { kind: "DRIVE_DUE", failure: drive.failure };
  } else if (daysSinceLastBackup === null || daysSinceLastBackup >= preference.everyDays) {
    return { kind: "BACKUP_DUE", daysSinceLastBackup };
  }
  if (lastRestoreCheckAt === null || now - lastRestoreCheckAt >= RESTORE_CHECK_EVERY_DAYS * DAY_MS) {
    return { kind: "RESTORE_CHECK_DUE" };
  }
  return null;
}

export function getBackupPrompt(now: Date = new Date()): BackupPrompt {
  return decideBackupPrompt({
    preference: getAutoBackupPreference(),
    daysSinceLastBackup: getDaysSinceLastBackup(),
    snoozedUntil: getAutoBackupSnoozedUntil(),
    lastRestoreCheckAt: getLastRestoreCheckAt(),
    now: now.getTime(),
    drive: getDriveBackupState(),
  });
}

/**
 * Saves the setting and clears any snooze. Turning it on starts the
 * monthly restore-check clock, so the first check is asked a month later,
 * not straight after the first backup.
 */
export function setAutoBackupPreferenceAndReset(preference: AutoBackupPreference, now: Date = new Date()): void {
  setAutoBackupPreference(preference);
  clearAutoBackupSnooze();
  if (preference.enabled && getLastRestoreCheckAt() === null) recordRestoreCheck(now);
}

/** A warning interval change leaves the daily snooze and restore-check clock alone. */
export function setDriveBackupWarningInterval(everyDays: typeof AUTO_BACKUP_INTERVALS[number]): AutoBackupPreference {
  const preference = { ...getAutoBackupPreference(), everyDays };
  setAutoBackupPreference(preference);
  return preference;
}

/** LATER: hide the line for a day. */
export function snoozeBackupPrompt(now: Date = new Date()): void {
  setAutoBackupSnoozedUntil(new Date(now.getTime() + DAY_MS));
}

/** BACK UP NOW: the existing share-sheet backup (download fallback on desktop). */
export async function backUpNow(): Promise<{ shared: boolean }> {
  const result = await shareBackup();
  clearAutoBackupSnooze();
  return result;
}

export interface TableCountDifference {
  name: string;
  inBackup: number;
  onDevice: number;
}

export type RestoreCheckResult =
  | { kind: "MATCH"; totalRows: number }
  | { kind: "DIFFERENT"; totalRows: number; differences: TableCountDifference[] }
  | { kind: "OLD_FORMAT" };

/** Pure: compare a backup's per-table row counts with this device's. */
export function compareTableCounts(
  backup: { name: string; rowCount: number }[],
  live: { name: string; rowCount: number }[],
): RestoreCheckResult {
  const liveByName = new Map(live.map((t) => [t.name, t.rowCount]));
  const backupByName = new Map(backup.map((t) => [t.name, t.rowCount]));
  const names = [...new Set([...backupByName.keys(), ...liveByName.keys()])].sort();
  const differences: TableCountDifference[] = [];
  for (const name of names) {
    const inBackup = backupByName.get(name) ?? 0;
    const onDevice = liveByName.get(name) ?? 0;
    if (inBackup !== onDevice) differences.push({ name, inBackup, onDevice });
  }
  const totalRows = backup.reduce((sum, t) => sum + t.rowCount, 0);
  return differences.length === 0 ? { kind: "MATCH", totalRows } : { kind: "DIFFERENT", totalRows, differences };
}

/**
 * The monthly restore check. Reads the file through the same preview the
 * real restore uses (validation only, no write) and counts this device's
 * rows (read-only). Records the check so the monthly line clears. Throws
 * the preview's own INVALID_BACKUP_FILE error for an unreadable file.
 */
export async function checkBackupFile(file: File, now: Date = new Date()): Promise<RestoreCheckResult> {
  const preview = await previewAnyRestore(file);
  recordRestoreCheck(now);
  if (preview.format === "LEGACY") return { kind: "OLD_FORMAT" };
  // A plain file left inner records out on purpose, and a restore keeps the phone's, so they aren't a difference.
  const kept = new Set(preview.innerKept);
  // INSIDE-012: such a file also left the inner events out (its events count says so), and a restore keeps them too.
  const innerEvents = kept.size ? await countInnerEvents() : 0;
  const live = (await countLiveRows()).filter((t) => !kept.has(t.name)).map((t) => (t.name === "events" ? { ...t, rowCount: t.rowCount - innerEvents } : t));
  return compareTableCounts(preview.tables.filter((t) => !kept.has(t.name)), live);
}

/**
 * GRAYSON-RESTORE-DRILL-001 (C8.2): TRY A FULL RESTORE. The backup is imported into a scratch copy with the real
 * restore's import, opened again, read back in full and deleted; his own data is only counted, never written. A drill
 * that got past reading the file counts as this month's restore check, passed or not, as CHECK A BACKUP does.
 */
export async function runRestoreDrill(file: File, now: Date = new Date(), options: DrillOptions = {}): Promise<RestoreDrillResult> {
  const result = await runRestoreDrillOnFile(file, options);
  if (result.kind === "PASSED" || (result.step !== "FILE" && result.step !== "STORAGE")) recordRestoreCheck(now);
  return result;
}
