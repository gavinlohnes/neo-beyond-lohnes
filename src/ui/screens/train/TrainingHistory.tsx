import { RoughWeekHistory } from "./RoughWeek";
import { GarminWorkoutSettings } from "../health/GarminWorkoutSettings";
import { GarminWorkoutCard, garminKind, useGarminTraining } from "./GarminWorkouts";
import { WorkoutRecap } from "./WorkoutRecap";
import { SetFixHistory, SetFixSheet, useSetFixUndo } from "./SetFixSheet";
import { undoSetFix } from "../../../application/trainFixCommands";
import { RunningHistory } from "./RunningSession";
import { WorkoutFixPanel, useWorkoutFixUndo } from "./WorkoutFixSheet";
import { undoLoggedPastWorkout, undoWorkoutFix } from "../../../application/workoutFixCommands";
import { PastWorkoutSheet, type PastWorkoutDone } from "./PastWorkoutSheet";
import { ExercisePicker } from "./RoutineEditor";
import { FIX_UNDO_MS, useUndoWindow } from "../../hooks/useUndoWindow";
import type { RoutineExerciseChoice } from "../../../application/routineEditQueries";
import { useEffect, useRef, useState } from "react";
import type { CustomWorkoutTemplate } from "../../../domain/workout/customTemplate";
import {
  getRemovedWorkouts,
  getTrainingHistory,
  getWorkoutSessionRecord,
  type RemovedWorkout,
  type TrainingHistoryEntry,
  type WorkoutSessionRecord,
} from "../../../application/trainHistoryQueries";
import { describePersonalRecord } from "../../../application/personalRecordQueries";
import { getNotedExercises, getWorkoutNotesBySession } from "../../../application/workoutNoteQueries";
import { WorkoutNoteLine } from "../../components/WorkoutNoteLine";
import { describeError } from "../../errorMessage";
import { describeHistoryFacts, describeHistoryTitle, describeRecordedSet, describeWorkoutWhen, TRAINING_HISTORY_EMPTY } from "./trainCopy";

/**
 * ULTIMATE-FOUNDATION-002 (Training Record, owner-approved 2026-10-17):
 * TRAIN → HISTORY. Every strength session no longer in progress, newest
 * first, each opening its own record — sets in logged order, skipped and
 * substituted sets labelled, records set and volume. Read only; opened
 * from TRAIN's pre-workout rows like RECORDS, closed with BACK. Re-reads
 * each time TRAIN becomes active again, keeping an open record open.
 */
export function TrainingHistory({
  active,
  focusGarmin = false,
  customTemplates,
  onClose,
  workoutRunning = true,
}: {
  active: boolean;
  focusGarmin?: boolean;
  customTemplates: readonly CustomWorkoutTemplate[];
  onClose: () => void;
  /** GRAYSON-POLISH-001 R8: BACK TO WORKOUT shows only while a workout runs; otherwise TRAIN's ‹ TRAIN is the way back. */
  workoutRunning?: boolean;
}) {
  const garmin = useGarminTraining(active);
  const garminRegion = useRef<HTMLElement>(null);
  const garminPositioned = useRef(false);
  const garminRows = garmin.data?.workouts.filter((row) => ["STRENGTH", "OTHER"].includes(garminKind(row))) ?? [];
  const [entries, setEntries] = useState<TrainingHistoryEntry[] | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => { if (!focusGarmin) garminPositioned.current = false; }, [focusGarmin]);
  useEffect(() => {
    if (!active || !focusGarmin || garminPositioned.current) return;
    if (openId) { setOpenId(null); return; }
    const region = garminRegion.current;
    garminPositioned.current = Boolean(region);
    region?.focus({ preventScroll: true });
    region?.scrollIntoView({ block: "start" });
  }, [active, focusGarmin, openId]);
  const returnFocusId = useRef<string | null>(null);
  // UX-COHESION-001: ten sessions at a time; the count survives opening a record and coming back.
  const [limit, setLimit] = useState(10);
  // GRAYSON-OLD-RECORDS-001 L9b: removed workouts, each with PUT IT BACK once its 8-second UNDO has gone.
  const [removed, setRemoved] = useState<RemovedWorkout[]>([]);
  const [putBackError, setPutBackError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  // GRAYSON-WORKOUT-NOTES-001 (L14): each workout's own note, shown on its row.
  const [notes, setNotes] = useState<Record<string, string>>({});
  // GRAYSON-OLD-RECORDS-001 L9c: LOG A PAST WORKOUT, with an 8-second UNDO (it removes the workout, as L9b does).
  const [logging, setLogging] = useState(false);
  const [logged, setLogged] = useUndoWindow<PastWorkoutDone>(FIX_UNDO_MS);
  const [loggedError, setLoggedError] = useState<string | null>(null);
  const logButtonRef = useRef<HTMLButtonElement>(null);
  const undoLogged = async () => {
    if (!logged) return;
    try { await undoLoggedPastWorkout(logged.sessionId); setLogged(null); setLoggedError(null); setReload((n) => n + 1); }
    catch (e) { setLogged(null); setLoggedError(describeError(e, "That couldn't be undone. Nothing changed.")); }
  };

  useEffect(() => {
    if (!active) return;
    let current = true;
    setReadError(null);
    getTrainingHistory().then(
      (next) => current && setEntries(next),
      (error) => current && setReadError(describeError(error, "Training history is unavailable. Please retry.")),
    );
    getRemovedWorkouts().then((next) => current && setRemoved(next), () => current && setRemoved([]));
    getWorkoutNotesBySession().then((next) => current && setNotes(next), () => current && setNotes({}));
    return () => {
      current = false;
    };
  }, [active, reload]);

  const putBack = async (workout: RemovedWorkout) => {
    try { await undoWorkoutFix(workout.removalEventId); setPutBackError(null); setReload((n) => n + 1); }
    catch (e) { setPutBackError(describeError(e, "That couldn't be put back. Nothing changed.")); }
  };

  // BACK from a record returns focus to the row it was opened from.
  useEffect(() => {
    if (openId || !entries || !returnFocusId.current) return;
    document.getElementById(historyRowId(returnFocusId.current))?.focus();
    returnFocusId.current = null;
  }, [openId, entries]);

  if (openId) {
    return (
      <SessionRecordView
        sessionId={openId}
        active={active}
        customTemplates={customTemplates}
        onBack={() => {
          returnFocusId.current = openId;
          setOpenId(null);
          setReload((n) => n + 1);
        }}
      />
    );
  }

  if (logging) {
    return (
      <PastWorkoutSheet
        customTemplates={customTemplates}
        onCancel={() => { setLogging(false); requestAnimationFrame(() => logButtonRef.current?.focus()); }}
        onDone={(done) => { setLogging(false); setLoggedError(null); setLogged(done); setReload((n) => n + 1); requestAnimationFrame(() => logButtonRef.current?.focus()); }}
      />
    );
  }

  return (
    <section aria-labelledby="training-history-heading">
      <h2 id="training-history-heading" className="section-label">History</h2>
      {(logged || loggedError)
        ? <p className="set-fix-undo" role="status"><span>{logged ? logged.text : loggedError}</span>
            {logged && <button type="button" className="btn-secondary set-fix-undo__btn" onClick={() => void undoLogged()}>UNDO</button>}</p>
        : <p className="set-fix-undo set-fix-undo--empty" role="status" />}
      <button ref={logButtonRef} type="button" className="btn-secondary past-workout__open" onClick={() => setLogging(true)}>LOG A PAST WORKOUT</button>
      {/* GRAYSON-COMEBACK-001 Part B (L12): his rough weeks, each changeable or removable with UNDO. */}
      <RoughWeekHistory />
      {readError ? (
        <p className="meta" role="alert">{readError}</p>
      ) : entries === null ? (
        <p className="meta">Loading…</p>
      ) : entries.length === 0 && garminRows.length === 0 ? (
        <p className="empty-state">{TRAINING_HISTORY_EMPTY}</p>
      ) : (
        <ul className="record-cards">
          {entries.slice(0, limit).map((entry) => (
            <li key={entry.id} className="card record-card">
              <button
                id={historyRowId(entry.id)}
                type="button"
                className="record-card__open"
                aria-label={`${describeHistoryTitle(entry, customTemplates)}, ${describeWorkoutWhen(entry)}. ${describeHistoryFacts(entry)}${notes[entry.id] ? `. Note: ${notes[entry.id]}` : ""}`}
                onClick={() => setOpenId(entry.id)}
              >
                <span className="record-card__head">
                  <span className="card-title">{describeHistoryTitle(entry, customTemplates)}</span>
                  <span className="record-card__date meta">{describeWorkoutWhen(entry)}</span>
                </span>
                <span className="card-body" style={{ display: "block", marginTop: 4 }}>{describeHistoryFacts(entry)}</span>
                {notes[entry.id] && <span className="exercise-note" style={{ display: "block" }} data-history-note>Note: {notes[entry.id]}</span>}
              </button>
              {garminRows.filter((row) => garmin.data?.matches.get(row.id) === entry.id).map((row) =>
                <GarminWorkoutCard key={row.id} row={row} settings={garmin.data!.settings} linked refresh={garmin.refresh} setUndo={garmin.setUndo} />)}
            </li>
          ))}
        </ul>
      )}
      {entries && !readError && entries.length > limit && (
        <button type="button" className="btn-secondary" onClick={() => setLimit((n) => n + 10)}>SHOW MORE SESSIONS</button>
      )}
      {removed.length > 0 && <details className="set-fix-history workout-fix-removed">
        <summary>Removed workouts</summary>
        <ul>
          {removed.map((w) => <li key={w.id} className="meta set-fix-removed">
            <span>{describeHistoryTitle({ templateId: w.templateId, sessionType: w.sessionType as TrainingHistoryEntry["sessionType"] }, customTemplates)} · {describeWorkoutWhen(w)}</span>
            <button type="button" className="btn-secondary set-fix-history__back" aria-label={`Put back the workout of ${describeWorkoutWhen(w).replace(/^(Work night|Day off)/, (lead) => lead.toLowerCase())}`}
              onClick={() => void putBack(w)}>PUT IT BACK</button>
          </li>)}
        </ul>
        {putBackError && <p className="meta" role="alert">{putBackError}</p>}
      </details>}
      <section ref={garminRegion} aria-label="Garmin history and settings" tabIndex={-1}>
        {focusGarmin && <GarminWorkoutSettings active={active} onChanged={() => void garmin.refresh()} />}
        {/* GRAYSON-TRAIN-RUN-001: running sessions, read-only, each correctable. */}
        {garmin.error && <p role="alert">{garmin.error}</p>}
      {garmin.undo && <p role="status">Garmin workout updated. <button type="button" className="chip"
        onClick={() => void garmin.undoEdit()}>Undo Garmin edit</button></p>}
        {garminRows.filter((row) => !garmin.data?.matches.has(row.id)).map((row) =>
          <GarminWorkoutCard key={row.id} row={row} settings={garmin.data!.settings} linked={false} refresh={garmin.refresh} setUndo={garmin.setUndo} />)}
        <RunningHistory active={active} garmin={garmin} />
      </section>
      {workoutRunning && <button className="btn-secondary" style={{ width: "auto", padding: "8px 14px" }} onClick={onClose}>
        BACK TO WORKOUT
      </button>}
    </section>
  );
}

function SessionRecordView({
  sessionId,
  active,
  customTemplates,
  onBack,
}: {
  sessionId: string;
  active: boolean;
  customTemplates: readonly CustomWorkoutTemplate[];
  onBack: () => void;
}) {
  // undefined while reading; null when the session is no longer a history session.
  const [record, setRecord] = useState<WorkoutSessionRecord | null | undefined>(undefined);
  const [readError, setReadError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusedRef = useRef(false);

  // GRAYSON-TRAIN-EDIT-001: `reload` re-reads after a fix; the fix sheet and its Undo live here.
  const [reload, setReload] = useState(0);
  const [fixing, setFixing] = useState<{ setId: string } | { addTo: string } | null>(null);
  // GRAYSON-OLD-RECORDS-001 L9c: ADD EXERCISE on a past workout: pick one, then its first set through the add sheet.
  const [addingExercise, setAddingExercise] = useState<"PICK" | RoutineExerciseChoice | null>(null);
  const addExerciseRef = useRef<HTMLButtonElement>(null);
  const [focusAddExercise, setFocusAddExercise] = useState(false);
  const closeAddExercise = () => { setAddingExercise(null); setFocusAddExercise(true); };
  useEffect(() => {
    if (focusAddExercise && addingExercise === null) { addExerciseRef.current?.focus(); setFocusAddExercise(false); }
  }, [focusAddExercise, addingExercise]);
  const [fixError, setFixError] = useState<string | null>(null);
  // L14: exercises with a note for today but no sets, so the note still shows here.
  const [noted, setNoted] = useState<{ exerciseId: string; name: string }[]>([]);
  const refreshRecord = () => setReload((n) => n + 1);
  const undo = useSetFixUndo(refreshRecord);
  // GRAYSON-OLD-RECORDS-001 L9b: EDIT WORKOUT / REMOVE WORKOUT, with their own 8-second UNDO.
  const workoutUndo = useWorkoutFixUndo(refreshRecord);
  const undoMove = async (fixEventId: string) => {
    try { await undoWorkoutFix(fixEventId); setFixError(null); refreshRecord(); }
    catch (e) { setFixError(describeError(e, "That couldn't be put back. Nothing changed.")); }
  };
  const putBack = async (fixEventId: string) => {
    try { await undoSetFix(fixEventId); setFixError(null); refreshRecord(); }
    catch (e) { setFixError(describeError(e, "That couldn't be put back. Nothing changed.")); }
  };

  useEffect(() => {
    if (!active) return;
    let current = true;
    setReadError(null);
    getNotedExercises(sessionId).then((next) => current && setNoted(next), () => current && setNoted([]));
    getWorkoutSessionRecord(sessionId).then(
      (next) => current && setRecord(next),
      (error) => current && setReadError(describeError(error, "This session is unavailable. Please retry.")),
    );
    return () => {
      current = false;
    };
  }, [sessionId, active, reload]);

  useEffect(() => {
    if (record === undefined || focusedRef.current) return;
    focusedRef.current = true;
    headingRef.current?.focus();
  }, [record]);

  const title = record ? `${describeHistoryTitle(record.entry, customTemplates)} · ${describeWorkoutWhen(record.entry)}` : "Session";
  return (
    <section aria-labelledby="session-record-heading">
      <h2 id="session-record-heading" ref={headingRef} tabIndex={-1} className="section-label">{title}</h2>
      {workoutUndo.node}
      {readError ? (
        <p className="meta" role="alert">{readError}</p>
      ) : record === undefined ? (
        <p className="meta">Loading…</p>
      ) : record === null ? (
        <p className="empty-state">This workout is no longer in your history.</p>
      ) : (
        <>
          <p className="card-body" style={{ marginBottom: 12 }}>{describeHistoryFacts(record.entry)}</p>
          {/* GRAYSON-WORKOUT-NOTES-001 (L14): his note on this workout, and below each exercise its note, each changeable with UNDO. */}
          <WorkoutNoteLine sessionId={sessionId} exerciseId={null} name="this workout" lead="Note" placeholder="Shoulder tight, kept it light" />
          {record.entry.moved && record.entry.newestSessionFixEventId && (
            <p className="meta set-fix-removed">
              <span>Its time or day was changed.</span>
              <button type="button" className="btn-secondary set-fix-history__back" aria-label="Put this workout's time and day back"
                onClick={() => void undoMove(record.entry.newestSessionFixEventId!)}>PUT IT BACK</button>
            </p>
          )}
          {(record.entry.status === "COMPLETED" || record.entry.status === "PARTIAL") &&
            <WorkoutFixPanel key={`workout-fix-${reload}`} sessionId={sessionId} onDone={(done) => { workoutUndo.show(done); refreshRecord(); headingRef.current?.focus(); }} />}
          <WorkoutRecap key={reload} sessionId={sessionId} />
          {undo.node}
          {fixError && <p className="meta" role="alert">{fixError}</p>}
          {record.exercises.length === 0 ? (
            <p className="empty-state">No sets were recorded in this session.</p>
          ) : (
            record.exercises.map((exercise) => (
              <div key={exercise.exerciseId} className="equipment-row">
                <h3 className="tool-label" style={{ marginBottom: 4 }}>{exercise.name}</h3>
                <WorkoutNoteLine sessionId={sessionId} exerciseId={exercise.exerciseId} name={exercise.name} lead="Note" placeholder="Went lighter, shoulder" addLabel="Add a note" />
                <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                  {exercise.sets.map((set) => (
                    <li key={set.id} className={set.skipped ? "meta" : "card-body"} style={{ marginBottom: 2 }}>
                      {/* GRAYSON-TRAIN-EDIT-001: tap any set to fix it (or fill in a skipped one). */}
                      {fixing && "setId" in fixing && fixing.setId === set.id
                        ? <SetFixSheet target={{ set }} exerciseName={exercise.name}
                            onDone={(done) => { setFixing(null); undo.show(done); refreshRecord(); }} onCancel={() => setFixing(null)} />
                        : <button type="button" className="set-fix-row set-fix-row--labelled" id={`set-row-${set.id}`}
                            aria-label={`${({ WARMUP: "Warm-up · ", DROP: "Drop · ", FAILURE: "To failure · " } as Record<string, string>)[set.setKind ?? ""] ?? ""}${describeRecordedSet(set)}${set.repsInReserve !== undefined && set.setKind !== "FAILURE" ? ` · ${set.repsInReserve} reps left` : ""}. Fix this set`}
                            onClick={() => setFixing({ setId: set.id })}>
                            <span className="set-fix-row__text">{({ WARMUP: "Warm-up · ", DROP: "Drop · ", FAILURE: "To failure · " } as Record<string, string>)[set.setKind ?? ""] ?? ""}{describeRecordedSet(set)}{set.repsInReserve !== undefined && set.setKind !== "FAILURE" ? ` · ${set.repsInReserve} reps left` : ""}</span>
                            {/* GRAYSON-POLISH-001 A2: a visible Fix label, so a past set reads as something he can change. */}
                            <span className="set-fix-row__fix" aria-hidden="true">Fix</span>
                          </button>}
                      {set.fixes && <SetFixHistory fixes={set.fixes} newestFixEventId={set.newestFixEventId} onPutBack={(id) => void putBack(id)} />}
                      {set.record && (
                        <span className="pr-line">
                          <span className="pr-tag">PR</span>
                          <span className="meta">{describePersonalRecord(set.record).replace("NEW PR — ", "")}</span>
                        </span>
                      )}
                    </li>
                  ))}
                  {exercise.removed?.map((gone) => (
                    <li key={gone.id} className="meta set-fix-removed">
                      <span>Set {gone.setNumber} · removed</span>
                      <button type="button" className="btn-secondary set-fix-history__back" aria-label={`Put set ${gone.setNumber} of ${exercise.name} back`}
                        onClick={() => void putBack(gone.removalEventId)}>PUT IT BACK</button>
                    </li>
                  ))}
                </ul>
                {fixing && "addTo" in fixing && fixing.addTo === exercise.exerciseId
                  ? <SetFixSheet target={{ add: { sessionId, exerciseId: exercise.exerciseId, weight: exercise.sets.at(-1)?.weight ?? 0, reps: exercise.sets.at(-1)?.reps ?? 0, timed: exercise.sets.some((x) => x.durationSec !== undefined) } }}
                      exerciseName={exercise.name} onDone={(done) => { setFixing(null); undo.show(done); refreshRecord(); }} onCancel={() => setFixing(null)} />
                  : (record.entry.status === "COMPLETED" || record.entry.status === "PARTIAL") && <button type="button" className="set-fix-add" onClick={() => setFixing({ addTo: exercise.exerciseId })}>Add a set</button>}
              </div>
            ))
          )}
          {noted.filter((n) => !record.exercises.some((x) => x.exerciseId === n.exerciseId)).map((n) => (
            <div key={`noted-${n.exerciseId}`} className="equipment-row" data-noted-exercise={n.exerciseId}>
              <h3 className="tool-label" style={{ marginBottom: 4 }}>{n.name}</h3>
              <WorkoutNoteLine sessionId={sessionId} exerciseId={n.exerciseId} name={n.name} lead="Note" placeholder="Went lighter, shoulder" addLabel="Add a note" />
              <p className="meta">No sets.</p>
            </div>
          ))}
        </>
      )}
      {record && (record.entry.status === "COMPLETED" || record.entry.status === "PARTIAL") && (
        addingExercise === "PICK"
          ? <ExercisePicker title="Add an exercise" taken={new Set(record.exercises.filter((x) => x.sets.length > 0).map((x) => x.exerciseId))}
              onCancel={closeAddExercise} onPick={(choice) => setAddingExercise(choice)} />
          : addingExercise
            ? <SetFixSheet target={{ add: { sessionId, exerciseId: addingExercise.exerciseId, exerciseName: addingExercise.name, weight: addingExercise.bodyweight ? 0 : null,
                reps: addingExercise.measure === "TIME" ? 0 : addingExercise.repRangeLow, timed: addingExercise.measure === "TIME" } }}
                exerciseName={addingExercise.name}
                onDone={(done) => { closeAddExercise(); undo.show(done); refreshRecord(); }} onCancel={closeAddExercise} />
            : <button ref={addExerciseRef} type="button" className="btn-secondary past-workout__add-exercise" onClick={() => setAddingExercise("PICK")}>ADD EXERCISE</button>
      )}
      <button className="btn-secondary" style={{ width: "auto", padding: "8px 14px", marginTop: 12 }} onClick={onBack}>
        BACK TO HISTORY
      </button>
    </section>
  );
}

function historyRowId(sessionId: string): string {
  return `training-history-${sessionId}`;
}

