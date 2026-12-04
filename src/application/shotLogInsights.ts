import { db } from "../persistence/db";
import {
  readDoctorPagePreference,
  writeDoctorPagePreference,
  type DoctorPageCopy,
  type DoctorPageLine,
  type DoctorPagePreference,
  type DoctorPageSection,
} from "../persistence/doctorPagePreference";
import {
  currentDose,
  dayAfterShotWords,
  formatDose,
  gapCheck,
  ratingSummaries,
  siteName,
  ymdOf,
  type CurrentDose,
  type DoseChange,
  type GapCheck,
  type RatingSummary,
  type ShotEntry,
  type ShotPlan,
} from "../domain/body/shotLog";
import { getFoodNoise, getShotLogView, getShotPlan, getShots, getSymptomRatings, livedDayStartOf } from "./shotLogQueries";
import { formatShortDate, getBodyweightHistory, type WeighIn } from "./bodyTrendQueries";
import { readWeightTrendPreference, smoothWeights, TREND_ALPHA, trendReady } from "./weightTrend";
import { getStrengthReview } from "./strengthReviewQueries";
import { getDayProteinTotalG, getSchedulePattern } from "./queries";
import { getEffectiveProteinTargetG } from "./nutritionTargetQueries";
import { getRecordedContexts, livedDayOn, resolveWorkContext } from "./workContextResolution";
import { getConfirmedExceptions } from "./scheduleExceptions";

/**
 * GRAYSON-SHOT-LOG-001 L15b: what the shot log adds around it, read only. The dose on the weight trend, the mover's
 * gap check and his shift days, the doctor page's facts, the weekly SHOTS section and Delta's SHOT LOG fact. Every line
 * states a fact from his own records; none says to raise, lower or hold a dose, or reads a trend as the dose working.
 */

const DAY_MS = 86_400_000;
export type { CurrentDose, DoseChange, GapCheck, RatingSummary, DoctorPageCopy, DoctorPageLine, DoctorPageSection };
export { gapCheck, formatDose };

// ── Part 4: dose on the weight trend ─────────────────────────────────────────────────────────────────────────────────

/** A vertical tick on the weight chart: "5 mg" beside it, the screen reader's words with it. */
export interface DoseMark { at: string; label: string; spoken: string }

export function doseMarks(dose: CurrentDose | null): DoseMark[] {
  return (dose?.changes ?? []).map((c) => ({
    at: c.at,
    label: formatDose(c.to, c.unit),
    spoken: `dose ${c.fromUnit === c.unit ? `${Number(c.from.toFixed(3))}` : formatDose(c.from, c.fromUnit)} to ${formatDose(c.to, c.unit)} on ${formatShortDate(c.at)}`,
  }));
}

/** The trend's pace a week as a percent of the trend weight, from the trend at `fromIso` to its latest point. */
function trendPace(history: readonly WeighIn[], alpha: number, fromIso: string, toIso?: string): { start: { at: string; lbs: number }; end: { at: string; lbs: number }; percentPerWeek: number } | null {
  const end = toIso ? Date.parse(toIso) : Infinity;
  const points = smoothWeights(history, { alpha }).filter((p) => Date.parse(p.recordedAt) <= end);
  const from = Date.parse(fromIso);
  const first = points.filter((p) => Date.parse(p.recordedAt) <= from).at(-1) ?? points.find((p) => Date.parse(p.recordedAt) >= from);
  const last = points.at(-1);
  if (!first || !last) return null;
  const days = (Date.parse(last.recordedAt) - Date.parse(first.recordedAt)) / DAY_MS;
  if (days < 7 || first.trendLbs <= 0) return null;
  return {
    start: { at: first.recordedAt, lbs: first.trendLbs },
    end: { at: last.recordedAt, lbs: last.trendLbs },
    percentPerWeek: Math.round((((last.trendLbs - first.trendLbs) / first.trendLbs) * 100 * 7 / days) * 10) / 10,
  };
}

function paceWords(percentPerWeek: number): string {
  if (Math.abs(percentPerWeek) < 0.1) return "about level";
  return `${percentPerWeek < 0 ? "down" : "up"} about ${Math.abs(percentPerWeek).toFixed(1)}% a week`;
}

/**
 * "On 5 mg since Nov 12 (3 weeks). Trend since then: down about 0.8% a week." Only with at least 2 weeks on the dose
 * and the trend's usual minimums (5 weigh-ins over a week) since it started. `history` is the chart's own: weigh-ins
 * marked "doesn't count" are already out. Never a judgement, never a dose word beyond the fact.
 */
export function doseLine(dose: CurrentDose | null, history: readonly WeighIn[], alpha: number, now: Date): string | null {
  if (!dose) return null;
  const weeks = Math.floor((now.getTime() - Date.parse(dose.since)) / (7 * DAY_MS));
  if (weeks < 2) return null;
  const since = Date.parse(dose.since);
  if (!trendReady(history.filter((w) => Date.parse(w.recordedAt) >= since))) return null;
  const pace = trendPace(history, alpha, dose.since);
  if (!pace) return null;
  return `On ${formatDose(dose.dose, dose.unit)} since ${formatShortDate(dose.since)} (${weeks} weeks). Trend since then: ${paceWords(pace.percentPerWeek)}.`;
}

/** BODY's weight card: his current dose (with its changes) while Shot log is on, else null. */
export async function getDoseOnTrend(): Promise<CurrentDose | null> {
  const plan = await getShotPlan();
  if (!plan.on) return null;
  return currentDose(await getShots());
}

// ── Part 5: the mover ────────────────────────────────────────────────────────────────────────────────────────────────

export interface MoverDay { ymd: string; shift: "WORK" | "OFF" | null; once: GapCheck; fromNowOn: GapCheck }

/**
 * The days he can look at for this week's shot: today and the 13 after, each with his shift (work night or day off,
 * from his record, a confirmed change or the saved rotation) and both gap checks at `time`. GRAYSON picks none of them.
 */
export async function getMoverDays(time: string, now: Date = new Date()): Promise<{ plan: ShotPlan; last: ShotEntry | null; nextOn: string; days: MoverDay[] }> {
  const view = await getShotLogView(now);
  const today = ymdOf(now);
  const dates = Array.from({ length: 14 }, (_, k) => ymdOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + k, 12)));
  const [pattern, recorded, confirmed] = await Promise.all([getSchedulePattern(), getRecordedContexts(dates), getConfirmedExceptions(dates)]);
  const [h, m] = time.split(":").map(Number) as [number, number];
  const days = dates.map((ymd) => {
    const [y, mo, d] = ymd.split("-").map(Number) as [number, number, number];
    const at = new Date(y, mo - 1, d, h, m);
    const shift = resolveWorkContext(livedDayOn(ymd), pattern, recorded.get(ymd), confirmed.get(ymd)?.kind).kind;
    return { ymd, shift, once: gapCheck(view.plan, view.last?.takenAt ?? null, at), fromNowOn: gapCheck(view.plan, view.last?.takenAt ?? null, at, true) };
  }).filter((d) => d.ymd >= today);
  return { plan: view.plan, last: view.last, nextOn: view.nextOn, days };
}

// ── Part 6: the doctor page ──────────────────────────────────────────────────────────────────────────────────────────

export const DOCTOR_PAGE_FOOTER = "From my own logs in GRAYSON. Not a medical record.";
export const DOCTOR_PAGE_DEFAULT_WEEKS = 12;

const startOfYmd = (ymd: string) => { const [y, m, d] = ymd.split("-").map(Number) as [number, number, number]; return new Date(y, m - 1, d); };
const endOfYmd = (ymd: string) => { const [y, m, d] = ymd.split("-").map(Number) as [number, number, number]; return new Date(y, m - 1, d + 1); };
const shortYmd = (ymd: string) => formatShortDate(startOfYmd(ymd));
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const lift = (status: string) => status === "IMPROVING" ? "up" : status === "LOWER" ? "down" : "held";

/** The default period: since his last shared or printed page, else the last 12 weeks; always ending today. */
export function doctorPageDefaultPeriod(now: Date = new Date()): { from: string; to: string } {
  const to = ymdOf(now);
  const last = readDoctorPagePreference().lastSharedTo;
  const from = last && last < to ? last : ymdOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - DOCTOR_PAGE_DEFAULT_WEEKS * 7));
  return { from, to };
}

function ratingLine(r: RatingSummary): string {
  if (!r.daysRated) return `${r.name}: not rated in this period.`;
  return `${r.name}: rated ${plural(r.daysRated, "day")}, average ${r.average}, highest ${r.highest}${r.highestDay !== null ? `; highest on ${dayAfterShotWords(r.highestDay)}` : ""}.`;
}

/**
 * The doctor page built fresh from his logs over [from, to] (YYYY-MM-DD, inclusive). Facts only: no "missed" count,
 * no reading of what a number means. Every line is his to change or remove before he shows it.
 */
export async function buildDoctorPage(from: string, to: string, now: Date = new Date()): Promise<DoctorPageCopy> {
  const start = startOfYmd(from), end = endOfYmd(to);
  const inPeriod = (iso: string) => Date.parse(iso) >= start.getTime() && Date.parse(iso) < end.getTime();
  const [plan, shots, ratings, noise, history, review, target] = await Promise.all([
    getShotPlan(), getShots(), getSymptomRatings(), getFoodNoise(), getBodyweightHistory(), getStrengthReview(now), getEffectiveProteinTargetG(),
  ]);
  let n = 0;
  const line = (text: string): DoctorPageLine => ({ id: `l${++n}`, text });
  const sections: DoctorPageSection[] = [];

  // Medication and dose.
  const dose = currentDose(shots.filter((s) => Date.parse(s.takenAt) < end.getTime()));
  sections.push({ id: "medication", title: "Medication", lines: dose
    ? [line(`${plan.name}: ${formatDose(dose.dose, dose.unit)} since ${formatShortDate(dose.since)}.`),
      ...dose.changes.map((c) => line(`Changed from ${formatDose(c.from, c.fromUnit)} to ${formatDose(c.to, c.unit)} on ${formatShortDate(c.at)}.`))]
    : [line(`${plan.name}: no shot logged yet.`)] });

  // Shots and sites.
  const periodShots = shots.filter((s) => inPeriod(s.takenAt));
  const weeks = Math.max(1, Math.round((end.getTime() - start.getTime()) / (7 * DAY_MS)));
  const sites = new Map<string, number>();
  for (const s of periodShots) sites.set(s.siteId, (sites.get(s.siteId) ?? 0) + 1);
  sections.push({ id: "shots", title: "Shots", lines: [
    line(`${plural(periodShots.length, "shot")} logged in ${plural(weeks, "week")} (${shortYmd(from)} to ${shortYmd(to)}).`),
    ...(sites.size ? [line(`Sites used: ${[...sites].map(([id, count]) => `${siteName(plan, id)} (${count})`).join(", ")}.`)] : []),
  ] });

  // Side effects and food noise.
  const summaries = ratingSummaries(plan, shots.map((s) => livedDayStartOf(new Date(s.takenAt))),
    new Map([...ratings].map(([d, v]) => [d, v.ratings])), new Map([...noise].map(([d, v]) => [d, v.rating])),
    livedDayStartOf(start), livedDayStartOf(new Date(end.getTime() - 1)));
  sections.push({ id: "side-effects", title: "Side effects (0 none to 10 worst)", lines: summaries.filter((r) => r.id !== "food-noise").map((r) => line(ratingLine(r))) });
  const food = summaries.find((r) => r.id === "food-noise");
  if (food) sections.push({ id: "food-noise", title: "Food noise (0 quiet to 10 loud)", lines: [line(ratingLine(food))] });

  // Weight, from the same trend and "doesn't count" marks as BODY's chart.
  const alpha = TREND_ALPHA[readWeightTrendPreference().windowDays];
  const pace = trendPace(history.filter((w) => Date.parse(w.recordedAt) < end.getTime()), alpha, start.toISOString());
  sections.push({ id: "weight", title: "Weight", lines: [line(pace && Date.parse(pace.start.at) < end.getTime() && inPeriod(pace.end.at)
    ? `Trend weight ${pace.start.lbs.toFixed(1)} lb on ${formatShortDate(pace.start.at)}, ${pace.end.lbs.toFixed(1)} lb on ${formatShortDate(pace.end.at)}: ${paceWords(pace.percentPerWeek)}.`
    : "Not enough weigh-ins in this period for a trend.")] });

  // Protein over logged days (a day counts once it has any protein logged).
  const days = (await db.beyondDays.toArray()).filter((d) => inPeriod(d.startedAt));
  const grams: number[] = [];
  for (const d of days) { const g = await getDayProteinTotalG(d.id); if (g > 0) grams.push(g); }
  sections.push({ id: "protein", title: "Protein", lines: [line(grams.length
    ? `Average ${Math.round(grams.reduce((a, b) => a + b, 0) / grams.length)} g a day${target !== undefined ? ` against a ${Math.round(target)} g target` : ""}, over ${plural(grams.length, "logged day")}.`
    : "No protein logged in this period.")] });

  // Strength: the existing strength review (last 4 weeks against the 4 before).
  const lifts = review.lifts.filter((l) => l.status !== "BUILDING").sort((a, b) => b.recentSessions - a.recentSessions).slice(0, 6);
  sections.push({ id: "strength", title: "Strength (last 4 weeks against the 4 before)", lines: lifts.length
    ? lifts.map((l) => line(`${review.names[l.exerciseId] ?? l.exerciseId}: ${lift(l.status)}${l.recentBest ? ` (best ${l.recentBest.weight} × ${l.recentBest.reps})` : ""}.`))
    : [line("Not enough workouts yet to compare.")] });

  return { from, to, sections, questions: "", footer: DOCTOR_PAGE_FOOTER };
}

/** His kept copy, if any. */
export function readDoctorPage(): DoctorPagePreference { return readDoctorPagePreference(); }
/** Keep his edited copy on this phone. */
export function keepDoctorPage(copy: DoctorPageCopy): void { writeDoctorPagePreference({ ...readDoctorPagePreference(), copy }); }
/** START FRESH: drop his copy (the next open rebuilds from his logs). */
export function forgetDoctorPage(): void { writeDoctorPagePreference({ ...readDoctorPagePreference(), copy: null }); }
/** He shared or printed it: the next page starts where this one ended. */
export function markDoctorPageShared(to: string): void { writeDoctorPagePreference({ ...readDoctorPagePreference(), lastSharedTo: to }); }

/** The page as plain text, for SHARE. */
export function doctorPageText(copy: DoctorPageCopy, title: string): string {
  const parts = [`${title} · ${shortYmd(copy.from)} to ${shortYmd(copy.to)}`];
  for (const s of copy.sections) if (s.lines.some((l) => l.text.trim())) parts.push(`${s.title}\n${s.lines.filter((l) => l.text.trim()).map((l) => `- ${l.text.trim()}`).join("\n")}`);
  parts.push(`Questions for my prescriber\n${copy.questions.trim() || "-"}`);
  parts.push(copy.footer);
  return parts.join("\n\n");
}

// ── Weekly check-in ─────────────────────────────────────────────────────────────────────────────────────────────────

export interface WeeklyShots {
  shots: { takenAt: string; dose: string }[];
  /** The two highest-rated symptoms this week, with the day after the shot each ran highest. */
  top: RatingSummary[];
  foodNoiseAverage: number | null;
}

/** The weekly check-in's SHOTS section: only while Shot log is on. Read-only, no grade. */
export async function getWeeklyShots(now: Date = new Date()): Promise<WeeklyShots | null> {
  const plan = await getShotPlan();
  if (!plan.on) return null;
  const [shots, ratings, noise] = await Promise.all([getShots(), getSymptomRatings(), getFoodNoise()]);
  const end = now.getTime(), start = end - 7 * DAY_MS;
  const summaries = ratingSummaries(plan, shots.map((s) => livedDayStartOf(new Date(s.takenAt))),
    new Map([...ratings].map(([d, v]) => [d, v.ratings])), new Map([...noise].map(([d, v]) => [d, v.rating])),
    livedDayStartOf(new Date(start + 1)), livedDayStartOf(now));
  return {
    shots: shots.filter((s) => Date.parse(s.takenAt) > start && Date.parse(s.takenAt) <= end).map((s) => ({ takenAt: s.takenAt, dose: formatDose(s.dose, s.unit) })),
    top: summaries.filter((r) => r.id !== "food-noise" && r.daysRated > 0)
      .sort((a, b) => (b.highest ?? 0) - (a.highest ?? 0) || (b.average ?? 0) - (a.average ?? 0)).slice(0, 2),
    foodNoiseAverage: summaries.find((r) => r.id === "food-noise")?.average ?? null,
  };
}

// ── Delta ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Delta's SHOT LOG fact, or null. Only with Shot log on and his setup answer YES; the caller adds the second switch,
 * the personal opt-in. Facts only.
 */
export async function getShotLogDeltaFact(now: Date = new Date()): Promise<{ text: string; revision: string } | null> {
  const plan = await getShotPlan();
  if (!plan.on || plan.deltaReads !== true) return null;
  const [view, history] = await Promise.all([getShotLogView(now), getBodyweightHistory()]);
  const dose = currentDose([...view.shots].reverse());
  const shownTable = view.table.filter((row) => row.id !== "food-noise").map((row) => {
    const cells = row.cells.map((c, i) => (c.average === null ? null : `${dayAfterShotWords(i)} ${c.average}`)).filter(Boolean);
    return cells.length ? `${row.name}: ${cells.join(", ")}` : null;
  }).filter(Boolean);
  const noise = view.table.find((r) => r.id === "food-noise");
  const noiseRated = noise?.cells.filter((c) => c.average !== null) ?? [];
  const line = doseLine(dose, history, TREND_ALPHA[readWeightTrendPreference().windowDays], now);
  const parts = [
    dose ? `current dose ${formatDose(dose.dose, dose.unit)} since ${formatShortDate(dose.since)}` : "no shot logged yet",
    view.last ? `last shot ${formatShortDate(view.last.takenAt)}` : null,
    `next due ${shortYmd(view.nextOn)}`,
    shownTable.length ? `side effects by day after the shot, averaged over his last ${plan.tableShots} shots (0 none to 10 worst): ${shownTable.join("; ")}` : "no side effects rated",
    noiseRated.length ? `food noise average ${Math.round((noiseRated.reduce((a, c) => a + c.average!, 0) / noiseRated.length) * 10) / 10} of 10` : null,
    line,
  ].filter(Boolean);
  // Facts only. The rule Delta keeps about them lives in PERSONA (alfredClient.ts), not in the record.
  const text = `SHOT LOG (his own records; he said Delta may read them): ${parts.join("; ")}.`;
  return { text, revision: JSON.stringify([plan, view.shots.map((s) => s.headEventId), view.table, line]) };
}
