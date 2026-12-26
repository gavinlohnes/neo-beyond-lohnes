import Dexie from "dexie";
import { BeyondDB } from "./db";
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
    }
  | { kind: "FAILED"; step: DrillStep; area: string | null; detail: string; tables: DrillTable[] };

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

/**
 * Runs the drill on one backup file. Always ends with the scratch database deleted, and deletes any copy a crash left
 * before it starts. Never throws for a bad backup: a failure names the step and, where it can, the table.
 */
export async function runRestoreDrillOnFile(file: File, options: DrillOptions = {}): Promise<RestoreDrillResult> {
  const tables: DrillTable[] = [];
  const fail = (step: DrillStep, area: string | null, detail: string): RestoreDrillResult =>
    ({ kind: "FAILED", step, area, detail, tables: [...tables] });

  // 1. The real restore's own validation; nothing is written.
  let preview: RestorePreview;
  let parsed: unknown;
  try {
    preview = await previewAnyRestore(file);
    parsed = JSON.parse(await file.text());
  } catch (error) {
    return fail("FILE", null, message(error));
  }
  const innerKept = preview.format === "NATIVE" ? preview.innerKept : [];
  const skip = new Set(innerKept);
  for (const t of preview.tables) if (!skip.has(t.name)) tables.push({ name: t.name, inBackup: t.rowCount, restored: 0 });

  // 2. Room for the scratch copy, before anything is imported.
  const free = await (options.freeBytes ?? browserFreeBytes)();
  if (free !== null && free < file.size * DRILL_ROOM_FACTOR) {
    return fail("STORAGE", null, `This phone has ${free} bytes free; the drill needs about ${file.size * DRILL_ROOM_FACTOR}.`);
  }

  let scratch: BeyondDB | null = null;
  let reopened: BeyondDB | null = null;
  try {
    // A copy a crash left behind goes first, so the drill always starts empty.
    await Dexie.delete(RESTORE_DRILL_DB_NAME);

    // 3. The real import, into the scratch copy.
    scratch = new BeyondDB(RESTORE_DRILL_DB_NAME);
    const keys = preview.format === "NATIVE" ? backedUpKeys(parsed, scratch, skip) : new Map<string, unknown[]>();
    try {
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
      if (t.restored < t.inBackup) return fail("RECORDS", t.name, `${t.inBackup - t.restored} of ${t.inBackup} records didn't restore.`);
    }
    for (const [name, list] of keys) {
      const found = await reopened.table(name).bulkGet(list as never[]);
      const missing = found.filter((value) => value === undefined).length;
      if (missing > 0) return fail("RECORDS", name, `${missing} of ${list.length} records are missing after the restore.`);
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
    };
  } finally {
    scratch?.close();
    reopened?.close();
    // 7. Passed or failed, the scratch copy goes.
    await Dexie.delete(RESTORE_DRILL_DB_NAME).catch(() => undefined);
  }
}

/** For tests and the UI: whether a scratch copy is on this phone now (it shouldn't be, outside a drill). */
export async function restoreDrillCopyExists(): Promise<boolean> {
  return (await Dexie.getDatabaseNames()).includes(RESTORE_DRILL_DB_NAME);
}

