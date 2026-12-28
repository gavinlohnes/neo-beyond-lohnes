import type { RestoreCheckResult, RestoreDrillResult } from "../../application/autoBackupQueries";

/** BACKUP-AUTO-001: the restore check's result in plain words. */
export function describeRestoreCheck(result: RestoreCheckResult, file: File): string {
  if (result.kind === "OLD_FORMAT") {
    return "That's an older BEYOND backup. It reads fine, but check one this app made.";
  }
  const from = `Backup from ${new Date(file.lastModified).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
  const records = `${result.totalRows.toLocaleString()} ${result.totalRows === 1 ? "record" : "records"}`;
  if (result.kind === "MATCH") return `${from} restores ${records} ✓`;
  const shown = result.differences.slice(0, 3).map((d) => `${tableLabel(d.name)} ${d.inBackup} vs ${d.onDevice} here`);
  const more = result.differences.length > 3 ? `, and ${result.differences.length - 3} more` : "";
  return `${from} reads fine (${records}) but differs from this device: ${shown.join(", ")}${more}.`;
}

/** Table names as words: "performedSets" reads "performed sets"; "beyondDays" reads "days". */
export function tableLabel(name: string): string {
  if (name === "beyondDays") return "days";
  if (name === "checkIns") return "check-ins";
  // Delta is the app's own name for what these older tables still call alfred.
  if (name.startsWith("alfred")) name = `Delta${name.slice("alfred".length)}`;
  return name.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().replace(/^delta\b/, "Delta");
}

/** GRAYSON-RESTORE-DRILL-001: an area's name in a drill line, as words ("performed sets"), or a fallback. */
function areaWords(name: string | null, fallback: string): string {
  return name ? tableLabel(name) : fallback;
}
const opening = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
/** Said only once the trial copy is gone; if deleting it failed, the next try deletes it first. */
const after = (result: RestoreDrillResult) => result.copyDeleted
  ? "The trial copy was deleted, and nothing on this phone changed."
  : "The trial copy couldn't be deleted just now; the next try deletes it first. Nothing else on this phone changed.";

/** GRAYSON-RESTORE-DRILL-001: the drill's one line, passed or the step and area that failed, in plain words. */
export function describeRestoreDrill(result: RestoreDrillResult): string {
  if (result.kind === "PASSED") {
    const records = `${result.totalRecords.toLocaleString()} ${result.totalRecords === 1 ? "record" : "records"}`;
    const areas = `${result.areas} ${result.areas === 1 ? "area" : "areas"}`;
    return `Full restore passed: ${records} in ${areas} read back in this version. ${after(result)}`;
  }
  switch (result.step) {
    case "FILE":
      return result.detail.startsWith("BACKUP_FROM_NEWER_APP")
        ? "Full restore didn't start: this backup is from a newer version of BEYOND. Update the app, then try again. Nothing was imported."
        : "Full restore didn't start: this file couldn't be read as a backup. Nothing was imported.";
    case "STORAGE": return "Full restore didn't start: this phone doesn't have room for a trial copy of this backup. Nothing was imported.";
    case "IMPORT": return `Full restore didn't pass: ${areaWords(result.area, "the records")} couldn't be imported from this backup. ${after(result)}`;
    case "OPEN": return `Full restore didn't pass: the restored copy couldn't be opened in this version. ${after(result)}`;
    case "READ": return `Full restore didn't pass: ${areaWords(result.area, "the records")} couldn't be read back after the restore. ${after(result)}`;
    case "RECORDS": return `Full restore didn't pass: some records in ${areaWords(result.area, "this backup")} were missing after the restore. ${after(result)}`;
    case "SETTINGS": return `Full restore didn't pass: the records restored, but the preferences in this backup couldn't be read. ${after(result)}`;
  }
}

/** The drill's Details: what failed, if anything, then each area's records in the backup and restored. */
export function describeRestoreDrillDetails(result: RestoreDrillResult): string[] {
  // The technical reason, without its code word ("INVALID_BACKUP_FILE: not valid JSON." reads "Not valid JSON.").
  const lines = result.kind === "FAILED" ? [opening(result.detail.replace(/^[A-Z_]+: /, ""))] : [];
  // Stopped before anything was imported: what the backup holds, not a restored count of nothing.
  const imported = result.kind === "PASSED" || (result.step !== "FILE" && result.step !== "STORAGE");
  for (const t of result.tables) {
    if (t.inBackup === 0 && t.restored === 0) continue;
    const area = opening(tableLabel(t.name));
    lines.push(imported ? `${area}: ${t.restored.toLocaleString()} of ${t.inBackup.toLocaleString()}` : `${area}: ${t.inBackup.toLocaleString()} in the backup`);
  }
  if (result.kind === "PASSED" && result.innerKept.length > 0) lines.push("Inner records were left out of this file, so a restore keeps this phone's.");
  if (result.kind === "PASSED" && result.settingsCount !== null) lines.push(`Preferences: ${result.settingsCount} in this backup`);
  return lines;
}
