import type { SetDetailsValue } from "./SetDetails";
import { useEffect, useRef, useState } from "react";
import type { ExercisePrescription } from "../../../domain/workout/types";
import { describePlates, describeWarmUp, getBarbellExerciseIds, warmUpRamp } from "../../../application/gymModeQueries";
import { getExerciseCues } from "../../../application/trainQueries";
import { EXERCISE_CUE_MAX_LENGTH } from "../../../domain/common/types";
import { describeError } from "../../errorMessage";

export interface GymModeProps {
  /** "WORKOUT B", "WORKOUT B · HOME": the routine at the top. */
  routineTitle: string;
  exercise: ExercisePrescription;
  exerciseIndex: number;
  exerciseCount: number;
  /** Working sets logged and prescribed, for the thin progress line. */
  progress: { done: number; total: number };
  /** The set to log next, or null when this exercise's sets are all logged. */
  setNumber: number | null;
  allComplete: boolean;
  /** The next set's kind, for the DONE label (a warm-up reads LOG WARM-UP, as it always has). */
  setKind?: SetDetailsValue["setKind"];
  weight: string;
  reps: string;
  /** Last time's numbers for this exercise (the ghost set). */
  ghost: { weight: number; reps: number } | undefined;
  /** True when this exercise has no logged sets yet this session. */
  exerciseUntouched: boolean;
  /** The session's exercise ids in order (the warm-up ramp goes on the first barbell one). */
  sessionExerciseIds: readonly string[];
  notice: string | null;
  busy: boolean;
  onAdjustWeight: (deltaLbs: number) => void;
  onAdjustReps: (delta: number) => void;
  onSetWeight: (value: string) => void;
  onSetReps: (value: string) => void;
  /** DONE SET: TRAIN's own handleLogSet, one tap. */
  onLog: () => void;
  /** Back to TRAIN's list; nothing is lost and the workout keeps running. */
  onExit: () => void;
  /** Moves to the first exercise with sets left (TRAIN's own rule). */
  onNextExercise: () => void;
  /** GYM-002: saves this lift's cue (TRAIN writes it under the workout's day). "" clears it. */
  onSaveCue: (exerciseId: string, cue: string) => Promise<void>;
  /** Delta's one line with USE / KEEP, only when it has one. */
  delta?: React.ReactNode;
  /** GRAYSON-SET-TYPES-001: a timed exercise's START / DONE control, in place of reps. */
  timedSet?: React.ReactNode;
  /** A note under the name, substitution and superset lines (TRAIN's own). */
  context?: React.ReactNode;
  /** This exercise's logged sets as rows, each one tap to fix. */
  loggedRows?: React.ReactNode;
  /** The rest ring and the lock-screen switch, while resting. */
  rest?: React.ReactNode;
  /** "Next: Seated row · 3 × 10", or null on the last exercise. */
  nextLabel: string | null;
  /** Opens the exercise list (every exercise, ADD EXERCISE, FINISH). */
  onOpenList: () => void;
  /** Opens this exercise's sheet (HOW TO, NOTE, HISTORY, BEST, SWAP, set details, SKIP SET, ADD DROP, WHY). */
  onOpenSheet: () => void;
  /** Once every set is logged, COMPLETE (hold) takes DONE SET's place and the red with it. */
  complete?: React.ReactNode;
  /** PAIN OR SOMETHING WRONG, quiet amber at the bottom. */
  pain?: React.ReactNode;
  /** Sheets that open over the workout (the list, the exercise sheet, a fix). */
  overlays?: React.ReactNode;
  /** TRAIN focuses the exercise's name after a swap, an add or a jump. */
  headingRef?: React.RefObject<HTMLHeadingElement | null>;
}

type WakeLockSentinelLike = { release: () => Promise<void> };
type WakeLockNavigator = Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> } };

/**
 * GYM-001 (owner brief 2026-10-04, rulings 1A and 3A), and since GRAYSON-TRAIN-LAYOUT-001 the workout itself: one
 * exercise, full screen, one red DONE SET. It only presents TRAIN's own state and calls TRAIN's own handlers (the same
 * logSet path); EXIT returns to TRAIN's list with nothing lost. Keeps the screen awake while open where the browser
 * allows it. Plate math and the warm-up ramp appear for barbell lifts only; the ramp is a suggestion, never logged.
 * Everything else the workout had is one tap away: the exercise sheet (⋯) and the exercise list (the Next peek).
 */
export function GymMode(props: GymModeProps) {
  const { exercise, setNumber } = props;
  const [barbellIds, setBarbellIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let current = true;
    void getBarbellExerciseIds().then((ids) => {
      if (current) setBarbellIds(ids);
    });
    return () => {
      current = false;
    };
  }, []);

  useWakeLock();

  // GYM-POLISH-001: focus moves into the workout on open; Escape goes back to TRAIN's list (a sheet open over it
  // takes Escape first: native dialogs close themselves and stop it there).
  const dialogRef = useRef<HTMLDivElement>(null);
  // The workout is a modal: Tab stays inside it (the tabs beneath are covered). Focus lands on the exercise's name.
  // Adapted from Codex's #767.
  const exitRef = useRef(props.onExit);
  exitRef.current = props.onExit;
  const headingRef = props.headingRef;
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const dialog = dialogRef.current;
      if (dialog && !dialog.contains(document.activeElement)) (headingRef?.current ?? dialog).focus({ preventScroll: true });
    });
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector("dialog[open]")) return;
      const dialog = dialogRef.current;
      if (!dialog?.getClientRects().length || dialog.closest("[hidden], [inert]")) return;
      if (event.key === "Escape") { exitRef.current(); return; }
      if (event.key !== "Tab") return;
      const controls = [...dialog.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], summary, [tabindex="0"]',
      )].filter((element) => element.getClientRects().length && !element.closest("[hidden], [inert]"));
      const first = controls[0], last = controls.at(-1), current = document.activeElement;
      if (!dialog.contains(current) || (event.shiftKey ? current === first : current === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("keydown", onKey); };
  }, [headingRef]);

  // A rest that starts after DONE SET comes into view with the new row above it (the acceptance's step 3), whatever
  // the phone's height. Only when a rest begins, so the screen stays still while he types.
  const restRef = useRef<HTMLDivElement>(null);
  const resting = Boolean(props.rest);
  useEffect(() => {
    if (!resting) return;
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    restRef.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "instant" : "smooth" });
  }, [resting]);

  // The Next peek opens the list by a swipe up as well as a tap (the visible EXERCISES button is the same action).
  const swipe = useRef<{ y: number; id: number } | null>(null);

  const isBarbell = barbellIds.has(exercise.exerciseId);
  const firstBarbellId = props.sessionExerciseIds.find((id) => barbellIds.has(id));
  const weightLbs = Number(props.weight);
  const ramp =
    isBarbell && exercise.exerciseId === firstBarbellId && setNumber === 1 && props.exerciseUntouched && weightLbs > 0
      ? warmUpRamp(weightLbs)
      : [];
  const percent = props.progress.total > 0 ? Math.round((props.progress.done / props.progress.total) * 100) : 0;

  return (
    <div ref={dialogRef} tabIndex={-1} className="bf gym-mode" role="dialog" aria-modal="true" aria-label="Workout" data-gym-mode>
      {/* The content scrolls on its own, so the Next peek below never covers it. */}
      <div className="gym-mode__content">
      <div className="gym-mode__top">
        <div className="gym-mode__where">
          <p className="gym-mode__routine">{props.routineTitle}</p>
          <p className="gym-mode__count">
            Exercise {props.exerciseIndex + 1} of {props.exerciseCount}
          </p>
        </div>
        <button type="button" className="btn-secondary gym-mode__exit" onClick={props.onExit}>
          EXIT
        </button>
      </div>
      <div className="gym-mode__progress" role="progressbar" aria-label="Sets logged" aria-valuemin={0} aria-valuemax={props.progress.total}
        aria-valuenow={props.progress.done} aria-valuetext={`${props.progress.done} of ${props.progress.total} sets logged`}>
        <span style={{ width: `${percent}%` }} />
      </div>

      <div className="gym-mode__head">
        <h2 ref={props.headingRef} tabIndex={-1} className="gym-mode__name">{exercise.name}</h2>
        <button type="button" className="btn-secondary gym-mode__more" aria-label={`More for ${exercise.name}`} onClick={props.onOpenSheet}>⋯</button>
      </div>
      <CueLine key={exercise.exerciseId} exerciseId={exercise.exerciseId} exerciseName={exercise.name} onSave={props.onSaveCue} />
      {props.context}
      <p className="gym-mode__set">
        {setNumber !== null ? `Set ${setNumber} of ${exercise.sets}` : "All sets logged"}{props.timedSet ? "" : ` · ${exercise.repRangeLow}-${exercise.repRangeHigh} reps`}
      </p>
      {props.ghost && !props.timedSet && (
        <p className="gym-mode__ghost">
          Last time {props.ghost.weight} × {props.ghost.reps}
        </p>
      )}
      {props.delta && <div className="gym-mode__delta">{props.delta}</div>}

      {props.allComplete ? (
        <div className="gym-mode__done">
          <p className="card-title">Every set is logged.</p>
          {props.complete}
        </div>
      ) : setNumber === null ? (
        <div className="gym-mode__done">
          <p className="card-body">This exercise is done.</p>
          <button type="button" className="btn-primary gym-mode__log" onClick={props.onNextExercise}>
            NEXT EXERCISE
          </button>
        </div>
      ) : (
        <>
          {ramp.length > 0 && <p className="gym-mode__hint">{describeWarmUp(ramp)}</p>}
          <Stepper
            label={`Set ${setNumber} weight in pounds`}
            downLabel={`Decrease set ${setNumber} weight`}
            upLabel={`Increase set ${setNumber} weight`}
            unit="lb"
            mode="decimal"
            value={props.weight}
            onChange={props.onSetWeight}
            onMinus={() => props.onAdjustWeight(-exercise.incrementLbs)}
            onPlus={() => props.onAdjustWeight(exercise.incrementLbs)}
          />
          {isBarbell && weightLbs > 0 && <p className="gym-mode__hint">{describePlates(weightLbs)}</p>}
          {props.timedSet ?? <Stepper
            label={`Set ${setNumber} repetitions`}
            downLabel={`Decrease set ${setNumber} repetitions`}
            upLabel={`Increase set ${setNumber} repetitions`}
            unit="reps"
            mode="numeric"
            value={props.reps}
            onChange={props.onSetReps}
            onMinus={() => props.onAdjustReps(-1)}
            onPlus={() => props.onAdjustReps(1)}
          />}
          {props.notice && (
            <p className="meta meta--error" role="alert" style={{ marginTop: 8 }}>
              {props.notice}
            </p>
          )}
          {/* One red: a timed exercise's own START / DONE leads, so DONE SET (log the typed seconds) is neutral there. */}
          <button type="button" className={`${props.timedSet ? "btn-secondary" : "btn-primary"} gym-mode__log`} disabled={props.busy} onClick={props.onLog}>
            {props.setKind === "WARMUP" ? "LOG WARM-UP" : "DONE SET"}
          </button>
        </>
      )}

      {props.loggedRows}
      {props.rest && <div ref={restRef} className="gym-mode__rest-at">{props.rest}</div>}

      </div>
      <div className="gym-mode__foot">
        {/* PAIN OR SOMETHING WRONG stays visible at the bottom of the screen (the brief; Codex's #767 placed it here). */}
        {props.pain && <div className="gym-mode__pain">{props.pain}</div>}
        <button type="button" className="gym-mode__peek"
          onPointerDown={(e) => { swipe.current = { y: e.clientY, id: e.pointerId }; }}
          onPointerUp={(e) => { const s = swipe.current; swipe.current = null; if (s && s.id === e.pointerId && s.y - e.clientY > 40) props.onOpenList(); }}
          onClick={props.onOpenList} aria-label={`${props.nextLabel ?? "Last exercise"}. Exercises and finish`}>
          <span className="gym-mode__grip" aria-hidden="true" />
          <span className="gym-mode__next">{props.nextLabel ?? "Last exercise"}</span>
          <span className="gym-mode__peek-hint" aria-hidden="true">⌃</span>
        </button>
      </div>
      {props.overlays}
    </div>
  );
}

/**
 * GYM-002 (owner sign-off 2026-10-04): the lift's own cue under its name,
 * edited here and nowhere else. One line, up to 140 characters; saving an
 * empty cue clears it.
 */
function CueLine(props: { exerciseId: string; exerciseName: string; onSave: (exerciseId: string, cue: string) => Promise<void> }) {
  const [cue, setCue] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    void getExerciseCues().then((cues) => {
      if (current) setCue(cues.get(props.exerciseId) ?? "");
    });
    return () => {
      current = false;
    };
  }, [props.exerciseId]);

  if (cue === null) return null;

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await props.onSave(props.exerciseId, draft);
      setCue(draft.trim());
      setEditing(false);
    } catch (e) {
      setError(describeError(e, "Cue not saved."));
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <div className="gym-mode__cue-edit">
        <input
          className="input"
          type="text"
          maxLength={EXERCISE_CUE_MAX_LENGTH}
          aria-label={`Cue for ${props.exerciseName}`}
          placeholder="e.g. brace, knees out, slow down"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <div className="gym-mode__cue-actions">
          <button type="button" className="btn-secondary" disabled={saving} onClick={() => void save()}>
            SAVE
          </button>
          <button type="button" className="btn-secondary" disabled={saving} onClick={() => setEditing(false)}>
            CANCEL
          </button>
        </div>
        {error && (
          <p className="meta meta--error" role="alert" style={{ marginTop: 8 }}>
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="gym-mode__cue">
      {cue && <p className="gym-mode__cue-text">{cue}</p>}
      <button
        type="button"
        className="gym-mode__cue-button"
        aria-label={cue ? `Edit cue for ${props.exerciseName}` : `Add a cue for ${props.exerciseName}`}
        onClick={() => {
          setDraft(cue);
          setEditing(true);
        }}
      >
        {cue ? "EDIT" : "+ ADD CUE"}
      </button>
    </div>
  );
}

/**
 * A big typeable number with −/+ on either side; empty reads "0" as a placeholder, never a logged value. SUIT-002:
 * focusing it empties it with the prefilled number kept as the placeholder, so typing replaces it (a tap can undo a
 * text selection); leaving it empty puts the number back.
 */
function Stepper(props: {
  label: string;
  downLabel: string;
  upLabel: string;
  unit: string;
  mode: "decimal" | "numeric";
  value: string;
  onChange: (value: string) => void;
  onMinus: () => void;
  onPlus: () => void;
}) {
  const held = useRef("");
  return (
    <div className="gym-mode__stepper">
      <button type="button" className="btn-secondary gym-mode__step" aria-label={props.downLabel} onClick={props.onMinus}>
        −
      </button>
      <label className="gym-mode__value">
        <input
          className="gym-mode__number"
          type="number"
          inputMode={props.mode}
          min={0}
          placeholder={held.current || "0"}
          aria-label={props.label}
          value={props.value}
          onFocus={() => { held.current = props.value; props.onChange(""); }}
          onBlur={(e) => { if (!e.currentTarget.value && held.current) props.onChange(held.current); held.current = ""; }}
          onChange={(e) => props.onChange(e.target.value)}
        />
        <span className="meta">{props.unit}</span>
      </label>
      <button type="button" className="btn-secondary gym-mode__step" aria-label={props.upLabel} onClick={props.onPlus}>
        +
      </button>
    </div>
  );
}

/** Keeps the screen awake while mounted, re-asking when the page becomes visible again. */
function useWakeLock() {
  useEffect(() => {
    const nav = navigator as WakeLockNavigator;
    if (!nav.wakeLock) return;
    let sentinel: WakeLockSentinelLike | null = null;
    let active = true;
    const acquire = () => {
      if (document.visibilityState !== "visible") return;
      void nav.wakeLock!
        .request("screen")
        .then((s) => {
          if (!active) {
            void s.release();
            return;
          }
          // GYM-POLISH-001: let go of a lock still held before keeping the new one.
          void sentinel?.release().catch(() => {});
          sentinel = s;
        })
        .catch(() => {});
    };
    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", acquire);
      void sentinel?.release().catch(() => {});
    };
  }, []);
}
