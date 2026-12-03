import { useEffect, useId, useRef, useState } from "react";
import {
  getWorkoutEditChoices,
  previewWorkoutRemoval,
  removeWorkout,
  retimeWorkout,
  undoWorkoutFix,
  workoutTimesAt,
  type NextWorkoutPreview,
  type WorkoutEditChoices,
} from "../../../application/workoutFixCommands";
import type { BeyondDay } from "../../../domain/common/types";
import { HoldButton } from "../../components/HoldButton";
import { feedback } from "../../feel/feedback";
import { describeError } from "../../errorMessage";
import { FIX_UNDO_MS, useUndoWindow } from "../../hooks/useUndoWindow";
import { formatDate } from "../../formatDate";

/**
 * GRAYSON-OLD-RECORDS-001 L9b (Gavin, 2026-11-30 "Do both"): on a finished workout's record, EDIT WORKOUT (its start,
 * end and lived day) and REMOVE WORKOUT (press and hold). Each saves at once and shows UNDO for FIX_UNDO_MS, as set
 * fixes do. Calm: SAVE is the one primary action; REMOVE WORKOUT is never red.
 */
export type WorkoutFixDone = { fixEventId: string; text: string };

type DayChoice = WorkoutEditChoices["days"][number];

/** The lived day as he knows it: "work night Tue, Nov 17", "day off Sat, Nov 21", or just "Wed, Nov 18". */
export function describeLivedDay(day: Pick<BeyondDay, "startedAt" | "workContext">): string {
  const date = formatDate(day.startedAt, "en-US", { weekday: "short", month: "short", day: "numeric" });
  return `${day.workContext === "WORK" ? "work night " : day.workContext === "OFF" ? "day off " : ""}${date}`;
}

const clock = (iso: string) => formatDate(iso, "en-US", { hour: "numeric", minute: "2-digit" });
const hhmm = (iso: string) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

export function WorkoutFixPanel({ sessionId, onDone }: { sessionId: string; onDone: (done: WorkoutFixDone) => void }) {
  const [editing, setEditing] = useState(false);
  const [preview, setPreview] = useState<NextWorkoutPreview | null>(null);
  const [keepNext, setKeepNext] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const editRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let current = true;
    previewWorkoutRemoval(sessionId).then((p) => current && setPreview(p), () => current && setPreview(null));
    return () => { current = false; };
  }, [sessionId]);

  const moves = preview?.now && preview.after && preview.now !== preview.after && preview.nowKey && preview.afterKey ? preview : null;

  const remove = async () => {
    setBusy(true); setError(null);
    try {
      const result = await removeWorkout(sessionId, { keepNext: moves ? keepNext : false });
      feedback("MEDIUM");
      onDone({ fixEventId: result.fixEventId, text: `Workout removed.${result.keptNext ? ` ${moves!.nowKey} is still next.` : ""}` });
    } catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); }
    finally { setBusy(false); }
  };

  if (editing) {
    return <WorkoutEditSheet sessionId={sessionId}
      onDone={(done) => { setEditing(false); onDone(done); }}
      onCancel={() => { setEditing(false); requestAnimationFrame(() => editRef.current?.focus()); }} />;
  }

  return <div className="workout-fix">
    {moves && <div className="workout-fix__next" role="group" aria-label="Your next workout">
      <p className="card-body">Next is {moves.nowKey}. Removing this would make it {moves.afterKey}.</p>
      <div className="workout-fix__choice">
        <button type="button" className="chip" aria-pressed={keepNext} onClick={() => setKeepNext(true)}>KEEP {moves.nowKey} NEXT</button>
        <button type="button" className="chip" aria-pressed={!keepNext} onClick={() => setKeepNext(false)}>MAKE IT {moves.afterKey}</button>
      </div>
    </div>}
    {error && <p className="meta" role="alert">{error}</p>}
    <div className="set-fix__acts">
      <button ref={editRef} type="button" className="btn-secondary" disabled={busy} onClick={() => { setError(null); setEditing(true); }}>EDIT WORKOUT</button>
      <HoldButton className="btn-secondary" style={{ flex: "1 1 100px" }} disabled={busy} onConfirm={() => void remove()} onEarlyRelease={() => setHint(true)}>REMOVE WORKOUT</HoldButton>
    </div>
    {hint && <p className="meta">Press and hold to remove it. You can undo.</p>}
  </div>;
}

function WorkoutEditSheet({ sessionId, onDone, onCancel }: { sessionId: string; onDone: (done: WorkoutFixDone) => void; onCancel: () => void }) {
  const [choices, setChoices] = useState<WorkoutEditChoices | null>(null);
  const [dayId, setDayId] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const id = useId();

  useEffect(() => {
    let current = true;
    getWorkoutEditChoices(sessionId).then((c) => {
      if (!current) return;
      setChoices(c); setDayId(c.times.beyondDayId); setStart(hhmm(c.times.startedAt)); setEnd(hhmm(c.times.endedAt));
    }, (e) => current && setError(describeError(e, "This workout can't be changed right now.")));
    return () => { current = false; };
  }, [sessionId]);
  useEffect(() => { headingRef.current?.focus(); }, []);

  const dayOf = (dayIdToFind: string): DayChoice | undefined => choices?.days.find((d) => d.id === dayIdToFind);
  const nowDay = choices ? dayOf(choices.times.beyondDayId) : undefined;

  const save = async () => {
    const day = dayOf(dayId);
    const times = day && start && end ? workoutTimesAt(day, start, end) : null;
    if (!times) { setError("Choose a day, a start and an end."); return; }
    setBusy(true); setError(null);
    try {
      const result = await retimeWorkout(sessionId, times);
      feedback("MEDIUM");
      onDone({ fixEventId: result.fixEventId, text: `Workout now ${describeLivedDay(day!)}, ${clock(times.startedAt)} to ${clock(times.endedAt)}.` });
    } catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); }
    finally { setBusy(false); }
  };

  return <div className="set-fix" role="group" aria-labelledby={`${id}-title`} data-workout-fix-sheet>
    <h4 id={`${id}-title`} ref={headingRef} tabIndex={-1} className="card-title">Edit workout</h4>
    {choices && nowDay && <p className="meta">Now: {describeLivedDay(nowDay)}, {clock(choices.times.startedAt)} to {clock(choices.times.endedAt)}</p>}
    {choices && <div className="set-fix__fields">
      <label className="set-fix__field workout-fix__day">Day
        <select value={dayId} onChange={(e) => setDayId(e.target.value)}>
          {choices.days.map((d) => <option key={d.id} value={d.id}>{describeLivedDay(d)}</option>)}
        </select>
      </label>
      <label className="set-fix__field">Start<input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></label>
      <label className="set-fix__field">End<input type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
    </div>}
    <p className="meta">Its sets move with it and keep their spacing.</p>
    {error && <p className="meta" role="alert">{error}</p>}
    <div className="set-fix__acts">
      <button type="button" className="btn-primary" disabled={busy || !choices} onClick={() => void save()}>SAVE</button>
      <button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>CANCEL</button>
    </div>
  </div>;
}

/** The 8-second UNDO after a workout is removed or changed. */
export function useWorkoutFixUndo(onUndone: () => void | Promise<void>) {
  const [done, setDone] = useUndoWindow<WorkoutFixDone>(FIX_UNDO_MS);
  const [error, setError] = useState<string | null>(null);
  const undo = async () => {
    if (!done) return;
    try { await undoWorkoutFix(done.fixEventId); setDone(null); setError(null); feedback("LIGHT"); await onUndone(); }
    catch (e) { setDone(null); setError(describeError(e, "That couldn't be undone. Nothing changed.")); }
  };
  const node = (done || error)
    ? <p className="set-fix-undo" role="status"><span>{done ? done.text : error}</span>
        {done && <button type="button" className="btn-secondary set-fix-undo__btn" onClick={() => void undo()}>UNDO</button>}</p>
    : <p className="set-fix-undo set-fix-undo--empty" role="status" />;
  return { show: (next: WorkoutFixDone) => { setError(null); setDone(next); }, node };
}
