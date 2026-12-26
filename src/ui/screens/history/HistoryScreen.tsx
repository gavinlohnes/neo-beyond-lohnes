import { useEffect, useRef, useState } from "react";
import { describeError } from "../../errorMessage";
import { getHistoryDays, type HistoryDay } from "../../../application/historyQueries";
import { getExerciseNames } from "../../../application/exerciseLibraryQueries";
import { describeCheckInFix, describeEvent, describeHistoryDayMeta } from "./historyCopy";
import { checkInChains } from "../../../domain/checkInCorrections";
import type { CheckInCorrectedPayload, DomainEvent, StateCheckIn } from "../../../domain/common/types";
import { undoCheckInCorrection, type CheckInCorrectionResult } from "../../../application/checkInCorrectionCommands";
import { FIX_UNDO_MS, useUndoWindow } from "../../hooks/useUndoWindow";
import { captureCommitFeedback } from "../../feel/feedback";
import { activeVoids, voidedRootId } from "../../../domain/logVoids";
import { undoLogVoid } from "../../../application/logVoidCommands";
import { removeBreathing } from "../../../application/quitCommands";
import { CheckInFixSheet, FixUndoBanner } from "../today/CheckInFix";
import { editedValues } from "../../../domain/editedMark";
import { EditedMark } from "../../components/EditedMark";

/** GRAYSON-CHECKIN-EDIT-001: FIX's name says which check-in it fixes; the fix row's FIX says "again". */
function fixLabel(event: DomainEvent): string {
  const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  if (event.type === "CHECK_IN_CORRECTED") return `Fix the check-in from ${time((event.payload as CheckInCorrectedPayload).checkIn.recordedAt)} again`;
  return `Fix the check-in from ${time((event.payload as StateCheckIn).recordedAt)}`;
}

/** GRAYSON-CHECKIN-EDIT-001: the check-in row id a History row stands for, if it is a check-in or a fix of one. */
function checkInRowId(event: DomainEvent): string | undefined {
  if (event.type === "STATE_CHECKED_IN") return (event.payload as StateCheckIn).id;
  if (event.type === "CHECK_IN_CORRECTED") return (event.payload as CheckInCorrectedPayload).checkIn.id;
  return undefined;
}

export function HistoryScreen({ focusDayId = null, focusEventId = null, active = true, requestKey = 0 }: { focusDayId?: string | null; focusEventId?: string | null; active?: boolean; requestKey?: number } = {}) {
  const [days, setDays] = useState<HistoryDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [readError, setReadError] = useState<string | null>(null);
  const mounted = useRef(true);
  const readRevision = useRef(0);
  const positioned = useRef<string | null>(null);
  // FIND-001: a search result opens its day already expanded, scrolled into view.
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => (focusDayId ? { [focusDayId]: true } : {}));
  useEffect(() => {
    if (focusDayId) setExpanded((previous) => ({ ...previous, [focusDayId]: true }));
  }, [focusDayId, requestKey]);
  const [exerciseNames, setExerciseNames] = useState<Record<string, string>>({});
  // GRAYSON-CHECKIN-EDIT-001: any check-in row opens fix mode on that check-in's current answers.
  const [fixCheckInId, setFixCheckInId] = useState<string | null>(null);
  const [fixUndo, setFixUndo] = useUndoWindow<{ message: string; correctionEventId?: string }>(FIX_UNDO_MS);
  const [undoing, setUndoing] = useState(false);
  // GRAYSON-FIX-UNDO-001: PUT IT BACK on the owner's own standing removals, any time after its 8-second UNDO.
  const [putBackBusy, setPutBackBusy] = useState<string | null>(null);
  const [putBackNote, setPutBackNote] = useState<{ id: string; text: string; error?: boolean } | null>(null);
  async function putBack(beyondDayId: string, voidEventId: string) {
    if (putBackBusy) return;
    const acknowledge = captureCommitFeedback();
    setPutBackBusy(voidEventId);
    try {
      const result = await undoLogVoid(beyondDayId, voidEventId);
      if (result === "PUT_BACK") acknowledge("LIGHT");
      await refresh();
      // GRAYSON-HABIT-EDIT-001 (L16a): a clean day isn't put back when the day was logged clean again since.
      setPutBackNote({ id: voidEventId, text: result === "PUT_BACK" ? "Put back. It counts again everywhere."
        // L16c: a day holds a clean day or a drink, never both.
        : result === "DAY_TAKEN" ? "Not put back: that day has the other answer now (a clean day or a drink). Change it in YOU › Daily checks."
        : "Nothing to put back. It already counts." });
    } catch (error) {
      setPutBackNote({ id: voidEventId, text: describeError(error, "It was not put back."), error: true });
    } finally {
      if (mounted.current) setPutBackBusy(null);
    }
  }

  // GRAYSON-QUIT-BREATHE-001: a breathing note is removed here, with UNDO; the removal's row keeps PUT IT BACK.
  const [breathRemoved, setBreathRemoved] = useState<{ id: string; voidId: string } | null>(null);
  async function removeBreath(eventId: string) {
    if (putBackBusy) return;
    const acknowledge = captureCommitFeedback();
    setPutBackBusy(eventId);
    try {
      const voidId = await removeBreathing(eventId);
      acknowledge("MEDIUM");
      await refresh();
      setBreathRemoved({ id: eventId, voidId });
    } catch (error) {
      setPutBackNote({ id: eventId, text: describeError(error, "It was not removed."), error: true });
    } finally {
      if (mounted.current) setPutBackBusy(null);
    }
  }

  async function handleFixed(result: CheckInCorrectionResult) {
    if (result.status === "CORRECTED") setFixUndo({ message: "Check-in fixed.", correctionEventId: result.correctionEventId });
    else if (result.status === "UNDONE") setFixUndo({ message: "Fix put back." });
    else if (result.status === "NO_OP") setFixUndo({ message: "Nothing changed." });
    await refresh();
  }

  async function handleUndo() {
    const acknowledge = captureCommitFeedback();
    const target = fixUndo?.correctionEventId;
    if (!target || undoing) return;
    setUndoing(true);
    try {
      const result = await undoCheckInCorrection(target);
      if (result.status === "UNDONE") acknowledge("MEDIUM");
      setFixUndo({ message: result.status === "UNDONE" ? "Fix undone." : "That fix was already changed." });
      await refresh();
    } catch (error) {
      setFixUndo({ message: describeError(error, "Undo didn't save. Try again.") });
    } finally {
      setUndoing(false);
    }
  }

  useEffect(() => {
    if (!active) return;
    mounted.current = true;
    void refresh();
    return () => { mounted.current = false; readRevision.current += 1; };
  }, [active, requestKey]);

  useEffect(() => {
    if (!active || loading || readError || !focusDayId || !expanded[focusDayId]) return;
    const key = `${requestKey}:${focusDayId}:${focusEventId ?? ""}`;
    if (positioned.current === key) return;
    const target = document.getElementById(focusEventId ? `history-event-${focusEventId}` : `history-day-${focusDayId}`);
    if (!target) return;
    positioned.current = key;
    target.scrollIntoView({ block: "center" });
    // GRAYSON-FLAKES-004: opening History switches tabs, and the tab switch focuses the page heading on the next frame.
    // When the read lands before that frame the heading took focus back from the record he asked for, so the record is
    // focused two frames later, after the tab switch has had its turn.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (target.isConnected && positioned.current === key) target.focus({ preventScroll: true });
    }));
  }, [active, requestKey, loading, readError, focusDayId, focusEventId, expanded]);

  // UX-COHESION-001: fourteen days at a time; a day opened from search is always included.
  const [limit, setLimit] = useState(14);
  const focusIndex = focusDayId ? days.findIndex(({ day }) => day.id === focusDayId) : -1;
  const shown = days.slice(0, Math.max(limit, focusIndex + 1));

  async function refresh() {
    const revision = ++readRevision.current;
    positioned.current = null;
    setLoading(true);
    setReadError(null);
    try {
      const [nextDays, names] = await Promise.all([getHistoryDays(), getExerciseNames()]);
      if (!mounted.current || revision !== readRevision.current) return;
      setDays(nextDays);
      setExerciseNames(names);
    } catch (error) {
      if (mounted.current && revision === readRevision.current) setReadError(describeError(error, "Could not read history."));
    } finally {
      if (mounted.current && revision === readRevision.current) setLoading(false);
    }
  }

  return (
    <div className="screen">
      {/* FIELD ALPHA Phase 4: identity zone quieted, same principle as
          TODAY/TRAIN/BODY/MORE — HISTORY is evidence, not a destination
          that needs its own big display title. */}
      <h1 className="eyebrow">YOU // RECORD HISTORY</h1>
      <p className="card-body" style={{ marginBottom: 16 }}>
        Every day and every event, exactly as it happened. A check-in can be fixed and a removed entry put back; the original stays here.
      </p>
      <CheckInFixSheet checkInId={fixCheckInId} onClose={() => setFixCheckInId(null)} onChanged={handleFixed} />
      {fixUndo && <FixUndoBanner message={fixUndo.message} busy={undoing} onUndo={fixUndo.correctionEventId ? () => void handleUndo() : undefined} />}

      {loading && <p className="empty-state" role="status">Loading…</p>}
      {readError && <div><p role="alert">{readError} History is unavailable, not empty.</p><button type="button" className="btn-secondary" onClick={() => void refresh()}>RETRY HISTORY</button></div>}
      {!loading && !readError && days.length === 0 && (
        <p className="empty-state">
          No days yet. Your first check-in, log, or workout will start today's entry here.
        </p>
      )}

      {shown.map(({ day, events }) => {
        const isOpen = expanded[day.id] ?? false;
        const editedCheckIns = new Set(checkInChains(events).filter((c) => c.fixes.length > 0).map((c) => c.originalCheckInId));
        // GRAYSON-EDITED-MARK-001: a logged value he fixed says "edited", with what it was a tap away.
        const edited = editedValues(events);
        return (
          <div className="card" key={day.id} id={`history-day-${day.id}`} tabIndex={-1}>
            <div
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }}
              onClick={() => setExpanded((prev) => ({ ...prev, [day.id]: !isOpen }))}
            >
              <div>
                <p className="card-title" style={{ marginBottom: 2 }}>
                  {new Date(day.startedAt).toLocaleDateString(undefined, {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </p>
                <p className="meta">
                  {describeHistoryDayMeta(day.status, day.workContext, events.length)}
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary"
                style={{ width: "auto", padding: "8px 14px" }}
                onClick={(e) => {
                  e.stopPropagation();
                  setExpanded((prev) => ({ ...prev, [day.id]: !isOpen }));
                }}
              >
                {isOpen ? "HIDE" : "SHOW"}
              </button>
            </div>

            {isOpen && (() => { const standing = new Set(activeVoids(events).filter((e) => e.source === "USER" && voidedRootId(e)).map((e) => e.id));
              const removedRoots = new Set(activeVoids(events).map((e) => voidedRootId(e))); return (
              <div style={{ marginTop: 12, borderTop: "1px solid var(--border-subtle)", paddingTop: 12 }}>
                {events.length === 0 && <p className="meta">No events recorded.</p>}
                {events.map((event) => (
                  <div key={event.id}>
                  <div
                    id={`history-event-${event.id}`} tabIndex={-1} className={focusEventId === event.id ? "health-history-focus" : undefined}
                    style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "4px 0" }}
                  >
                    <span className="card-body" style={{ margin: 0, minWidth: 0, overflowWrap: "anywhere" }}>
                      {event.type === "CHECK_IN_CORRECTED" ? describeCheckInFix(event, events) : describeEvent(event, exerciseNames)}
                      {event.type === "STATE_CHECKED_IN" && editedCheckIns.has((event.payload as StateCheckIn).id) ? " · edited" : ""}
                      {edited.has(event.id) && <EditedMark edited={edited.get(event.id)!} describe={(e) => describeEvent(e, exerciseNames)} />}
                    </span>
                    <span className="history-event-end">
                      <span className="meta" style={{ whiteSpace: "nowrap" }}>
                        {new Date(event.occurredAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}
                      </span>
                      {checkInRowId(event) && <button type="button" className="btn-secondary history-fix" aria-label={fixLabel(event)}
                        onClick={() => setFixCheckInId(checkInRowId(event) ?? null)}>FIX</button>}
                      {standing.has(event.id) && <button type="button" className="btn-secondary history-fix history-put-back" disabled={putBackBusy !== null}
                        aria-label={`Put back the entry removed at ${new Date(event.occurredAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}`}
                        onClick={() => void putBack(day.id, event.id)}>PUT IT BACK</button>}
                      {event.type === "URGE_BREATHING_DONE" && !removedRoots.has(event.id) && <button type="button" className="btn-secondary history-fix" disabled={putBackBusy !== null}
                        aria-label={`Remove the breathing note at ${new Date(event.occurredAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}`}
                        onClick={() => void removeBreath(event.id)}>REMOVE</button>}
                    </span>
                  </div>
                  {putBackNote?.id === event.id && <p role={putBackNote.error ? "alert" : "status"} className="meta">{putBackNote.text}</p>}
                  {breathRemoved?.id === event.id && <p role="status" className="meta">Breathing note removed.{" "}
                    <button type="button" className="btn-secondary history-fix" disabled={putBackBusy !== null}
                      onClick={() => { const r = breathRemoved; setBreathRemoved(null); void putBack(day.id, r.voidId); }}>UNDO</button></p>}
                  </div>
                ))}
              </div>
            ); })()}
          </div>
        );
      })}
      {!loading && !readError && days.length > shown.length && <button type="button" className="btn-secondary" onClick={() => setLimit(shown.length + 14)}>SHOW MORE DAYS</button>}
    </div>
  );
}
