import type { RunningSession } from "../common/types";
import { RUNNING_SEGMENT_MAX_SECONDS, RUNNING_SEGMENT_MIN_SECONDS, type RunningSegment, type RunningSegmentKind } from "./runningPlan";

/**
 * TDP-3 (Gavin, 2026-12-28): five planned cardio sessions on the run engine. Each part is a run segment with its own
 * words; the RUN and WALK kinds only carry the buzz, so Health Bridge needs no change. The times are plain starting
 * points, all his to edit; no calorie, zone or effort claim is made about them.
 */
export const CARDIO_IDS = ["incline-walk", "bike-steady", "bike-intervals", "stair-climber", "rower-intervals"] as const;
export type CardioId = (typeof CARDIO_IDS)[number];
export interface CardioPlan { id: CardioId; name: string; segments: RunningSegment[] }

export const CARDIO_NAME_MAX = 40;
export const CARDIO_PART_WORDS_MAX = 40;
export const CARDIO_PARTS_MAX = 40;

const part = (kind: RunningSegmentKind, minutes: number, words: string): RunningSegment => ({ kind, seconds: Math.round(minutes * 60), words });
const rounds = (count: number, hard: RunningSegment, easy: RunningSegment) => Array.from({ length: count }, () => [{ ...hard }, { ...easy }]).flat();

export const CARDIO_STARTERS: readonly CardioPlan[] = [
  { id: "incline-walk", name: "Incline walk", segments: [part("WARMUP", 5, "Flat walk"), part("WALK", 20, "Incline walk"), part("COOLDOWN", 5, "Flat walk")] },
  { id: "bike-steady", name: "Bike, steady", segments: [part("WARMUP", 5, "Easy pedal"), part("RUN", 25, "Steady pedal"), part("COOLDOWN", 5, "Easy pedal")] },
  { id: "bike-intervals", name: "Bike intervals", segments: [part("WARMUP", 5, "Easy pedal"), ...rounds(8, part("RUN", 1, "Hard pedal"), part("WALK", 1.5, "Easy pedal")), part("COOLDOWN", 5, "Easy pedal")] },
  { id: "stair-climber", name: "Stair climber", segments: [part("WARMUP", 3, "Slow climb"), part("RUN", 14, "Steady climb"), part("COOLDOWN", 3, "Slow climb")] },
  { id: "rower-intervals", name: "Rower intervals", segments: [part("WARMUP", 5, "Easy row"), ...rounds(6, part("RUN", 1, "Hard row"), part("WALK", 2, "Easy row")), part("COOLDOWN", 5, "Easy row")] },
];

export const isCardioId = (id: string): id is CardioId => (CARDIO_IDS as readonly string[]).includes(id);
export const cardioStarter = (id: CardioId): CardioPlan => structuredClone(CARDIO_STARTERS.find((c) => c.id === id)!);
/** The five in order, each his own version where he saved one. */
export const cardioPlans = (own: readonly CardioPlan[] = []): CardioPlan[] => CARDIO_IDS.map((id) => structuredClone(own.find((c) => c.id === id) ?? cardioStarter(id)));

/** Null when a session can be saved; otherwise the plain message to show him. */
export function cardioPlanProblem(plan: Pick<CardioPlan, "name" | "segments">): string | null {
  const name = plan.name.trim();
  if (!name) return "Give the session a name.";
  if (name.length > CARDIO_NAME_MAX) return `A name can be at most ${CARDIO_NAME_MAX} characters.`;
  if (plan.segments.length === 0) return "A session needs at least one part.";
  if (plan.segments.length > CARDIO_PARTS_MAX) return `A session can have at most ${CARDIO_PARTS_MAX} parts.`;
  for (const s of plan.segments) {
    if (!s.words?.trim()) return "Give each part its words.";
    if (s.words.trim().length > CARDIO_PART_WORDS_MAX) return `A part's words can be at most ${CARDIO_PART_WORDS_MAX} characters.`;
    if (!Number.isInteger(s.seconds) || s.seconds < RUNNING_SEGMENT_MIN_SECONDS) return "Each part needs at least 5 seconds.";
    if (s.seconds > RUNNING_SEGMENT_MAX_SECONDS) return "A part can be at most 90 minutes.";
  }
  return null;
}

/**
 * A cardio session's row in `runningSessions`: the run row without a place in the running plan, and with the name it
 * had. Its own kind, so everything that reads runs passes it by.
 */
export interface CardioSession extends Omit<RunningSession, "kind" | "planId" | "phase" | "week" | "run"> {
  kind: "CARDIO";
  cardioId: CardioId;
  name: string;
}
/** What the live screen, the cues and pause, resume and end work on. */
export type TimedSession = RunningSession | CardioSession;
export const isCardioSession = (session: TimedSession): session is CardioSession => session.kind === "CARDIO";
