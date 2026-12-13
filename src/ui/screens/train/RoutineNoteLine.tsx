import type React from "react";
import { useEffect, useId, useRef, useState } from "react";
import { ROUTINE_NOTE_MAX, readRoutineNote, writeRoutineNote } from "./routineNotesStore";
import { FIX_UNDO_MS, useUndoWindow } from "../../hooks/useUndoWindow";
import { describeError } from "../../errorMessage";
import "../../components/exerciseNote.css";

/**
 * GRAYSON-WORKOUT-NOTES-001 (L14): his note on a whole routine. One muted line (nothing at all when there's no note),
 * a NOTE control to write, change or clear it, and UNDO for 8 seconds after each save. Used on TRAIN's start screen
 * and in the routine editor; the live workout shows the same note under its title.
 */
export function RoutineNoteLine({ routineId, name, busy = false, title }: {
  routineId: string;
  name: string;
  busy?: boolean;
  /** TRAIN's start screen: the routine's title, with NOTE beside it so the screen gets no taller until he writes one. */
  title?: React.ReactNode;
}) {
  const [note, setNote] = useState<string | null>(() => readRoutineNote(routineId));
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useUndoWindow<{ before: string | null; saved: string }>(FIX_UNDO_MS);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [refocus, setRefocus] = useState(false);
  const id = useId();
  useEffect(() => { setNote(readRoutineNote(routineId)); setEditing(false); setUndo(null); }, [routineId, setUndo]);
  useEffect(() => { if (editing) { setText(note ?? ""); setError(null); requestAnimationFrame(() => inputRef.current?.focus()); } }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (refocus && !editing) { buttonRef.current?.focus(); setRefocus(false); } }, [refocus, editing]);
  // Enter saves and focus goes back to NOTE at once, so Enter's own default is stopped: it would press NOTE and reopen.
  const close = () => { setEditing(false); setRefocus(true); };
  const commit = (value: string) => {
    setError(null);
    try {
      if (value.trim() === (note ?? "")) { close(); return; }
      const before = writeRoutineNote(routineId, value);
      const saved = readRoutineNote(routineId) ?? "";
      setNote(saved || null);
      setUndo({ before, saved });
      close();
    } catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); }
  };
  const undoSave = () => {
    if (!undo) return;
    try { writeRoutineNote(routineId, undo.before ?? ""); setNote(undo.before); setUndo(null); }
    catch (e) { setUndo(null); setError(describeError(e, "That couldn't be undone. Nothing changed.")); }
  };
  const noteButton = <button ref={buttonRef} type="button" className="set-fix-add workout-note__add routine-note__open" disabled={busy}
    aria-label={note ? `Change the note on ${name}` : `Add a note on ${name}`} onClick={() => setEditing(true)}>NOTE</button>;
  return <div className="routine-note-block" data-routine-note-block>
    {title && <div className="routine-note-head">{title}{!editing && noteButton}</div>}
    {editing
      ? <div className="exercise-note-edit" role="group" aria-label={`Note on ${name}`}
          onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}>
          <label htmlFor={`${id}-routine`} className="exercise-note-edit__label">Your note on {name}</label>
          <input ref={inputRef} id={`${id}-routine`} type="text" maxLength={ROUTINE_NOTE_MAX} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(text); } }} placeholder="Do B on days off, it's the long one." />
          <p className="exercise-note-edit__count" aria-live="off">{text.length} of {ROUTINE_NOTE_MAX}</p>
          {error && <p className="exercise-note-edit__count" role="alert">{error}</p>}
          <div className="exercise-note-edit__acts">
            <button type="button" className="btn-secondary" onClick={() => commit(text)}>SAVE</button>
            {note && <button type="button" className="btn-secondary" onClick={() => commit("")}>CLEAR</button>}
            <button type="button" className="btn-secondary" onClick={close}>CANCEL</button>
          </div>
        </div>
      : title
        ? note && <p className="routine-note" data-routine-note>{note}</p>
        : <p className="workout-note__line">
            {note && <span className="routine-note" data-routine-note>{note}</span>}
            {noteButton}
          </p>}
    <p className={`set-fix-undo${undo || (error && !editing) ? "" : " set-fix-undo--empty"}`} role="status">
      {undo && <><span>{undo.saved ? "Routine note saved." : "Routine note cleared."}</span>
        <button type="button" className="btn-secondary set-fix-undo__btn" onClick={undoSave}>UNDO</button></>}
      {!undo && !editing && error && <span>{error}</span>}
    </p>
  </div>;
}
