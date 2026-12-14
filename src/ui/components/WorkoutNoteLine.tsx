import { useCallback, useEffect, useId, useRef, useState } from "react";
import { getWorkoutNote } from "../../application/workoutNoteQueries";
import { setWorkoutNote, undoWorkoutNote, type WorkoutNoteSaved } from "../../application/workoutNoteCommands";
import { WORKOUT_NOTE_MAX, type WorkoutNote } from "../../domain/workout/workoutNotes";
import { FIX_UNDO_MS, useUndoWindow } from "../hooks/useUndoWindow";
import { describeError } from "../errorMessage";
import "./exerciseNote.css";

/**
 * GRAYSON-WORKOUT-NOTES-001 (L14): a note for today only, on one exercise or on the whole workout. Part of the workout's
 * record (WORKOUT_NOTE_SET), so History shows it later. Every save gets UNDO for 8 seconds; nothing ever asks for a note.
 */
export interface TodayNote {
  note: WorkoutNote | null;
  /** Saves or (blank) clears; null when nothing changed. */
  save: (text: string) => Promise<WorkoutNoteSaved | null>;
  undo: (eventId: string) => Promise<void>;
  reload: () => void;
}

export function useTodayNote(sessionId: string, exerciseId: string | null): TodayNote {
  const [note, setNote] = useState<WorkoutNote | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    void getWorkoutNote(sessionId, exerciseId).then((n) => { if (live) setNote(n); }, () => { if (live) setNote(null); });
    return () => { live = false; };
  }, [sessionId, exerciseId, tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  const save = async (text: string) => { const saved = await setWorkoutNote(sessionId, exerciseId, text); reload(); return saved; };
  const undo = async (eventId: string) => { await undoWorkoutNote(eventId); reload(); };
  return { note, save, undo, reload };
}

/** The inline editor for today's note: one line, up to 140 characters, SAVE / CLEAR / CANCEL. */
export function TodayNoteEditor({ label, current, placeholder, onSave, onCancel }: {
  label: string;
  current: string | null;
  placeholder: string;
  onSave: (text: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [text, setText] = useState(current ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();
  useEffect(() => { requestAnimationFrame(() => inputRef.current?.focus()); }, []);
  const commit = async (value: string) => {
    setBusy(true); setError(null);
    try { await onSave(value); } catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); setBusy(false); }
  };
  return <div className="exercise-note-edit" role="group" aria-label={label}
    onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } }}>
    <label htmlFor={`${id}-today`} className="exercise-note-edit__label">{label}</label>
    <input ref={inputRef} id={`${id}-today`} type="text" maxLength={WORKOUT_NOTE_MAX} value={text} onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void commit(text); } }} placeholder={placeholder} />
    <p className="exercise-note-edit__count" aria-live="off">{text.length} of {WORKOUT_NOTE_MAX}</p>
    {error && <p className="exercise-note-edit__count" role="alert">{error}</p>}
    <div className="exercise-note-edit__acts">
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => void commit(text)}>SAVE</button>
      {current && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void commit("")}>CLEAR</button>}
      <button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>CANCEL</button>
    </div>
  </div>;
}

/** "Note saved." with UNDO for 8 seconds after a save; an error if UNDO fails. Always renders its live region. */
export function useTodayNoteUndo(state: TodayNote) {
  const [saved, setSaved] = useUndoWindow<WorkoutNoteSaved>(FIX_UNDO_MS);
  const [error, setError] = useState<string | null>(null);
  const undo = async () => {
    if (!saved) return;
    try { await state.undo(saved.eventId); setSaved(null); setError(null); }
    catch (e) { setSaved(null); setError(describeError(e, "That couldn't be undone. Nothing changed.")); }
  };
  const node = <p className={`set-fix-undo${saved || error ? "" : " set-fix-undo--empty"}`} role="status">
    {saved && <><span>{saved.text ? "Note saved." : "Note cleared."}</span>
      <button type="button" className="btn-secondary set-fix-undo__btn" onClick={() => void undo()}>UNDO</button></>}
    {!saved && error && <span>{error}</span>}
  </p>;
  return { show: (s: WorkoutNoteSaved) => { setError(null); setSaved(s); }, node };
}

/**
 * Today's note as one muted line with its own control: ADD A NOTE when there's none, CHANGE beside it when there is.
 * Used on the end card (the whole workout) and in History (the workout and each exercise).
 */
export function WorkoutNoteLine({ sessionId, exerciseId, name, lead, placeholder, addLabel = "ADD A NOTE" }: {
  sessionId: string;
  exerciseId: string | null;
  /** What the note is on, for labels: the exercise's name, or "this workout". */
  name: string;
  /** The words before the note: "Note" for the workout, "Today" for an exercise. */
  lead: string;
  placeholder: string;
  addLabel?: string;
}) {
  const state = useTodayNote(sessionId, exerciseId);
  const undo = useTodayNoteUndo(state);
  const [editing, setEditing] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [refocus, setRefocus] = useState(false);
  useEffect(() => { if (refocus && !editing) { buttonRef.current?.focus(); setRefocus(false); } }, [refocus, editing]);
  const close = () => { setEditing(false); setRefocus(true); };
  const text = state.note?.text ?? null;
  return <div className="workout-note" data-workout-note={exerciseId ?? "workout"}>
    {editing
      ? <TodayNoteEditor label={exerciseId ? `Note for today on ${name}` : "Note on this workout"} current={text} placeholder={placeholder}
          onCancel={close}
          onSave={async (value) => { const saved = await state.save(value); if (saved) undo.show(saved); close(); }} />
      : <p className="workout-note__line">
          {text && <span className="exercise-note workout-note__text">{lead}: {text}</span>}
          <button ref={buttonRef} type="button" className={text ? "btn-secondary workout-note__change" : "set-fix-add workout-note__add"}
            aria-label={text ? `Change ${exerciseId ? `today's note on ${name}` : "the note on this workout"}` : exerciseId ? `Add a note for today on ${name}` : "Add a note on this workout"}
            onClick={() => setEditing(true)}>{text ? "CHANGE" : addLabel}</button>
        </p>}
    {undo.node}
  </div>;
}
