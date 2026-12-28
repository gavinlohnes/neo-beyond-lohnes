import { useEffect, useId, useRef, useState } from "react";
import { editCardioPlan, resetCardioPlan, type RunningPlanEditResult } from "../../../application/runningCommands";
import { CARDIO_NAME_MAX, CARDIO_PART_WORDS_MAX, CARDIO_PARTS_MAX, cardioPlanProblem, type CardioPlan } from "../../../domain/workout/cardioSessions";
import { RUNNING_SEGMENT_MAX_SECONDS, RUNNING_SEGMENT_MIN_SECONDS, runningTotalSeconds, type RunningSegment } from "../../../domain/workout/runningPlan";
import { describeError } from "../../errorMessage";
import { describeRunningLength, formatRunningClock } from "./trainCopy";
import "./running.css";

/**
 * TDP-3: his version of a cardio session: its name, each part's words and each part's time, with RESET to how it
 * ships. The same steps as the run editor's. What he saves is undone from the Workouts screen.
 */
const clamp = (s: number) => Math.min(RUNNING_SEGMENT_MAX_SECONDS, Math.max(RUNNING_SEGMENT_MIN_SECONDS, s));

export function CardioEditor({ plan, edited, onSaved, onCancel }: {
  plan: CardioPlan;
  /** He has a version of his own, so RESET has something to do. */
  edited: boolean;
  onSaved: (text: string, result: RunningPlanEditResult) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(plan.name);
  const [segments, setSegments] = useState<RunningSegment[]>(() => structuredClone(plan.segments));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => { headingRef.current?.focus(); }, []);
  const update = (i: number, change: Partial<RunningSegment>) => setSegments((all) => all.map((s, j) => (j === i ? { ...s, ...change } : s)));
  const act = async (text: string, fn: () => Promise<RunningPlanEditResult>) => {
    setBusy(true); setError(null);
    try { onSaved(text, await fn()); }
    catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); setBusy(false); }
  };

  return <section className="card running-editor" aria-labelledby={`${id}-title`} data-cardio-editor>
    <h3 id={`${id}-title`} ref={headingRef} tabIndex={-1} className="card-title">Edit {plan.name} · {describeRunningLength(runningTotalSeconds(segments))}</h3>
    <label className="running-field">Name <input type="text" value={name} maxLength={CARDIO_NAME_MAX} disabled={busy} onChange={(e) => setName(e.target.value)} /></label>
    <ol className="running-segments">
      {segments.map((s, i) => <li key={i} className="running-segment">
        <label className="running-field">Part {i + 1}
          <input type="text" value={s.words ?? ""} maxLength={CARDIO_PART_WORDS_MAX} disabled={busy} onChange={(e) => update(i, { words: e.target.value })} /></label>
        <span className="running-segment__time" aria-live="polite">{formatRunningClock(s.seconds)}</span>
        <button type="button" className="btn-secondary running-step running-segment__remove" aria-label={`Remove part ${i + 1}`} disabled={busy || segments.length <= 1}
          onClick={() => setSegments((all) => all.filter((_, j) => j !== i))}>REMOVE</button>
        <div className="running-segment__steps" role="group" aria-label={`Length of part ${i + 1}`}>
          {([[-60, "−1 MIN", "1 minute shorter"], [-5, "−5 S", "5 seconds shorter"], [5, "+5 S", "5 seconds longer"], [60, "+1 MIN", "1 minute longer"]] as const).map(([step, label, says]) =>
            <button key={step} type="button" className="btn-secondary running-step" disabled={busy} aria-label={`Part ${i + 1}: ${says}`}
              onClick={() => update(i, { seconds: clamp(s.seconds + step) })}>{label}</button>)}
        </div>
      </li>)}
    </ol>
    {segments.length < CARDIO_PARTS_MAX && <button type="button" className="btn-secondary" disabled={busy} onClick={() => setSegments((all) => {
      const cooldown = all.at(-1)?.kind === "COOLDOWN" ? all.length - 1 : all.length;
      return [...all.slice(0, cooldown), { kind: "RUN", seconds: 60, words: "" }, ...all.slice(cooldown)];
    })}>ADD A PART</button>}
    {error && <p className="meta" role="alert">{error}</p>}
    <div className="running-editor__acts">
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => {
        const next = { id: plan.id, name, segments };
        const problem = cardioPlanProblem(next);
        if (problem) { setError(problem); return; }
        void act(`${name.trim()} is saved.`, () => editCardioPlan(next));
      }}>SAVE MY VERSION</button>
      {edited && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void act("Back to how it came.", () => resetCardioPlan(plan.id))}>RESET THIS SESSION</button>}
      <button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>CANCEL</button>
    </div>
  </section>;
}
