import { getGarminTraining } from "../../../application/garminTrainingQueries";
import { GarminWorkoutCard, garminKind, useGarminTraining } from "./GarminWorkouts";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  advanceRunningPlan,
  correctRunningSession,
  endRunningSession,
  pauseRunningSession,
  resumeRunningSession,
  startCardioSession,
  startRunningPhaseTwo,
  startRunningSession,
  stepBackRunningWeek,
  undoRunningAdvance,
  undoRunningJump,
  undoRunningPlanEdit,
  voidRunningSession,
  type RunningAdvanceResult,
  type RunningJumpResult,
} from "../../../application/runningCommands";
import {
  getRunningHome,
  readRunningCuePreferences,
  runningElapsedSeconds,
  runningGarminHint,
  type RunningGarminHint,
  type CardioHistoryEntry,
  type RunningHistoryEntry,
  type RunningHome,
} from "../../../application/runningQueries";
import { ensureActiveDay } from "../../../application/commands";
import type { RunningEndReason, RunningSession } from "../../../domain/common/types";
import { isCardioSession, type CardioId, type TimedSession } from "../../../domain/workout/cardioSessions";
import { currentSegment, describeRunningSegment, runningCueTimeline } from "../../../domain/workout/runningCues";
import { describeRunningRunType, nextRunningPosition, runningTotalSeconds, timedPartStart } from "../../../domain/workout/runningPlan";
import { describeFastPace, formatPace, runningFastPace, type RunningPace } from "../../../domain/workout/runningPace";
import { formatRunTime, STANDARD_LIMITS } from "../../../domain/workout/standardTests";
import { recordStandardTest, removeStandardTest } from "../../../application/standardTestCommands";
import { readStandardTargets } from "../../../application/standardTestQueries";
import { feedback } from "../../feel/feedback";
import { describeError } from "../../errorMessage";
import { formatDate } from "../../formatDate";
import { RunningPlanEditor } from "./RunningPlanEditor";
import { RunCueControls, useRunCues, type RunCues } from "./RunCueControls";
import {
  CARDIO_PAIN_LINE,
  describeCardioWeek,
  describeRunningLength,
  describeRunningPosition,
  describeRunningWeek,
  formatRunningClock,
  RUNNING_FIRST_TIME,
  RUNNING_EFFORT_LABEL,
  RUNNING_PHASE_TWO_OFFER,
  RUNNING_TIMED_COOL,
  RUNNING_TIMED_HOW,
  RUNNING_TIMED_WAIT,
  runningDoneLine,
  RUNNING_HISTORY_EMPTY,
  RUNNING_KIND_NAME,
  RUNNING_PAIN_LINE,
  RUNNING_SCREEN_ON,
  RUNNING_SEGMENT_LABEL,
  RUNNING_STATUS_LABEL,
  RUN_CUE_LOCKED,
} from "./trainCopy";
import "./running.css";

/**
 * GRAYSON-TRAIN-RUN-001 (Gavin, 2026-11-24): TRAIN's running card, the live run and the finish sheet.
 *
 * Timing lives in the domain: this screen only asks runningElapsedSeconds() (absolute timestamps) and
 * currentSegment()/runningCueTimeline() what to show, so a reload or a backgrounded tab always lands on the right
 * interval. The 250 ms tick only repaints. Nothing here advances the plan without his tap.
 */

type WakeLockSentinelLike = { release: () => Promise<void> };
type WakeLockNavigator = Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> } };

/** Keeps the screen awake while `on`, re-acquiring after the tab comes back (Gym mode's pattern). */
function useScreenAwake(on: boolean) {
  useEffect(() => {
    const nav = navigator as WakeLockNavigator;
    if (!on || !nav.wakeLock) return;
    let sentinel: WakeLockSentinelLike | null = null;
    let live = true;
    const acquire = () => {
      if (document.visibilityState !== "visible") return;
      void nav.wakeLock!.request("screen").then((s) => {
        if (!live) { void s.release(); return; }
        void sentinel?.release().catch(() => {});
        sentinel = s;
      }).catch(() => {});
    };
    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => { live = false; document.removeEventListener("visibilitychange", acquire); void sentinel?.release().catch(() => {}); };
  }, [on]);
}

interface FinishState<S extends TimedSession = TimedSession> {
  session: S;
  advanced: RunningAdvanceResult | null;
  /** GRAYSON-RUN-LEVEL-001: he took the step-back offer (UNDO takes it back). */
  stepped?: RunningJumpResult | null;
  /** TDP-1: phase two started from here; the plan edit UNDO takes back. */
  phaseTwoEventId?: string | null;
}

/** GRAYSON-TRAIN-LAYOUT-001: what TRAIN's start row and list show for running, and how they start it. */
export interface RunningControl {
  /** RUN in TRAIN's "Or start" row: the next planned run, one tap (the same start as START RUN). */
  start: () => void;
  /** TDP-3: one of his cardio sessions, from Workouts or his week. */
  startCardio: (id: CardioId) => void;
  /** The Running plan row in TRAIN's list. */
  openPlan: () => void;
}
export interface RunningIdleInfo {
  /** A next run exists and nothing blocks it. */
  canStart: boolean;
  /** "Next run · W1 · D2 · 25 min", or the foundation-done line. */
  detail: string;
}

export function RunningPanel({ active, liftActive, onRunningChange, control, onIdleInfo, idleCard = true, onPlanChange }: {
  active: boolean;
  /** A lift workout is ACTIVE: no run can start (the command refuses too). */
  liftActive: boolean;
  /** True while a run is live or its finish sheet is open, so TRAIN can step its lift content aside. */
  onRunningChange: (running: boolean) => void;
  /** GRAYSON-TRAIN-LAYOUT-001: TRAIN starts a run and opens the plan from its own row and list. */
  control?: React.MutableRefObject<RunningControl | null>;
  onIdleInfo?: (info: RunningIdleInfo | null) => void;
  /** False: the idle RUNNING card steps aside (TRAIN shows RUN and the plan row); live, finish and plan views stay. */
  idleCard?: boolean;
  /** The plan editor opened or closed, so TRAIN can step its own content aside while it is open. */
  onPlanChange?: (open: boolean) => void;
}) {
  const [home, setHome] = useState<RunningHome | null>(null);
  const [garminHint, setGarminHint] = useState<RunningGarminHint | null>(null);
  const [pace, setPace] = useState<RunningPace | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [finish, setFinish] = useState<FinishState | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const planButtonRef = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  // GRAYSON-TRAIN-RUN-CUES-001: each tap below also tells Health Bridge, when VOICE CUES is on.
  const cues = useRunCues();

  const refresh = useCallback(async () => {
    try {
      const garmin = await getGarminTraining();
      setHome(garmin.running); setGarminHint(runningGarminHint(garmin.workouts));
      setPace(runningFastPace(readStandardTargets().RUN_1_5_MILE, garmin.workouts, new Date())); setReadError(null);
    }
    catch (e) { setReadError(describeError(e, "Running couldn't be read. Nothing changed.")); }
  }, []);
  useEffect(() => { if (active) void refresh(); }, [active, refresh]);
  const running = Boolean(home?.active) || finish !== null;
  useEffect(() => { onRunningChange(running); }, [running, onRunningChange]);
  const canStart = Boolean(home?.next && !home.done) && !liftActive;
  const idleDetail = !home ? null : home.done || !home.next ? runningDoneLine(home.plan.plan.phase)
    : `Next run · ${describeRunningPosition(home.next.position)} · ${describeRunningLength(home.next.totalSeconds)}`;
  useEffect(() => { onIdleInfo?.(idleDetail === null ? null : { canStart, detail: idleDetail }); }, [canStart, idleDetail, onIdleInfo]);
  const planChange = useRef(onPlanChange);
  planChange.current = onPlanChange;
  // Only a real open or close is reported; mounting with the plan closed isn't one.
  const planReported = useRef(false);
  useEffect(() => {
    if (!planReported.current && !planOpen) return;
    planReported.current = true;
    planChange.current?.(planOpen);
  }, [planOpen]);

  const act = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    if (busy) return undefined;
    setBusy(true); setError(null);
    try { return await fn(); }
    catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); return undefined; }
    finally { setBusy(false); }
  };

  const end = async (reason: RunningEndReason, tapped = reason !== "FINISHED") => {
    const session = home?.active;
    if (!session) return;
    const ended = await act(() => endRunningSession(session.id, reason));
    if (ended) {
      // END and the pain control are taps; reaching the finish isn't, and the Bridge stops itself 10 s after it.
      if (tapped) cues.send("end", ended);
      setFinish({ session: ended, advanced: null });
      await refresh();
    }
  };

  async function startNext() {
    const started = await act(async () => startRunningSession((await ensureActiveDay()).id));
    if (started) { cues.send("start", started); feedback("MEDIUM"); await refresh(); }
  }
  async function startCardio(cardioId: CardioId) {
    if (liftActive || running) return;
    const started = await act(async () => startCardioSession((await ensureActiveDay()).id, cardioId));
    if (started) { cues.send("start", started); feedback("MEDIUM"); await refresh(); }
  }
  // GRAYSON-RUN-LEVEL-001: before his first run, RUN opens the plan with the one level question first.
  if (control) control.current = { start: () => { if (!canStart) return; if (home?.askLevel) setPlanOpen(true); else void startNext(); }, startCardio: (id) => void startCardio(id), openPlan: () => setPlanOpen(true) };

  if (!active && !home) return null;
  if (readError) return <section className="card running-card" aria-label="Running"><p className="meta" role="alert">{readError}</p>
    <button type="button" className="btn-secondary" onClick={() => void refresh()}>RETRY</button></section>;
  if (!home) return <p className="meta" role="status">Reading your runs…</p>;

  if (finish && isCardioSession(finish.session)) return <CardioFinishSheet session={finish.session} week={home.cardio.week} onClose={() => { setFinish(null); setError(null); }} />;
  if (finish) {
    return <RunningFinishSheet finish={finish as FinishState<RunningSession>} home={home} busy={busy} error={error}
      onMoveOn={async () => {
        const advanced = await act(() => advanceRunningPlan(finish.session.id));
        if (advanced) { feedback("MEDIUM"); setFinish({ ...finish, advanced }); await refresh(); }
      }}
      onUndo={async () => {
        if (!finish.advanced) return;
        const back = await act(() => undoRunningAdvance(finish.advanced!.eventId));
        if (back) { setFinish({ ...finish, advanced: null }); await refresh(); }
      }}
      onPhaseTwo={async () => {
        const started = await act(() => startRunningPhaseTwo());
        if (started) { feedback("MEDIUM"); setFinish({ ...finish, phaseTwoEventId: started.eventId }); await refresh(); }
      }}
      onUndoPhaseTwo={async () => {
        if (!finish.phaseTwoEventId) return;
        const back = await act(() => undoRunningPlanEdit(finish.phaseTwoEventId!));
        if (back) { await refresh(); setFinish({ ...finish, phaseTwoEventId: null }); }
      }}
      onStepBack={async () => {
        const stepped = await act(() => stepBackRunningWeek(finish.session.id));
        if (stepped) { feedback("MEDIUM"); setFinish({ ...finish, stepped }); await refresh(); }
      }}
      onUndoStep={async () => {
        if (!finish.stepped) return;
        const back = await act(() => undoRunningJump(finish.stepped!.eventId));
        if (back) { setFinish({ ...finish, stepped: null }); await refresh(); }
      }}
      onClose={() => { setFinish(null); setError(null); }} />;
  }

  if (home.active) return <RunningLive session={home.active} busy={busy} error={error} cues={cues} pace={pace}
    onPause={async () => { const s = await act(() => pauseRunningSession(home.active!.id)); if (s) { cues.send("pause", s); await refresh(); } }}
    onResume={async () => { const s = await act(() => resumeRunningSession(home.active!.id)); if (s) { cues.send("resume", s); await refresh(); } }}
    onEnd={end} />;

  if (planOpen) return <RunningPlanEditor home={home} garminHint={garminHint} pace={pace} onChanged={refresh} startDisabled={liftActive}
    onStart={async (position) => {
      const started = await act(async () => startRunningSession((await ensureActiveDay()).id, position));
      if (started) { cues.send("start", started); feedback("MEDIUM"); setPlanOpen(false); await refresh(); }
      return Boolean(started);
    }}
    startError={error}
    onClose={() => { setPlanOpen(false); setError(null); requestAnimationFrame(() => planButtonRef.current?.focus()); }} />;

  const first = home.history.length === 0;
  if (!idleCard) return error ? <p className="meta" role="alert">{error}</p> : null;
  return <section className="card running-card" aria-labelledby={headingId} data-running-card>
    <h3 id={headingId} className="section-label">RUNNING</h3>
    {home.done || !home.next
      ? <p className="card-body">{runningDoneLine(home.plan.plan.phase)}</p>
      : <p className="card-title running-card__next">Next run · {describeRunningPosition(home.next.position)} · {describeRunningLength(home.next.totalSeconds)}</p>}
    <p className="meta">{describeRunningWeek(home.week)}</p>
    {first && <p className="meta">{RUNNING_FIRST_TIME}</p>}
    {liftActive && <p className="meta">Finish or stop your workout to start a run.</p>}
    {error && <p className="meta" role="alert">{error}</p>}
    <div className="running-card__acts">
      {home.next && !home.done && <button type="button" className="btn-primary train-launch" disabled={busy || liftActive}
        onClick={() => { if (home.askLevel) setPlanOpen(true); else void startNext(); }}>START RUN</button>}
      <button ref={planButtonRef} type="button" className="btn-secondary" onClick={() => setPlanOpen(true)}>PLAN</button>
    </div>
  </section>;
}

function RunningLive({ session, busy, error, cues: runCues, pace, onPause, onResume, onEnd }: {
  session: TimedSession; busy: boolean; error: string | null; cues: RunCues; pace: RunningPace | null;
  onPause: () => void; onResume: () => void; onEnd: (reason: RunningEndReason, tapped?: boolean) => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [prefs] = useState(readRunningCuePreferences);
  const [confirmEnd, setConfirmEnd] = useState(false);
  useScreenAwake(prefs.keepAwake);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  const total = runningTotalSeconds(session.segments);
  const elapsed = runningElapsedSeconds(session, now);
  const position = currentSegment(session.segments, elapsed);
  const cues = runningCueTimeline(session.segments).filter((c) => prefs.halfway || c.cue !== "HALFWAY");
  const cueIndex = cues.reduce((found, c, i) => (c.atSecond <= elapsed ? i : found), -1);
  // The cue already passed when this screen opened (a reload mid-run) never buzzes again.
  const seenCue = useRef(cueIndex);
  const [announce, setAnnounce] = useState("");
  useEffect(() => {
    if (cueIndex <= seenCue.current) return;
    seenCue.current = cueIndex;
    const cue = cues[cueIndex];
    if (!cue) return;
    setAnnounce(cue.text);
    if (prefs.buzz && cue.cue !== "FINISH") feedback("HEAVY");
  }, [cueIndex, cues, prefs.buzz]);

  // Reaching the end finishes the run (once).
  const endedRef = useRef(false);
  useEffect(() => {
    if (position === null && !endedRef.current) { endedRef.current = true; onEnd("FINISHED"); }
  }, [position, onEnd]);

  const next = position ? session.segments[position.index + 1] : undefined;
  const halfwayAt = runningCueTimeline(session.segments).find((c) => c.cue === "HALFWAY")?.atSecond;
  const paused = Boolean(session.pausedAt);
  // TDP-1: the 1.5-mile check counts up and ends on his tap, so its planned length isn't shown as time left.
  const effort = position?.segment.effort;
  const timedRun = timedPartStart(session.segments) !== null;
  const timedFor = effort === "TIMED" && position ? elapsed - position.startsAt : null;
  const cardio = isCardioSession(session);
  const partName = position ? position.segment.words ?? RUNNING_KIND_NAME[position.segment.kind].toLowerCase() : "";
  const label = position ? position.segment.words?.toUpperCase() ?? (effort ? RUNNING_EFFORT_LABEL[effort] : RUNNING_SEGMENT_LABEL[position.segment.kind]) : "DONE";

  return <section className="card running-live" aria-labelledby="running-live-title" data-running-live data-kind={position?.segment.kind ?? "DONE"}>
    <p className="meta running-live__where">{cardio ? session.name : describeRunningPosition(session)} · {timedRun ? describeRunningRunType(session.segments) : describeRunningLength(total)}</p>
    <h3 id="running-live-title" className="running-live__kind">{paused ? "PAUSED" : label}</h3>
    {timedFor !== null
      ? <p className="running-live__left" aria-label={`${formatRunningClock(timedFor)} so far`}>{formatRunningClock(timedFor)}</p>
      : position && <p className="running-live__left" aria-label={`${formatRunningClock(position.remaining)} left in this ${cardio ? "part" : partName}`}>{formatRunningClock(position.remaining)}</p>}
    {effort === "FAST" && pace && <p className="meta" data-fast-pace>{describeFastPace(pace)}</p>}
    {timedFor !== null && <p className="meta">{RUNNING_TIMED_HOW}{pace?.from === "TARGET" ? ` Your target is ${formatRunTime(pace.secondsPerMile * 1.5)}, about ${formatPace(pace.secondsPerMile)} a mile.` : ""}</p>}
    {!timedRun && <p className="running-live__total">{formatRunningClock(total - Math.min(total, elapsed))} left overall
      {prefs.halfway && halfwayAt !== undefined && elapsed >= halfwayAt && <span> · past halfway</span>}</p>}
    {next && <p className="meta">Next: {describeRunningSegment(next)}</p>}
    <ol className="running-strip" aria-label={cardio ? "Parts" : "Intervals"}>
      {session.segments.map((s, i) => <li key={i} className={`running-strip__seg running-strip__seg--${s.kind.toLowerCase()}`}
        style={{ flexGrow: s.seconds }} aria-current={position?.index === i ? "step" : undefined}
        data-done={position ? i < position.index : true}>
        <span className="visually-hidden">{describeRunningSegment(s)}</span>
      </li>)}
    </ol>
    <p className="visually-hidden" aria-live="polite" role="status">{announce}</p>
    <p className="meta">{runCues.active ? RUN_CUE_LOCKED : RUNNING_SCREEN_ON}</p>
    {error && <p className="meta" role="alert">{error}</p>}
    <div className="running-live__acts">
      {timedFor !== null && !paused && <>
        <button type="button" className="btn-primary" disabled={busy || timedFor < STANDARD_LIMITS.seconds.min} onClick={() => onEnd("FINISHED", true)}>1.5 MILES DONE</button>
        {timedFor < STANDARD_LIMITS.seconds.min && <p className="meta">{RUNNING_TIMED_WAIT}</p>}
      </>}
      {paused
        ? <button type="button" className="btn-primary" disabled={busy} onClick={onResume}>RESUME</button>
        : <button type="button" className={timedFor !== null ? "btn-secondary" : "btn-primary"} disabled={busy} onClick={onPause}>PAUSE</button>}
      {confirmEnd
        ? <div className="running-live__confirm" role="group" aria-label={cardio ? "End the session early" : "End the run early"}>
            <p className="meta">End now? It's saved as partial and you can repeat it.</p>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => onEnd("STOPPED")}>{cardio ? "END SESSION" : "END RUN"}</button>
            <button type="button" className="btn-secondary" onClick={() => setConfirmEnd(false)}>KEEP GOING</button>
          </div>
        : <button type="button" className="btn-secondary" disabled={busy} onClick={() => setConfirmEnd(true)}>END</button>}
      <button type="button" className="train-delta__pain running-live__pain" disabled={busy} onClick={() => onEnd("PAIN")}>PAIN OR SOMETHING WRONG</button>
    </div>
    <RunCueControls cues={runCues} session={session} />
  </section>;
}

/** TDP-3: cardio has no plan to move on: what he did, this week's count, DONE. */
function CardioFinishSheet({ session, week, onClose }: { session: Extract<TimedSession, { kind: "CARDIO" }>; week: RunningHome["cardio"]["week"]; onClose: () => void }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { headingRef.current?.focus(); }, []);
  return <section className="card running-finish" aria-labelledby="cardio-finish-title" data-running-finish>
    <h3 id="cardio-finish-title" ref={headingRef} tabIndex={-1} className="card-title">
      {session.status === "COMPLETED" ? `${session.name} done.` : `${session.name} stopped at ${describeRunningLength(session.completedSeconds)} of ${describeRunningLength(runningTotalSeconds(session.segments))}.`}
    </h3>
    {session.endReason === "PAIN" && <p className="train-delta__line">{CARDIO_PAIN_LINE}</p>}
    {week.sessions > 0 && <p className="meta">This week. {describeCardioWeek(week)}.</p>}
    <div className="running-finish__acts"><button type="button" className="btn-primary" onClick={onClose}>DONE</button></div>
  </section>;
}

function RunningFinishSheet({ finish, home, busy, error, onMoveOn, onUndo, onPhaseTwo, onUndoPhaseTwo, onStepBack, onUndoStep, onClose }: {
  finish: FinishState<RunningSession>; home: RunningHome; busy: boolean; error: string | null;
  onMoveOn: () => void; onUndo: () => void; onPhaseTwo: () => void; onUndoPhaseTwo: () => void; onStepBack: () => void; onUndoStep: () => void; onClose: () => void;
}) {
  const { session, advanced } = finish;
  const stepped = finish.stepped ?? null;
  const phaseTwo = Boolean(finish.phaseTwoEventId);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { headingRef.current?.focus(); }, [advanced, stepped, phaseTwo]);
  const total = runningTotalSeconds(session.segments);
  const where = describeRunningPosition(session);
  const completed = session.status === "COMPLETED";
  // GRAYSON-RUN-LEVEL-001: after two stopped runs in the same week (never after pain), one tap back a week.
  const stepBack = !completed && !advanced && !stepped && session.endReason !== "PAIN" && home.stepBack?.runningSessionId === session.id ? home.stepBack : null;
  const nextInPlan = nextRunningPosition(home.plan.plan, session);
  const phase = home.plan.plan.phase;
  // TDP-1: the check's time, only when he tapped it (the window running out is no result).
  const timedAt = timedPartStart(session.segments, session.completedSeconds);
  const timedSeconds = completed && timedAt !== null && session.completedSeconds < total ? session.completedSeconds - timedAt : null;
  const offerPhaseTwo = Boolean(advanced?.done) && home.canStartPhaseTwo && !phaseTwo;

  return <section className="card running-finish" aria-labelledby="running-finish-title" data-running-finish>
    <h3 id="running-finish-title" ref={headingRef} tabIndex={-1} className="card-title">
      {stepped ? `Next: ${describeRunningPosition(stepped.to)}.`
        : phaseTwo ? "Next: Week 10, run 1." : advanced ? (advanced.done ? runningDoneLine(phase) : `Next: ${describeRunningPosition(advanced.to)}.`)
        : timedSeconds !== null ? `1.5 miles in ${formatRunTime(timedSeconds)}.` : completed ? `${where} done.` : `${where} stopped at ${describeRunningLength(session.completedSeconds)} of ${describeRunningLength(total)}.`}
    </h3>
    {session.endReason === "PAIN" && !advanced && <p className="train-delta__line">{RUNNING_PAIN_LINE}</p>}
    {completed && timedAt !== null && !advanced && <p className="meta">{RUNNING_TIMED_COOL}{session.pausedMs > 0 && timedSeconds !== null ? " Time paused isn't counted." : ""}</p>}
    {timedSeconds !== null && <SaveTimedRun seconds={timedSeconds} />}
    {offerPhaseTwo && <p className="meta">{RUNNING_PHASE_TWO_OFFER}</p>}
    {phaseTwo && <p className="meta">Want to start further on? START AT MY LEVEL is in the running plan.</p>}
    {!completed && !advanced && !stepped && <p className="meta">A partial run doesn't move the plan on. Repeat it when you're ready.</p>}
    {error && <p className="meta" role="alert">{error}</p>}
    <div className="running-finish__acts">
      {advanced || stepped
        ? <>
            {offerPhaseTwo && <button type="button" className="btn-primary train-launch" disabled={busy} onClick={onPhaseTwo}>START PHASE TWO</button>}
            <button type="button" className="btn-secondary" disabled={busy} onClick={phaseTwo ? onUndoPhaseTwo : advanced ? onUndo : onUndoStep}>UNDO</button>
            <button type="button" className={offerPhaseTwo ? "btn-secondary" : "btn-primary"} onClick={onClose}>{offerPhaseTwo ? "STAY ON THE FOUNDATION" : "DONE"}</button>
          </>
        : <>
            {completed && <button type="button" className="btn-primary" disabled={busy} onClick={onMoveOn}>
              {nextInPlan ? `MOVE ON TO ${describeRunningPosition(nextInPlan).toUpperCase()}` : phase === "SPECIFIC" ? "FINISH PHASE TWO" : "FINISH THE FOUNDATION"}</button>}
            <button type="button" className={completed ? "btn-secondary" : "btn-primary"} disabled={busy} onClick={onClose}>REPEAT THIS RUN</button>
            {stepBack && <button type="button" className="btn-secondary" disabled={busy} onClick={onStepBack}>STEP BACK TO WEEK {stepBack.to.week}</button>}
          </>}
    </div>
  </section>;
}

/** TDP-1: the check's time goes to his standards only on his tap, with UNDO. */
function SaveTimedRun({ seconds }: { seconds: number }) {
  const [savedId, setSavedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = async (fn: () => Promise<string | null>) => {
    setBusy(true); setError(null);
    try { setSavedId(await fn()); feedback("MEDIUM"); }
    catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); }
    finally { setBusy(false); }
  };
  return <div className="running-timed" data-timed-save>
    <p className="meta" role="status">{savedId ? `${formatRunTime(seconds)} is saved in your standards.` : "Save it as your 1.5-mile result? It isn't saved until you tap."}</p>
    {savedId
      ? <button type="button" className="btn-secondary" disabled={busy} onClick={() => void act(async () => { await removeStandardTest(savedId); return null; })}>UNDO SAVE</button>
      : <button type="button" className="btn-secondary" disabled={busy} onClick={() => void act(() => recordStandardTest({ test: "RUN_1_5_MILE", value: seconds }))}>SAVE TO STANDARDS</button>}
    {error && <p className="meta" role="alert">{error}</p>}
  </div>;
}

// ---- History ---------------------------------------------------------------------------------------------------

/** TRAIN history's running list: read-only rows, each with its own correct sheet. */
export function RunningHistory({ active, garmin }: {
  active: boolean;
  garmin: ReturnType<typeof useGarminTraining>;
}) {
  const rows = garmin.data?.workouts.filter((row) => ["RUN", "WALK"].includes(garminKind(row))) ?? [];
  const matches = garmin.data?.matches;
  const [entries, setEntries] = useState<RunningHistoryEntry[] | null>(null);
  const [cardio, setCardio] = useState<CardioHistoryEntry[]>([]);
  const [readError, setReadError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try { const home = await getRunningHome(); setEntries(home.history); setCardio(home.cardio.history); setReadError(null); }
    catch (e) { setReadError(describeError(e, "Your runs couldn't be read. Nothing changed.")); }
  }, []);
  useEffect(() => { if (active) void refresh(); }, [active, refresh]);

  const linkedTo = (id: string) => garmin.data?.workouts.filter((row) => matches?.get(row.id) === id) ?? [];
  const closeSheet = async (id: string) => { setOpenId(null); await Promise.all([refresh(), garmin.refresh()]); requestAnimationFrame(() => document.getElementById(`running-row-${id}`)?.focus()); };

  return <>
  {cardio.length > 0 && <section aria-labelledby="cardio-history-heading" className="running-history" data-cardio-history>
    <h3 id="cardio-history-heading" className="section-label">Cardio</h3>
    <ul className="record-cards">
      {cardio.map((entry) => <li key={entry.id} className="card record-card">
        {openId === entry.id
          ? <RunningCorrectSheet entry={entry} what={entry.name} onDone={() => void closeSheet(entry.id)} />
          : <button id={`running-row-${entry.id}`} type="button" className="record-card__open" onClick={() => setOpenId(entry.id)}
              aria-label={`${entry.name}, ${formatRunningDay(entry.dayDate)}. ${describeRunningFacts(entry)}. Correct this session`}>
              <span className="record-card__head">
                <span className="card-title">{entry.name}</span>
                <span className="record-card__date meta">{formatRunningDay(entry.dayDate)}</span>
              </span>
              <span className="card-body" style={{ display: "block", marginTop: 4 }}>{describeRunningFacts(entry)}</span>
            </button>}
        {linkedTo(entry.id).map((row) => <GarminWorkoutCard key={row.id} row={row} settings={garmin.data!.settings} linked refresh={garmin.refresh} setUndo={garmin.setUndo} />)}
      </li>)}
    </ul>
  </section>}
  <section aria-labelledby="running-history-heading" className="running-history">
    <h3 id="running-history-heading" className="section-label">Runs</h3>
    {readError ? <p className="meta" role="alert">{readError}</p>
      : entries === null ? <p className="meta">Loading…</p>
      : entries.length === 0 && rows.length === 0 ? <p className="empty-state">{RUNNING_HISTORY_EMPTY}</p>
      : <ul className="record-cards">
          {entries.map((entry) => <li key={entry.id} className="card record-card">
            {openId === entry.id
              ? <RunningCorrectSheet entry={entry} what={describeRunningPosition(entry)} onDone={() => void closeSheet(entry.id)} />
              : <button id={`running-row-${entry.id}`} type="button" className="record-card__open" onClick={() => setOpenId(entry.id)}
                  aria-label={`${describeRunningPosition(entry)}, ${formatRunningDay(entry.dayDate)}. ${describeRunningFacts(entry)}. Correct this run`}>
                  <span className="record-card__head">
                    <span className="card-title">Run · {describeRunningPosition(entry)}</span>
                    <span className="record-card__date meta">{formatRunningDay(entry.dayDate)}</span>
                  </span>
                  <span className="card-body" style={{ display: "block", marginTop: 4 }}>{describeRunningFacts(entry)}</span>
                </button>}
            {garmin.data && rows.filter((row) => matches?.get(row.id) === entry.id).map((row) =>
              <GarminWorkoutCard key={row.id} row={row} settings={garmin.data!.settings} linked refresh={garmin.refresh} setUndo={garmin.setUndo} />)}
          </li>)}
        </ul>}
    {garmin.data && rows.filter((row) => !matches?.has(row.id)).map((row) =>
      <GarminWorkoutCard key={row.id} row={row} settings={garmin.data!.settings} linked={false}
        next={garmin.data?.running.next?.position} refresh={garmin.refresh} setUndo={garmin.setUndo} />)}
  </section></>;
}

/** A local YYYY-MM-DD day as "Mon, Nov 16" (never parsed as UTC). */
function formatRunningDay(dayDate: string): string {
  const [y, m, d] = dayDate.split("-").map(Number) as [number, number, number];
  return formatDate(new Date(y, m - 1, d), "en-US", { weekday: "short", month: "short", day: "numeric" });
}

function describeRunningFacts(entry: RunningHistoryEntry | CardioHistoryEntry): string {
  const parts: string[] = [RUNNING_STATUS_LABEL[entry.status], `${Math.round(entry.completedSeconds / 60)} min`];
  if (entry.endReason === "PAIN" && !entry.corrected) parts.push("stopped for pain");
  // GRAYSON-EDITED-MARK-001: one word for every fixed value; CORRECT shows what it was recorded as.
  if (entry.corrected) parts.push("edited");
  return parts.join(" · ");
}

function RunningCorrectSheet({ entry, what, onDone }: { entry: RunningHistoryEntry | CardioHistoryEntry; what: string; onDone: () => void }) {
  const [status, setStatus] = useState<"COMPLETED" | "PARTIAL">(entry.status === "COMPLETED" ? "COMPLETED" : "PARTIAL");
  const [minutes, setMinutes] = useState(String(Math.round(entry.completedSeconds / 60)));
  const [dayDate, setDayDate] = useState(entry.dayDate);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => { headingRef.current?.focus(); }, []);

  const save = async () => {
    const m = Number(minutes);
    if (minutes.trim() === "" || !Number.isInteger(m) || m < 0) { setError("Enter whole minutes from 0."); return; }
    setBusy(true); setError(null);
    try {
      await correctRunningSession(entry.id, {
        ...(status !== entry.status ? { status } : {}),
        ...(m !== Math.round(entry.completedSeconds / 60) ? { completedSeconds: m * 60 } : {}),
        ...(dayDate !== entry.dayDate ? { dayDate } : {}),
      });
      feedback("MEDIUM");
      onDone();
    } catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); }
    finally { setBusy(false); }
  };

  return <div className="running-correct" role="group" aria-labelledby={`${id}-title`}>
    <h4 id={`${id}-title`} ref={headingRef} tabIndex={-1} className="card-title">Correct {what}</h4>
    {entry.corrected && <p className="meta">Recorded as {RUNNING_STATUS_LABEL[entry.recorded.status].toLowerCase()}, {Math.round(entry.recorded.completedSeconds / 60)} min, {formatRunningDay(entry.recorded.dayDate)}.</p>}
    <fieldset className="running-correct__status">
      <legend className="meta">How it went</legend>
      {(["COMPLETED", "PARTIAL"] as const).map((s) => <label key={s} className="running-option">
        <input type="radio" name={`${id}-status`} checked={status === s} onChange={() => setStatus(s)} />{RUNNING_STATUS_LABEL[s]}
      </label>)}
    </fieldset>
    <label className="running-field">Minutes <input type="number" inputMode="numeric" min={0} step={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
    <label className="running-field">Day <input type="date" value={dayDate} onChange={(e) => setDayDate(e.target.value)} /></label>
    {error && <p className="meta" role="alert">{error}</p>}
    <div className="running-correct__acts">
      <button type="button" className="btn-primary" disabled={busy} onClick={() => void save()}>SAVE</button>
      <button type="button" className="btn-secondary" disabled={busy} onClick={onDone}>CANCEL</button>
      {confirmRemove
        ? <button type="button" className="btn-secondary running-correct__remove" disabled={busy} onClick={async () => {
            setBusy(true);
            try { await voidRunningSession(entry.id); onDone(); }
            catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); setBusy(false); }
          }}>{"name" in entry ? "REMOVE THIS SESSION FOR GOOD" : "REMOVE THIS RUN FOR GOOD"}</button>
        : <button type="button" className="btn-secondary" disabled={busy} onClick={() => setConfirmRemove(true)}>REMOVE…</button>}
    </div>
  </div>;
}
