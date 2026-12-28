import { livedDayKey } from "../../components/BootSequence";
import type { ShapeKept } from "../../../application/dayOffShape";

/**
 * GRAYSON-DAY-OFF-SHAPE-001: his Shape today? settings (MORE → Settings → TODAY), saved on this phone at once and
 * carried by the backup ("Day-off shape"), and today's answer (kept or NOT TODAY), which is this phone's for the lived
 * day (16:30 → 16:30) only and doesn't travel. A convenience, not a record: the plan items are the record.
 */
export const DAY_OFF_SHAPE_KEY = "beyond.dayOffShape.v1";
const TODAY_KEY = "beyond.dayOffShape.today.v1";

export interface DayOffShapeSettings { on: boolean; personOn: boolean; person: string | null }
export const DEFAULT_DAY_OFF_SHAPE: DayOffShapeSettings = { on: true, personOn: false, person: null };

export function readDayOffShapeSettings(): DayOffShapeSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(DAY_OFF_SHAPE_KEY) ?? "null") as Partial<Record<keyof DayOffShapeSettings, unknown>> | null;
    if (!raw || typeof raw !== "object") return { ...DEFAULT_DAY_OFF_SHAPE };
    const person = typeof raw.person === "string" && raw.person.trim() ? raw.person.trim().slice(0, 60) : null;
    return { on: raw.on !== false, personOn: raw.personOn === true, person };
  } catch { return { ...DEFAULT_DAY_OFF_SHAPE }; }
}

export function writeDayOffShapeSettings(next: DayOffShapeSettings): void {
  try { localStorage.setItem(DAY_OFF_SHAPE_KEY, JSON.stringify(next)); } catch { /* not remembered */ }
}

/** The person row's name, only while he has it on and has picked someone. */
export const shapePersonOf = (s: DayOffShapeSettings): string | null => (s.personOn ? s.person : null);

export type ShapeToday = { state: "NOT_TODAY" } | { state: "KEPT"; kept: ShapeKept } | null;

export function readShapeToday(now: Date): ShapeToday {
  try {
    const raw = JSON.parse(localStorage.getItem(TODAY_KEY) ?? "null") as { day?: unknown; state?: unknown; kept?: unknown } | null;
    if (!raw || raw.day !== livedDayKey(now)) return null;
    if (raw.state === "NOT_TODAY") return { state: "NOT_TODAY" };
    if (raw.state === "KEPT" && raw.kept && typeof raw.kept === "object") return { state: "KEPT", kept: raw.kept as ShapeKept };
    return null;
  } catch { return null; }
}

export function writeShapeToday(now: Date, today: ShapeToday): void {
  try {
    if (!today) localStorage.removeItem(TODAY_KEY);
    else localStorage.setItem(TODAY_KEY, JSON.stringify({ day: livedDayKey(now), ...today }));
  } catch { /* not remembered */ }
}
