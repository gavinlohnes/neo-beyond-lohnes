/**
 * GRAYSON-QUIT-BREATHE-001: BREATHE's pace. The NHS's own exercise: breathe in for 5, out for 5, for 5 minutes
 * (NHS, "Breathing exercises for stress"). Every number is his to change (in and out 3 to 8 seconds, 1 to 10 minutes),
 * with reset. Pure apart from the device preference below, so the timing is tested.
 */
export type BreathingPhase = "IN" | "OUT";
export interface BreathingPace { inSeconds: number; outSeconds: number; minutes: number }
export interface BreathingSettings extends BreathingPace { buzz: boolean; showFirst: boolean }

export const NHS_PACE: BreathingPace = { inSeconds: 5, outSeconds: 5, minutes: 5 };
export const DEFAULT_BREATHING: BreathingSettings = { ...NHS_PACE, buzz: false, showFirst: true };
export const PHASE_SECONDS = { min: 3, max: 8 } as const;
export const MINUTES = { min: 1, max: 10 } as const;
export const PHASE_WORDS: Record<BreathingPhase, string> = { IN: "Breathe in", OUT: "Breathe out" };

export interface BreathingMoment {
  phase: BreathingPhase;
  /** 1 to the phase's seconds: the number he counts to. */
  count: number;
  /** 0..1 through the phase, for the circle. */
  progress: number;
  /** Whole seconds left in the run, rounded up. */
  secondsLeft: number;
  done: boolean;
}

/** Where a run stands `elapsedMs` after it started. Negative or non-finite times read as the start. */
export function breathingAt(elapsedMs: number, pace: BreathingPace): BreathingMoment {
  const totalMs = pace.minutes * 60_000;
  const ms = Number.isFinite(elapsedMs) && elapsedMs > 0 ? Math.min(elapsedMs, totalMs) : 0;
  const inMs = pace.inSeconds * 1000, cycle = inMs + pace.outSeconds * 1000;
  const inCycle = ms % cycle;
  const phase: BreathingPhase = inCycle < inMs ? "IN" : "OUT";
  const intoPhase = phase === "IN" ? inCycle : inCycle - inMs;
  const phaseSeconds = phase === "IN" ? pace.inSeconds : pace.outSeconds;
  return {
    phase,
    count: Math.min(phaseSeconds, Math.floor(intoPhase / 1000) + 1),
    progress: Math.min(1, intoPhase / (phaseSeconds * 1000)),
    secondsLeft: Math.max(0, Math.ceil((totalMs - ms) / 1000)),
    done: ms >= totalMs,
  };
}

/** The circle's size: it grows while he breathes in and shrinks while he breathes out. */
export function circleScale(m: Pick<BreathingMoment, "phase" | "progress">): number {
  return m.phase === "IN" ? 0.55 + 0.45 * m.progress : 1 - 0.45 * m.progress;
}

/** "4:05 left". */
export function timeLeft(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} left`;
}

/** "5 minutes done." */
export function doneLine(minutes: number): string {
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"} done.`;
}

const clampInt = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : fallback;

/**
 * A device preference in localStorage, like the other view settings; it travels in the backup's settings block
 * (TRAVELLING_SETTINGS, "Breathing pace"). Never throws; anything unreadable reads as the NHS default.
 */
export const BREATHING_KEY = "beyond.breathingPace.v1";

export function readBreathingSettings(): BreathingSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(BREATHING_KEY) ?? "null") as Partial<Record<keyof BreathingSettings, unknown>> | null;
    if (!raw || typeof raw !== "object") return { ...DEFAULT_BREATHING };
    return {
      inSeconds: clampInt(raw.inSeconds, PHASE_SECONDS.min, PHASE_SECONDS.max, NHS_PACE.inSeconds),
      outSeconds: clampInt(raw.outSeconds, PHASE_SECONDS.min, PHASE_SECONDS.max, NHS_PACE.outSeconds),
      minutes: clampInt(raw.minutes, MINUTES.min, MINUTES.max, NHS_PACE.minutes),
      buzz: raw.buzz === true,
      showFirst: raw.showFirst !== false,
    };
  } catch {
    return { ...DEFAULT_BREATHING };
  }
}

export function writeBreathingSettings(settings: BreathingSettings): void {
  try { localStorage.setItem(BREATHING_KEY, JSON.stringify(settings)); } catch { /* storage blocked: the default stays */ }
}
