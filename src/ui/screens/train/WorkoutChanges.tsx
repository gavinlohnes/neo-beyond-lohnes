import { describeEasyOnJoints, getEasyOnJoints, setEasyOnJoints } from "../../../application/easyOn";
import { describeEasyOnHits, EASY_ON_JOINTS } from "../../../domain/workout/jointLoad";
import { describeMissingEquipment, getMissingEquipment, GYM_EQUIPMENT_KINDS, setMissingEquipment } from "../../../application/gymEquipment";
import { useEffect, useId, useRef, useState } from "react";
import {
  addExerciseToSession,
  getAddChoices,
  getChangesToKeep,
  getOneOffRoutineDraft,
  getSwapSaved,
  getSwapScopeOptions,
  getSwapSuggestions,
  saveSessionAsRoutine,
  undoSwapSaved,
  keepWorkoutChanges,
  removeExerciseFromSession,
  swapExerciseInSession,
  type SwapOptions,
  type SwapScopeOptions,
} from "../../../application/workoutChanges";
import type { SwapSaved, SwapScope } from "../../../domain/workout/workoutChanges";
import { undoRoutineEdit } from "../../../application/routineEditCommands";
import { archiveCustomTemplate } from "../../../application/customTemplateCommands";
import type { RoutineExerciseChoice } from "../../../application/routineEditQueries";
import type { ExercisePrescription } from "../../../domain/workout/types";
import { feedback } from "../../feel/feedback";
import { describeError } from "../../errorMessage";
import { ExerciseThumb } from "../../components/ExercisePictures";
import { ExercisePicker } from "./RoutineEditor";
import "./routineEditor.css";

/**
 * GRAYSON-WORKOUT-CHANGES-001 (Gavin, 2026-11-25): SWAP and ADD EXERCISE on the live workout, REMOVE FROM TODAY, and
 * the one question at the end. Every change here is today only until KEEP FOR NEXT TIME.
 *
 * GRAYSON-SWAP-SCOPE-001 (L11): SWAP asks right there, TODAY ONLY (selected) or FROM NOW ON, so a swap that sticks is
 * SWAP, FROM NOW ON, a move (3 taps) and a today-only swap stays SWAP, a move (2 taps). The end card asks only about
 * what wasn't decided.
 */

/** "A" for Workout A, B and C; his own routine's name as it is. */
const shortName = (name: string) => name.replace(/^Workout (?=[A-Z]$)/, "");

/** After a swap: what FROM NOW ON saved, with one UNDO, or why it's for today. Shown under the exercise. */
export interface SwapReceipt { exerciseId: string; saved: SwapSaved[]; note: string | null }

/** What the picker hides: today's exercises, by id and by name (so a library twin doesn't show). */
const takenBy = (today: readonly ExercisePrescription[]) => new Set(today.flatMap((ex) => [ex.exerciseId, `name:${ex.name.trim().toLowerCase()}`]));
const describeLast = (last: { weight: number; reps: number } | null) => (last ? `Last: ${last.weight} lb × ${last.reps}` : "Not done yet");

/** SWAP: three same-muscle moves with his last numbers, SEARCH for any other, and REMOVE FROM TODAY. */
export function SwapSheet({ sessionId, exercise, today, onChanged, onClose, onReceipt }: {
  sessionId: string;
  exercise: ExercisePrescription;
  today: readonly ExercisePrescription[];
  onChanged: (focusExerciseId: string | null) => Promise<void> | void;
  onClose: () => void;
  /** GRAYSON-SWAP-SCOPE-001: the line under the swapped-in exercise (null after a today-only swap). */
  onReceipt?: (receipt: SwapReceipt | null) => void;
}) {
  const [options, setOptions] = useState<SwapOptions | null>(null);
  const [scopeOptions, setScopeOptions] = useState<SwapScopeOptions | null>(null);
  const [scope, setScope] = useState<SwapScope>("TODAY");
  const [alsoOthers, setAlsoOthers] = useState(false);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // GRAYSON-GYM-EQUIPMENT-001: what his gym doesn't have; the suggestions re-read when he changes it.
  const [missing, setMissing] = useState<string[]>(() => getMissingEquipment());
  const [gymOpen, setGymOpen] = useState(false);
  // GRAYSON-EASY-ON-001: joints to go easy on; moves that ask a lot of them come last, tagged.
  const [easyOn, setEasyOn] = useState<string[]>(() => getEasyOnJoints());
  const [easyOpen, setEasyOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => {
    void getSwapSuggestions(sessionId, exercise.exerciseId).then(setOptions).catch((e) => setError(describeError(e, "Suggestions are unavailable.")));
  }, [sessionId, exercise.exerciseId, missing, easyOn]);
  useEffect(() => {
    headingRef.current?.focus();
    void getSwapScopeOptions(sessionId, exercise.exerciseId).then(setScopeOptions).catch(() => setScopeOptions(null));
  }, [sessionId, exercise.exerciseId]);

  const act = async (fn: () => Promise<unknown>, focus: string | null) => {
    setBusy(true); setError(null);
    try { await fn(); feedback("MEDIUM"); await onChanged(focus); onClose(); }
    catch (e) { setError(describeError(e, "That didn't change. Nothing changed.")); }
    finally { setBusy(false); }
  };
  const canSave = !!scopeOptions && scopeOptions.todayOnlyBecause === null;
  const others = scopeOptions?.alsoIn ?? [];
  const swapTo = (choice: { exerciseId: string; name: string; repRangeLow: number; repRangeHigh: number; incrementLbs: number }) =>
    void act(async () => {
      if (scope !== "ROUTINE" || !canSave) {
        await swapExerciseInSession(sessionId, exercise.exerciseId, choice, { scope: "TODAY" });
        onReceipt?.(null);
        return;
      }
      try {
        const eventId = await swapExerciseInSession(sessionId, exercise.exerciseId, choice, { scope: "ROUTINE", alsoIn: alsoOthers ? others.map((o) => o.templateId) : [] });
        onReceipt?.({ exerciseId: choice.exerciseId, saved: await getSwapSaved(eventId), note: null });
      } catch (cause) {
        // A routine that can't change mid-workout (one in his programme, say): the swap still happens today, and the
        // end card asks about it as before.
        if (!(cause instanceof Error) || !/^ROUTINE_(WORKOUT_IN_PROGRESS|HOME_ONLY|SHORT_LOADED|INVALID|NOT_AVAILABLE)/.test(cause.message)) throw cause;
        await swapExerciseInSession(sessionId, exercise.exerciseId, choice);
        onReceipt?.({ exerciseId: choice.exerciseId, saved: [], note: `Swapped for today. Not saved to ${scopeOptions!.routineName}: ${describeError(cause, "it can't change right now.")} The end card will ask.` });
      }
    }, choice.exerciseId);

  const scopeRow = scopeOptions && <div className="train-swap__scope" data-swap-scope>
    <div className="train-swap__choices" role="radiogroup" aria-label="Keep this swap">
      {(["TODAY", "ROUTINE"] as const).map((value) => <button key={value} type="button" role="radio" aria-checked={scope === value}
        className={`chip${scope === value ? " chip--selected" : ""}`} disabled={busy || (value === "ROUTINE" && !canSave)}
        onClick={() => setScope(value)}>{value === "TODAY" ? "TODAY ONLY" : "FROM NOW ON"}</button>)}
    </div>
    {scopeOptions.todayOnlyBecause && <p className="meta">{scopeOptions.todayOnlyBecause}</p>}
    {canSave && scope === "ROUTINE" && <p className="meta">Then pick the move: it goes into {scopeOptions.routineName} in this slot, with its sets and rest.</p>}
    {canSave && scope === "ROUTINE" && others.length > 0 && <>
      <p className="meta">Also in {others.map((o) => o.name).join(" and ")}.</p>
      <div className="train-swap__choices" role="radiogroup" aria-label={`Also in ${others.map((o) => o.name).join(" and ")}`}>
        {[false, true].map((value) => <button key={String(value)} type="button" role="radio" aria-checked={alsoOthers === value}
          className={`chip${alsoOthers === value ? " chip--selected" : ""}`} disabled={busy} onClick={() => setAlsoOthers(value)}>
          {value ? [scopeOptions.routineName!, ...others.map((o) => o.name)].map(shortName).join(" AND ").toUpperCase() : `JUST ${shortName(scopeOptions.routineName!).toUpperCase()}`}
        </button>)}
      </div>
    </>}
  </div>;

  if (searching) {
    return <>
      {scopeRow}
      <ExercisePicker title={`Swap ${exercise.name} for…`} busy={busy} taken={takenBy(today)}
        onCancel={() => setSearching(false)} onPick={swapTo} />
      {error && <p className="meta meta--error" role="alert">{error}</p>}
    </>;
  }

  return <section className="card routine-picker train-swap" aria-labelledby={`${id}-title`} data-swap-sheet>
    <h3 id={`${id}-title`} ref={headingRef} tabIndex={-1} className="card-title">Swap {exercise.name}</h3>
    {options && <p className="meta">{options.muscleGroup ? `Same muscle: ${options.muscleGroup}. Ranked by the equipment you've used lately.` : "No muscle group on file for this one. SEARCH for any other."}</p>}
    {scopeRow}
    {!options && !error && <p className="meta">Finding moves…</p>}
    <ul className="routine-picker__list">
      {options?.suggestions.map((s) => <li key={s.exerciseId}>
        <button type="button" className="routine-picker__choice" disabled={busy} onClick={() => swapTo(s)}>
          <ExerciseThumb exerciseId={s.exerciseId} />
          <span>{s.name}</span><span className="meta">{s.muscleGroup} · {s.equipment} · {describeLast(s.last)}</span>
          {s.easyOn?.length ? <span className="meta train-swap__easy">{describeEasyOnHits(s.easyOn)}</span> : null}
        </button>
      </li>)}
    </ul>
    <div className="train-swap__gym" data-swap-gym>
      <p className="meta">Not at my gym: {describeMissingEquipment(missing)}{" "}
        <button type="button" className="btn-secondary routine-inline" aria-expanded={gymOpen} aria-label={gymOpen ? "Done with not at my gym" : "Change not at my gym"} onClick={() => setGymOpen((v) => !v)}>{gymOpen ? "DONE" : "CHANGE"}</button>
      </p>
      {gymOpen && <div className="train-swap__choices" role="group" aria-label="Not at my gym">
        {GYM_EQUIPMENT_KINDS.map((kind) => <button key={kind} type="button" aria-pressed={missing.includes(kind)}
          className={`chip${missing.includes(kind) ? " chip--selected" : ""}`} disabled={busy}
          onClick={() => { const next = missing.includes(kind) ? missing.filter((k) => k !== kind) : [...missing, kind]; setMissingEquipment(next); setMissing(getMissingEquipment()); }}>
          {kind.toUpperCase()}
        </button>)}
      </div>}
      <p className="meta">Go easy on: {describeEasyOnJoints(easyOn)}{" "}
        <button type="button" className="btn-secondary routine-inline" aria-expanded={easyOpen} aria-label={easyOpen ? "Done with go easy on" : "Change go easy on"}
          onClick={() => setEasyOpen((v) => !v)}>{easyOpen ? "DONE" : "CHANGE"}</button>
      </p>
      {easyOpen && <>
        <div className="train-swap__choices" role="group" aria-label="Go easy on">
          {EASY_ON_JOINTS.map((joint) => <button key={joint} type="button" aria-pressed={easyOn.includes(joint)}
            className={`chip${easyOn.includes(joint) ? " chip--selected" : ""}`} disabled={busy}
            onClick={() => { const next = easyOn.includes(joint) ? easyOn.filter((j) => j !== joint) : [...easyOn, joint]; setEasyOnJoints(next); setEasyOn(getEasyOnJoints()); }}>
            {joint.toUpperCase()}
          </button>)}
        </div>
        <p className="meta">Moves that ask a lot of these come last, marked. Nothing is hidden.</p>
      </>}
    </div>
    {error && <p className="meta meta--error" role="alert">{error}</p>}
    <div className="routine-list__acts">
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => setSearching(true)}>SEARCH</button>
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => void act(() => removeExerciseFromSession(sessionId, exercise.exerciseId), null)}>REMOVE FROM TODAY</button>
      <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>CANCEL</button>
    </div>
  </section>;
}

/** "Saved to Workout A. UNDO" under the swapped-in exercise; UNDO puts every routine back, and today's swap stays. */
export function SwapReceiptLine({ receipt, onDone }: { receipt: SwapReceipt; onDone: () => void }) {
  const [state, setState] = useState<"SAVED" | "UNDONE">("SAVED");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const names = receipt.saved.map((s) => s.name).join(" and ");
  if (!receipt.saved.length) return receipt.note ? <p className="meta" role="status" data-swap-receipt>{receipt.note}</p> : null;
  return <p className="routine-saved" role="status" data-swap-receipt>
    {state === "SAVED" ? <>Saved to {names}.{" "}
      <button type="button" className="btn-secondary routine-inline" disabled={busy} onClick={() => {
        setBusy(true); setError(null);
        void undoSwapSaved(receipt.saved).then(() => { feedback("MEDIUM"); setState("UNDONE"); }, (e) => setError(describeError(e, "Nothing undone.")))
          .finally(() => setBusy(false));
      }}>UNDO</button></> : <>{names} {receipt.saved.length > 1 ? "are" : "is"} back as {receipt.saved.length > 1 ? "they were" : "it was"}. The swap is for today only.{" "}
      <button type="button" className="btn-secondary routine-inline" onClick={onDone}>OK</button></>}
    {error && <span className="meta meta--error" role="alert"> {error}</span>}
  </p>;
}

/** ADD EXERCISE: the three done most recently, then the whole list, his own first. */
export function AddExerciseSheet({ sessionId, today, onChanged, onClose }: {
  sessionId: string;
  today: readonly ExercisePrescription[];
  onChanged: (focusExerciseId: string | null) => Promise<void> | void;
  onClose: () => void;
}) {
  const [recent, setRecent] = useState<RoutineExerciseChoice[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void getAddChoices(sessionId).then(({ recent: r }) => setRecent(r))
      .catch((e) => setError(describeError(e, "The exercise list is unavailable.")));
  }, [sessionId]);
  const add = async (choice: RoutineExerciseChoice) => {
    setBusy(true); setError(null);
    try { await addExerciseToSession(sessionId, choice); feedback("MEDIUM"); await onChanged(choice.exerciseId); onClose(); }
    catch (e) { setError(describeError(e, "That didn't add. Nothing changed.")); }
    finally { setBusy(false); }
  };
  return <>
    <ExercisePicker title="Add an exercise to this workout" busy={busy} recent={recent} taken={takenBy(today)} onCancel={onClose} onPick={(c) => void add(c)} />
    {error && <p className="meta meta--error" role="alert">{error}</p>}
  </>;
}

/** The finish summary's one line when anything changed: KEEP FOR NEXT TIME or JUST TODAY, then UNDO after KEEP. */
export function KeepChangesLine({ sessionId, routineLabel }: { sessionId: string; routineLabel: string }) {
  const [state, setState] = useState<"ASK" | "KEPT" | "TODAY" | null>(null);
  const [kept, setKept] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { void getChangesToKeep(sessionId).then((changes) => setState(changes ? "ASK" : null)).catch(() => setState(null)); }, [sessionId]);
  if (!state) return null;
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); } finally { setBusy(false); }
  };
  return <div className="train-keep-changes" role="group" aria-label="Changes to this workout" data-keep-changes>
    {state === "ASK" && <>
      <p className="card-body" style={{ margin: 0 }}>You changed this workout.</p>
      <div className="routine-list__acts">
        <button type="button" className="btn-secondary" disabled={busy}
          onClick={() => void run(async () => { const result = await keepWorkoutChanges(sessionId); feedback("MEDIUM"); setKept(result.eventId); setState("KEPT"); })}>KEEP FOR NEXT TIME</button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => setState("TODAY")}>JUST TODAY</button>
      </div>
    </>}
    {state === "KEPT" && <p className="routine-saved" role="status">{routineLabel} will start this way next time.{" "}
      {kept && <button type="button" className="btn-secondary routine-inline" disabled={busy}
        onClick={() => void run(async () => { await undoRoutineEdit(kept); setKept(null); setState("ASK"); })}>UNDO</button>}</p>}
    {state === "TODAY" && <p className="meta" role="status">Just today. {routineLabel} stays as it was.</p>}
    {error && <p className="meta meta--error" role="alert">{error}</p>}
  </div>;
}

/**
 * GRAYSON-ONE-OFF-001: SAVE AS ROUTINE on a one-off's finish summary. Two taps (SAVE AS ROUTINE, SAVE) with the default
 * name; UNDO archives the new routine. It isn't added to his programme.
 */
export function SaveAsRoutineLine({ sessionId }: { sessionId: string }) {
  const [draftName, setDraftName] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [state, setState] = useState<"IDLE" | "NAMING" | "SAVED">("IDLE");
  const [saved, setSaved] = useState<{ templateId: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const id = useId();
  useEffect(() => { void getOneOffRoutineDraft(sessionId).then((d) => { setDraftName(d?.name ?? null); setName(d?.name ?? ""); }).catch(() => setDraftName(null)); }, [sessionId]);
  useEffect(() => { if (state === "NAMING") nameRef.current?.focus(); }, [state]);
  if (!draftName) return null;
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); } finally { setBusy(false); }
  };
  return <div className="train-keep-changes" role="group" aria-label="Save this workout as a routine" data-save-routine>
    {state === "IDLE" && <button type="button" className="btn-secondary" disabled={busy} onClick={() => setState("NAMING")}>SAVE AS ROUTINE</button>}
    {state === "NAMING" && <>
      <label className="routine-field" htmlFor={`${id}-name`}>Routine name</label>
      <input id={`${id}-name`} ref={nameRef} type="text" className="input" value={name} disabled={busy} onChange={(e) => setName(e.target.value)} />
      <div className="routine-list__acts">
        <button type="button" className="btn-secondary" disabled={busy}
          onClick={() => void run(async () => { const result = await saveSessionAsRoutine(sessionId, name); feedback("MEDIUM"); setSaved({ templateId: result.templateId, name: name.trim() || draftName }); setState("SAVED"); })}>SAVE</button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => setState("IDLE")}>CANCEL</button>
      </div>
    </>}
    {state === "SAVED" && saved && <p className="routine-saved" role="status">{saved.name} is in your routines.{" "}
      <button type="button" className="btn-secondary routine-inline" disabled={busy}
        onClick={() => void run(async () => { await archiveCustomTemplate(saved.templateId); setSaved(null); setState("IDLE"); })}>UNDO</button></p>}
    {error && <p className="meta meta--error" role="alert">{error}</p>}
  </div>;
}
