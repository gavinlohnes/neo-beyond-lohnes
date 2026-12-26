import { captureCommitFeedback } from "../../feel/feedback";
import { useEffect, useRef, useState } from "react";
import { useDayRolloverRefresh } from "../../hooks/useDayRolloverRefresh";
import { Ban } from "lucide-react";
import { CollapsibleRow } from "../../components/CollapsibleRow";
import { HoldButton } from "../../components/HoldButton";
import { LineIcon } from "../../icons/LineIcon";
import { URGE_TRIGGERS, type UrgeTrigger } from "../../../domain/common/types";
import { getActiveDay } from "../../../application/queries";
import { ensureActiveDay } from "../../../application/commands";
import { getQuitSummary, type QuitSummary } from "../../../application/quitQueries";
import { logCleanDay, logUrge, removeCleanDay, respondToUrgePlan, undoCleanDayRemove, undoUrge } from "../../../application/quitCommands";
import { describeCleanDays, describePlanResponse, describeYourPlan, formatUsd, URGE_TRIGGER_LABELS } from "./quitCopy";
import { SHORTCUT_ANCHOR_IDS } from "../../shortcuts";
import { describeError } from "../../errorMessage";
import { BreathingGuide } from "./BreathingGuide";
import { readBreathingSettings } from "./breathingPace";
import "./breathingGuide.css";

/**
 * Drop 6 (quit tracker, owner approval 2026-09-30), on BODY per the owner's
 * ruling. Clean days this month (never a resetting streak — an unmarked day
 * simply isn't counted, and nothing here names a slip), a hold-to-confirm
 * clean-day log, one-tap urge logging by trigger with undo, and money saved.
 * Neutral ink only; red never decorates.
 */
export function QuitTracker({ initiallyOpen = false, openRequest = 0, onBusyChange }: { initiallyOpen?: boolean; openRequest?: number; onBusyChange?: ((busy: boolean) => void) | undefined } = {}) {
  const [summary, setSummary] = useState<QuitSummary | undefined>(undefined);
  const [loaded, setLoaded] = useState(false);
  // Drop 7: the "Urge" home-screen shortcut opens the tracker straight to its urge buttons.
  const [open, setOpen] = useState(initiallyOpen);
  // COMMAND-CENTER-001: a later urge request (TODAY's + LOG → Urge) opens it again once BODY is mounted.
  useEffect(() => { if (openRequest) setOpen(true); }, [openRequest]);
  const [busy, setBusyState] = useState(false);
  const busyRef = useRef(false);
  function setBusy(next: boolean) { busyRef.current = next; onBusyChange?.(next); setBusyState(next); }
  const [lastUrge, setLastUrge] = useState<{ eventId: string; trigger: UrgeTrigger } | null>(null);
  // Drop 4: the operator's answer to their own plan for lastUrge, once given.
  const [planAnswer, setPlanAnswer] = useState<boolean | null>(null);
  const [holdHint, setHoldHint] = useState(false);
  // GRAYSON-HABIT-EDIT-001 (L16a): a clean day removed, with UNDO; and the last 28 days' clean days, each removable.
  const [removed, setRemoved] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // GRAYSON-QUIT-BREATHE-001: BREATHE, opened from the urge just logged (its id rides along) or on its own.
  const [breathing, setBreathing] = useState<{ urgeEventId?: string } | null>(null);
  const [breathingNote, setBreathingNote] = useState<string | null>(null);
  const disposedRef = useRef(false);

  async function refresh() {
    const day = await getActiveDay();
    const next = await getQuitSummary(day?.id);
    if (disposedRef.current) return;
    setSummary(next);
    setLoaded(true);
  }

  // DROP 0: today's clean-day and urge state belongs to the new day after a 16:30 rollover.
  useDayRolloverRefresh(refresh);

  useEffect(() => {
    disposedRef.current = false;
    void refresh().catch(() => {});
    return () => {
      disposedRef.current = true;
    };
  }, []);

  async function run(action: () => Promise<void>) {
    if (busy || busyRef.current) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      await refresh();
    } catch (e) {
      if (!disposedRef.current) setError(describeError(e, "Could not save that."));
    } finally {
      if (!disposedRef.current) setBusy(false);
    }
  }

  const handleCleanDay = () =>
    run(async () => {
    const acknowledge = captureCommitFeedback();
      const day = await ensureActiveDay();
      const receipt = { changed: false };
      await logCleanDay(day.id, receipt);
      // A logged day replaces the removal's UNDO (L16a): putting the old one back would add nothing.
      setRemoved(null);
      if (receipt.changed) acknowledge("HEAVY");
      setHoldHint(false);
    });

  const handleRemoveClean = (eventId: string) =>
    run(async () => {
      const acknowledge = captureCommitFeedback();
      const voidId = await removeCleanDay(eventId);
      acknowledge("MEDIUM");
      setRemoved(voidId);
    });

  const handleUndoRemove = () =>
    run(async () => {
      const acknowledge = captureCommitFeedback();
      if (!removed) return;
      await undoCleanDayRemove(removed);
      acknowledge("MEDIUM");
      setRemoved(null);
    });

  const handleUrge = (trigger: UrgeTrigger) =>
    run(async () => {
    const acknowledge = captureCommitFeedback();
      const day = await ensureActiveDay();
      const eventId = await logUrge(day.id, trigger);
      acknowledge("LIGHT");
      setLastUrge({ eventId, trigger });
      setPlanAnswer(null);
    });

  const handleUndoUrge = () =>
    run(async () => {
    const acknowledge = captureCommitFeedback();
      if (!lastUrge) return;
      const day = await ensureActiveDay();
      await undoUrge(day.id, lastUrge.eventId);
      acknowledge("HEAVY");
      setLastUrge(null);
      setPlanAnswer(null);
    });

  const handlePlanAnswer = (used: boolean) =>
    run(async () => {
    const acknowledge = captureCommitFeedback();
      if (!lastUrge) return;
      const day = await ensureActiveDay();
      await respondToUrgePlan(day.id, lastUrge.eventId, used);
      acknowledge("LIGHT");
      setPlanAnswer(used);
    });

  const lastUrgePlan = lastUrge ? summary?.habit.ifThenPlans?.[lastUrge.trigger] : undefined;
  const openBreathing = (urgeEventId?: string) => { setBreathingNote(null); setBreathing(urgeEventId ? { urgeEventId } : {}); };
  const closeBreathing = (saved: boolean) => {
    setBreathing(null);
    setBreathingNote(saved ? "Breathing noted." : null);
    void refresh().catch(() => {});
  };
  // BREATHE sits first, above his plan, right after an urge (one switch under ADJUST turns that off).
  const breatheFirst = lastUrge !== null && readBreathingSettings().showFirst;

  if (!loaded) return null;

  if (!open) {
    const rowSummary = summary
      ? `${describeCleanDays(summary.cleanThisMonth)}${
          summary.savedThisMonthUsd !== undefined ? ` · ${formatUsd(summary.savedThisMonthUsd)} saved` : ""
        }`
      : "Set it up in YOU → Settings → Quit tracker";
    return (
      <CollapsibleRow
        name={summary ? `QUIT: ${summary.habit.name.toUpperCase()}` : "QUIT TRACKER"}
        icon={<LineIcon icon={Ban} />}
        summary={rowSummary}
        onOpen={() => setOpen(true)}
      />
    );
  }

  return (
    <div className="equipment-row" id={SHORTCUT_ANCHOR_IDS.urge}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 12 }}>
        <p className="tool-label" style={{ margin: 0 }}>
          {summary ? `QUIT: ${summary.habit.name.toUpperCase()}` : "QUIT TRACKER"}
        </p>
        <button type="button" className="chip" style={{ flex: "none", padding: "8px 14px" }} onClick={() => setOpen(false)}>
          DONE
        </button>
      </div>

      {!summary ? (
        <p className="card-body">Name the habit you're avoiding in YOU → Settings → Quit tracker, and it will show up here.</p>
      ) : (
        <>
          <p className="recommendation-title" style={{ marginBottom: 2 }}>{describeCleanDays(summary.cleanThisMonth)}</p>
          <p className="meta" style={{ marginBottom: 4 }}>{summary.cleanTotal} in total</p>
          {summary.savedThisMonthUsd !== undefined && summary.savedTotalUsd !== undefined && (
            <p className="meta" style={{ marginBottom: 12 }}>
              {formatUsd(summary.savedThisMonthUsd)} saved this month · {formatUsd(summary.savedTotalUsd)} total
            </p>
          )}

          {removed && (
            <div className="fade-in" style={{ display: "flex", alignItems: "center", gap: 8, margin: "8px 0" }}>
              <p className="meta-strong" role="status" style={{ margin: 0 }}>Clean day removed.</p>
              <button type="button" className="btn-secondary" style={{ width: "auto", padding: "2px 10px", fontSize: 14 }} disabled={busy} onClick={() => void handleUndoRemove()}>
                UNDO
              </button>
            </div>
          )}
          {summary.cleanToday ? (
            <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "12px 0" }}>
              <p className="meta-strong" style={{ margin: 0 }}>Today is logged as clean.</p>
              {summary.cleanTodayEventId && (
                <button type="button" className="btn-secondary" style={{ width: "auto", padding: "2px 10px", fontSize: 14 }} disabled={busy}
                  aria-label="Remove today's clean day" onClick={() => void handleRemoveClean(summary.cleanTodayEventId!)}>
                  REMOVE
                </button>
              )}
            </div>
          ) : (
            <div style={{ margin: "12px 0" }}>
              <HoldButton className="btn-secondary" disabled={busy} onEarlyRelease={() => setHoldHint(true)} onConfirm={() => void handleCleanDay()}>
                LOG A CLEAN DAY
              </HoldButton>
              <p className="meta" role="status" style={{ margin: holdHint ? "6px 0 0" : 0 }}>
                {holdHint ? "Hold to log." : ""}
              </p>
            </div>
          )}

          {summary.recentCleanDays.length > 0 && (
            <div style={{ margin: "0 0 12px" }}>
              <button type="button" className="btn-secondary" style={{ width: "auto", padding: "2px 10px", fontSize: 14 }} aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)}>
                CLEAN DAYS, LAST 28 DAYS ({summary.recentCleanDays.length})
              </button>
              {listOpen && (
                <ul aria-label="Clean days, last 28 days" style={{ listStyle: "none", padding: 0, margin: "8px 0 0" }}>
                  {summary.recentCleanDays.map((d) => {
                    const label = new Date(d.startedAt).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
                    return (
                      <li key={d.eventId} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "4px 0" }}>
                        <span className="meta" style={{ margin: 0 }}>{label}</span>
                        <button type="button" className="btn-secondary" style={{ width: "auto", padding: "2px 10px", fontSize: 14 }} disabled={busy}
                          aria-label={`Remove the clean day on ${label}`} onClick={() => void handleRemoveClean(d.eventId)}>
                          REMOVE
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          <p className="meta" style={{ marginBottom: 6 }}>Urge? Tap what set it off:</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
            {URGE_TRIGGERS.map((trigger) => (
              <button
                key={trigger}
                type="button"
                className="chip"
                disabled={busy}
                aria-label={`Log urge: ${URGE_TRIGGER_LABELS[trigger]}`}
                onClick={() => void handleUrge(trigger)}
              >
                {URGE_TRIGGER_LABELS[trigger]}
              </button>
            ))}
          </div>
          {lastUrge && (
            <div className="fade-in" style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <p className="meta-strong" role="status" style={{ margin: 0 }}>
                Urge logged — {URGE_TRIGGER_LABELS[lastUrge.trigger]}.
              </p>
              <button type="button" className="btn-secondary" style={{ width: "auto", padding: "2px 10px", fontSize: 14 }} disabled={busy} onClick={() => void handleUndoUrge()}>
                UNDO
              </button>
            </div>
          )}
          {lastUrge && breatheFirst && (
            <div className="quit-breathe fade-in">
              <button type="button" className="btn-secondary" disabled={busy} aria-label="BREATHE, a paced breathing guide" onClick={() => openBreathing(lastUrge.eventId)}>BREATHE</button>
            </div>
          )}
          {/* Drop 4: the owner's own if-then plan for this trigger, in their words. One optional tap, never asked twice. */}
          {lastUrge && lastUrgePlan && (
            <div className="fade-in" role="group" aria-label="Your plan" style={{ margin: "4px 0 10px" }}>
              <p className="card-body" style={{ marginBottom: 6 }}>{describeYourPlan(lastUrge.trigger, lastUrgePlan)}</p>
              {planAnswer === null ? (
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="btn-secondary" style={{ flex: 1 }} disabled={busy} onClick={() => void handlePlanAnswer(true)}>
                    PLAN USED
                  </button>
                  <button type="button" className="btn-secondary" style={{ flex: 1 }} disabled={busy} onClick={() => void handlePlanAnswer(false)}>
                    NOT THIS TIME
                  </button>
                </div>
              ) : (
                <p className="meta" role="status" style={{ margin: 0 }}>{describePlanResponse(planAnswer)}</p>
              )}
            </div>
          )}
          {!breatheFirst && (
            <div className="quit-breathe">
              <button type="button" className="btn-secondary" disabled={busy} aria-label="BREATHE, a paced breathing guide" onClick={() => openBreathing(lastUrge?.eventId)}>BREATHE</button>
            </div>
          )}
          {breathingNote && <p className="meta-strong" role="status" style={{ margin: "0 0 6px" }}>{breathingNote}</p>}
          {error && <p className="meta" role="alert">{error}</p>}
          {summary.urgesToday.length > 0 && (
            <p className="meta" style={{ margin: 0 }}>
              {summary.urgesToday.length} {summary.urgesToday.length === 1 ? "urge" : "urges"} logged today
            </p>
          )}
          {summary.breathingThisWeek > 0 && (
            <p className="meta" style={{ margin: 0 }}>
              Breathing used {summary.breathingThisWeek} {summary.breathingThisWeek === 1 ? "time" : "times"} this week.
            </p>
          )}
          <BreathingGuide open={breathing !== null} urgeEventId={breathing?.urgeEventId} onClose={closeBreathing} />
        </>
      )}
    </div>
  );
}
