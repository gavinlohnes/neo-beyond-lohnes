import { getDaySummaries } from "../dayLedgerQueries";
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const hm = (minutes: number) => `${Math.floor(minutes / 60)}h${String(Math.round(minutes % 60)).padStart(2, "0")}`;

type DaySummary = Awaited<ReturnType<typeof getDaySummaries>>[number];
/** One lived day as a line Alfred can cite (shared with ALFRED-004's get_days). */
/** GRAYSON-DELTA-READS-001: a part he kept out of Delta (Check-ins, Quit tracker) reads as not shared, never as a value. */
export interface DayLineParts { checkIn: boolean; quit: boolean; food?: boolean }
export function dayLine(s: DaySummary, parts: DayLineParts = { checkIn: true, quit: true }): string {
  const sets = s.workouts.reduce((n, w) => n + (w.setsLogged ?? 0), 0);
  return `- ${day(s.livedDayStart)}: ${s.work.declared}${s.work.declared !== s.work.scheduled ? ` (scheduled ${s.work.scheduled})` : ""}; sleep ${s.sleep.primaryMinutes !== undefined ? hm(s.sleep.primaryMinutes) : "-"}${s.sleep.napMinutes ? ` + nap ${hm(s.sleep.napMinutes)}` : ""}; ${parts.food === false ? "food not shared" : `protein ${s.proteinG !== undefined ? Math.round(s.proteinG) + " g" : "-"}; kcal ${s.kcal !== undefined ? Math.round(s.kcal) : "-"}; water ${s.waterOz !== undefined ? Math.round(s.waterOz) + " oz" : "-"}`}; check-in ${parts.checkIn ? s.checkIn?.capacity ?? "-" : "not shared"}; workouts ${s.workouts.length ? `${s.workouts.length} (${sets} sets)` : "-"}; ${parts.quit ? `urges ${s.urges.length}; clean day ${s.cleanDay ? "yes" : "-"}` : "quit tracker not shared"}.`;
}

