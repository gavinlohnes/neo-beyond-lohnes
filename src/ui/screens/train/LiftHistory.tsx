import { bestEstimate } from "./plates";
import { useEffect, useRef, useState } from "react";
import { getLiftRecentSessions, getLiftRepRecords, type LiftSession, type RepRecord } from "../../../application/trainHistoryQueries";
import { formatShortDate } from "../../../application/bodyTrendQueries";
import { describeError } from "../../errorMessage";
import { StrengthCurve } from "./StrengthCurve";

/**
 * ULTIMATE-FOUNDATION-002: the current exercise's HISTORY control. It owns
 * its own open state, so it lives inside the per-exercise CommandSurface and
 * starts closed whenever the current exercise changes — coming back to a lift
 * never reopens its history or moves focus unasked.
 */
export function LiftHistoryControl({ exerciseId, exerciseName }: { exerciseId: string; exerciseName: string }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  if (open) {
    return (
      <LiftHistory
        exerciseId={exerciseId}
        exerciseName={exerciseName}
        onClose={() => {
          setOpen(false);
          requestAnimationFrame(() => buttonRef.current?.focus());
        }}
      />
    );
  }
  return (
    <button ref={buttonRef} type="button" className="btn-secondary train-lift-history-open" aria-label={`${exerciseName} history`} onClick={() => setOpen(true)}>
      HISTORY
    </button>
  );
}

/**
 * ULTIMATE-FOUNDATION-002 (Training Record): a lift's history during a
 * workout — its existing strength curve plus the working sets from its last
 * three finished sessions. Read once when opened, never after each logged
 * set; the in-progress session is not part of it. Closing returns to the
 * same set with nothing changed (TRAIN owns the inputs and the rest timer).
 */
export function LiftHistory({ exerciseId, exerciseName, onClose }: { exerciseId: string; exerciseName: string; onClose: () => void }) {
  const [sessions, setSessions] = useState<LiftSession[] | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [repRecords, setRepRecords] = useState<RepRecord[] | null>(null);
  const [repsOpen, setRepsOpen] = useState(false);
  useEffect(() => {
    let current = true;
    // GRAYSON-REP-RECORDS-001: extra, so a failed read only leaves the fold out.
    getLiftRepRecords(exerciseId).then((next) => current && setRepRecords(next), () => undefined);
    return () => {
      current = false;
    };
  }, [exerciseId]);
  useEffect(() => {
    let current = true;
    getLiftRecentSessions(exerciseId).then(
      (next) => current && setSessions(next),
      (error) => current && setReadError(describeError(error, "This lift's history is unavailable.")),
    );
    return () => {
      current = false;
    };
  }, [exerciseId]);

  return (
    <div className="train-lift-history">
      <StrengthCurve exerciseId={exerciseId} exerciseName={exerciseName} heading={`${exerciseName} history`} focusOnOpen onClose={onClose}>
        {readError ? (
          <p className="meta" role="alert">{readError}</p>
        ) : sessions === null ? null : sessions.length > 0 && (
          <>
            {(() => { const best = bestEstimate(sessions); return best && <p className="card-body train-e1rm">Estimated 1-rep max from recent sessions: about {best.value} lb, from {best.weight} lb × {best.reps} on {formatShortDate(best.at)}. An estimate, not a tested max.</p>; })()}
            <p className="tool-label" style={{ marginBottom: 4 }}>RECENT SESSIONS</p>
            <ul style={{ listStyle: "none", margin: "0 0 12px", padding: 0 }}>
              {sessions.map((session) => (
                <li key={session.sessionId} className="card-body" style={{ marginBottom: 2 }}>
                  {formatShortDate(session.startedAt)}: {session.sets.map((s) => `${s.weight} lb × ${s.reps}`).join(", ")}
                </li>
              ))}
            </ul>
            {repRecords && repRecords.some((r) => r.weight > 0) && (
              <details className="train-rep-records" onToggle={(e) => setRepsOpen((e.currentTarget as HTMLDetailsElement).open)}>
                <summary className="disclosure-row">Best at each rep count · {repRecords.length}</summary>
                {/* Rows exist only while open, so the closed fold adds nothing to the history's lists. */}
                {repsOpen && <ul style={{ listStyle: "none", margin: "4px 0 12px", padding: 0 }}>
                  {repRecords.map((r) => <li key={r.reps} className="card-body" style={{ marginBottom: 2 }}>{describeRepRecord(r)}</li>)}
                </ul>}
              </details>
            )}
          </>
        )}
      </StrengthCurve>
    </div>
  );
}

/** GRAYSON-REP-RECORDS-001: "8 reps: 145 lb (10 reps, Dec 20)", naming the set's reps only when it did more. */
export function describeRepRecord(r: RepRecord): string {
  return `${r.reps} ${r.reps === 1 ? "rep" : "reps"}: ${r.weight} lb (${r.setReps !== r.reps ? `${r.setReps} reps, ` : ""}${formatShortDate(r.at)})`;
}
