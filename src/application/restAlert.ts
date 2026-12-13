import type { RunCuePayload, RunCuePayloadCue } from "./runCueBridge";

/**
 * GRAYSON-REST-ALERT-001 (Gavin, 2026-11-27, row L2): the end of a rest, and of a timed set, buzzed and spoken by
 * Health Bridge with the phone locked. BEYOND hands the Bridge one short timeline per rest through the run cues' own
 * link and envelope (runCueBridge.ts), with two kinds the Bridge learned in 0.17: REST (the end, spoken and buzzed) and
 * SOON (the heads-up, a short buzz). Everything here is pure apart from the preference's localStorage read and write.
 *
 * His choices live in `beyond.restAlert.v1` (a preference, not an event: no rest changes when he edits it), validated
 * on read like the other beyond.*.v1 preferences, and carried in the backup's settings block (settingsTransfer.ts).
 */
export const REST_ALERT_KEY = "beyond.restAlert.v1";

/** What he hears at the end: the whole line, "Rest's up" only, or the buzz alone. */
export type RestAlertVoice = "FULL" | "SHORT" | "NONE";
export const REST_ALERT_HEADS_UP = [0, 5, 10, 15] as const;
export type RestAlertHeadsUp = (typeof REST_ALERT_HEADS_UP)[number];

export interface RestAlertPrefs {
  /** The REST ALERT switch; unset means not chosen yet, and the default comes from whether Health Bridge is set up. */
  on?: boolean;
  voice: RestAlertVoice;
  /** Seconds of warning before the end (a short buzz); 0 is off. */
  headsUp: RestAlertHeadsUp;
  /** A timed set (a plank) also alerts at its target. */
  timed: boolean;
}

export const DEFAULT_REST_ALERT_PREFS: RestAlertPrefs = { voice: "FULL", headsUp: 0, timed: true };

const VOICES: readonly RestAlertVoice[] = ["FULL", "SHORT", "NONE"];

export function readRestAlertPrefs(): RestAlertPrefs {
  let raw: unknown;
  try { raw = JSON.parse(localStorage.getItem(REST_ALERT_KEY) ?? "null"); } catch { raw = null; }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...DEFAULT_REST_ALERT_PREFS };
  const v = raw as Record<string, unknown>;
  return {
    ...(typeof v.on === "boolean" ? { on: v.on } : {}),
    voice: VOICES.includes(v.voice as RestAlertVoice) ? v.voice as RestAlertVoice : DEFAULT_REST_ALERT_PREFS.voice,
    headsUp: (REST_ALERT_HEADS_UP as readonly unknown[]).includes(v.headsUp) ? v.headsUp as RestAlertHeadsUp : DEFAULT_REST_ALERT_PREFS.headsUp,
    timed: typeof v.timed === "boolean" ? v.timed : DEFAULT_REST_ALERT_PREFS.timed,
  };
}

export function writeRestAlertPrefs(prefs: RestAlertPrefs): void {
  const value = { ...(typeof prefs.on === "boolean" ? { on: prefs.on } : {}), voice: prefs.voice, headsUp: prefs.headsUp, timed: prefs.timed };
  try { localStorage.setItem(REST_ALERT_KEY, JSON.stringify(value)); } catch { /* storage blocked: the defaults stay */ }
}

/** RESET: everything back to the defaults; the switch stays as he set it. */
export function resetRestAlertPrefs(prefs: RestAlertPrefs): RestAlertPrefs {
  const next: RestAlertPrefs = { ...DEFAULT_REST_ALERT_PREFS, ...(typeof prefs.on === "boolean" ? { on: prefs.on } : {}) };
  writeRestAlertPrefs(next);
  return next;
}

/** The switch as it stands: his choice if he's made one, otherwise on once Health Bridge has sent BEYOND data. */
export const restAlertOn = (prefs: RestAlertPrefs, bridgeSeen: boolean): boolean => prefs.on ?? bridgeSeen;

/** The set that comes after the rest, as TRAIN would log it. */
export interface RestNextSet {
  name: string;
  setNumber: number;
  total: number;
  /** Pounds; 0 for bodyweight. */
  weight: number;
  /** 0 when the box is still empty. */
  reps: number;
  /** A timed set's target, in seconds. */
  holdSec?: number;
}

/** "45 seconds", "2 minutes", "1 minute 30 seconds": how the voice reads a hold. */
export function spokenSeconds(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  const min = m === 1 ? "1 minute" : `${m} minutes`;
  const secs = r === 1 ? "1 second" : `${r} seconds`;
  if (m === 0) return secs;
  return r === 0 ? min : `${min} ${secs}`;
}

/** "Bench press, set 3 of 4, 185 for 8." / "Push-up, set 2 of 3, 12 reps." / "Plank, set 2 of 3, 45 seconds." */
export function nextSetWords(next: RestNextSet): string {
  const head = `${next.name}, set ${next.setNumber} of ${next.total}`;
  if (next.holdSec !== undefined) {
    const hold = spokenSeconds(next.holdSec);
    return `${head}, ${next.weight > 0 ? `${next.weight} for ${hold}` : hold}.`;
  }
  if (next.reps > 0) return `${head}, ${next.weight > 0 ? `${next.weight} for ${next.reps}` : `${next.reps} reps`}.`;
  return `${head}${next.weight > 0 ? `, ${next.weight} pounds` : ""}.`;
}

/** The line at the end of a rest, by his voice choice. */
export function restEndLine(next: RestNextSet | null, voice: RestAlertVoice): string {
  if (voice === "FULL" && next) return `Rest's up. ${nextSetWords(next)}`;
  return "Rest's up.";
}

/** Whole seconds from now until `endsAtMs`, rounded up, so the REST cue lands on the rest's own end. */
function secondsUntil(endsAtMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((endsAtMs - nowMs) / 1000));
}

function timeline(endAt: number, text: string, prefs: RestAlertPrefs): RunCuePayloadCue[] {
  const speak = prefs.voice !== "NONE";
  const cues: RunCuePayloadCue[] = [];
  if (prefs.headsUp > 0 && endAt > prefs.headsUp) cues.push({ at: endAt - prefs.headsUp, kind: "SOON", text: "", speak: false, buzz: true });
  cues.push({ at: endAt, kind: "REST", text, speak, buzz: true });
  return cues;
}

const title = (text: string) => text.slice(0, 80);

/**
 * The rest timeline for the Bridge. The id carries the rest's end, so a rest ± (a new end) is a fresh timeline and
 * the same rest sent twice is the same one. `startedAt` is set so the REST cue falls exactly on `activeRestEndsAt`.
 */
export function restCuePayload(sessionId: string, restEndsAt: string, next: RestNextSet | null, prefs: RestAlertPrefs, nowMs: number = Date.now()): RunCuePayload {
  const endsMs = Date.parse(restEndsAt);
  const endAt = secondsUntil(endsMs, nowMs);
  return {
    v: 1, id: `${sessionId}:rest:${restEndsAt}`.slice(0, 80),
    title: title(next ? `Rest · next ${next.name} set ${next.setNumber}` : "Rest"),
    startedAt: endsMs - endAt * 1000, pausedMs: 0,
    cues: timeline(endAt, restEndLine(next, prefs.voice), prefs),
  };
}

/** A timed set held from `startedAtMs`: "Time. Plank done." at its target. */
export function holdCuePayload(sessionId: string, exerciseName: string, setNumber: number, targetSec: number, startedAtMs: number, prefs: RestAlertPrefs): RunCuePayload {
  const at = Math.max(1, Math.round(targetSec));
  return {
    v: 1, id: `${sessionId}:hold:${startedAtMs}`.slice(0, 80),
    title: title(`${exerciseName} · set ${setNumber}`), startedAt: startedAtMs, pausedMs: 0,
    cues: timeline(at, prefs.voice === "FULL" ? `Time. ${exerciseName} done.` : "Time.", prefs),
  };
}
