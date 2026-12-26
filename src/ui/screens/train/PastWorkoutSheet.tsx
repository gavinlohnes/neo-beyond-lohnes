import { useEffect, useId, useRef, useState } from "react";
import { TimeBox } from "../../components/TimeBox";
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
import type { SetKind, WorkoutTemplateId } from "../../../domain/workout/types";
import { SetKindPicker } from "./SetDetails";
import { feedback } from "../../feel/feedback";
import { describeError } from "../../errorMessage";
import { ExercisePicker } from "./RoutineEditor";
import { describeLivedDay } from "./WorkoutFixSheet";
import { trainTemplateLabel } from "./trainCopy";

/**
 * GRAYSON-OLD-RECORDS-001 L9c (Gavin, 2026-11-30 "Do both"): LOG A PAST WORKOUT. A routine (its exercises prefilled with
 * last time's numbers) or EMPTY, a lived day he has, a start and an end; sets entered the way he fixes a set. Nothing
 * is written until SAVE. Calm: SAVE is the one red action. GRAYSON-POLISH-001: it starts on his next routine at his usual
 * hour (FP-T2), shows the length and asks past 4 hours (FP-T3), keeps SAVE in reach and shows last time's numbers as
 * grey hints (FP-T4), and keeps the draft across a reload, asking before CANCEL throws it away (FP-T5).
 */
/** hintWeight and hintReps: last time's numbers, shown grey; a box left blank saves its hint (GRAYSON-POLISH-001 FP-T4). */
interface DraftSet { weight: string; reps: string; kind: SetKind; rir: string; hintWeight?: string; hintReps?: string }
interface DraftExercise { key: string; exerciseId: string; name: string; timed: boolean; sets: DraftSet[] }
/** FP-T5: what's kept across a reload, until SAVE or THROW AWAY. */
interface SavedDraft { templateId: WorkoutTemplateId | ""; dayId: string; start: string; end: string; exercises: DraftExercise[]; keepNext: boolean }
export const PAST_WORKOUT_DRAFT_KEY = "beyond:past-workout-draft.v1";
/** FP-T3: past this, SAVE asks first. */
const LONG_MINUTES = 4 * 60;

function readSavedDraft(): SavedDraft | null {
  try {
    const raw = localStorage.getItem(PAST_WORKOUT_DRAFT_KEY);
    const draft = raw ? JSON.parse(raw) as SavedDraft : null;
    return draft && Array.isArray(draft.exercises) ? draft : null;
  } catch { return null; }
}
function forgetSavedDraft() {
  try { localStorage.removeItem(PAST_WORKOUT_DRAFT_KEY); } catch { /* Storage may be unavailable. */ }
}
/** FP-T3: the workout's length from two clock times; an end at or before the start ends the next day, as SAVE reads it. */
export function pastWorkoutMinutes(start: string, end: string): number | null {
  const at = (t: string) => { const [h, m] = t.split(":").map(Number); return Number.isFinite(h) && Number.isFinite(m) ? h! * 60 + m! : null; };
  const a = at(start), b = at(end);
  if (a === null || b === null) return null;
  return b > a ? b - a : b - a + 1440;
}
const describeMinutes = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);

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
  // FP-T2 / FP-T5: the routine's sets load only once the form knows where it starts (his next routine, or a kept draft).
  const [ready, setReady] = useState(false);
  const restoredRef = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [asking, setAsking] = useState<"LONG" | "CANCEL" | null>(null);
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
    getPastWorkoutChoices().then((c) => {
      if (!current) return;
      setChoices(c);
      const kept = readSavedDraft();
      if (kept) {
        // FP-T5: the draft he left, as he left it (a day that's now past the last 30 falls back to the usual one).
        restoredRef.current = true;
        setTemplateId(kept.templateId); setStart(kept.start); setEnd(kept.end); setKeepNext(kept.keepNext);
        setExercises(kept.exercises.map((ex) => ({ ...ex, key: nextKey() })));
        setDayId(c.days.some((d) => d.id === kept.dayId) ? kept.dayId : (c.days[1] ?? c.days[0])?.id ?? "");
        setDirty(true);
      } else {
        setTemplateId(c.start.templateId); setStart(c.start.startHHMM); setEnd(c.start.endHHMM);
        setDayId((c.days[1] ?? c.days[0])?.id ?? "");
      }
      setReady(true);
    }, (e) => current && setError(describeError(e, "Past workouts can't be logged right now.")));
    headingRef.current?.focus();
    return () => { current = false; };
  }, []);

  useEffect(() => {
    if (!ready) return;
    let current = true;
    previewPastWorkoutNext(templateId).then((p) => current && setPreview(p), () => current && setPreview(null));
    // A kept draft keeps its sets and its next-workout choice; only a routine he picks loads afresh.
    if (restoredRef.current) { restoredRef.current = false; return () => { current = false; }; }
    setKeepNext(true);
    if (templateId === EMPTY) { setExercises([]); return () => { current = false; }; }
    // A routine change keeps what he already entered for an exercise both routines share.
    getPastWorkoutDraft(templateId).then((draft) => current && setExercises((before) => draft.map((ex) => {
      const typed = before.find((b) => b.exerciseId === ex.exerciseId);
      if (typed) return { ...typed, key: nextKey() };
      const value = (s: (typeof ex.sets)[number]) => ({ weight: s.weight === null ? "" : String(s.weight), reps: String(ex.timed ? s.durationSec ?? "" : s.reps) });
      // FP-T4: last time's numbers are grey hints, not typed values; a box left blank saves its hint.
      return {
        key: nextKey(), exerciseId: ex.exerciseId, name: ex.name, timed: ex.timed,
        sets: ex.sets.map((s) => ex.lastTime
          ? { weight: "", reps: "", hintWeight: value(s).weight, hintReps: value(s).reps, kind: "WORKING" as SetKind, rir: "" }
          : { ...value(s), kind: "WORKING" as SetKind, rir: "" }),
      };
    })), (e) => current && setError(describeError(e, "That routine couldn't be read.")));
    return () => { current = false; };
  }, [templateId, ready]);

  // FP-T5: once he's changed anything, the draft is kept on this device until SAVE or THROW AWAY.
  useEffect(() => {
    if (!ready || !dirty) return;
    const draft: SavedDraft = { templateId, dayId, start, end, exercises, keepNext };
    try { localStorage.setItem(PAST_WORKOUT_DRAFT_KEY, JSON.stringify(draft)); } catch { /* Logging still works without the kept draft. */ }
  }, [ready, dirty, templateId, dayId, start, end, exercises, keepNext]);
  const touched = () => { setError(null); setAsking(null); setDirty(true); };

  const moves = preview?.now && preview.after && preview.now !== preview.after && preview.nowKey && preview.afterKey ? preview : null;
  // An edit clears the last refusal; SAVE checks again.
  const update = (key: string, change: (ex: DraftExercise) => DraftExercise | null) => {
    touched();
    setExercises((list) => list.flatMap((ex) => { if (ex.key !== key) return [ex]; const next = change(ex); return next ? [next] : []; }));
  };

  const minutes = start && end ? pastWorkoutMinutes(start, end) : null;
  const save = async (longOk = false) => {
    const day = choices?.days.find((d) => d.id === dayId);
    const times = day && start && end ? workoutTimesAt(day, start, end) : null;
    if (!times) { setError("Choose a day, a start and an end."); return; }
    const parsed = [];
    for (const ex of exercises) {
      const sets = [];
      for (const [i, s] of ex.sets.entries()) {
        // A blank box saves last time's number shown in it (FP-T4).
        const weightText = s.weight.trim() === "" ? s.hintWeight ?? "" : s.weight;
        const repsText = s.reps.trim() === "" ? s.hintReps ?? "" : s.reps;
        // As the set fix: a blank weight is refused, never saved as 0 (0 is for bodyweight).
        const weight = Number(weightText);
        const value = Number(repsText);
        if (weightText.trim() === "" || !Number.isFinite(weight) || weight < 0) { setError(`${ex.name}, set ${i + 1}: enter the weight (0 for bodyweight).`); return; }
        if (!Number.isInteger(value) || value < 1) { setError(`${ex.name}, set ${i + 1}: enter ${ex.timed ? "the seconds held" : "at least 1 rep"}.`); return; }
        const effort = s.kind === "FAILURE" || s.rir.trim() === "" ? undefined : Number(s.rir);
        if (effort !== undefined && (!Number.isInteger(effort) || effort < 0 || effort > 10)) { setError(`${ex.name}, set ${i + 1}: reps left is a whole number from 0 to 10, or blank.`); return; }
        const detail = { setKind: s.kind, ...(effort !== undefined ? { repsInReserve: effort } : {}) };
        sets.push(ex.timed ? { weight, reps: 0, durationSec: value, ...detail } : { weight, reps: value, ...detail });
      }
      parsed.push({ exerciseId: ex.exerciseId, name: ex.name, sets });
    }
    // FP-T3: an end at or before the start runs past midnight (the Length line says so);
    // past 4 hours, for any reason, he says so first.
    if (!longOk && minutes !== null && minutes > LONG_MINUTES) { setAsking("LONG"); return; }
    setAsking(null);
    setBusy(true); setError(null);
    try {
      const result = await logPastWorkout({ beyondDayId: times.beyondDayId, templateId, startedAt: times.startedAt, endedAt: times.endedAt, exercises: parsed, keepNext: moves ? keepNext : false });
      feedback("MEDIUM");
      forgetSavedDraft();
      onDone({ sessionId: result.sessionId, text: `Workout logged for ${describeLivedDay(day!)}.${result.keptNext ? ` ${moves!.nowKey} is still next.` : ""}` });
    } catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); }
    finally { setBusy(false); }
  };

  if (picking) {
    return <ExercisePicker title="Add an exercise" taken={new Set(exercises.map((ex) => ex.exerciseId))}
      onCancel={() => { setPicking(false); setReturnFocus(true); }}
      onPick={(choice) => {
        touched();
        setExercises((list) => [...list, { key: nextKey(), exerciseId: choice.exerciseId, name: choice.name, timed: choice.measure === "TIME",
          sets: [{ weight: choice.bodyweight ? "0" : "", reps: choice.measure === "TIME" ? String(choice.targetSec ?? 30) : String(choice.repRangeLow), kind: "WORKING", rir: "" }] }]);
        setPicking(false); setReturnFocus(true);
      }} />;
  }

  return <section className="set-fix past-workout" aria-labelledby={`${id}-title`} data-past-workout-sheet>
    <h3 id={`${id}-title`} ref={headingRef} tabIndex={-1} className="card-title">Log a past workout</h3>
    {choices && choices.days.length === 0 && <p className="meta">There are no days in the last 30 to log it on.</p>}
    {choices && <div className="set-fix__fields">
      <label className="set-fix__field workout-fix__day">Routine
        <select value={templateId} onChange={(e) => { touched(); setTemplateId(e.target.value as WorkoutTemplateId | ""); }}>
          {choices.routines.map((r) => <option key={r.templateId} value={r.templateId}>{trainTemplateLabel(r.templateId, customTemplates)}</option>)}
          <option value={EMPTY}>Empty</option>
        </select>
      </label>
      <label className="set-fix__field workout-fix__day">Day
        <select value={dayId} onChange={(e) => { touched(); setDayId(e.target.value); }}>
          {choices.days.map((d) => <option key={d.id} value={d.id}>{describeLivedDay(d)}</option>)}
        </select>
      </label>
      <label className="set-fix__field">Start<TimeBox value={start} onChange={(hhmm) => { touched(); setStart(hhmm); }} /></label>
      <label className="set-fix__field">End<TimeBox value={end} onChange={(hhmm) => { touched(); setEnd(hhmm); }} /></label>
    </div>}
    {choices && minutes !== null && <p className="meta" data-past-workout-length>
      {end <= start ? `Length: ${describeMinutes(minutes)}. The end is before the start, so it runs past midnight.` : `Length: ${describeMinutes(minutes)}`}
    </p>}
    {choices && <p className="meta">Changing the routine keeps what you entered for exercises both routines share.</p>}

    {exercises.length === 0
      ? <p className="meta">No exercises yet. Add one below.</p>
      : exercises.map((ex) => <div key={ex.key} className="past-workout__exercise" role="group" aria-label={ex.name}>
          <h4 className="tool-label">{ex.name}</h4>
          {ex.sets.map((s, i) => <div key={i} className="past-workout__set">
            <div className="past-workout__set-head">
              <span className="meta">Set {i + 1}</span>
              <button type="button" className="btn-secondary past-workout__remove-set" aria-label={`Remove set ${i + 1} of ${ex.name}`}
                onClick={() => update(ex.key, (x) => ({ ...x, sets: x.sets.filter((_, j) => j !== i) }))}>REMOVE</button>
            </div>
            <div className="past-workout__values">
            <label className="set-fix__field">Weight (lb)<input type="number" inputMode="decimal" min={0} step="any" value={s.weight} placeholder={s.hintWeight}
              aria-label={`${ex.name}, set ${i + 1}, weight in pounds`}
              onChange={(e) => update(ex.key, (x) => ({ ...x, sets: x.sets.map((y, j) => (j === i ? { ...y, weight: e.target.value } : y)) }))} /></label>
            <label className="set-fix__field">{ex.timed ? "Seconds held" : "Reps"}<input type="number" inputMode="numeric" min={1} step={1} value={s.reps} placeholder={s.hintReps}
              aria-label={`${ex.name}, set ${i + 1}, ${ex.timed ? "seconds held" : "reps"}`}
              onChange={(e) => update(ex.key, (x) => ({ ...x, sets: x.sets.map((y, j) => (j === i ? { ...y, reps: e.target.value } : y)) }))} /></label>
            {s.kind !== "FAILURE" && <label className="set-fix__field">Reps left<input type="number" inputMode="numeric" min={0} max={10} step={1} value={s.rir}
              aria-label={`${ex.name}, set ${i + 1}, reps left (optional)`}
              onChange={(e) => update(ex.key, (x) => ({ ...x, sets: x.sets.map((y, j) => (j === i ? { ...y, rir: e.target.value } : y)) }))} /></label>}
            </div>
            {/* Compact: the kind's one-line effect stays for screen readers only (trainLive.css). */}
            <div className="past-workout__kind"><SetKindPicker value={s.kind} allowDrop={false} name={`${ex.name}, set ${i + 1}`}
              onChange={(kind) => update(ex.key, (x) => ({ ...x, sets: x.sets.map((y, j) => (j === i ? { ...y, kind } : y)) }))} /></div>
          </div>)}
          <div className="set-fix__acts">
            <button type="button" className="btn-secondary" aria-label={`Add a set to ${ex.name}`}
              onClick={() => update(ex.key, (x) => ({ ...x, sets: [...x.sets, { ...(x.sets.at(-1) ?? { weight: "", reps: "", rir: "" }), kind: "WORKING" as SetKind, rir: "" }] }))}>ADD SET</button>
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
    {/* FP-T4: SAVE stays in reach at the bottom while he scrolls the sets. */}
    <div className="past-workout__foot">
      {error && <p className="meta" role="alert">{error}</p>}
      {asking === "LONG" && minutes !== null && <div className="past-workout__ask" role="group" aria-label="Check the length">
        <p className="card-body" role="alert">That's {describeMinutes(minutes)}. Save it anyway?</p>
        <div className="set-fix__acts">
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => void save(true)}>SAVE ANYWAY</button>
          <button type="button" className="btn-secondary" onClick={() => setAsking(null)}>CHANGE TIMES</button>
        </div>
      </div>}
      {asking === "CANCEL" && <div className="past-workout__ask" role="group" aria-label="Throw away this workout">
        <p className="card-body" role="alert">Throw away this workout? Nothing is saved.</p>
        <div className="set-fix__acts">
          <button type="button" className="btn-secondary" onClick={() => { forgetSavedDraft(); onCancel(); }}>THROW AWAY</button>
          <button type="button" className="btn-secondary" onClick={() => setAsking(null)}>KEEP EDITING</button>
        </div>
      </div>}
      {asking === null && <div className="set-fix__acts">
        <button type="button" className="btn-primary" disabled={busy || !choices || choices.days.length === 0} onClick={() => void save()}>SAVE</button>
        {/* FP-T5: CANCEL asks before it throws away anything he changed. */}
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => (dirty ? setAsking("CANCEL") : onCancel())}>CANCEL</button>
      </div>}
    </div>
  </section>;
}
