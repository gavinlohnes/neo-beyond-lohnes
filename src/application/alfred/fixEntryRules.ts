import type { DayLogEntry, LogKind } from "../logEntries";
import { resolveWhen } from "../logTimes";

/**
 * ALFRED-FIX-001: the pure rules of a fix card (no storage), shared by Alfred and the free helper. See fixEntries.ts.
 */
export type FixAction = "move" | "correct" | "remove";
/** GRAYSON-TELL-DELTA-FIX-001: a sleep or a weigh-in can be fixed too (correct or remove; never moved). */
export type FixKind = LogKind | "SLEEP" | "WEIGHT";
export interface FixValues { calories?: number; protein_g?: number; carbs_g?: number; fat_g?: number; oz?: number; grams?: number;
  /** SLEEP: the right length in whole minutes. */
  minutes?: number;
  /** WEIGHT: the right weight in pounds. */
  lbs?: number;
  /** GRAYSON-MEAL-LOOKUP-001 default 12: a meal's new name. */
  name?: string }
/** What the card shows and the confirm re-checks: the entry as it stood when the card was made. */
export interface FixSnapshot {
  beyond_day_id: string; kind: FixKind; name: string; at: string;
  calories?: number; protein_g?: number; carbs_g?: number; fat_g?: number; oz?: number; grams?: number; minutes?: number; lbs?: number;
}
/** One entry a fix may name: a meal, water or protein log (DayLogEntry), a sleep or a weigh-in. */
export interface FixEntry {
  kind: FixKind; beyondDayId: string; dayStartedAt: string; rootEventId: string; headEventId: string; at: string; name: string;
  calories?: number; proteinG?: number; carbsG?: number; fatG?: number; oz?: number; grams?: number;
  minutes?: number; lbs?: number;
  /** SLEEP: filled by Garmin and not yet corrected by him. */
  fromGarmin?: boolean;
}
export interface FixProposal {
  kind: "fix_entry"; action: FixAction; entry_id: string;
  /** "HH:MM" as asked (move). */
  time?: string | undefined;
  values?: FixValues | undefined;
  /** Filled by BEYOND before the card shows. */
  entry?: FixSnapshot | undefined;
  to_at?: string | undefined;
}

export const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const r1 = (n: number | undefined) => Math.round((n ?? 0) * 10) / 10;
export function snapshotOf(e: DayLogEntry | FixEntry): FixSnapshot {
  return {
    beyond_day_id: e.beyondDayId, kind: e.kind, name: e.name, at: e.at,
    ...(e.calories !== undefined ? { calories: e.calories } : {}), ...(e.proteinG !== undefined ? { protein_g: e.proteinG } : {}),
    ...(e.carbsG !== undefined ? { carbs_g: e.carbsG } : {}), ...(e.fatG !== undefined ? { fat_g: e.fatG } : {}),
    ...(e.oz !== undefined ? { oz: e.oz } : {}), ...(e.grams !== undefined ? { grams: e.grams } : {}),
    ...("minutes" in e && e.minutes !== undefined ? { minutes: e.minutes } : {}), ...("lbs" in e && e.lbs !== undefined ? { lbs: e.lbs } : {}),
  };
}
/** "7 h 00 min". */
export const hoursMinutes = (minutes: number) => `${Math.floor(minutes / 60)} h ${String(Math.round(minutes % 60)).padStart(2, "0")} min`;
/** "Tue, Nov 24". */
export const dayLabel = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
export function describeAmount(s: FixSnapshot): string {
  if (s.kind === "SLEEP") return hoursMinutes(s.minutes ?? 0);
  if (s.kind === "WEIGHT") return `${r1(s.lbs)} lb`;
  if (s.kind === "WATER") return `${r1(s.oz)} oz`;
  if (s.kind === "PROTEIN") return `${r1(s.grams)} g protein`;
  return `${Math.round(s.calories ?? 0)} kcal · ${r1(s.protein_g)} g protein`;
}

const VALUE_KEYS: Record<FixKind, Exclude<keyof FixValues, "name">[]> = { MEAL: ["calories", "protein_g", "carbs_g", "fat_g"], WATER: ["oz"], PROTEIN: ["grams"], SLEEP: ["minutes"], WEIGHT: ["lbs"] };
/** SLEEP: up to a whole day, in whole minutes. WEIGHT: 50 to 700 lb (the brief). */
export const SLEEP_MAX_MINUTES = 24 * 60;
export const WEIGHT_MIN_LBS = 50;
export const WEIGHT_MAX_LBS = 700;
const inRange = (k: Exclude<keyof FixValues, "name">, v: number, kind: FixKind) => {
  if (k === "minutes") return Number.isInteger(v) && v > 0 && v <= SLEEP_MAX_MINUTES;
  if (k === "lbs") return v >= WEIGHT_MIN_LBS && v <= WEIGHT_MAX_LBS;
  return v >= 0 && (kind === "MEAL" || v > 0) && v <= (k === "calories" ? 10000 : 1000);
};
/** The values a correction may carry for this kind; null when none change or one is out of range. */
export function cleanValues(kind: FixKind, values: FixValues | undefined, current: FixSnapshot): FixValues | null {
  const out: FixValues = {};
  for (const k of VALUE_KEYS[kind]) {
    const v = values?.[k];
    if (v === undefined) continue;
    if (!Number.isFinite(v) || !inRange(k, v, kind)) return null;
    if (Math.round(v * 10) !== Math.round((current[k] ?? 0) * 10)) out[k] = Math.round(v * 10) / 10;
  }
  // Default 12: a meal can be renamed; an empty or unchanged name changes nothing.
  const name = typeof values?.name === "string" ? values.name.trim().slice(0, 80) : "";
  if (kind === "MEAL" && name && name !== current.name) out.name = name;
  return Object.keys(out).length ? out : null;
}

/** "HH:MM" inside the entry's lived day (16:30 to 16:30, so later than now is allowed, as LOG-TIME-001), or null. */
export function placeTime(time: string, dayStartedAt: string, now = new Date(), dayCreatedAt?: string): string | null {
  // A real clock time only: "25:00" must be refused, not rolled over to 01:00.
  const m = time.match(/^(\d{2}):(\d{2})$/);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return resolveWhen({ kind: "AT", hhmm: time }, dayStartedAt, now, dayCreatedAt) ?? null;
}

const LABELS: Record<Exclude<keyof FixValues, "name" | "minutes" | "lbs">, [string, string]> = { calories: ["", " kcal"], protein_g: ["protein ", " g"], carbs_g: ["carbs ", " g"], fat_g: ["fat ", " g"], oz: ["", " oz"], grams: ["", " g protein"] };
/** One line for the confirm card, from the real record. */
export function describeFix(p: FixProposal): string {
  const e = p.entry;
  if (!e) return "Fix an entry";
  // GRAYSON-TELL-DELTA-FIX-001: "Sleep on Tue, Nov 24 at 14:10: 7 h 00 min → 6 h 30 min".
  if (e.kind === "SLEEP" || e.kind === "WEIGHT") {
    const what = `${e.name} on ${dayLabel(e.at)} at ${hhmm(e.at)}`;
    if (p.action === "remove") return `Remove ${what.charAt(0).toLowerCase()}${what.slice(1)} (${describeAmount(e)})`;
    const to = e.kind === "SLEEP" ? hoursMinutes(p.values?.minutes ?? 0) : `${r1(p.values?.lbs)} lb`;
    return `${what}: ${describeAmount(e)} → ${to}`;
  }
  if (p.action === "move") return `Move ${e.name} · ${hhmm(e.at)} → ${hhmm(p.to_at!)}`;
  if (p.action === "remove") return `Remove ${e.name} (${describeAmount(e)} · ${hhmm(e.at)})`;
  const changes = (Object.keys(p.values ?? {}) as (keyof FixValues)[]).map((k) => {
    if (k === "name") return `name → ${p.values!.name}`;
    if (k === "minutes" || k === "lbs") return "";
    const [pre, post] = LABELS[k]; return `${pre}${r1(e[k])} → ${r1(p.values![k])}${post}`;
  });
  return `Correct ${e.name} · ${changes.join("; ")}`;
}

