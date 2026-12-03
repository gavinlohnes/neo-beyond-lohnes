import { useEffect, useId, useRef, useState } from "react";
import { logPastWorkout } from "../../../application/trainCommands";
import {
  getPastWorkoutChoices,
  getPastWorkoutDraft,
  previewPastWorkoutNext,
  type PastWorkoutChoices,
  type PastWorkoutNextPreview,
} from "../../../application/pastWorkoutQueries";
import { workoutTimesAt } from "../../../application/workoutFixCommands";
import type { CustomWorkoutTemplate } from "../../../domain/workout/customTemplate";
import type { WorkoutTemplateId } from "../../../domain/workout/types";
import { feedback } from "../../feel/feedback";
import { describeError } from "../../errorMessage";
import { ExercisePicker } from "./RoutineEditor";
import { describeLivedDay } from "./WorkoutFixSheet";
import { trainTemplateLabel } from "./trainCopy";

/**
 * GRAYSON-OLD-RECORDS-001 L9c (Gavin, 2026-11-30 "Do both"): LOG A PAST WORKOUT. A routine (its exercises prefilled with
 * last time's numbers) or EMPTY, a lived day he has, a start and an end; sets entered the way he fixes a set. Nothing
 * is written until SAVE. Calm: SAVE is the one red action.
 */
interface DraftSet { weight: string; reps: string }
interface DraftExercise { key: string; exerciseId: string; name: string; timed: boolean; sets: DraftSet[] }

export type PastWorkoutDone = { sessionId: string; text: string };

const EMPTY = "";
let keySeq = 0;
const nextKey = () => `ex-${++keySeq}`;

export function PastWorkoutSheet({ customTemplates, onDone, onCancel }: {
  customTemplates: readonly CustomWorkoutTemplate[];
  onDone: (done: PastWorkoutDone) => void;
  onCancel: () => void;
}) {
  const [choices, setChoices] = useState<PastWorkoutChoices | null>(null);
  const [templateId, setTemplateId] = useState<WorkoutTemplateId | "">("A");
  const [dayId, setDayId] = useState("");
  const [start, setStart] = useState("18:00");
  const [end, setEnd] = useState("19:00");
  const [exercises, setExercises] = useState<DraftExercise[]>([]);
  const [preview, setPreview] = useState<PastWorkoutNextPreview | null>(null);
  const [keepNext, setKeepNext] = useState(true);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const [returnFocus, setReturnFocus] = useState(false);
  useEffect(() => { if (returnFocus && !picking) { addRef.current?.focus(); setReturnFocus(false); } }, [returnFocus, picking]);
  const id = useId();

  useEffect(() => {
    let current = true;
    getPastWorkoutChoices().then((c) => { if (current) { setChoices(c); setDayId((c.days[1] ?? c.days[0])?.id ?? ""); } },
      (e) => current && setError(describeError(e, "Past workouts can't be logged right now.")));
    headingRef.current?.focus();
    return () => { current = false; };
  }, []);

  useEffect(() => {
    let current = true;
    setKeepNext(true);
    previewPastWorkoutNext(templateId).then((p) => current && setPreview(p), () => current && setPreview(null));
    if (templateId === EMPTY) { setExercises([]); return () => { current = false; }; }
    // A routine change keeps what he already entered for an exercise both routines share.
    getPastWorkoutDraft(templateId).then((draft) => current && setExercises((before) => draft.map((ex) => {
      const typed = before.find((b) => b.exerciseId === ex.exerciseId);
      return typed ? { ...typed, key: nextKey() } : {
        key: nextKey(), exerciseId: ex.exerciseId, name: ex.name, timed: ex.timed,
        sets: ex.sets.map((s) => ({ weight: s.weight > 0 ? String(s.weight) : "", reps: String(ex.timed ? s.durationSec ?? "" : s.reps) })),
      };
    })), (e) => current && setError(describeError(e, "That routine couldn't be read.")));
    return () => { current = false; };
  }, [templateId]);

  const moves = preview?.now && preview.after && preview.now !== preview.after && preview.nowKey && preview.afterKey ? preview : null;
  const update = (key: string, change: (ex: DraftExercise) => DraftExercise | null) =>
    setExercises((list) => list.flatMap((ex) => { if (ex.key !== key) return [ex]; const next = change(ex); return next ? [next] : []; }));

  const save = async () => {
    const day = choices?.days.find((d) => d.id === dayId);
    const times = day && start && end ? workoutTimesAt(day, start, end) : null;
    if (!times) { setError("Choose a day, a start and an end."); return; }
    const parsed = [];
    for (const ex of exercises) {
      const sets = [];
      for (const [i, s] of ex.sets.entries()) {
        const weight = s.weight.trim() === "" ? 0 : Number(s.weight);
        const value = Number(s.reps);
        if (!Number.isFinite(weight) || weight < 0) { setError(`${ex.name}, set ${i + 1}: weight must be 0 or more.`); return; }
        if (!Number.isInteger(value) || value < 1) { setError(`${ex.name}, set ${i + 1}: enter ${ex.timed ? "the seconds held" : "at least 1 rep"}.`); return; }
        sets.push(ex.timed ? { weight, reps: 0, durationSec: value } : { weight, reps: value });
      }
      parsed.push({ exerciseId: ex.exerciseId, name: ex.name, sets });
    }
    setBusy(true); setError(null);
    try {
      const result = await logPastWorkout({ beyondDayId: times.beyondDayId, templateId, startedAt: times.startedAt, endedAt: times.endedAt, exercises: parsed, keepNext: moves ? keepNext : false });
      feedback("MEDIUM");
      onDone({ sessionId: result.sessionId, text: `Workout logged for ${describeLivedDay(day!)}.${result.keptNext ? ` ${moves!.nowKey} is still next.` : ""}` });
    } catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); }
    finally { setBusy(false); }
  };

  if (picking) {
    return <ExercisePicker title="Add an exercise" taken={new Set(exercises.map((ex) => ex.exerciseId))}
      onCancel={() => { setPicking(false); setReturnFocus(true); }}
      onPick={(choice) => {
        setExercises((list) => [...list, { key: nextKey(), exerciseId: choice.exerciseId, name: choice.name, timed: choice.measure === "TIME",
          sets: [{ weight: "", reps: choice.measure === "TIME" ? String(choice.targetSec ?? 30) : String(choice.repRangeLow) }] }]);
        setPicking(false); setReturnFocus(true);
      }} />;
  }

  return <section className="set-fix past-workout" aria-labelledby={`${id}-title`} data-past-workout-sheet>
    <h3 id={`${id}-title`} ref={headingRef} tabIndex={-1} className="card-title">Log a past workout</h3>
    {choices && choices.days.length === 0 && <p className="meta">There are no days in the last 30 to log it on.</p>}
    {choices && <div className="set-fix__fields">
      <label className="set-fix__field workout-fix__day">Routine
        <select value={templateId} onChange={(e) => setTemplateId(e.target.value as WorkoutTemplateId | "")}>
          {choices.routines.map((r) => <option key={r.templateId} value={r.templateId}>{trainTemplateLabel(r.templateId, customTemplates)}</option>)}
          <option value={EMPTY}>Empty</option>
        </select>
      </label>
      <label className="set-fix__field workout-fix__day">Day
        <select value={dayId} onChange={(e) => setDayId(e.target.value)}>
          {choices.days.map((d) => <option key={d.id} value={d.id}>{describeLivedDay(d)}</option>)}
        </select>
      </label>
      <label className="set-fix__field">Start<input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></label>
      <label className="set-fix__field">End<input type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
    </div>}
    {choices && <p className="meta">Changing the routine keeps what you entered for exercises both routines share.</p>}

    {exercises.length === 0
      ? <p className="meta">No exercises yet. Add one below.</p>
      : exercises.map((ex) => <div key={ex.key} className="past-workout__exercise" role="group" aria-label={ex.name}>
          <h4 className="tool-label">{ex.name}</h4>
          {ex.sets.map((s, i) => <div key={i} className="past-workout__set">
            <span className="meta past-workout__n">Set {i + 1}</span>
            <label className="set-fix__field">Weight (lb)<input type="number" inputMode="decimal" min={0} step="any" value={s.weight}
              aria-label={`${ex.name}, set ${i + 1}, weight in pounds`}
              onChange={(e) => update(ex.key, (x) => ({ ...x, sets: x.sets.map((y, j) => (j === i ? { ...y, weight: e.target.value } : y)) }))} /></label>
            <label className="set-fix__field">{ex.timed ? "Seconds held" : "Reps"}<input type="number" inputMode="numeric" min={1} step={1} value={s.reps}
              aria-label={`${ex.name}, set ${i + 1}, ${ex.timed ? "seconds held" : "reps"}`}
              onChange={(e) => update(ex.key, (x) => ({ ...x, sets: x.sets.map((y, j) => (j === i ? { ...y, reps: e.target.value } : y)) }))} /></label>
            <button type="button" className="btn-secondary past-workout__remove-set" aria-label={`Remove set ${i + 1} of ${ex.name}`}
              onClick={() => update(ex.key, (x) => ({ ...x, sets: x.sets.filter((_, j) => j !== i) }))}>REMOVE</button>
          </div>)}
          <div className="set-fix__acts">
            <button type="button" className="btn-secondary" aria-label={`Add a set to ${ex.name}`}
              onClick={() => update(ex.key, (x) => ({ ...x, sets: [...x.sets, { ...(x.sets.at(-1) ?? { weight: "", reps: "" }) }] }))}>ADD SET</button>
            <button type="button" className="btn-secondary" aria-label={`Remove ${ex.name}`} onClick={() => update(ex.key, () => null)}>REMOVE EXERCISE</button>
          </div>
        </div>)}
    <button ref={addRef} type="button" className="btn-secondary" onClick={() => setPicking(true)}>ADD EXERCISE</button>

    {moves && <div className="workout-fix__next" role="group" aria-label="Your next workout">
      <p className="card-body">Next is {moves.nowKey}. Logging this would make it {moves.afterKey}.</p>
      <div className="workout-fix__choice">
        <button type="button" className="chip" aria-pressed={keepNext} onClick={() => setKeepNext(true)}>KEEP {moves.nowKey} NEXT</button>
        <button type="button" className="chip" aria-pressed={!keepNext} onClick={() => setKeepNext(false)}>MAKE IT {moves.afterKey}</button>
      </div>
    </div>}
    {error && <p className="meta" role="alert">{error}</p>}
    <div className="set-fix__acts">
      <button type="button" className="btn-primary" disabled={busy || !choices || choices.days.length === 0} onClick={() => void save()}>SAVE</button>
      <button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>CANCEL</button>
    </div>
  </section>;
}
