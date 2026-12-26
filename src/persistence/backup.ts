import { db, type BeyondDB } from "./db";
// Side-effect import: extends Dexie/Dexie.prototype with export()/import().
import { importInto } from "dexie-export-import";
import { applySettingsBlock, clearGarminWorkoutSync, parseSettingsBlock, withSettingsBlock } from "./settingsTransfer";

/**
 * Wellbeing export guard (owner's pick, Dec 22: inner data left out of a plain export): the tables that hold what he
 * records about how he is inside. The encrypted Drive backup carries them; a plain file exported or shared from the
 * phone leaves them out and says so, and restoring such a file keeps the ones on this phone. A table this build
 * doesn't have yet is ignored.
 */
export const INNER_TABLES: readonly string[] = ["insideEntries", "toolCards", "sessionNotes", "insideSessions"];
const INNER_MARK = "beyondInnerLeftOut";
/** INSIDE-012: events left out of a plain export along with the inner tables. */
export const INNER_EVENT_TYPES: readonly string[] = ["INSIDE_SESSION_RECORDED", "INSIDE_SESSION_VOIDED"];
const isInnerEventRow = (value: unknown) => INNER_EVENT_TYPES.includes((value as { type?: unknown } | null)?.type as string);
const isInnerEvent = (table: string, value: unknown) => table === "events" && isInnerEventRow(value);
/** How many inner events this phone holds: a plain file leaves them out, and a restore of one keeps them. */
export const countInnerEvents = () => db.events.where("type").anyOf([...INNER_EVENT_TYPES]).count();

/**
 * The library counts a table's rows before its filter runs, so a plain file would list more events than it holds.
 * Set the events table's rowCount to the rows written. The header is plain ASCII before the first row.
 */
async function withEventRowCount(blob: Blob, leftOut: number): Promise<Blob> {
  if (leftOut === 0) return blob;
  const head = await blob.slice(0, 65536).text();
  const m = /("name"\s*:\s*"events"\s*,\s*"schema"\s*:\s*"(?:[^"\\]|\\.)*"\s*,\s*"rowCount"\s*:\s*)(\d+)/.exec(head);
  if (!m) throw new Error("EXPORT_FAILED: The backup couldn't be written. Try again.");
  const end = m.index + m[0].length;
  const fixed = head.slice(0, m.index) + m[1] + String(Math.max(0, Number(m[2]) - leftOut));
  return new Blob([fixed, blob.slice(new TextEncoder().encode(head.slice(0, end)).length)], { type: blob.type });
}
const innerTablesHere = () => INNER_TABLES.filter((name) => db.tables.some((t) => t.name === name));

/**
 * GRAYSON C8.1: every native backup = the unchanged dexie export plus this phone's travelling preferences. The
 * encrypted Drive backup takes it whole; a plain export or share asks for `inner: "leave-out"`.
 */
export async function exportNativeBackup(prettyJson: boolean, options: { inner?: "include" | "leave-out" } = {}): Promise<Blob> {
  if (options.inner !== "leave-out") return withSettingsBlock(await db.export({ prettyJson }));
  const leftOut = innerTablesHere();
  // INSIDE-012: a session's two events would show when he tapped SESSION DONE, so they stay with the inner tables.
  const { exported, innerEvents } = await db.transaction("r", db.tables, async () => ({
    innerEvents: await countInnerEvents(),
    exported: await db.export({ prettyJson, skipTables: [...leftOut], filter: (table, value) => !isInnerEvent(table, value) }),
  }));
  const withSettings = withSettingsBlock(await withEventRowCount(exported, innerEvents));
  // The same single JSON object, with the list of tables it left out in front, so a restore knows to keep them.
  return new Blob([`{"${INNER_MARK}":${JSON.stringify(leftOut)},`, withSettings.slice(1)], { type: withSettings.type });
}

/**
 * The inner tables a restore keeps as they are on this phone: every one this build has when the file says it left
 * inner records out (a file made before a newer inner table existed left that one out too), none otherwise. The
 * mark can never keep any other table.
 */
function innerLeftOut(raw: unknown): string[] {
  return Array.isArray(raw) ? innerTablesHere() : [];
}

/**
 * For the copy downloaded just before a restore replaces what's here (`exportBackup({ inner })`): leave inner records
 * out only when the restore keeps every one of them; otherwise whole, because it is then the only copy of them.
 */
export function safetyBackupInner(innerKept: readonly string[] | null): "include" | "leave-out" {
  return innerKept !== null && innerTablesHere().every((name) => innerKept.includes(name)) ? "leave-out" : "include";
}

/**
 * Backup reminder (BODY & Backup Decisions, 2026-08-19, locked): a weekly
 * nudge, implemented as an on-open "days since last backup" check with an
 * in-app banner at 7+ days — not a push notification, since BEYOND has no
 * backend to support one without contradicting local-first doctrine.
 *
 * Last-backup timestamp is operational/UI bookkeeping, not meaningful
 * domain history ("event significance must earn storage") — stored in
 * localStorage rather than as a domain event.
 */
const LAST_BACKUP_AT_KEY = "beyond:lastBackupAt";

/**
 * EVOLUTION R6: Inside's own clock. A plain export or share leaves Inside's records out, so it moves only the clock
 * above; a backup that carries them (the encrypted Drive backup, or the safety copy a restore downloads whole) moves
 * this one too. Device bookkeeping, like the clock above; not in the backup.
 */
const LAST_INNER_BACKUP_AT_KEY = "beyond:lastInnerBackupAt";
/** EVOLUTION R6: fired when any backup is recorded, so MORE's Inside line re-reads. */
export const BACKUP_RECORDED_EVENT = "beyond:backup-recorded";

/**
 * Also called when an encrypted Drive backup is confirmed (DRIVE-BACKUP-001): one "last backup" clock. `inner`: the
 * backup carried Inside's records, so Inside's own clock moves too.
 */
export function recordBackupExported(inner = false): void {
  const at = new Date().toISOString();
  localStorage.setItem(LAST_BACKUP_AT_KEY, at);
  if (inner) localStorage.setItem(LAST_INNER_BACKUP_AT_KEY, at);
  // EVOLUTION R6: MORE's Inside backup line re-reads, whichever row made the backup.
  if (typeof window !== "undefined") window.dispatchEvent(new Event(BACKUP_RECORDED_EVENT));
}


function daysSince(key: string): number | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  const at = new Date(raw).getTime();
  if (Number.isNaN(at)) return null;
  return Math.floor((Date.now() - at) / (1000 * 60 * 60 * 24));
}

/** EVOLUTION R6: days since a backup last carried Inside's records; null if none has on this device. */
export function getDaysSinceInnerBackup(): number | null {
  return daysSince(LAST_INNER_BACKUP_AT_KEY);
}

/** EVOLUTION R6: how many Inside records this phone holds (its tables and its session events). */
export async function countInnerRecords(): Promise<number> {
  const counts = await Promise.all(innerTablesHere().map((name) => db.table(name).count()));
  return counts.reduce((a, b) => a + b, 0) + await countInnerEvents();
}

/** Null if a backup has never been exported on this device — treat as "due." */
export function getDaysSinceLastBackup(): number | null {
  return daysSince(LAST_BACKUP_AT_KEY);
}

function backupFilename(): string {
  return `beyond-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
}

/**
 * Drop 01 acceptance correction (real-device evidence, 2026-08-22):
 * dexie-export-import's own exportDB hardcodes its Blob as
 * `{ type: "text/json" }` internally (confirmed in
 * node_modules/dexie-export-import/dist/dexie-export-import.mjs) — not
 * configurable via ExportOptions. Chrome on Android preserves that
 * declared MIME type as the downloaded file's provider-recorded content
 * type; BEYOND's own restore <input accept="application/json"> then
 * triggers Android's Storage Access Framework picker with an exact-MIME
 * filter, which excludes a file recorded as text/json — so a backup
 * exported via this path could never be selected again from the same
 * device. shareBackup (below) already re-wraps the blob in
 * `new File([blob], name, { type: "application/json" })` before handing
 * it to the OS and was never affected; this makes exportBackup do the
 * same, for the same reason, rather than loosening the restore picker's
 * filter alone (see MoreScreen.tsx's accept list for the picker-side
 * hardening, which is a separate, complementary fix).
 */
/** EVOLUTION R7: a downloaded backup, with its link kept so it can be downloaded again. */
export interface SavedCopy { name: string; url: string }

/**
 * Downloads a backup file. EVOLUTION R7: the link isn't revoked at once, which can cut a download short; it lives a
 * minute, or, with `keep`, until the caller revokes it (the restore's safety copy offers DOWNLOAD IT AGAIN).
 */
export async function exportBackup(options: { inner?: "include" | "leave-out"; keep?: boolean } = {}): Promise<SavedCopy> {
  const inner = options.inner ?? "leave-out";
  const blob = await exportNativeBackup(true, { inner });
  const file = new File([blob], backupFilename(), { type: "application/json" });
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (!options.keep) setTimeout(() => URL.revokeObjectURL(url), 60_000);
  recordBackupExported(inner === "include");
  return { name: file.name, url };
}

/**
 * Quarterly archival (BODY & Backup Decisions, 2026-08-19, locked): via
 * the existing backup export handed to the device's native share sheet,
 * so Gavin picks the destination (e.g. Drive) himself — full in-app
 * Google/Drive OAuth integration was explicitly considered and REJECTED.
 * Archived data stays on-device; this never deletes anything, it only
 * hands a copy of the same export to the OS share flow. Falls back to a
 * plain download when the Web Share API (or file sharing specifically)
 * isn't available — most desktop browsers.
 */
export async function shareBackup(): Promise<{ shared: boolean }> {
  const blob = await exportNativeBackup(true, { inner: "leave-out" });
  const file = new File([blob], backupFilename(), { type: "application/json" });

  const nav = navigator as Navigator & {
    canShare?: (data: { files: File[] }) => boolean;
    share?: (data: { files: File[]; title?: string; text?: string }) => Promise<void>;
  };

  if (nav.canShare?.({ files: [file] }) && nav.share) {
    await nav.share({ files: [file], title: "BEYOND backup", text: "BEYOND data archive" });
    recordBackupExported();
    return { shared: true };
  }

  await exportBackup();
  return { shared: false };
}

export interface RestorePreview {
  databaseName: string;
  databaseVersion: number;
  tables: { name: string; rowCount: number }[];
  /** GRAYSON C8.1: how many preferences the backup carries; null for a backup made before C8.1 (none). */
  settingsCount: number | null;
  /** Wellbeing export guard: inner tables this file left out, which a restore keeps as they are on this phone. */
  innerKept: string[];
}

/**
 * Replace-only restore, matching the real app's confirmed behavior:
 * validate and preview BEFORE any data is replaced. Nothing is written
 * until the caller explicitly confirms with applyRestore.
 */
export async function previewRestore(file: File): Promise<RestorePreview> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("INVALID_BACKUP_FILE: not valid JSON.");
  }
  const data = parsed as {
    beyondSettings?: unknown;
    beyondInnerLeftOut?: unknown;
    formatName?: string;
    data?: { databaseName: string; databaseVersion: number; tables: { name: string; rowCount: number }[] };
  };
  if (data.formatName !== "dexie" || !data.data) {
    throw new Error("INVALID_BACKUP_FILE: not a recognized BEYOND/Dexie backup.");
  }
  if (!Number.isInteger(data.data.databaseVersion) || data.data.databaseVersion < 1) {
    throw new Error("INVALID_BACKUP_FILE: this backup doesn't say which version of BEYOND made it. Nothing was changed.");
  }
  if (data.data.databaseVersion > db.verno) {
    throw new Error(
      `BACKUP_FROM_NEWER_APP: this backup is from a newer version of BEYOND (data version ${data.data.databaseVersion}; this app reads up to ${db.verno}). Update the app, then restore. Nothing was changed.`,
    );
  }
  return {
    databaseName: data.data.databaseName,
    databaseVersion: data.data.databaseVersion,
    tables: data.data.tables.map((t) => ({ name: t.name, rowCount: t.rowCount })),
    settingsCount: (() => { const block = parseSettingsBlock(data.beyondSettings); return block ? Object.keys(block.values).length : null; })(),
    innerKept: innerLeftOut(data.beyondInnerLeftOut),
  };
}

/**
 * The one native import: the real restore writes into his database with it, and the restore drill (RESTORE-DRILL-001)
 * into its scratch copy, so the drill can't pass a backup the real restore would fail. Replace-only; the caller has
 * already validated the file with previewRestore.
 */
export async function importNativeBackupInto(
  target: BeyondDB, result: unknown, databaseVersion: number, innerKept: readonly string[],
): Promise<void> {
  // The library clears before opening its own transaction. Preload its public
  // JsonStream input BEFORE opening ours: file I/O inside an IndexedDB transaction
  // can make it inactive in Chromium. The library still handles TSON/blob revival;
  // every clear/insert now runs within one live transaction, with no file reads.
  const stream = {
    result, eof: () => true, done: () => true,
    pullAsync: async () => result, pullSync: () => result,
  };
  await target.transaction("rw", target.tables, async () => {
    // INSIDE-012: a plain file left the inner events out too, so the target's own are kept through the restore.
    const keptEvents = innerKept.length ? await target.events.where("type").anyOf([...INNER_EVENT_TYPES]).toArray() : [];
    await importInto(target, stream as Parameters<typeof importInto>[1], {
      clearTablesBeforeImport: true, acceptVersionDiff: databaseVersion < target.verno, noTransaction: true,
      // The restore drill's scratch copy has its own name; a file the real restore would refuse for its name still fails.
      acceptNameDiff: target.name !== db.name && (result as { data?: { databaseName?: unknown } }).data?.databaseName === db.name,
      // Wellbeing export guard: a plain file left his inner records out, so restoring it neither clears nor fills them.
      skipTables: [...innerKept],
    });
    if (keptEvents.length) await target.events.bulkPut(keptEvents);
  });
}

/**
 * RESTORE-COMPAT (REVIEW-001 Phase 1a prerequisite, 2026-10-17): a backup
 * records the schema version it was exported from, and dexie-export-import
 * refuses any version other than the live one unless told otherwise — so
 * every native backup exported before the last schema bump failed with
 * "Database version differs". Every migration is additive-only (see db.ts),
 * so an OLDER backup's rows are valid as they stand: its tables import, and
 * tables it predates stay cleared, which is still replace-only. Settings
 * rows those tables held (schedule pattern, nutrition targets) already fall
 * back to their defaults on read when absent. A NEWER backup may hold shapes
 * this build doesn't understand, so it is refused before anything is
 * cleared or written — at preview, so the operator sees why before confirming.
 */
export async function applyRestore(file: File): Promise<void> {
  // previewRestore refuses a newer backup, so this never clears anything for one.
  const { databaseVersion, innerKept } = await previewRestore(file);
  const result = JSON.parse(await file.text());
  await importNativeBackupInto(db, result, databaseVersion, innerKept);
  // GRAYSON C8.1: preferences only after the data is safely in; a backup from before C8.1 leaves them as they are.
  clearGarminWorkoutSync();
  applySettingsBlock(parseSettingsBlock((result as { beyondSettings?: unknown }).beyondSettings));
}

