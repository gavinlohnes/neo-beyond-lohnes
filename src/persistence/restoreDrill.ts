import Dexie from "dexie";
import { BeyondDB, db } from "./db";
import { importNativeBackupInto } from "./backup";
import { previewAnyRestore, type RestorePreview } from "./restore";
import { importLegacyBackup, parseLegacyBackup } from "./compat/legacyBackup";
import { parseSettingsBlock } from "./settingsTransfer";

/**
 * GRAYSON-RESTORE-DRILL-001 (C8.2): a full trial restore. The backup goes through the real restore's own validation
 * and import into a scratch database under its own fixed name, is opened again the way the app opens his data, has
 * every record id and every table read back, and is then deleted, passed or failed. His database is only counted, never
 * written, and this phone's preferences are never changed: the settings block is read and checked, not applied.
 */
export const RESTORE_DRILL_DB_NAME = "beyond-restore-drill";

/** The step a drill stopped at, in the order it runs them. */
export type DrillStep = "FILE" | "STORAGE" | "IMPORT" | "OPEN" | "RECORDS" | "READ" | "SETTINGS";

export interface DrillTable {
  name: string;
  inBackup: number;
  restored: number;
}

export type RestoreDrillResult =
  | {
      kind: "PASSED";
      format: RestorePreview["format"];
      totalRecords: number;
      /** Tables that hold at least one restored record. */
      areas: number;
      tables: DrillTable[];
      /** Preferences the backup carries; null for a backup made before they travelled. */
      settingsCount: number | null;
      /** Inner tables a plain file left out; a real restore keeps this phone's. */
      innerKept: string[];
      /** False only when deleting the trial copy failed; the next drill deletes it first. */
      copyDeleted: boolean;
    }
  | { kind: "FAILED"; step: DrillStep; area: string | null; detail: string; tables: DrillTable[]; copyDeleted: boolean };

export interface DrillOptions {
  /** Free bytes on this phone; the default asks the browser, and an unknown amount doesn't stop the drill. */
  freeBytes?: () => Promise<number | null>;
}

/** A drill needs room for the scratch copy: twice the file, which is more than the import ever holds at once. */
export const DRILL_ROOM_FACTOR = 2;

async function browserFreeBytes(): Promise<number | null> {
  try {
    const estimate = await navigator.storage?.estimate?.();
    if (!estimate || typeof estimate.quota !== "number" || typeof estimate.usage !== "number") return null;
    return Math.max(0, estimate.quota - estimate.usage);
  } catch {
    return null;
  }
}

const records = (n: number) => `${n.toLocaleString()} ${n === 1 ? "record" : "records"}`;
const megabytes = (bytes: number) => `${(bytes / 1_000_000).toLocaleString(undefined, { maximumFractionDigits: 1 })} MB`;

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

interface NativeTableExport {
  tableName: string;
  inbound: boolean;
  rows: unknown[];
}

/** Every record id a native backup holds, per table, read before the import (which empties the rows it imports). */
function backedUpKeys(parsed: unknown, scratch: BeyondDB, skip: ReadonlySet<string>): Map<string, unknown[]> {
  const data = (parsed as { data?: { data?: NativeTableExport[] } }).data?.data ?? [];
  const keys = new Map<string, unknown[]>();
  for (const tableExport of data) {
    if (skip.has(tableExport.tableName)) continue;
    const table = scratch.tables.find((t) => t.name === tableExport.tableName);
    // A table this version doesn't have: the import refuses it, as the real restore would.
    if (!table) continue;
    const keyPath = table.schema.primKey.keyPath;
    const list = keys.get(table.name) ?? [];
    for (const raw of tableExport.rows ?? []) {
      const row = raw as Record<string, unknown> & { $?: unknown };
      let key: unknown;
      if (!tableExport.inbound) key = Array.isArray(row) ? row[0] : Array.isArray(row.$) ? (row.$ as unknown[])[0] : undefined;
      else if (typeof keyPath === "string") key = Dexie.getByKeyPath(row, keyPath);
      else if (Array.isArray(keyPath)) key = keyPath.map((path) => Dexie.getByKeyPath(row, path));
      if (key !== undefined) list.push(key);
    }
    keys.set(table.name, list);
  }
  return keys;
}

/** The drill in this tab that runs now, if any: a second one waits for it, as every drill uses the one scratch name. */
let running: Promise<unknown> = Promise.resolve();

/**
 * Runs the drill on one backup file. Always ends with the scratch database deleted, and deletes any copy a crash left
 * before it starts. Never throws for a bad backup: a failure names the step and, where it can, the table. One drill at
 * a time: a second one, from this tab or another, waits until the first has finished and deleted its copy.
 */
export function runRestoreDrillOnFile(file: File, options: DrillOptions = {}): Promise<RestoreDrillResult> {
  const once = () => drillOnce(file, options);
  const locks = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { locks?: LockManager }).locks;
  // A browser that has Web Locks but refuses them here (an insecure or sandboxed page) falls back to this tab's queue.
  const locked = () => (locks!.request(RESTORE_DRILL_DB_NAME, once) as unknown as Promise<RestoreDrillResult>)
    .catch((error: unknown) => (error instanceof Error && error.name === "SecurityError" ? once() : Promise.reject(error)));
  const next: Promise<RestoreDrillResult> = running.then(() => (locks ? locked() : once()));
  running = next.catch(() => undefined);
  return next;
}

async function drillOnce(file: File, options: DrillOptions): Promise<RestoreDrillResult> {
  const tables: DrillTable[] = [];
  let copyDeleted = true;
  const fail = (step: DrillStep, area: string | null, detail: string): RestoreDrillResult =>
    ({ kind: "FAILED", step, area, detail, tables: [...tables], copyDeleted });

  // 1. The real restore's own validation; nothing is written.
  let preview: RestorePreview;
  let parsed: unknown;
  try {
    preview = await previewAnyRestore(file);
    parsed = JSON.parse(await file.text());
  } catch (error) {
    return fail("FILE", null, message(error));
  }
  // The real restore refuses a native file made under another database name; so does the drill.
  if (preview.format === "NATIVE" && preview.databaseName !== db.name) {
    return fail("FILE", null, `This backup was made from a database named ${preview.databaseName}, not ${db.name}.`);
  }
  const innerKept = preview.format === "NATIVE" ? preview.innerKept : [];
  const skip = new Set(innerKept);
  for (const t of preview.tables) if (!skip.has(t.name)) tables.push({ name: t.name, inBackup: t.rowCount, restored: 0 });

  // A copy a crash left behind goes first, before the room check, so it never takes the room the drill needs.
  copyDeleted = await Dexie.delete(RESTORE_DRILL_DB_NAME).then(() => true, () => false);

  // 2. Room for the scratch copy, before anything is imported.
  const free = await (options.freeBytes ?? browserFreeBytes)();
  if (free !== null && free < file.size * DRILL_ROOM_FACTOR) {
    return fail("STORAGE", null, `This phone has ${megabytes(free)} free; the drill needs about ${megabytes(file.size * DRILL_ROOM_FACTOR)}.`);
  }

  // Set inside drillIntoScratch; read here to close them.
  let scratch = null as BeyondDB | null;
  let reopened = null as BeyondDB | null;
  let result: RestoreDrillResult;
  try {
    result = await drillIntoScratch();
  } finally {
    scratch?.close();
    reopened?.close();
    // 7. Passed or failed, the scratch copy goes.
    copyDeleted = await Dexie.delete(RESTORE_DRILL_DB_NAME).then(() => true, () => false);
  }
  return { ...result, copyDeleted };

  async function drillIntoScratch(): Promise<RestoreDrillResult> {
    // Started empty by the delete above; if that delete failed, this one says so before anything is imported.
    if (!copyDeleted) await Dexie.delete(RESTORE_DRILL_DB_NAME);

    // 3. The real import, into the scratch copy.
    scratch = new BeyondDB(RESTORE_DRILL_DB_NAME);
    let keys = new Map<string, unknown[]>();
    try {
      // Read before the import, which empties the rows it imports. A malformed file fails here as the import would.
      if (preview.format === "NATIVE") keys = backedUpKeys(parsed, scratch, skip);
      if (preview.format === "NATIVE") await importNativeBackupInto(scratch, parsed, preview.databaseVersion, innerKept);
      else await importLegacyBackup(scratch, parseLegacyBackup(parsed), { settings: "leave" });
    } catch (error) {
      const area = /table (\w+)/i.exec(message(error))?.[1] ?? null;
      return fail("IMPORT", area, message(error));
    }
    scratch.close();

    // 4. Opened again with this version's schema, the way the app opens his data.
    reopened = new BeyondDB(RESTORE_DRILL_DB_NAME);
    try {
      await reopened.open();
    } catch (error) {
      return fail("OPEN", null, message(error));
    }

    // 5. Every table read back in full, and every backed-up record present.
    for (const table of reopened.tables) {
      if (skip.has(table.name)) continue;
      let restored = 0;
      try {
        await table.each(() => { restored += 1; });
      } catch (error) {
        return fail("READ", table.name, message(error));
      }
      const row = tables.find((t) => t.name === table.name);
      if (row) row.restored = restored;
      else if (restored > 0) tables.push({ name: table.name, inBackup: 0, restored });
    }
    for (const t of tables) {
      if (t.restored < t.inBackup) return fail("RECORDS", t.name, `${t.inBackup - t.restored} of ${records(t.inBackup)} didn't restore.`);
    }
    for (const [name, list] of keys) {
      let found: unknown[];
      try {
        found = await reopened.table(name).bulkGet(list as never[]);
      } catch (error) {
        return fail("RECORDS", name, message(error));
      }
      const missing = found.filter((value) => value === undefined).length;
      if (missing > 0) return fail("RECORDS", name, `${missing} of ${records(list.length)} are missing after the restore.`);
    }

    // 6. The preferences block, read and checked only: this phone's own are never changed.
    let settingsCount: number | null = null;
    if (preview.format === "NATIVE") {
      const raw = (parsed as { beyondSettings?: unknown }).beyondSettings;
      if (raw !== undefined) {
        const block = parseSettingsBlock(raw);
        if (!block) return fail("SETTINGS", null, "The preferences in this backup couldn't be read.");
        settingsCount = Object.keys(block.values).length;
      }
    }

    const totalRecords = tables.reduce((sum, t) => sum + t.restored, 0);
    return {
      kind: "PASSED",
      format: preview.format,
      totalRecords,
      areas: tables.filter((t) => t.restored > 0).length,
      tables: [...tables].sort((a, b) => a.name.localeCompare(b.name)),
      settingsCount,
      innerKept,
      copyDeleted,
    };
  }
}

/** For tests: whether a scratch copy is on this phone now (it shouldn't be, outside a drill). */
export async function restoreDrillCopyExists(): Promise<boolean> {
  return (await Dexie.getDatabaseNames()).includes(RESTORE_DRILL_DB_NAME);
}

