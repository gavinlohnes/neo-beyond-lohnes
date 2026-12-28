import { useEffect, useId, useRef } from "react";
import type { RunningGarminHint } from "../../../application/runningQueries";
import type { RunningPosition, RunningSegment } from "../../../domain/workout/runningPlan";
import { formatDate } from "../../formatDate";
import { describeRunningLength, describeRunningPosition } from "./trainCopy";

/**
 * GRAYSON-RUN-LEVEL-001: "How long can you run without stopping right now?", asked once before his first run (and
 * again from START AT MY LEVEL). One tap puts him at Run 1 of the week that fits (startWeekForMinutes, from his own
 * plan), with UNDO. Calm: no rating of him, no test run, and the Garmin line is only a hint.
 */
export const RUNNING_LEVEL_QUESTION = "How long can you run without stopping right now?";

/** Each answer's minutes; null is NOT SURE, which keeps his place (Week 1 before his first run). */
export const RUNNING_LEVEL_ANSWERS: readonly { label: string; minutes: number | null }[] = [
  { label: "NOT YET", minutes: 0 },
  { label: "ABOUT 3 MINUTES", minutes: 3 },
  { label: "ABOUT 5 MINUTES", minutes: 5 },
  { label: "ABOUT 20 MINUTES", minutes: 20 },
  { label: "ABOUT 25 MINUTES", minutes: 25 },
  { label: "30 MINUTES", minutes: 30 },
  { label: "NOT SURE", minutes: null },
];

/** TDP-1: phase two starts from 30 minutes, so it asks from there. */
export const RUNNING_PHASE_TWO_ANSWERS: typeof RUNNING_LEVEL_ANSWERS = [
  { label: "30 MINUTES", minutes: 30 },
  { label: "ABOUT 35 MINUTES", minutes: 35 },
  { label: "40 MINUTES OR MORE", minutes: 40 },
  { label: "NOT SURE", minutes: null },
];

const minutesWord = (seconds: number) => {
  const minutes = seconds / 60;
  return Number.isInteger(minutes) ? String(minutes) : minutes.toFixed(1).replace(/\.0$/, "");
};

/** "runs of 3 and 5 minutes", "runs of 1 minute", "one 20-minute run": the run lengths of one planned run. */
export function describeRunLengths(segments: readonly RunningSegment[]): string {
  const runs = segments.filter((s) => s.kind === "RUN").map((s) => s.seconds);
  if (runs.length === 0) return "walking only";
  if (runs.length === 1) return `one ${minutesWord(runs[0]!)}-minute run`;
  const lengths = [...new Set(runs)].sort((a, b) => a - b).map(minutesWord);
  const unit = lengths.length === 1 && lengths[0] === "1" ? "minute" : "minutes";
  const list = lengths.length === 1 ? lengths[0] : `${lengths.slice(0, -1).join(", ")} and ${lengths.at(-1)}`;
  return `runs of ${list} ${unit}`;
}

export function describeRunningLevelStart(position: RunningPosition, segments: readonly RunningSegment[] | null): string {
  const lengths = segments ? `: ${describeRunLengths(segments)}` : "";
  return `Starting at ${describeRunningPosition(position)}${lengths}. Too easy or too hard? Change it any time in the plan.`;
}

export function describeRunningGarminHint(hint: RunningGarminHint): string {
  return `Your Garmin runs: longest ${describeRunningLength(hint.seconds)} (${formatDate(new Date(hint.startTime), "en-US", { month: "short", day: "numeric" })}).`;
}

export function RunningLevelQuestion({ hint, busy, answers = RUNNING_LEVEL_ANSWERS, onAnswer, onCancel }: {
  answers?: typeof RUNNING_LEVEL_ANSWERS;
  hint: RunningGarminHint | null;
  busy: boolean;
  onAnswer: (minutes: number | null) => void;
  /** Only from START AT MY LEVEL: keep his place as it is. */
  onCancel?: (() => void) | undefined;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => { headingRef.current?.focus(); }, []);
  return <div className="running-level" role="group" aria-labelledby={`${id}-q`} data-running-level>
    <h4 id={`${id}-q`} ref={headingRef} tabIndex={-1} className="card-title running-level__q">{RUNNING_LEVEL_QUESTION}</h4>
    {hint && <p className="meta running-level__hint">{describeRunningGarminHint(hint)}</p>}
    <div className="running-level__answers">
      {answers.map((a) => <button key={a.label} type="button" className="btn-secondary" disabled={busy}
        onClick={() => onAnswer(a.minutes)}>{a.label}</button>)}
    </div>
    {onCancel && <button type="button" className="btn-secondary running-inline" disabled={busy} onClick={onCancel}>KEEP MY PLACE</button>}
  </div>;
}

export function RunningLevelStarted({ position, segments, busy, startDisabled, onUndo, onStart }: {
  position: RunningPosition;
  segments: readonly RunningSegment[] | null;
  busy: boolean;
  startDisabled: boolean;
  onUndo: () => void;
  onStart: () => void;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return <div className="running-level" data-running-level-started>
    <p ref={ref} tabIndex={-1} className="running-level__line" role="status">{describeRunningLevelStart(position, segments)}</p>
    <div className="running-level__acts">
      <button type="button" className="btn-primary train-launch" disabled={busy || startDisabled} onClick={onStart}>
        START {describeRunningPosition(position).toUpperCase()}</button>
      <button type="button" className="btn-secondary" disabled={busy} onClick={onUndo}>UNDO</button>
    </div>
  </div>;
}
