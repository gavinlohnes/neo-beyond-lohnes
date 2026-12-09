import { getGarminTraining } from "./garminTrainingQueries";
import { livedDayStartOf } from "./reflect";
import { formatHold } from "../domain/workout/types";
import { getDaySummaries } from "./dayLedgerQueries";
import { getBodyweightHistoryWithSources } from "./bodyTrendQueries";
import { getMealEntries } from "./nutritionQueries";
import { getTrainingHistory, getWorkoutSessionRecord } from "./trainHistoryQueries";
import { getMeasurements } from "./measurementQueries";
import { getMeasuredSnapshot } from "./measuredQueries";
import { getFoodNoise, getShotPlan, getShots, getSymptomRatings, livedDayStartOf as shotLivedDay } from "./shotLogQueries";
import { siteName } from "../domain/body/shotLog";

/**
 * EXPORT-001 (Gavin, 2026-11-19, approved list item 2): readable CSV files of your own records. Read only: the same
 * corrected values the screens show (superseded and undone entries never appear), one row per record, the 16:30 lived
 * day on every row, empty cells for missing values (never 0), sources kept visible. Not a backup: it never touches the
 * backup reminder and has no import.
 */
export type ExportArea = "weight" | "workouts" | "garmin-workouts" | "meals" | "days" | "measurements" | "shots";
export const EXPORT_AREAS: readonly [ExportArea, string][] = [
  ["days", "Daily totals"], ["weight", "Weight"], ["meals", "Meals"], ["workouts", "Workouts"], ["garmin-workouts", "Garmin workouts"], ["measurements", "Measurements"],
  // GRAYSON-SHOT-LOG-001 L15a: listed only while Shot log is on (exportAreas).
  ["shots", "Shots"],
];

/** The areas to offer: Shots only while Shot log is on (off hides it everywhere; nothing is deleted). */
export function exportAreas(shotLogOn: boolean): readonly [ExportArea, string][] {
  return shotLogOn ? EXPORT_AREAS : EXPORT_AREAS.filter(([id]) => id !== "shots");
}
type Cell = string | number | null | undefined;
export interface RecordsExport { area: ExportArea; header: string[]; rows: Cell[][]; from: string | null; to: string | null }

/**
 * One CSV cell (RFC 4180): quoted when it holds a comma, quote or line break, quotes doubled. A cell starting with =, +,
 * - or @ that isn't a plain number is prefixed with ' so a spreadsheet shows it as text instead of running it.
 */
export function csvCell(value: Cell): string {
  if (value === null || value === undefined) return "";
  let s = typeof value === "number" ? (Number.isFinite(value) ? String(value) : "") : value;
  if (typeof value === "string" && /^[=+\-@]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCsv(header: readonly string[], rows: readonly Cell[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** The lived day as a calendar date (its 16:30 start's local date), e.g. 2026-11-14. */
const ymd = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const clock = (iso: string) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const round1 = (n: number) => Math.round(n * 10) / 10;

function span(rows: Cell[][]): { from: string | null; to: string | null } {
  const days = rows.map((r) => r[0]).filter((d): d is string => typeof d === "string" && d !== "").sort();
  return { from: days[0] ?? null, to: days.at(-1) ?? null };
}

export async function getRecordsExport(area: ExportArea, now = Date.now()): Promise<RecordsExport> {
  const summaries = await getDaySummaries();
  const livedOf = new Map(summaries.map((s) => [s.beyondDayId, ymd(s.livedDayStart)]));
  const sorted = [...summaries].sort((a, b) => a.livedDayStart.localeCompare(b.livedDayStart));
  let header: string[]; let rows: Cell[][];

  if (area === "weight") {
    header = ["lived_day", "time", "weight", "unit", "source"];
    rows = (await getBodyweightHistoryWithSources()).map((w) => [w.beyondDayId ? livedOf.get(w.beyondDayId) ?? ymd(w.recordedAt) : ymd(w.recordedAt), clock(w.recordedAt), w.weightLbs, "lb", "you"]);
  } else if (area === "meals") {
    // GRAYSON-MEAL-LOOKUP-001 default 7: `source` stays who entered it; `numbers_from` is where the numbers came from
    // (saved, usda, off, label, estimate; blank on older logs) and `record_id` the FDC id or barcode. `edited` marks a
    // corrected or renamed entry; `name` is the name in force.
    header = ["lived_day", "time", "name", "calories", "protein_g", "carbs_g", "fat_g", "fiber_g", "sodium_mg", "source", "numbers_from", "record_id", "edited"];
    rows = [];
    for (const day of sorted) {
      const lived = ymd(day.livedDayStart);
      for (const m of [...(await getMealEntries(day.beyondDayId))].sort((a, b) => a.at.localeCompare(b.at))) {
        rows.push([lived, clock(m.at), m.name, Math.round(m.effectiveCalories), round1(m.effectiveProteinG), round1(m.effectiveCarbsG), round1(m.effectiveFatG), m.fiberG, m.sodiumMg, "you", m.source, m.sourceId, m.correctionCount > 0 ? "yes" : ""]);
      }
    }
  } else if (area === "workouts") {
    header = ["lived_day", "time", "session", "status", "exercise", "substituted_as", "set", "set_kind", "weight_lb", "reps", "skipped", "held"];
    rows = [];
    const sessions = [...(await getTrainingHistory())].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    for (const s of sessions) {
      const record = await getWorkoutSessionRecord(s.id);
      if (!record) continue;
      const lived = livedOf.get(s.beyondDayId) ?? ymd(s.startedAt);
      const session = `${s.templateId}${s.sessionType === "STANDARD" ? "" : ` ${s.sessionType}`}`;
      for (const ex of record.exercises) for (const set of ex.sets) {
        rows.push([lived, clock(s.startedAt), session, s.status, ex.name, set.substitutedName, set.setNumber, ({ WARMUP: "warm-up", DROP: "drop", FAILURE: "to failure" } as Record<string, string>)[set.setKind ?? ""] ?? "working", set.skipped ? null : set.weight, set.skipped ? null : set.reps, set.skipped ? "yes" : "no", set.skipped || set.durationSec === undefined ? null : formatHold(set.durationSec)]);
      }
    }
  } else if (area === "garmin-workouts") {
    const { workouts, matches } = await getGarminTraining();
    header = ["lived_day", "started_at", "ended_at", "title", "kind", "distance_m", "avg_speed_m_s",
      "avg_hr_bpm", "max_hr_bpm", "elevation_gain_m", "active_kcal", "source", "linked_session"];
    rows = workouts.filter((row) => !row.edit?.hidden).map((row) => [
      ymd(livedDayStartOf(new Date(row.startTime)).toISOString()), row.startTime, row.endTime, row.title,
      row.edit?.kind ?? row.kind, row.distanceMeters, row.averageSpeedMetersPerSecond, row.heartRateAvgBpm,
      row.heartRateMaxBpm, row.elevationGainedMeters, row.activeCaloriesKcal, "garmin", matches.get(row.id),
    ]);
  } else if (area === "measurements") {
    header = ["lived_day", "site", "value", "unit", "source"];
    rows = [...(await getMeasurements())].sort((a, b) => a.measuredOn.localeCompare(b.measuredOn)).map((m) => [m.measuredOn.slice(0, 10), m.site.toLowerCase(), m.inches, "in", "you"]);
  } else if (area === "shots") {
    // GRAYSON-SHOT-LOG-001 L15a: one row per shot, then one per lived day he rated; a blank is an empty cell, never 0.
    // Every symptom he ever had a column for, hidden ones too, so no past rating is dropped.
    const [plan, shots, ratings, noise] = await Promise.all([getShotPlan(), getShots(), getSymptomRatings(), getFoodNoise()]);
    const known = new Map(plan.symptoms.map((s) => [s.id, s.name]));
    for (const { ratings: r } of ratings.values()) for (const id of Object.keys(r)) if (!known.has(id)) known.set(id, id);
    const symptomIds = [...known.keys()];
    header = ["lived_day", "record", "time", "dose", "unit", "site", "note", ...symptomIds.map((id) => known.get(id)!), "food_noise"];
    const blanks = () => symptomIds.map(() => null as Cell);
    const shotRows: Cell[][] = shots.map((s) => [ymd(shotLivedDay(new Date(s.takenAt))), "shot", clock(s.takenAt), s.dose, s.unit, siteName(plan, s.siteId), s.note ?? null, ...blanks(), null]);
    const days = [...new Set([...ratings.keys(), ...noise.keys()])];
    const dayRows: Cell[][] = days.flatMap((day) => {
      const r = ratings.get(day)?.ratings ?? {};
      const n = noise.get(day)?.rating ?? null;
      const cells = symptomIds.map((id) => (typeof r[id] === "number" ? r[id] : null));
      return cells.every((c) => c === null) && n === null ? [] : [[ymd(day), "ratings", null, null, null, null, null, ...cells, n]];
    });
    rows = [...shotRows, ...dayRows].sort((a, b) => String(a[0]).localeCompare(String(b[0])) || String(b[1]).localeCompare(String(a[1])) || String(a[2] ?? "").localeCompare(String(b[2] ?? "")));
  } else {
    header = ["lived_day", "work_or_off", "water_oz", "protein_g", "calories_eaten", "main_sleep_min", "steps", "steps_source"];
    // Steps are Garmin's watch measurements (owner entries win upstream, GARMIN-004); everything else is your logs.
    const snapshot = await getMeasuredSnapshot(now);
    const stepsOf = new Map(snapshot.steps.flatMap((p) => (p.dayId && p.value !== null ? [[p.dayId, p.value] as const] : [])));
    rows = sorted.map((d) => {
      const steps = stepsOf.get(d.beyondDayId);
      return [ymd(d.livedDayStart), d.work.declared === "UNKNOWN" ? null : d.work.declared.toLowerCase(), d.waterOz, d.proteinG === undefined ? null : round1(d.proteinG),
        d.kcal === undefined ? null : Math.round(d.kcal), d.sleep.primaryMinutes, steps, steps === undefined ? null : "garmin"];
    });
  }
  return { area, header, rows, ...span(rows) };
}

/** The file name for an area's export on a given day: beyond-weight-2026-11-19.csv. */
export const exportFileName = (area: ExportArea, now = new Date()) => `beyond-${area}-${ymd(now.toISOString())}.csv`;
