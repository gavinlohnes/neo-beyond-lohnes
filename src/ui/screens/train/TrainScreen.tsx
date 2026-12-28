import { MuscleHistory } from "./MuscleHistory";
import { ProgressionRuleRow } from "./ProgressionRule";
import { PresenceContext } from "../../presence";
import { dayKey, daysBetween } from "../../../domain/workRecords";
import { estimateWorkoutMinutes } from "../../../domain/workout/workoutTime";
import { LockScreenSwitch, useLockScreenSets } from "./LockScreenSets";
import { RestAlertSettings, useRestAlert } from "./RestAlert";
import type { RestNextSet } from "../../../application/restAlert";
import type { PlannedSet } from "../../../application/lockScreenSets";
import { ExerciseNoteBlock } from "../../components/ExerciseNoteLine";
import { WorkoutNoteLine } from "../../components/WorkoutNoteLine";
import { RoutineNoteLine } from "./RoutineNoteLine";
import { afterSupersetSet, nextSetDue, SUPERSET_ROUND_REST_SECONDS, supersetCue, todaySupersetGroups, type RoundNext } from "./supersetRound";
import { readRoutineNote } from "./routineNotesStore";
import { describeWorkoutNotesForAsk } from "../../../application/workoutNoteQueries";
import { BodyMap } from "../../components/BodyMap";
import { groupForExercise } from "../../../application/exerciseByMuscle";
import type { CustomExercise } from "../../../domain/workout/customExercise";
import { WorkoutRecap } from "./WorkoutRecap";
import { SetDetails } from "./SetDetails";
import { isWorkingSet, compareSetOrder, formatHold, isTimed, targetSecOf } from "../../../domain/workout/types";
import { TimedSet } from "./TimedSet";
import { TrainLibrary } from "./TrainLibrary";
import { WorkoutCards } from "./WorkoutCards";
import { getWorkoutCardsData } from "../../../application/workoutCardsQueries";
import type { MuscleGroup } from "../../../domain/workout/exerciseLibrary";
import { TrainingProgrammePanel } from "./TrainingProgrammePanel";
import { HomeStartChoice } from "./HomeStartChoice";
import { StretchRoutinesPanel } from "./StretchRoutinesPanel";
import { StretchPlayer } from "./StretchPlayer";
import { readStretchPlay } from "../../../application/stretchSession";
import { TrainProgress } from "./TrainProgress";
import { TrainWindowLine } from "./TrainWindowLine";
import { DeltaPain, DeltaProposal } from "./DeltaPanels";
import { deriveSetProposal, reviewLines, type GuidanceNote, type SetProposal } from "../../../application/trainGuidance";
import { captureCommitFeedback, feedback } from "../../feel/feedback";
import { useSessionDraft } from "../../sessionDrafts";
import { MemoryPanel } from "../../components/MemoryPanel";
import { askAlfred } from "../../components/AlfredSheet";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { BAR_LBS, getBarbellExerciseIds } from "../../../application/gymModeQueries";
import { haptic } from "../../feel/haptics";
import { describeError } from "../../errorMessage";
import { ConfirmIcon } from "../../icons/Icon";
import { CommandSurface } from "../../components/CommandSurface";
import { OperatorHeader } from "../../components/OperatorHeader";
import "../more/systemsHome.css";
import { QuickTags } from "../../components/QuickTags";
import { Readout, ReadoutGrid } from "../../components/ReadoutGrid";
import "./operator.css";
import "./trainFoundation.css";
import "./trainLive.css";
import { getTrainHome, type TrainHome } from "../../../application/trainHomeQueries";
import { describeDayContext } from "../../../application/dayContext";
import { livedDayDate } from "../../livedDay";
import { RecordsList } from "./RecordsList";
import { TrainingHistory } from "./TrainingHistory";
import { LiftHistoryControl } from "./LiftHistory";
import { getLastRoutineSession, getWorkoutRecap, workoutVolumeLbs, type WorkoutSessionRecord } from "../../../application/trainHistoryQueries";
import { rememberRestAdjustment, restSecondsFor, restStartSeconds } from "../../../application/restMemory";
import { SetFixSheet, useSetFixUndo } from "./SetFixSheet";
import { restEndBuzz, shouldBuzzRestEnd } from "../../feel/restEndBuzz";
import { getRestBuzzPreference, setRestBuzzPreference, type RestBuzzPreference } from "../../../application/restBuzzQueries";
import { RunningPanel, type RunningControl, type RunningIdleInfo } from "./RunningSession";
import { TrainStartRow } from "./TrainStartRow";
import { TrainEndGarmin } from "./TrainEndGarmin";
import { TrainBack, TrainList } from "./TrainList";
import { ExerciseHowToSheet } from "../../components/ExerciseHowToSheet";
import { howToFor } from "../../../domain/workout/exerciseHowTo";
import { GymMode } from "./GymMode";
import { RestRing } from "./RestRing";
import { LogSheet } from "../../components/LogSheet";
import { CalibrationPreview } from "./CalibrationPreview";
import { TrainPlanDraft } from "./TrainPlanDraft";
import { WhyDisclosure } from "../../components/WhyDisclosure";
import { HoldButton } from "../../components/HoldButton";
import type { Capacity, WorkoutSession } from "../../../domain/common/types";
import type { ExercisePrescription, PerformedSet, SessionType, WorkoutTemplateId } from "../../../domain/workout/types";
import { WORKOUT_TEMPLATES, WORKOUT_TEMPLATE_ORDER } from "../../../domain/workout/types";
import type { CustomWorkoutTemplate } from "../../../domain/workout/customTemplate";
import { getCustomTemplates, reducedExercises } from "../../../application/customTemplateQueries";
import { getRoutineViews } from "../../../application/routineEditQueries";
import { RoutinesPanel } from "./RoutineEditor";
import { WeekPlan } from "./WeekPlan";
import { getTodayBesideLift, type TodayBesideLift } from "../../../application/trainingWeek";
import { getRunningHome, type RunningHome } from "../../../application/runningQueries";
import { describeRunningRunType, runningTotalSeconds } from "../../../domain/workout/runningPlan";
import { weekPlanCardio } from "../../../domain/workout/trainingProgramme";
import { dropWeight } from "../../../application/dropStep";
import { applyLightWeek, blockStartWeight, getBlockView, setNormalThisWeek, type BlockView } from "../../../application/trainingBlock";
import { AddExerciseSheet, KeepChangesLine, SaveAsRoutineLine, SwapReceiptLine, SwapSheet, type SwapReceipt } from "./WorkoutChanges";
import { getLastNumbers, getWorkoutPlan, moveExerciseBack, moveExerciseInSession, type MovePlace } from "../../../application/workoutChanges";
import { supersetGroups } from "../../../domain/workout/workoutChanges";
import { FIX_UNDO_MS, useUndoWindow } from "../../hooks/useUndoWindow";
import { getProgrammeView, type SequenceProgrammeView } from "../../../application/trainingProgrammeQueries";
import { getCustomExercises } from "../../../application/exerciseLibraryQueries";
import { deriveCapacity } from "../../../engine/capacity";
import { suggestSessionVariant } from "../../../engine/trainSuggestion";
import type { ProgressionSuggestion } from "../../../engine/progression";
import { useRedCapacityOverrideGate } from "../../hooks/useRedCapacityOverrideGate";
import { useDayRolloverRefresh } from "../../hooks/useDayRolloverRefresh";
import { getLighterLift } from "../../../application/lighterNightQueries";
import { getRoughWeekPlan, type RoughWeekPlan } from "../../../application/roughWeekPlan";
import { onRoughWeekDraft, roughAreaOf, takeRoughWeekDraft, type RoughWeekDraft } from "../../../application/roughWeekQueries";
import { leaveOutSoreArea, type RoughWeekUndo } from "../../../application/roughWeekCommands";
import type { RoughWeek as RoughWeekRecord } from "../../../domain/workout/roughWeek";
import { RoughWeekLine, RoughWeekSaved, RoughWeekSheet } from "./RoughWeek";
import { getActiveDay, getLatestCheckIn, getLatestRecommendation, getPlannedWorkDeclaration } from "../../../application/queries";
import { traceShortSleepStreak } from "../../../engine/evaluate";
import { ensureActiveDay, performDueDayRollover, setPlannedWork, submitCheckIn } from "../../../application/commands";
import { quickCheckInValues } from "../today/TodayScreen";
import { PlannedWorkCard } from "../today/PlannedWorkCard";
import {
  getActiveWorkoutSession,
  getCurrentProgressionSuggestions,
  getExerciseCues,
  getLastAdvancingTemplate,
  getLastPerformedSetForExercise,
  getLastStrengthSession,
  getPerformedSets,
  getProgressionSuggestion,
  getRecentStrengthSessions,
  getRecentSubstitutions,
  hasFinishedWorkoutOnDay,
  suggestTemplateForNextWorkout,
  type LastSetInfo,
  type LastStrengthSessionSummary,
  type RecentStrengthSessionEntry,
} from "../../../application/trainQueries";
import { byLoggedOrder, describePersonalRecord, describeRecordCard, findSessionRecords, getRecordHistory, getBestRecords, type RecordCard } from "../../../application/personalRecordQueries";
import {
  abandonWorkout,
  adjustRest,
  completeRecoverySession,
  completeWorkout,
  logSet,
  setExerciseCue,
  skipRest,
  skipSet,
  startRest,
  startWorkout,
} from "../../../application/trainCommands";
import {
  describeLastStrengthSession,
  describePartialAdvancement,
  describePartialAdvancementResult,
  describeProgressionAdvisory,
  describeProgressionSummary,
  describeRecentStrengthEntry,
  describeRecommendationLabel,
  describeRecoveryPreview,
  describeCardioWeek,
  describeRunningPosition,
  describeStopAction,
  describeStopConfirm,
  describeTemplateSuggestion,
  describeTemplateSummary,
  describeVariantSuggestion,
  RECENT_STRENGTH_EMPTY,
  summarizeProgressionSuggestions,
  trainRoutineName,
  trainTemplateLabel,
  VARIANT_MEANINGS,
  TRAIN_REPS_REQUIRED,
} from "./trainCopy";

const VARIANT_ORDER: SessionType[] = ["STANDARD", "REDUCED", "RECOVERY"];

/**
 * TRAIN-WAVE-A (Persistent Rest, 2026-09-02): default rest duration for
 * an automatically-started rest, matching the STATUS strip's existing
 * "Rest ~60-90s" copy (the upper end of that range). Adjustable in the
 * moment via ± only — no settings surface for this, per this Drop's
 * exclusions.
 */
// REST-MEMORY-001: the 90 s default now lives in application/restMemory.ts (DEFAULT_REST_SECONDS).
/** How long the rest widget stays fully expanded after the lifter last touched it before compressing to the ambient timer + next-action line. */

function formatRestRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/**
 * TRAIN-CREATE-002: checks the locked built-in dictionary first (exact
 * same domain functions as before, unchanged behavior) and falls back to
 * the operator's own custom templates — passed in explicitly rather than
 * read from component state, so this stays a pure, easily-reasoned-about
 * function. A custom template's REDUCED slicing reuses the identical
 * "first two exercises, two working sets each" rule as the built-in one.
 */
function exercisesFor(
  templateId: WorkoutTemplateId,
  sessionType: SessionType,
  customTemplates: CustomWorkoutTemplate[],
  builtInRoutines: Readonly<Record<string, ExercisePrescription[]>> = {},
): ExercisePrescription[] {
  if (sessionType === "RECOVERY") return [];
  // GRAYSON-ROUTINE-EDIT-001: A, B and C as he last edited them (the code's version until then).
  const exercises = WORKOUT_TEMPLATES[templateId]
    ? builtInRoutines[templateId] ?? WORKOUT_TEMPLATES[templateId]!.exercises
    : customTemplates.find((t) => t.id === templateId)?.exercises ?? [];
  return sessionType === "REDUCED" ? reducedExercises(exercises) : exercises;
}

interface SetInputState {
  weight: string;
  reps: string;
  setKind?: import("../../../domain/workout/types").SetKind;
  repsInReserve?: string;
  /** GRAYSON-SET-TYPES-001: a timed set's typed seconds. */
  durationSec?: string;
}

/**
 * Product Experience Sprint, P4 (workout completion state): captured at
 * the moment completeWorkout is called, from state that's about to be
 * cleared by refresh() — never recomputed later, so the summary always
 * reflects exactly what this session did, not whatever TRAIN shows next.
 */
interface CompletionSummary {
  sessionId: string;
  status: "COMPLETED" | "PARTIAL";
  sessionType: SessionType;
  bodyAreas: string;
  exercisesTouched: number;
  totalExercises: number;
  setsLogged: number;
  setsSkipped: number;
  durationMinutes: number | null;
  nextLabel: string;
  /** `up`: next time adds weight (the end card's "What went up"); other changes are listed under Details. */
  advisoryChanges: { name: string; before: string; after: string; up: boolean }[];
  /** Drop 4: records set this session, in logged order, already worded for display. */
  records: string[];
  /** Drop 4: total weight × reps across logged (non-skipped) sets — workoutVolumeLbs, the one volume rule. */
  volumeLbs: number;
  /** GRAYSON-WORKOUT-CHANGES-001: the routine's label for the end-of-workout question (strength workouts only). */
  routineLabel?: string;
  /** GRAYSON-ONE-OFF-001: an empty workout with no routine (offers SAVE AS ROUTINE). */
  oneOff?: boolean;
  /** GRAYSON-TRAIN-LAYOUT-001: "Workout B" for the end card's title. */
  workoutLabel: string;
  /**
   * Polish audit R3 (Dec 2026): no earlier saved session of this routine and variant (the recap's own test), so the
   * end card never says "Same as last time" when there was no last time.
   */
  firstOfRoutine?: boolean;
}

/** Polish audit R3: the end card's line when no earlier session of this routine and variant exists to compare with. */
const FIRST_OF_ROUTINE_LINE = "Nothing earlier to compare with yet. Next time compares with this one.";

/**
 * TONIGHT-001: TODAY's morning call opens TRAIN with the operator's choice already
 * made: the full session (STANDARD) or the short one (REDUCED). TRAIN's own flow,
 * including the RED override, still governs the start.
 */
export type TrainDestination = "LIBRARY" | "HISTORY" | "RECORDS" | "RECOVERY" | "WORKOUT" | "WORKOUT_STANDARD" | "WORKOUT_REDUCED"
  /**
   * GRAYSON-ONE-OFF-001: TODAY's START and START EMPTY. TRAIN starts the workout through its own START path (the RED
   * override question, the in-flight guard, an open session resumed rather than doubled), then shows it live.
   */
  | "START_PLANNED" | "START_PLANNED_REDUCED" | "START_EMPTY"
  /** GRAYSON-TRAIN-HOME-001: MORE's ROUTINES · WORKOUTS opens TRAIN's one routines list. */
  | "ROUTINES";

/** GRAYSON-POLISH-001 R3: a live workout's length on its end card, at least a minute. */
function liveTimedMinutes(startedAt: string, endedAt: Date): number | null {
  const minutes = (endedAt.getTime() - Date.parse(startedAt)) / 60_000;
  return Number.isFinite(minutes) && minutes >= 0 ? Math.max(1, Math.round(minutes)) : null;
}

export function TrainScreen({
  active = true,
  destination,
  recordsFocus = null,
  onDestinationConsumed,
}: {
  active?: boolean;
  destination?: TrainDestination | null;
  /** FIND-001: open TRAIN → RECORDS at this lift's strength curve. */
  recordsFocus?: string | null;
  onDestinationConsumed?: () => void;
} = {}) {
  const [capacity, setCapacity] = useState<Capacity | null>(null);
  const [shortSleep, setShortSleep] = useState(false);
  const [suggestedTemplate, setSuggestedTemplate] = useState<WorkoutTemplateId>("A");
  const [lastAdvancingTemplate, setLastAdvancingTemplate] = useState<WorkoutTemplateId | null>(null);
  const [chosenTemplate, setChosenTemplate] = useState<WorkoutTemplateId>("A");
  const [chosenVariant, setChosenVariant] = useState<SessionType>("STANDARD");
  // DECLUTTER-001: the template/variant override chips sit behind one
  // CHANGE tap so START WORKOUT stays on the first screen. Opens itself for
  // the TODAY → RECOVERY handoff, whose focus target is the RECOVERY chip.
  const [noCheckIn, setNoCheckIn] = useState(false);
  const [plannedWorkDeclaration, setPlannedWorkDeclaration] = useState<boolean | undefined>(undefined);
  const [plannedWorkOpen, setPlannedWorkOpen] = useState(false);
  // CLEANUP-003 (walk-through finding 10): no "Planning to train today?" once today's workout is done.
  const [workoutFinishedToday, setWorkoutFinishedToday] = useState(false);
  const [session, setSession] = useState<WorkoutSession | null>(null);
  const [runningActive, setRunningActive] = useState(false);
  const [sets, setSets] = useState<PerformedSet[]>([]);
  // GRAYSON-TRAIN-EDIT-001: the logged set whose fix sheet is open, and the 8 s Undo after a fix.
  const [fixingSetId, setFixingSetId] = useState<string | null>(null);
  const liveFixUndo = useSetFixUndo(async () => { await refresh(true); });
  const [howToOpen, setHowToOpen] = useState<{ id: string; name: string } | null>(null);
  // GRAYSON-TRAIN-BODYMAP-001: FIND BY MUSCLE in the swap, opened on the current exercise's group.
  const [findByMuscle, setFindByMuscle] = useState(false);
  const [customExercisesForMap, setCustomExercisesForMap] = useState<CustomExercise[]>([]);
  // GRAYSON-TRAIN-CLEANUP-001: an open-set exercise's muscle, so BY MUSCLE opens on its group. Loaded when the workout
  // starts (the open set loads only if one of its exercises is in the workout) and again when BY MUSCLE opens.
  const [openGroupsForMap, setOpenGroupsForMap] = useState<ReadonlyMap<string, MuscleGroup>>(new Map());
  const activeExercisesRef = useRef<readonly { exerciseId: string }[]>([]);
  useEffect(() => {
    if (!session) return;
    let live = true;
    const ids = activeExercisesRef.current.map((x) => x.exerciseId);
    void import("../../../application/openLibrary").then(({ getOpenMuscleGroups }) => getOpenMuscleGroups(ids))
      .then((groups) => { if (live) setOpenGroupsForMap(groups); }).catch(() => {});
    return () => { live = false; };
  }, [findByMuscle, session]);
  const setWriteRef = useRef(false);
  const draftSessionRef = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(true);
  const [readError, setReadError] = useState<string | null>(null);
  const hasReadRef = useRef(false);
  // PR #228 review R1: a retained TRAIN keeps only the template/variant the operator
  // explicitly chose; anything still at its suggested default re-derives on return,
  // so a check-in made elsewhere updates SUGGESTED WORKOUT as a fresh visit would.
  const templateChosenRef = useRef(false);
  const variantChosenRef = useRef(false);
  // Drop 1.6a: "enter reps" shown under the set that was tapped.
  const [logSetNotice, setLogSetNotice] = useState<{ key: string; message: string } | null>(null);
  const [recoveryMinutes, setRecoveryMinutes] = useState(10);
  const [subs, setSubs] = useState<Record<string, string>>({});
  const [inputs, setInputs] = useState<Record<string, SetInputState>>({});
  useSessionDraft("workout-set", Object.entries(inputs).some(([key, input]) => Boolean(input.weight || input.reps) && !sets.some((set) => set.setKind !== "WARMUP" && set.setKind !== "DROP" && `${set.exerciseId}#${set.setNumber}` === key)));
  const [progressionSuggestions, setProgressionSuggestions] = useState<Record<string, ProgressionSuggestion>>({});
  const [lastPerformedSets, setLastPerformedSets] = useState<Record<string, LastSetInfo>>({});
  // GRAYSON-POLISH-001 R7: barbell lifts, so a first-ever set's weight box starts at the bar.
  const [barbellIds, setBarbellIds] = useState<ReadonlySet<string>>(() => new Set());
  // Exercises whose last time has been looked up: until then a lift with history mustn't show the bar for a moment.
  const [lastLoadedIds, setLastLoadedIds] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    let live = true;
    void getBarbellExerciseIds().then((ids) => { if (live) setBarbellIds(ids); }).catch(() => { /* The box stays empty, as before. */ });
    return () => { live = false; };
  }, []);
  const [recentSubstitutions, setRecentSubstitutions] = useState<Record<string, string[]>>({});
  const [showStopConfirm, setShowStopConfirm] = useState(false);
  // FIELD-001 (Review Correction): Performance Brief is real, truthful,
  // read-only intelligence, but it is Inspect-tier depth relative to the
  // one pre-workout decision (which template/variant) — collapsed by
  // default, same CollapsibleRow primitive RESET/SHIFT DOWN already use
  // when they aren't the prominent tool, so it structurally recedes
  // instead of consuming full footprint before any decision is made.
  const [performanceBriefOpen, setPerformanceBriefOpen] = useState(false);
  const [calibrationPreview, setCalibrationPreview] = useState<{
    exercise: ExercisePrescription;
    lastSet?: LastSetInfo;
    cue?: string;
    readError?: string;
  } | null>(null);
  const [planDraftOpen, setPlanDraftOpen] = useState(false);
  const [trainView, setTrainView] = useState<"WORKOUT" | "HISTORY" | "RECORDS" | "PROGRESS">(recordsFocus ? "RECORDS" : "WORKOUT");
  const [visitedRecords, setVisitedRecords] = useState(recordsFocus !== null);
  const [visitedHistory, setVisitedHistory] = useState(false);
  const [garminHistory, setGarminHistory] = useState(false);
  const [bestRecords, setBestRecords] = useState<Record<string, RecordCard>>({});
  // GRAYSON-TRAIN-LAYOUT-001: a row of TRAIN's list opens its view; coming back puts focus on that row again.
  // The list unmounts while a view is open, so the row is found again by its label once TRAIN's list is back.
  const [optionsOpen, setOptionsOpen] = useState(false);
  const listReturnRef = useRef<string | null>(null);
  function rememberListRow() {
    const row = document.activeElement instanceof HTMLElement ? document.activeElement.closest<HTMLElement>(".train-list__row") : null;
    listReturnRef.current = row?.querySelector(".train-list__name")?.textContent ?? null;
  }
  function returnToList() {
    const label = listReturnRef.current;
    listReturnRef.current = null;
    if (label) setOptionsOpen(true);
    setTimeout(() => requestAnimationFrame(() => {
      const row = label ? [...document.querySelectorAll<HTMLElement>(".train-list__row")].find((r) => r.querySelector(".train-list__name")?.textContent === label) : null;
      if (row?.getClientRects().length) row.focus(); else headingRef.current?.focus();
    }), 0);
  }
  function openTrainView(view: "WORKOUT" | "HISTORY" | "RECORDS" | "PROGRESS", focusGarmin = false) {
    if (view === "WORKOUT") returnToList(); else { rememberListRow(); window.scrollTo({ top: 0, behavior: "instant" }); }
    setTrainView(view);
    setGarminHistory(focusGarmin);
    if (view === "RECORDS") setVisitedRecords(true);
    if (view === "HISTORY") setVisitedHistory(true);
  }
  /** The views TRAIN's list opens that have no tab of their own. */
  const [trainPanel, setTrainPanelState] = useState<"VARIANT" | "PLANNED" | "HOME" | "STRETCH" | null>(destination === "RECOVERY" ? "VARIANT" : null);
  function setTrainPanel(panel: "VARIANT" | "PLANNED" | "HOME" | "STRETCH" | null) {
    if (panel) { rememberListRow(); window.scrollTo({ top: 0, behavior: "instant" }); } else returnToList();
    if (panel === "PLANNED") setPlannedWorkOpen(false);
    setTrainPanelState(panel);
  }
  const [runPlanOpen, setRunPlanOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  // GRAYSON-TRAIN-LAYOUT-001: RUN in the start row and the Running plan row drive RunningPanel's own start and plan.
  const runningControl = useRef<RunningControl | null>(null);
  const [runInfo, setRunInfo] = useState<RunningIdleInfo | null>(null);
  useEffect(() => { if (recordsFocus) openTrainView("RECORDS"); }, [recordsFocus]);
  // GYM-001: the full-screen gym view over the active workout.
  // GRAYSON-TRAIN-LAYOUT-001: a running workout opens full screen; HIDE shows TRAIN's list until RESUME WORKOUT.
  const [liveOpen, setLiveOpen] = useState(true);
  const [liveSheet, setLiveSheet] = useState<"LIST" | "EXERCISE" | null>(null);
  const resumeButtonRef = useRef<HTMLButtonElement>(null);
  // VISUAL-001 (Hybrid Foundation): the one earned-salience moment on
  // active TRAIN — which set was *just* logged this session, if any.
  // Starts null on every mount (including a resumed session), so a
  // reload never replays the flash on sets that were already logged
  // before this component existed — only a live LOG/SAME AS LAST TIME
  // tap during this session sets it.
  const [justLoggedKey, setJustLoggedKey] = useState<string | null>(null);
  // P4 (one-handed execution mode): which exercise is the focused
  // "current" one. null means "let the derived first-incomplete-exercise
  // logic decide" — set explicitly only when the lifter taps into a
  // different exercise out of order via the compact list below.
  const [focusedExerciseId, setFocusedExerciseId] = useState<string | null>(null);
  /** REST-MEMORY-001: which exercise the running rest follows, so ± taps teach that exercise. */
  const restExerciseRef = useRef<string | null>(null);
  /** GRAYSON-SUPERSETS-001 (PR A): the exercise the running rest leads to, when a superset chose it (else the rest's own). */
  const restNextExerciseRef = useRef<string | null>(null);
  // GRAYSON-ROUTINE-EDIT-001: the length the current rest started at, and the exercises whose rest he moved this workout.
  const restStartRef = useRef<number | null>(null);
  const restAdjustedRef = useRef<Set<string>>(new Set());
  const restAdjustedSessionRef = useRef<string | null>(null);
  if (restAdjustedSessionRef.current !== (session?.id ?? null)) {
    restAdjustedSessionRef.current = session?.id ?? null;
    // GRAYSON-WORKOUT-CHANGES-001 (review of #730): kept per workout, so a reload doesn't forget a ± he made.
    let saved: unknown = [];
    try { saved = session ? JSON.parse(localStorage.getItem(`beyond:rest-adjusted:${session.id}`) ?? "[]") : []; } catch { /* Storage may be unavailable. */ }
    restAdjustedRef.current = new Set(Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : []);
  }
  const [completionSummary, setCompletionSummary] = useState<CompletionSummary | null>(null);
  // GRAYSON-TRAIN-GUIDED-001: Delta's one proposal (if any), the pain stop, and what it noticed this workout (memory only).
  const [proposal, setProposal] = useState<(SetProposal & { exerciseId: string; exerciseName: string }) | null>(null);
  const [proposalWhy, setProposalWhy] = useState(false);
  const [painFor, setPainFor] = useState<string | null>(null);
  const [guidanceNotes, setGuidanceNotes] = useState<GuidanceNote[]>([]);
  // Drop 4 (live PR alerts): sets from every other session, loaded once per
  // active session. Records for this session's sets are derived from it and
  // the sets themselves, so an UNDO simply drops the record with its set.
  const [recordHistory, setRecordHistory] = useState<PerformedSet[]>([]);
  // Drop 4: shown after a quick tap on COMPLETE/PARTIAL, which are press-and-hold.
  const [finishHoldHint, setFinishHoldHint] = useState(false);
  const [destinationReady, setDestinationReady] = useState(false);
  // TRAIN-003 (Performance Brief): only ever loaded/shown pre-workout
  // (see refresh() below) — read-only derived intelligence, never
  // consulted by handleStart/actuallyStart or any other command path.
  const [lastStrengthSession, setLastStrengthSession] = useState<LastStrengthSessionSummary | null>(null);
  const [recentStrengthSessions, setRecentStrengthSessions] = useState<RecentStrengthSessionEntry[]>([]);
  // VISUAL-FOUNDATION-002: the first view's command bar and numbers (read only, pre-workout).
  const [trainHome, setTrainHome] = useState<TrainHome | null>(null);
  const [currentProgressionSuggestions, setCurrentProgressionSuggestions] = useState<
    { templateId: WorkoutTemplateId; prescription: ExercisePrescription; suggestion: ProgressionSuggestion }[]
  >([]);
  // TRAIN-WAVE-A (Persistent Rest, 2026-09-02): `nowTick` exists only to
  // force a re-render each second while resting so the countdown reads
  // live — the actual remaining time is always recomputed from
  // `session.activeRestEndsAt` (an absolute timestamp), never from a
  // counter this state would need to pause/resume itself.
  const [nowTick, setNowTick] = useState(Date.now());
  // TRAIN-CREATE-002: the operator's own custom templates, loaded once per
  // refresh() cycle (same pattern as lastStrengthSession/etc. above) —
  // exercisesFor/templateLabel take this as an explicit argument rather
  // than reading component state themselves, so they stay pure functions.
  const [customTemplates, setCustomTemplates] = useState<CustomWorkoutTemplate[]>([]);
  // GRAYSON-ROUTINE-EDIT-001: A, B and C in force, the live workout's exercises as they were when it started, and the
  // routine editor (null closed; a template id opens straight into that routine).
  const [builtInRoutines, setBuiltInRoutines] = useState<Record<string, ExercisePrescription[]>>({});
  const [sessionExercises, setSessionExercises] = useState<ExercisePrescription[] | null>(null);
  // GRAYSON-SUPERSETS-001 (PR A): today's superset groups (exercise ids), only where the routine made the pair.
  const [supersets, setSupersets] = useState<string[][]>([]);
  // GRAYSON-SUPERSETS-001 (PR B): DO NEXT / DO LAST's line, with UNDO for FIX_UNDO_MS; or why a move didn't happen.
  const [moveUndo, setMoveUndo] = useUndoWindow<{ exerciseId: string; back: string | null; line: string }>(FIX_UNDO_MS);
  const [moveNote, setMoveNote] = useState<string | null>(null);
  const moveUndoRef = useRef<HTMLButtonElement | null>(null);
  // UNDO is off while the move saves, so focus moves to it once the save is done (a focus while off is lost).
  const moveUndoFocus = useRef(false);
  useEffect(() => {
    if (!moveUndoFocus.current || busy || !moveUndo) return;
    moveUndoFocus.current = false;
    requestAnimationFrame(() => moveUndoRef.current?.focus());
  }, [busy, moveUndo]);
  const [routinesOpen, setRoutinesOpen] = useState<{ templateId: string | null } | null>(null);
  // GRAYSON-WORKOUT-CHANGES-001: SWAP (on the current exercise) or ADD EXERCISE, open on the live workout.
  // GRAYSON-WEEK-PLAN-001: null without a week plan; else whether today is planned or Rest. And the week view.
  const [weekPlanToday, setWeekPlanToday] = useState<"PLANNED" | "REST" | null>(null);
  // TDP-2: the run or stretch on today, and whether he picked a routine over a run that leads.
  const [besideLift, setBesideLift] = useState<TodayBesideLift | null>(null);
  const [liftPicked, setLiftPicked] = useState(false);
  const [cardioWeek, setCardioWeek] = useState<RunningHome["cardio"]["week"] | null>(null);
  // GRAYSON-WORKOUT-CARDS-001: Workouts, every workout as a card with its time.
  const [workoutsOpen, setWorkoutsOpen] = useState(false);
  // A run just ended, his place in the plan changed, or a run was counted or removed in History: today's run may be
  // another one, or done. The card always names the run START opens.
  useEffect(() => {
    if (runningActive) return;
    let current = true;
    void getTodayBesideLift().then((v) => { if (current) setBesideLift(v); }, () => { if (current) setBesideLift(null); });
    void getRunningHome().then((home) => { if (current) setCardioWeek(home.cardio.week); }, () => { if (current) setCardioWeek(null); });
    return () => { current = false; };
  }, [runningActive, runPlanOpen, runInfo, trainView, workoutsOpen]);
  const [weekOpen, setWeekOpen] = useState(false);
  // GRAYSON-TRAIN-HOME-001: the exercise library, in the workout card's place.
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [workoutCount, setWorkoutCount] = useState<number | null>(null);
  // GRAYSON-BLOCK-CYCLE-001: the block in force (its line, and whether today is a light week).
  const [blockView, setBlockView] = useState<BlockView | null>(null);
  // GRAYSON-COMEBACK-001 Part B (L12): the rough week TRAIN plans around, the sheet, and the sheet's UNDO.
  const [roughPlan, setRoughPlan] = useState<RoughWeekPlan | null>(null);
  const [roughOpen, setRoughOpen] = useState<{ existing?: RoughWeekRecord | null; draft?: RoughWeekDraft | null } | null>(null);
  const [roughSaved, setRoughSaved] = useState<{ text: string; undo: RoughWeekUndo; days?: { from: string; until: string } | undefined } | null>(null);
  const [roughLeaveOut, setRoughLeaveOut] = useState<ReadonlySet<string>>(new Set());
  const [changeSheet, setChangeSheet] = useState<{ kind: "SWAP"; exerciseId: string } | { kind: "ADD" } | null>(null);
  // GRAYSON-SWAP-SCOPE-001: "Saved to Workout A. UNDO" under the exercise a FROM NOW ON swap put in.
  const [swapReceipt, setSwapReceipt] = useState<(SwapReceipt & { sessionId: string }) | null>(null);
  const [sequenceProgramme, setSequenceProgramme] = useState<SequenceProgrammeView | null>(null);
  const [programmeRefreshKey, setProgrammeRefreshKey] = useState(0);
  // TRAIN-CREATE-003: names only, offered as substitution quick-picks
  // alongside recentSubstitutions — never a foreign-key reference, same
  // free-text substitutedName field as today.
  const [customExerciseNames, setCustomExerciseNames] = useState<string[]>([]);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const routinesHeadingRef = useRef<HTMLHeadingElement>(null);
  const completionHeadingRef = useRef<HTMLHeadingElement>(null);
  const exerciseHeadingRef = useRef<HTMLHeadingElement>(null);
  const returnToExercise = useRef(false);
  const recoveryChoiceRef = useRef<HTMLButtonElement>(null);
  const destinationConsumedRef = useRef(false);
  const { guard, ConfirmPanel } = useRedCapacityOverrideGate();

  useEffect(() => {
    if (!session?.activeRestEndsAt) return;
    const interval = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [session?.activeRestEndsAt]);

  // GRAYSON-REST-ALERT-001 (L2): the rest's end through Health Bridge with the phone locked, sent from the taps below.
  const restAlert = useRestAlert();
  const { live: restAlertLive, missing: restAlertMissing, prefs: restAlertPrefs } = restAlert;
  const bridgeHoldsRest = useCallback(() => restAlertLive() && restAlertMissing === null, [restAlertLive, restAlertMissing]);
  const bridgeHoldsHold = useCallback(() => restAlertPrefs.timed && bridgeHoldsRest(), [restAlertPrefs.timed, bridgeHoldsRest]);
  // GRAYSON-TRAIN-REST-001 (Gavin, 2026-11-24): one buzz when rest reaches zero, read off the same 1 s tick. Once per
  // `activeRestEndsAt` (the ref holds the last end buzzed), only seen live (TRAIN visible, within ~3 s of the end).
  const [restBuzz, setRestBuzz] = useState<RestBuzzPreference>(getRestBuzzPreference);
  const lastBuzzedRestEndRef = useRef<string | null>(null);
  const [restDoneEnd, setRestDoneEnd] = useState<string | null>(null);
  useEffect(() => {
    const endsAt = session?.activeRestEndsAt ?? null;
    if (!endsAt || endsAt === lastBuzzedRestEndRef.current || Date.parse(endsAt) > nowTick) return;
    const buzz = shouldBuzzRestEnd({ endsAt, nowMs: nowTick, lastBuzzedEnd: lastBuzzedRestEndRef.current,
      visible: typeof document === "undefined" || document.visibilityState === "visible", enabled: restBuzz.enabled });
    // Seen once, buzzed or not: a late or silenced end never buzzes on a later tick.
    lastBuzzedRestEndRef.current = endsAt;
    if (Date.parse(endsAt) + 3000 >= nowTick) setRestDoneEnd(endsAt);
    // Health Bridge 0.17.1 buzzes a rest it holds, screen on or off, so TRAIN doesn't buzz a second time.
    if (buzz && !bridgeHoldsRest()) restEndBuzz(restBuzz.strength);
  }, [nowTick, session?.activeRestEndsAt, restBuzz, bridgeHoldsRest]);
  const restNextRef = useRef<RestNextSet | null>(null);
  const toggleRestBuzz = () => {
    const next = { ...restBuzz, enabled: !restBuzz.enabled };
    setRestBuzzPreference(next);
    setRestBuzz(next);
  };

  useEffect(() => {
    if (active) void refresh(hasReadRef.current);
    // L12: Delta's ROUGH WEEK card opens the sheet filled in; nothing saves until SAVE.
    // While TRAIN is the open tab, a card confirmed now opens the sheet at once (it doesn't wait for the next visit).
    if (!active) return;
    const openDraft = () => { const draft = takeRoughWeekDraft(); if (draft) { setRoughSaved(null); setRoughOpen({ draft }); } };
    openDraft();
    return onRoughWeekDraft(openDraft);
  }, [active]);
  // DROP 0: re-read after a 16:30 rollover (never during a workout — rollover waits for it to end).
  useDayRolloverRefresh(refresh);

  const leaveOutKey = roughPlan?.leaveOut.join(",") ?? "";
  const plannedKey = exercisesFor(chosenTemplate, chosenVariant === "RECOVERY" ? "STANDARD" : chosenVariant, customTemplates, builtInRoutines).map((e) => e.exerciseId).join(",");
  useEffect(() => {
    if (!leaveOutKey || !plannedKey) { setRoughLeaveOut(new Set()); return; }
    let cancelled = false;
    const areas = leaveOutKey.split(",");
    void Promise.all(plannedKey.split(",").map(async (id) => [id, await roughAreaOf(id)] as const))
      .then((rows) => { if (!cancelled) setRoughLeaveOut(new Set(rows.filter(([, group]) => group && areas.includes(group)).map(([id]) => id))); })
      .catch(() => { if (!cancelled) setRoughLeaveOut(new Set()); });
    return () => { cancelled = true; };
  }, [leaveOutKey, plannedKey]);

  const sessionId = session?.id;
  useEffect(() => {
    if (!sessionId) {
      setRecordHistory([]);
      return;
    }
    let cancelled = false;
    void getRecordHistory(sessionId).then((history) => {
      if (!cancelled) setRecordHistory(history);
    });
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const sessionRecords = useMemo(() => findSessionRecords(recordHistory, sets), [recordHistory, sets]);

  useEffect(() => { destinationConsumedRef.current = false; }, [destination]);

  useEffect(() => {
    if (!active || reading || readError || !destination || !destinationReady || destinationConsumedRef.current) return;
    destinationConsumedRef.current = true;
    openTrainView(destination === "RECORDS" || destination === "HISTORY" ? destination : "WORKOUT");
    if (session && session.sessionType !== "RECOVERY" && destination === "WORKOUT") setLiveOpen(true);
    onDestinationConsumed?.();
    if (!session && destination === "RECOVERY") { variantChosenRef.current = true; setChosenVariant("RECOVERY"); setTrainPanelState("VARIANT"); }
    if (!session && (destination === "WORKOUT_STANDARD" || destination === "WORKOUT_REDUCED")) {
      variantChosenRef.current = true;
      setChosenVariant(destination === "WORKOUT_STANDARD" ? "STANDARD" : "REDUCED");
    }
    // GRAYSON-ONE-OFF-001: START from TODAY, from a fresh read (review of #734).
    if (destination === "START_PLANNED" || destination === "START_PLANNED_REDUCED" || destination === "START_EMPTY") void startFromToday(destination);
    if (destination === "LIBRARY") { setWeekOpen(false); setRoutinesOpen(null); setWorkoutsOpen(false); setLibraryOpen(true); }
    if (destination === "ROUTINES") { setWeekOpen(false); setLibraryOpen(false); setWorkoutsOpen(false); setRoutinesOpen({ templateId: null }); }
    requestAnimationFrame(() => {
      if (session && session.sessionType !== "RECOVERY" && destination === "WORKOUT" && exerciseHeadingRef.current) {
        exerciseHeadingRef.current.focus({ preventScroll: true });
        exerciseHeadingRef.current.scrollIntoView({ block: "start", behavior: "instant" });
      } else if (destination === "ROUTINES") return; // the routines list focuses its own heading
      else if (session || destination !== "RECOVERY") headingRef.current?.focus();
      else recoveryChoiceRef.current?.focus();
    });
  }, [active, reading, readError, destination, destinationReady, session, onDestinationConsumed]);

  useEffect(() => {
    if (completionSummary && !reading && !readError) completionHeadingRef.current?.focus();
  }, [completionSummary, reading, readError]);

  async function refresh(preserveChoice = false) {
    if (!hasReadRef.current) setReading(true);
    setReadError(null);
    try {
      await readTrainingState(preserveChoice && hasReadRef.current);
      hasReadRef.current = true;
      return true;
    } catch (error) {
      setReadError(describeError(error, "Workout information is unavailable. Please retry."));
      return false;
    } finally {
      setReading(false);
    }
  }

  async function readTrainingState(preserveChoice: boolean) {
    // Template/variant suggestion don't require a day to already exist —
    // rotation history is global, and capacity naturally reads as "no
    // check-in yet" when there's no active day. Only an ACTIVE session
    // genuinely requires one (nothing to resume before any day exists).
    const activeDay = await getActiveDay();

    const checkIn = activeDay ? await getLatestCheckIn(activeDay.id) : undefined;
    const cap = checkIn ? deriveCapacity(checkIn).capacity : null;
    setCapacity(cap);
    // SLEEP-ENGINE-001: the issued recommendation's own short-sleep fact, so TRAIN and TODAY suggest alike.
    const sleepShort = activeDay ? traceShortSleepStreak((await getLatestRecommendation(activeDay.id))?.trace) : false;
    setShortSleep(sleepShort);
    // TODAY-QUICKACTIONS-001: TRAIN is where the operator actually decides
    // to train — offering the same explicit declaration here (not just on
    // TODAY) means a session that starts from TRAIN directly still leaves
    // an honest hasPlannedWork record for the day, same PLANNED_WORK_SET
    // fact, same "explicit, never inferred" doctrine (PLANNED-WORK-001).
    setPlannedWorkDeclaration(activeDay ? await getPlannedWorkDeclaration(activeDay.id) : undefined);
    setWorkoutFinishedToday(activeDay ? await hasFinishedWorkoutOnDay(activeDay.id) : false);

    const loadedCustomTemplates = await getCustomTemplates();
    setCustomTemplates(loadedCustomTemplates);
    setBlockView(await getBlockView().catch(() => null));
    setBuiltInRoutines(Object.fromEntries((await getRoutineViews()).filter((r) => r.builtIn).map((r) => [r.templateId, r.exercises])));
    const customs = await getCustomExercises();
    setCustomExerciseNames(customs.map((e) => e.name));
    setCustomExercisesForMap(customs);

    const suggestion = suggestSessionVariant(cap, sleepShort);
    setNoCheckIn(suggestion.noCheckIn);

    const programmeView = await getProgrammeView();
    setSequenceProgramme(programmeView.sequence);
    // GRAYSON-WEEK-PLAN-001: his week plan's routine for today first, when he has one.
    const weekPlanned = programmeView.revision.programme?.mode === "WEEK_PLAN" ? programmeView.planned.templateId : null;
    setWeekPlanToday(programmeView.revision.programme?.mode === "WEEK_PLAN" ? (weekPlanned === null ? "REST" : "PLANNED") : null);
    setBesideLift(await getTodayBesideLift().catch(() => null));
    const nextTemplate = weekPlanned !== null
      ? weekPlanned
      : programmeView.sequence?.status === "READY" && programmeView.sequence.nextMember
        ? programmeView.sequence.nextMember.templateId
        : await suggestTemplateForNextWorkout();
    // L12: a rough week's HOME form, or REPEAT LAST WEEK's routine, when one applies today.
    const rough = await getRoughWeekPlan(nextTemplate).catch(() => null);
    setRoughPlan(rough);
    const plannedTemplate = rough?.templateId ?? nextTemplate;
    setSuggestedTemplate(plannedTemplate);
    if (!preserveChoice) { templateChosenRef.current = false; setLiftPicked(false); }
    if (!templateChosenRef.current) setChosenTemplate(plannedTemplate);
    setLastAdvancingTemplate(await getLastAdvancingTemplate());

    setShowStopConfirm(false);

    // CONTINUITY-001: resume the one canonical ACTIVE session even if an
    // older build already allowed its BeyondDay to end. New day closure
    // is now blocked while a workout is active, but this global lookup is
    // the recovery path for already-stranded local state. Every mutation
    // below already uses session.beyondDayId, so history stays on the
    // original day; nothing is migrated or rewritten.
    const active = (await getActiveWorkoutSession()) ?? null;
    setSession(active);
    if (!preserveChoice) variantChosenRef.current = false;
    // GRAYSON-LIGHTER-NIGHT-001: on a lighter last night he took TRAIN's SHORT (REDUCED) form; a linked SHORT has its
    // own START SHORT in MY PROGRAMME, so the plain choice stays.
    const lighterShort = !active && activeDay ? getLighterLift(activeDay.id)?.form === "REDUCED" : false;
    if (!variantChosenRef.current) setChosenVariant(
      !active && destination === "RECOVERY"
        ? "RECOVERY"
        : lighterShort || rough?.variant === "REDUCED" ? "REDUCED"
        : suggestion.variant === "RESET"
          ? "STANDARD"
          : suggestion.variant,
    );
    if (active) {
      if (draftSessionRef.current !== active.id) {
        draftSessionRef.current = active.id;
        try {
          const raw = JSON.parse(localStorage.getItem(`beyond:gym-draft:${active.id}`) ?? "{}");
          const restored: Record<string, SetInputState> = {};
          if (raw && typeof raw === "object") for (const [key, value] of Object.entries(raw)) {
            if (!value || typeof value !== "object") continue;
            const v = value as Record<string, unknown>;
            if (typeof v.weight !== "string" || typeof v.reps !== "string") continue;
            restored[key] = { weight: v.weight, reps: v.reps,
              setKind: v.setKind === "WARMUP" || v.setKind === "DROP" || v.setKind === "FAILURE" ? v.setKind : "WORKING",
              repsInReserve: typeof v.repsInReserve === "string" && /^(?:[0-9]|10)?$/.test(v.repsInReserve) ? v.repsInReserve : "" };
          }
          setInputs(restored);
        } catch { setInputs({}); }
      }
      setSets(await getPerformedSets(active.id));
      await loadExerciseAdvisory(active);
    } else {
      setSessionExercises(null);
      setSupersets([]);
      setSets([]);
      setProgressionSuggestions({});
      setLastPerformedSets({});
      setLastLoadedIds(new Set());
      setRecentSubstitutions({});
      if (draftSessionRef.current) {
        try {
          localStorage.removeItem(`beyond:gym-draft:${draftSessionRef.current}`);
          localStorage.removeItem(`beyond:rest-adjusted:${draftSessionRef.current}`);
        } catch { /* Storage may be unavailable. */ }
        draftSessionRef.current = null;
      }
      setInputs({});
      // TRAIN-003 (Performance Brief): loaded only pre-workout — read-only
      // derived intelligence, never consulted by any command path above.
      setLastStrengthSession(await getLastStrengthSession());
      setRecentStrengthSessions(await getRecentStrengthSessions());
      setTrainHome(await getTrainHome().catch(() => null));
      setCurrentProgressionSuggestions(await getCurrentProgressionSuggestions());
    }

    setDestinationReady(true);
  }

  /**
   * Advisory only (Decision Register TRAIN, locked): loaded once per
   * session start/resume so the suggestion is visible before the user
   * logs anything, but never used to pre-fill or otherwise silently
   * change what the weight/rep inputs default to — pre-filling (item 4,
   * below) is a separate, explicit, always-editable display default, not
   * a submission.
   */
  async function loadExerciseAdvisory(activeSession: WorkoutSession) {
    if (activeSession.sessionType === "RECOVERY") {
      setSessionExercises([]);
      setSupersets([]);
      setProgressionSuggestions({});
      setLastPerformedSets({});
      setLastLoadedIds(new Set());
      setRecentSubstitutions({});
      return;
    }
    const templateId = activeSession.templateId as WorkoutTemplateId;
    const sessionType = activeSession.sessionType as "STANDARD" | "REDUCED";
    // GRAYSON-ROUTINE-EDIT-001: the routine as it was when this workout started; an edit saved since applies next time.
    // GRAYSON-WORKOUT-CHANGES-001: with today's adds, swaps and removals.
    const plan = await getWorkoutPlan(activeSession);
    const exercises = plan.today;
    setSessionExercises(exercises);
    setSupersets(todaySupersetGroups(plan.today, plan.routineBase, plan.slotOf));
    const progressionEntries = await Promise.all(
      exercises.map(async (ex) => [ex.exerciseId, await getProgressionSuggestion(templateId, sessionType, ex.exerciseId, new Date(), ex)] as const),
    );
    setProgressionSuggestions(Object.fromEntries(progressionEntries));
    const lastSetEntries = await Promise.all(
      exercises.map(async (ex) => [ex.exerciseId, await getLastPerformedSetForExercise(templateId, sessionType, ex.exerciseId)] as const),
    );
    // GRAYSON-WORKOUT-CHANGES-001: an added or swapped-in exercise with no history in this routine starts from its last
    // numbers anywhere (an editable display default, as before).
    // GRAYSON-BLOCK-CYCLE-001: a lift he accepted to start lighter this block pre-fills lighter until he logs it.
    for (const entry of lastSetEntries) {
      const ex = exercises.find((e) => e.exerciseId === entry[0]);
      if (!entry[1] || !ex) continue;
      const lighter = await blockStartWeight(ex.exerciseId, entry[1].weight, ex.incrementLbs);
      if (lighter !== null) (entry as [string, LastSetInfo | undefined])[1] = { ...entry[1], weight: lighter };
    }
    if (lastSetEntries.some(([, last]) => last === undefined)) {
      const anywhere = await getLastNumbers();
      for (const entry of lastSetEntries) {
        const last = entry[1] === undefined ? anywhere.get(entry[0]) : undefined;
        if (last) (entry as [string, LastSetInfo | undefined])[1] = { weight: last.weight, reps: last.reps, recordedAt: last.at };
      }
    }
    setLastPerformedSets(
      Object.fromEntries(lastSetEntries.filter((entry): entry is [string, LastSetInfo] => entry[1] !== undefined)),
    );
    setLastLoadedIds(new Set(exercises.map((ex) => ex.exerciseId)));
    const best = await getBestRecords();
    setBestRecords(Object.fromEntries(best.map((record) => [record.exerciseId, record])));
    const substitutionEntries = await Promise.all(
      exercises.map(async (ex) => [ex.exerciseId, await getRecentSubstitutions(ex.exerciseId)] as const),
    );
    setRecentSubstitutions(Object.fromEntries(substitutionEntries));
  }

  async function actuallyStart(template: WorkoutTemplateId = chosenTemplate, variant: SessionType = chosenVariant, programmeContext?: WorkoutSession["programmeContext"]) {
    const acknowledge = captureCommitFeedback();
    if (busy) return;
    setBusy(true);
    try {
      const activeDay = await ensureActiveDay();
      const receipt = { changed: false };
      const started = await startWorkout(
        activeDay.id,
        variant === "RECOVERY" ? null : template,
        variant,
        { overrideConfirmed: true, receipt, ...(programmeContext ? { programmeContext } : {}) },
      );
      if (receipt.changed) acknowledge("MEDIUM");
      // L12 AROUND IT: the sore area's exercises are left out of a workout started on a covered day (each one a plain
      // "Removed from today's workout" he can add back); the rest stays at full weight.
      // Only on a new session: a repeated or stale START returns the existing one, and what he added back stays.
      // If leaving out fails, the workout still opens and the failure is said after.
      let leaveOutError: unknown = null;
      if (receipt.changed && roughPlan?.leaveOut.length && variant !== "RECOVERY" && template) {
        await leaveOutSoreArea(started.id, roughPlan.leaveOut).catch((e: unknown) => { leaveOutError = e; });
      }
      // GRAYSON-TRAIN-LAYOUT-001: a started (or resumed) workout opens full screen.
      setLiveOpen(true); setLiveSheet(null);
      setRoutinesOpen(null);
      setSession(started);
      // startWorkout is deliberately idempotent across the whole app: a
      // repeated/stale START can return the canonical existing session.
      // Re-read its sets instead of assuming every successful return is
      // brand new, so that defensive resume path never blanks progress.
      setSets(await getPerformedSets(started.id));
      setFocusedExerciseId(null);
      setCompletionSummary(null);
      setProposal(null); setPainFor(null); setGuidanceNotes([]);
      await loadExerciseAdvisory(started);
      if (leaveOutError) reportOperationFailure(leaveOutError);
    } catch (error) {
      reportOperationFailure(error);
    } finally {
      setBusy(false);
    }
  }

  async function handleStart(template: WorkoutTemplateId = chosenTemplate, variant: SessionType = chosenVariant, programmeContext?: WorkoutSession["programmeContext"]) {
    if (busy) return;
    if (variant === "STANDARD") {
      guard(capacity, () => actuallyStart(template, variant, programmeContext));
    } else {
      await actuallyStart(template, variant, programmeContext);
    }
  }

  /**
   * GRAYSON-ONE-OFF-001 (review of #734): TODAY's START. TRAIN may still hold an earlier read (it stays mounted), so
   * this reads capacity, any open workout and the plan afresh, then starts through the same RED gate as TRAIN's own
   * START. An open workout is resumed, never doubled; a sequence that needs review isn't started (TRAIN shows why).
   */
  async function startFromToday(kind: "START_PLANNED" | "START_PLANNED_REDUCED" | "START_EMPTY") {
    if (!(await refresh(false))) return;
    if (await getActiveWorkoutSession()) return;
    const day = await getActiveDay();
    const checkIn = day ? await getLatestCheckIn(day.id) : undefined;
    const fresh = checkIn ? deriveCapacity(checkIn).capacity : null;
    if (kind === "START_EMPTY") { guard(fresh, () => actuallyStart("", "STANDARD")); return; }
    const view = await getProgrammeView();
    if (view.sequence && view.sequence.status !== "READY") return;
    // GRAYSON-WEEK-PLAN-001: the week plan's routine for today first (an empty workout is "").
    const weekPlanned = view.revision.programme?.mode === "WEEK_PLAN" ? view.planned.templateId : null;
    const baseTemplate = weekPlanned ?? (view.sequence?.nextMember ? view.sequence.nextMember.templateId : await suggestTemplateForNextWorkout());
    // L12: TODAY's row names the rough week's HOME form or REPEAT LAST WEEK's routine, so its START starts that one.
    const template = (await getRoughWeekPlan(baseTemplate).catch(() => null))?.templateId ?? baseTemplate;
    const variant = kind === "START_PLANNED" ? "STANDARD" : "REDUCED";
    templateChosenRef.current = true; variantChosenRef.current = true;
    setChosenTemplate(template); setChosenVariant(variant);
    if (variant === "STANDARD") guard(fresh, () => actuallyStart(template, variant));
    else await actuallyStart(template, variant);
  }

  async function handleQuickCheckIn() {
    const acknowledge = captureCommitFeedback();
    if (busy) return;
    setBusy(true);
    try {
      const activeDay = await ensureActiveDay();
      await submitCheckIn(activeDay.id, quickCheckInValues);
      acknowledge("MEDIUM");
      await refresh();
    } catch (error) {
      reportOperationFailure(error);
    } finally {
      setBusy(false);
    }
  }

  async function handleSetPlannedWork(planned: boolean) {
    const acknowledge = captureCommitFeedback();
    if (busy) return;
    setBusy(true);
    try {
      const activeDay = await ensureActiveDay();
      await setPlannedWork(activeDay.id, planned);
      acknowledge("LIGHT");
      setPlannedWorkOpen(false);
      await refresh();
    } catch (error) {
      reportOperationFailure(error);
    } finally {
      setBusy(false);
    }
  }

  function inputKey(exerciseId: string, setNumber: number): string {
    return `${exerciseId}#${setNumber}`;
  }

  /**
   * GRAYSON-SUPERSETS-001 (PR B): DO NEXT / DO LAST in the exercise list. Today's order only; the list stays open with
   * "Moved Leg Press to the end." and UNDO. A move the app refuses says why on that line and changes nothing.
   */
  async function handleMove(exerciseId: string, place: MovePlace, currentId: string) {
    if (!session || busy) return;
    const name = activeExercises.find((e) => e.exerciseId === exerciseId)?.name ?? "That exercise";
    setBusy(true); setMoveNote(null);
    try {
      const { back } = await moveExerciseInSession(session.id, exerciseId, place, currentId);
      await loadExerciseAdvisory(session);
      setMoveUndo({ exerciseId, back, line: place === "LAST" ? `Moved ${name} to the end.` : `Moved ${name} up next.` });
      moveUndoFocus.current = true;
    } catch (error) {
      setMoveNote(error instanceof Error ? error.message.replace(/^[A-Z_]+: /, "") : "That move couldn't be saved. Nothing changed.");
    } finally {
      setBusy(false);
    }
  }
  async function undoMove() {
    if (!session || !moveUndo || busy) return;
    const { exerciseId, back } = moveUndo;
    setBusy(true); setMoveUndo(null);
    try {
      await moveExerciseBack(session.id, exerciseId, back);
      await loadExerciseAdvisory(session);
      setMoveNote("Order put back.");
    } catch (error) {
      setMoveNote(error instanceof Error ? error.message.replace(/^[A-Z_]+: /, "") : "That couldn't be undone. Nothing changed.");
    } finally {
      setBusy(false);
    }
  }

  function reportOperationFailure(error: unknown) {
    // A command or a subsequent read may have failed. Never offer an
    // automatic write replay: reconcile canonical state first.
    setLiveSheet(null);
    setChangeSheet(null);
    setReadError(`The operation could not finish updating the screen. Read the saved workout before trying again. ${describeError(error, "Workout information is temporarily unavailable.")}`);
  }

  /**
   * Item 4/5: what a set's inputs should show by default — the previous
   * set of the SAME exercise already logged this session, else what was
   * logged last time this exercise was trained in this exact context,
   * else nothing (a true first-ever set genuinely has no basis to
   * suggest, so it stays empty rather than showing a 0 that could be
   * mistaken for an already-recorded value). GRAYSON-POLISH-001 R7: a
   * barbell lift's first-ever set starts at the bar (see suggestedDisplay);
   * it's only where the weight box starts, not a progression step.
   */
  function suggestedInputFor(exerciseId: string, setNumber: number): LastSetInfo | undefined {
    const prevInSession = sets.find(
      (s) => s.exerciseId === exerciseId && s.setNumber === setNumber - 1 && isWorkingSet(s) && s.setKind !== "DROP",
    );
    if (prevInSession) return { weight: prevInSession.weight, reps: prevInSession.reps };
    return lastPerformedSets[exerciseId];
  }

  function suggestedDisplay(exerciseId: string, setNumber: number): SetInputState {
    const suggestion = suggestedInputFor(exerciseId, setNumber);
    if (suggestion) return { weight: String(suggestion.weight), reps: String(suggestion.reps) };
    return { weight: barbellIds.has(exerciseId) && lastLoadedIds.has(exerciseId) ? String(BAR_LBS) : "", reps: "" };
  }

  function getInputDisplay(exerciseId: string, setNumber: number): SetInputState {
    return inputs[inputKey(exerciseId, setNumber)] ?? suggestedDisplay(exerciseId, setNumber);
  }

  // Merge into the latest state, not this render's copy, so a late handler (a blur from a focus
  // change, for one) never writes an older copy of the other field back.
  function patchInput(exerciseId: string, setNumber: number, patch: Partial<SetInputState>) {
    const key = inputKey(exerciseId, setNumber);
    const fallback = suggestedDisplay(exerciseId, setNumber);
    setInputs((prev) => {
      const next = { ...prev, [key]: { ...(prev[key] ?? fallback), ...patch } };
      if (session) try { localStorage.setItem(`beyond:gym-draft:${session.id}`, JSON.stringify(next)); } catch { /* Recording still works without draft storage. */ }
      return next;
    });
  }

  function adjustWeight(exerciseId: string, setNumber: number, deltaLbs: number) {
    const current = getInputDisplay(exerciseId, setNumber);
    const next = Math.max(0, (Number(current.weight) || 0) + deltaLbs);
    patchInput(exerciseId, setNumber, { weight: String(next) });
  }

  function adjustReps(exerciseId: string, setNumber: number, delta: number) {
    const current = getInputDisplay(exerciseId, setNumber);
    const next = Math.max(0, (Number(current.reps) || 0) + delta);
    patchInput(exerciseId, setNumber, { reps: String(next) });
  }

  /** GRAYSON-WORKOUT-CHANGES-001: after an add, swap or removal, re-read today's plan and go to the exercise placed. */
  async function afterWorkoutChange(focusExerciseId: string | null) {
    const current = (await getActiveWorkoutSession()) ?? null;
    setSession(current);
    if (!current) return;
    setSets(await getPerformedSets(current.id));
    await loadExerciseAdvisory(current);
    setFocusedExerciseId(focusExerciseId);
    // Focus goes to the exercise now on screen, after a removal too (review of #732).
    requestAnimationFrame(() => exerciseHeadingRef.current?.focus({ preventScroll: true }));
  }

  async function refreshSession() {
    setSession((await getActiveWorkoutSession()) ?? null);
  }

  /**
   * TRAIN-WAVE-A (Set Commit Choreography, 2026-09-02): committing a set
   * automatically starts rest — used by handleLogSet, the path that commits a set
   * (handleSkipSet does not: skipping isn't "doing a set," nothing to
   * rest from).
   */
  async function startRestAfterCommit(exerciseId: string, recorded: readonly PerformedSet[], round: RoundNext | null = null) {
    if (!session) return;
    // REST-MEMORY-001: the rest you settled on for this exercise last time, else the default.
    // GRAYSON-ROUTINE-EDIT-001: the routine's rest is where it starts, until a ± in this workout moves it.
    // GRAYSON-SUPERSETS-001 (PR A): inside a superset round, 30 seconds to the partner; a ± on it teaches no exercise.
    const inRound = round?.kind === "PARTNER";
    const start = inRound ? SUPERSET_ROUND_REST_SECONDS : restStartSeconds(exerciseId, activeExercises.find((ex) => ex.exerciseId === exerciseId)?.restSeconds, restAdjustedRef.current.has(exerciseId));
    restExerciseRef.current = inRound ? null : exerciseId;
    restNextExerciseRef.current = round?.exerciseId ?? null;
    restStartRef.current = start;
    await startRest(session.id, start);
    const now = Date.now();
    // The ticking effect below only advances `nowTick` once its 1s
    // interval fires, which would leave the very first render of a fresh
    // rest reading against a stale `nowTick` (however old it was before
    // this rest started) for up to a second — set it fresh here too so
    // the initial countdown is correct immediately, not after a beat.
    setNowTick(now);
    const current = (await getActiveWorkoutSession()) ?? null;
    setSession(current);
    // GRAYSON-REST-ALERT-001: hand the Bridge this rest's end and the set after it; after the last set there's no rest
    // to alert, so it ends whatever the Bridge was holding.
    restNextRef.current = restNextSet(round?.exerciseId ?? exerciseId, recorded);
    if (current?.activeRestEndsAt && restNextRef.current) restAlert.rest(current.id, current.activeRestEndsAt, restNextRef.current);
    else restAlert.end();
  }

  /** GRAYSON-SUPERSETS-001 (PR A): the superset group an exercise is in today, in today's order, or null. */
  function supersetGroupOf(exerciseId: string) {
    const ids = supersets.find((group) => group.includes(exerciseId));
    if (!ids) return null;
    return ids.flatMap((id) => activeExercises.filter((ex) => ex.exerciseId === id));
  }
  /** Working set numbers logged (skipped ones count as done), from a list of sets. */
  function loggedIn(recorded: readonly PerformedSet[]) {
    return (exerciseId: string) => new Set(recorded.filter((x) => x.exerciseId === exerciseId && x.setKind !== "WARMUP" && x.setKind !== "DROP").map((x) => x.setNumber));
  }
  /** GRAYSON-SUPERSETS-001 (PR A): what a superset brings up after this set, from the sets as they now stand. */
  function supersetNext(exerciseId: string, setNumber: number, recorded: readonly PerformedSet[]): RoundNext | null {
    const group = supersetGroupOf(exerciseId);
    return group ? afterSupersetSet(group, loggedIn(recorded), exerciseId, setNumber) : null;
  }
  /**
   * Brings the exercise a superset chose on screen, and its name into focus (as NEXT EXERCISE does). Once the group is
   * done, plan order again: the first exercise with sets left, as after any exercise's last set.
   */
  function bringUp(round: RoundNext | null, exerciseId: string, recorded: readonly PerformedSet[]) {
    if (round) {
      setFocusedExerciseId(round.exerciseId);
      requestAnimationFrame(() => exerciseHeadingRef.current?.focus());
      return;
    }
    const group = supersetGroupOf(exerciseId);
    if (group && group.every((ex) => nextSetDue(ex, loggedIn(recorded)(ex.exerciseId)) === null)) {
      setFocusedExerciseId(null);
      requestAnimationFrame(() => exerciseHeadingRef.current?.focus());
    }
  }

  /**
   * GRAYSON-REST-ALERT-001: the set after this rest, as TRAIN would log it: this exercise's next open set, else the
   * first open set of the workout. `use` is a weight he's just accepted for one set (USE on a proposal). Null after
   * the last set.
   */
  function restNextSet(exerciseId: string, recorded: readonly PerformedSet[], use?: { exerciseId: string; setNumber: number; weight: number }): RestNextSet | null {
    const done = new Set(recorded.filter((x) => x.setKind !== "WARMUP" && x.setKind !== "DROP").map((x) => `${x.exerciseId}#${x.setNumber}`));
    const order = [...activeExercises.filter((ex) => ex.exerciseId === exerciseId), ...activeExercises.filter((ex) => ex.exerciseId !== exerciseId)];
    for (const ex of order) {
      for (let n = 1; n <= ex.sets; n++) {
        if (done.has(`${ex.exerciseId}#${n}`)) continue;
        // The prefill from the fresh list of sets, not this render's (which doesn't hold the set just logged yet).
        const prev = recorded.find((x) => x.exerciseId === ex.exerciseId && x.setNumber === n - 1 && isWorkingSet(x) && x.setKind !== "DROP");
        const fallback = prev ? { weight: String(prev.weight), reps: String(prev.reps) } : suggestedDisplay(ex.exerciseId, n);
        const display = inputs[inputKey(ex.exerciseId, n)] ?? fallback;
        if (display.setKind === "WARMUP" || display.setKind === "DROP") continue;
        const weight = use && use.exerciseId === ex.exerciseId && use.setNumber === n ? use.weight : Number(display.weight) || 0;
        return { name: subs[ex.exerciseId] || ex.name, setNumber: n, total: ex.sets, weight,
          reps: isTimed(ex) ? 0 : Number(display.reps) || 0, ...(isTimed(ex) ? { holdSec: targetSecOf(ex) } : {}) };
      }
    }
    return null;
  }

  /** GRAYSON-REST-ALERT-001: a tap changed the set after a running rest (USE, SKIP): the Bridge gets the new line. */
  function resendRestAlert(next: RestNextSet | null) {
    if (!session?.activeRestEndsAt || !restAlert.live()) return;
    const was = restNextRef.current;
    restNextRef.current = next;
    if (JSON.stringify(was) === JSON.stringify(next)) return;
    if (next) restAlert.rest(session.id, session.activeRestEndsAt, next);
    else restAlert.end();
  }

  async function handleLogSet(exerciseId: string, setNumber: number, heldSec?: number) {
    if (busy || setWriteRef.current || !session) return;
    const display = getInputDisplay(exerciseId, setNumber);
    const weight = Number(display.weight) || 0;
    // GRAYSON-SET-TYPES-001: a timed exercise logs seconds held (from DONE, or typed), not reps.
    const timed = isTimed(activeExercises.find((ex) => ex.exerciseId === exerciseId) ?? {});
    const durationSec = timed ? heldSec ?? Number(display.durationSec) : undefined;
    if (timed && (!Number.isInteger(durationSec) || durationSec! < 1 || durationSec! > 3600)) {
      setLogSetNotice({ key: inputKey(exerciseId, setNumber), message: "Tap START, or type the seconds you held it." });
      return;
    }
    const reps = timed ? 0 : Number(display.reps) || 0;
    // Drop 1.6a: an empty or zero-rep LOG asks for reps instead of saving "0 lb x 0".
    if (!timed && (!Number.isInteger(reps) || reps < 1)) {
      setLogSetNotice({ key: inputKey(exerciseId, setNumber), message: TRAIN_REPS_REQUIRED });
      return;
    }
    setLogSetNotice(null);
    setWriteRef.current = true;
    setBusy(true);
    let committed = false;
    try {
      // GRAYSON-SET-TYPES-001: a drop set follows the newest logged set of this exercise above it.
      const parent = display.setKind === "DROP" ? dropParentFor(exerciseId) : undefined;
      const dropOf = parent?.id;
      if (display.setKind === "DROP" && !dropOf) throw new Error("SET_DROP_INVALID: A drop set follows a logged set of this exercise. Log that first.");
      // A drop shares its parent's number, so this slot stays open for the next working set. No rest before it.
      if (parent && session.activeRestEndsAt) { await skipRest(session.id); restAlert.end(); restNextExerciseRef.current = null; }
      await logSet(session.beyondDayId, session.id, exerciseId, parent?.setNumber ?? setNumber, weight, reps, subs[exerciseId] || undefined, { setKind: display.setKind ?? "WORKING", ...(dropOf ? { dropOf } : {}), ...(durationSec !== undefined ? { durationSec } : {}), ...(display.setKind !== "WARMUP" && display.setKind !== "FAILURE" && display.repsInReserve ? { repsInReserve: Number(display.repsInReserve) } : {}) });
      committed = true;
      haptic("SET_LOGGED");
      const fresh = await getPerformedSets(session.id);
      setSets(fresh);
      setJustLoggedKey(inputKey(exerciseId, setNumber));
      if (timed) setProposal(null); else offerProposal(exerciseId, weight, reps, display, fresh);
      if (parent) {
        // The slot stays open for the next working set, so its picker goes back to Working.
        patchInput(exerciseId, setNumber, { setKind: "WORKING" });
        // GRAYSON-SUPERSETS-001 (PR A): after a drop, the partner comes up again with the round's rest; a drop that
        // ends a round skips the round's rest, so the next round starts straight away.
        const round = supersetNext(exerciseId, parent.setNumber, fresh);
        if (round?.kind === "PARTNER") await startRestAfterCommit(exerciseId, fresh, round);
        else await refreshSession();
        bringUp(round, exerciseId, fresh);
      } else if (display.setKind !== "WARMUP") {
        // GRAYSON-SUPERSETS-001 (PR A): in a superset, the next exercise of the round comes up by itself.
        const round = supersetNext(exerciseId, setNumber, fresh);
        await startRestAfterCommit(exerciseId, fresh, round);
        bringUp(round, exerciseId, fresh);
      }
    } catch (error) {
      if (committed) setReadError(`Your set was recorded. Refresh the workout before continuing. ${describeError(error, "Updated workout information is unavailable.")}`);
      else setReadError(`Could not confirm set recording. Read the saved workout before trying again. ${describeError(error, "Workout information is temporarily unavailable.")}`);
    } finally {
      setWriteRef.current = false;
      setBusy(false);
    }
  }


  /**
   * GRAYSON-SET-TYPES-001: the live drop sets under a set number. Drops share their set's number, so they stay put
   * when that set is fixed (a new row, a new id) or removed (review of #748).
   */
  function dropsAt(exerciseId: string, setNumber: number) {
    return sets.filter((d) => d.setKind === "DROP" && d.exerciseId === exerciseId && d.setNumber === setNumber).sort(compareSetOrder);
  }
  function dropRows(ex: ExercisePrescription, setNumber: number) {
    return dropsAt(ex.exerciseId, setNumber).map((d) => <div key={d.id} className="train-drop-row" data-drop-row>
      <p className="meta" style={{ margin: 0 }} data-set-kind="DROP">drop — {d.durationSec !== undefined ? `held ${formatHold(d.durationSec)}` : `${d.weight} lb x ${d.reps}`}</p>
      <button type="button" className="btn-secondary train-set-fix" aria-label={`Fix the drop set after set ${setNumber}`} disabled={busy}
        onClick={() => setFixingSetId(d.id)}>FIX</button>
      {fixingSetId === d.id && <SetFixSheet target={{ set: d }} exerciseName={ex.name}
        onDone={(done) => { setFixingSetId(null); liveFixUndo.show(done); void refresh(true); }} onCancel={() => setFixingSetId(null)} />}
    </div>);
  }

  /** GRAYSON-SET-TYPES-001: the newest logged working or failure set of an exercise (a drop's parent). */
  function dropParentFor(exerciseId: string) {
    return [...sets].filter((s) => s.exerciseId === exerciseId && !s.skipped && s.setKind !== "WARMUP" && s.setKind !== "DROP").sort(compareSetOrder).at(-1);
  }

  /** ADD DROP: one tap logs a lighter set straight after this one (same reps), and the rest timer is skipped. */
  async function handleAddDrop(parent: PerformedSet, incrementLbs: number) {
    if (busy || setWriteRef.current || !session) return;
    setWriteRef.current = true; setBusy(true);
    try {
      if (session.activeRestEndsAt) { await skipRest(session.id); restAlert.end(); restNextExerciseRef.current = null; }
      await logSet(session.beyondDayId, session.id, parent.exerciseId, parent.setNumber, dropWeight(parent.weight, incrementLbs), parent.reps,
        parent.substitutedName, { setKind: "DROP", dropOf: parent.id });
      feedback("LIGHT");
      const fresh = await getPerformedSets(session.id);
      setSets(fresh);
      // GRAYSON-SUPERSETS-001 (PR A): as a drop from the set picker: the partner comes up again with the round's rest;
      // a drop that ends a round starts the next round straight away.
      const round = supersetNext(parent.exerciseId, parent.setNumber, fresh);
      if (round?.kind === "PARTNER") await startRestAfterCommit(parent.exerciseId, fresh, round);
      else await refreshSession();
      bringUp(round, parent.exerciseId, fresh);
    } catch (error) {
      reportOperationFailure(error);
    } finally {
      setWriteRef.current = false; setBusy(false);
    }
  }

  async function handleAdjustRest(deltaSeconds: number) {
    if (!session) return;
    try {
      await adjustRest(session.id, deltaSeconds);
      rememberRestAdjustment(restExerciseRef.current, deltaSeconds, restStartRef.current ?? undefined);
      // The next ± builds on this one; later sets of this exercise start from the remembered length.
      if (restStartRef.current !== null) restStartRef.current += deltaSeconds;
      if (restExerciseRef.current) {
        restAdjustedRef.current.add(restExerciseRef.current);
        try { localStorage.setItem(`beyond:rest-adjusted:${session.id}`, JSON.stringify([...restAdjustedRef.current])); } catch { /* Storage may be unavailable. */ }
      }
      const current = (await getActiveWorkoutSession()) ?? null;
      setSession(current);
      // GRAYSON-REST-ALERT-001: a new end (or a rest taken past zero, which ends it), with the set after it read fresh:
      // he may have changed that set's weight during the rest, the rest may have started from the lock screen, or this
      // page may not have sent the rest yet after a reload.
      restNextRef.current = current?.activeRestEndsAt ? restNextSet(restNextExerciseRef.current ?? restExerciseRef.current ?? focusedExerciseId ?? "", sets) : null;
      if (current?.activeRestEndsAt && restNextRef.current) restAlert.rest(current.id, current.activeRestEndsAt, restNextRef.current);
      else restAlert.end();
    } catch (error) {
      reportOperationFailure(error);
    }
  }

  async function handleSkipRest() {
    if (!session) return;
    try {
      await skipRest(session.id);
      restAlert.end();
      restNextRef.current = null;
      restNextExerciseRef.current = null;
      await refreshSession();
    } catch (error) {
      reportOperationFailure(error);
    }
  }

  /** GRAYSON-TRAIN-GUIDED-001: after a set is recorded, one proposal only when the evidence is clear; else quiet. */
  function offerProposal(exerciseId: string, weight: number, reps: number, display: SetInputState, recorded: readonly { exerciseId: string; setNumber: number; setKind?: string }[]) {
    const exercise = activeExercises.find((ex) => ex.exerciseId === exerciseId);
    if (!exercise) { setProposal(null); return; }
    const done = new Set(recorded.filter((x) => x.exerciseId === exerciseId && x.setKind !== "WARMUP" && x.setKind !== "DROP").map((x) => x.setNumber));
    const next = Array.from({ length: exercise.sets }, (_, i) => i + 1).find((n) => !done.has(n)) ?? null;
    const found = deriveSetProposal({
      exerciseName: exercise.name, range: { low: exercise.repRangeLow, high: exercise.repRangeHigh }, incrementLbs: exercise.incrementLbs,
      weight, reps, repsInReserve: display.repsInReserve ? Number(display.repsInReserve) : undefined, warmup: display.setKind === "WARMUP",
      bodyweightForm: session?.programmeContext?.form === "HOME", nextSetNumber: next,
    });
    setProposalWhy(false);
    setProposal(found ? { ...found, exerciseId, exerciseName: exercise.name } : null);
  }
  function answerProposal(use: boolean) {
    if (!proposal) return;
    if (use) {
      patchInput(proposal.exerciseId, proposal.nextSetNumber, { weight: String(proposal.to) });
      resendRestAlert(restNextSet(restNextExerciseRef.current ?? restExerciseRef.current ?? proposal.exerciseId, sets, { exerciseId: proposal.exerciseId, setNumber: proposal.nextSetNumber, weight: proposal.to }));
    }
    setGuidanceNotes((notes) => [...notes, { kind: "PROPOSAL", exerciseName: proposal.exerciseName, line: proposal.line, choice: use ? "USED" : "KEPT" }]);
    setProposal(null);
  }
  /** Pain or a safety concern: stop this movement now; skipping its remaining sets is his choice. No diagnosis. */
  async function stopForPain(exerciseId: string, skipRest: boolean) {
    const exercise = activeExercises.find((ex) => ex.exerciseId === exerciseId);
    if (!exercise || !session) { setPainFor(null); return; }
    let skipped = 0;
    if (skipRest) {
      const done = new Set(sets.filter((x) => x.exerciseId === exerciseId && x.setKind !== "WARMUP" && x.setKind !== "DROP").map((x) => x.setNumber));
      for (let n = 1; n <= exercise.sets; n++) if (!done.has(n) && await handleSkipSet(exerciseId, n)) skipped += 1;
    }
    setGuidanceNotes((notes) => [...notes, skipRest ? { kind: "STOPPED", exerciseName: exercise.name, skipped } : { kind: "NOTED", exerciseName: exercise.name }]);
    setProposal((p) => p?.exerciseId === exerciseId ? null : p);
    setPainFor(null);
  }

  async function handleSkipSet(exerciseId: string, setNumber: number): Promise<boolean> {
    if (busy || setWriteRef.current || !session) return false;
    setWriteRef.current = true;
    setBusy(true);
    // A proposal for the set being skipped has nothing left to apply to.
    setProposal((p) => p?.exerciseId === exerciseId && p.nextSetNumber === setNumber ? null : p);
    try {
      await skipSet(session.beyondDayId, session.id, exerciseId, setNumber);
      const fresh = await getPerformedSets(session.id);
      setSets(fresh);
      resendRestAlert(restNextSet(restNextExerciseRef.current ?? restExerciseRef.current ?? exerciseId, fresh));
      return true;
    } catch (error) {
      reportOperationFailure(error);
      return false;
    } finally {
      setWriteRef.current = false;
      setBusy(false);
    }
  }

  /**
   * P4 (restrained completion state): captures the facts BEFORE refresh()
   * clears session/sets/progressionSuggestions — everything here is a real
   * fact about the session that just ended, nothing inferred or "learned."
   * durationMinutes comes from session.startedAt (known) and the current
   * time (now) — reliably available without needing a separate timer
   * feature, and is passed through to completeWorkout so it's actually
   * persisted on the WORKOUT_COMPLETED event, not just displayed once.
   * advisoryChanges re-queries getProgressionSuggestion AFTER completing —
   * once the session's status is no longer ACTIVE, its own just-logged
   * sets become visible to that query (trainQueries.ts filters out ACTIVE
   * sessions), so this genuinely reflects what changed, not a guess.
   */
  async function handleCompleteWorkout(status: "COMPLETED" | "PARTIAL") {
    const acknowledge = captureCommitFeedback();
    if (busy || !session) return;
    setFinishHoldHint(false);
    setBusy(true);
    try {
      const sessionType = session.sessionType as SessionType;
      const templateId = session.templateId as WorkoutTemplateId;
      const startedAtMs = new Date(session.startedAt).getTime();
      const endedAt = new Date();
      const durationMinutes = Number.isFinite(startedAtMs)
        ? Math.max(0, Math.round((endedAt.getTime() - startedAtMs) / 60000))
        : null;
      const exercisesTouched = new Set(sets.filter(isWorkingSet).map((s) => s.exerciseId)).size;
      const setsLogged = sets.filter(isWorkingSet).length;
      const setsSkipped = sets.filter((s) => s.skipped).length;
      const bodyAreas = describeTemplateSummary(activeExercises).bodyAreas;
      const beforeSuggestions = progressionSuggestions;
      const volumeLbs = workoutVolumeLbs(sets);
      const exerciseName = (id: string) => activeExercises.find((ex) => ex.exerciseId === id)?.name ?? id;
      const records = [...sets]
        .sort(byLoggedOrder)
        .flatMap((s) => {
          const record = sessionRecords.get(s.id);
          return record ? [`${exerciseName(s.exerciseId)}: ${describePersonalRecord(record).replace("NEW PR — ", "")}`] : [];
        });

      await completeWorkout(session.beyondDayId, session.id, sessionType, status, durationMinutes ?? undefined);
      restAlert.end();

      acknowledge("HEAVY");

      // Polish audit R3: the recap's own comparison decides whether an earlier session of this routine exists.
      const firstOfRoutine = await getWorkoutRecap(session.id).then((recap) => recap !== null && recap.previousStartedAt === null, () => false);

      const advisoryChanges: CompletionSummary["advisoryChanges"] = [];
      if (sessionType === "STANDARD" || sessionType === "REDUCED") {
        for (const ex of activeExercises) {
          const before = beforeSuggestions[ex.exerciseId];
          if (!before) continue;
          const after = await getProgressionSuggestion(templateId, sessionType, ex.exerciseId, new Date(), ex);
          if (before.recommendation !== after.recommendation) {
            advisoryChanges.push({
              name: ex.name,
              before: describeRecommendationLabel(before.recommendation),
              after: describeRecommendationLabel(after.recommendation),
              up: after.recommendation === "INCREASE",
            });
          }
        }
      }

      setCompletionSummary({
        sessionId: session.id,
        status,
        sessionType,
        bodyAreas,
        exercisesTouched,
        totalExercises: activeExercises.length,
        setsLogged,
        setsSkipped,
        // GRAYSON-POLISH-001 R3: this workout was timed live, so the end card shows the time the timer ran. The
        // display rule (`plausibleWorkoutMinutes`, for fast entries) still holds in History.
        durationMinutes: liveTimedMinutes(session.startedAt, endedAt),
        nextLabel: await (async () => {
          const programme = await getProgrammeView();
          return programme.sequence?.status === "READY" && programme.sequence.nextMember
            ? `${programme.sequence.nextMember.key} · ${trainRoutineName(programme.sequence.nextMember.name)}`
            // Polish audit R3: the end card calls a routine "Workout A", as its own title does, never "Template A".
            : `Workout ${trainTemplateLabel(await suggestTemplateForNextWorkout(), customTemplates)}`;
        })(),
        advisoryChanges,
        records,
        volumeLbs,
        workoutLabel: sessionType === "RECOVERY" ? "Recovery" : templateId ? `Workout ${trainTemplateLabel(templateId, customTemplates)}` : "Workout",
        ...((sessionType === "STANDARD" || sessionType === "REDUCED") && templateId ? { routineLabel: trainTemplateLabel(templateId, customTemplates) } : {}),
        ...((sessionType === "STANDARD" || sessionType === "REDUCED") && !templateId ? { oneOff: true } : {}),
        ...(firstOfRoutine ? { firstOfRoutine: true } : {}),
      });
      // The workout is finished and saved: stop showing it now, in the same render as the end card, rather than when
      // the read below settles. A DONE tapped before then brought the finished workout and its list back for a moment
      // and, as they went, left focus nowhere. The read below finds no active workout either way.
      setSession(null);

      // DAY-ROLLOVER-001: "don't interrupt an in-progress workout, roll
      // over when it ends" — this is the "it ends" hook. Best-effort,
      // never lets a rollover-check failure block reporting the workout's
      // own real completion.
      await performDueDayRollover().catch(() => {});
      await refresh();
    } catch (error) {
      reportOperationFailure(error);
    } finally {
      setBusy(false);
    }
  }

  /**
   * Item 6: neutral wording, and only asks for confirmation when there's
   * something meaningful to lose — if nothing has been logged yet, the
   * workout effectively never started, so stopping is immediate.
   */
  function handleStopClick() {
    if (busy || !session) return;
    if (hasLoggedAnySet && !showStopConfirm) {
      setShowStopConfirm(true);
      return;
    }
    void actuallyStop();
  }

  async function actuallyStop() {
    const acknowledge = captureCommitFeedback();
    if (busy || !session) return;
    setBusy(true);
    try {
      await abandonWorkout(session.beyondDayId, session.id, session.sessionType as SessionType);
      restAlert.end();
      acknowledge("HEAVY");
      // DAY-ROLLOVER-001: see the same comment on completeWorkout's own
      // call site above — abandoning also legitimately ends the workout.
      await performDueDayRollover().catch(() => {});
      await refresh();
    } catch (error) {
      reportOperationFailure(error);
    } finally {
      setBusy(false);
    }
  }

  async function handleCompleteRecovery() {
    const acknowledge = captureCommitFeedback();
    if (busy || !session) return;
    setBusy(true);
    try {
      await completeRecoverySession(session.beyondDayId, session.id, recoveryMinutes);
      acknowledge("HEAVY");
      // DAY-ROLLOVER-001: see the same comment on completeWorkout's own call site above.
      await performDueDayRollover().catch(() => {});
      await refresh();
    } catch (error) {
      reportOperationFailure(error);
    } finally {
      setBusy(false);
    }
  }

  const hasLoggedAnySet = sets.length > 0;
  // TRAIN-CREATE-002: the operator's active custom templates appended
  // after the fixed built-in order — additional manually-selectable
  // options, never part of the Engine's own auto-suggested rotation
  // (suggestedTemplate/describeTemplateSuggestion below still describe
  // only the locked A -> B -> C -> A suggestion, unchanged).
  const templateOptions: WorkoutTemplateId[] = [...WORKOUT_TEMPLATE_ORDER, ...customTemplates.map((t) => t.id)];
  const sequenceNeedsReview = sequenceProgramme !== null && sequenceProgramme.status !== "READY" && !templateChosenRef.current;
  const activeExercises = session
    ? sessionExercises ?? exercisesFor(session.templateId as WorkoutTemplateId, session.sessionType as SessionType, customTemplates, builtInRoutines)
    : [];
  activeExercisesRef.current = activeExercises;
  // GRAYSON-TRAIN-LOCKSCREEN-001: what the LOG button would save for each working set, for the lock screen.
  const lockScreenPlanned: PlannedSet[] = activeExercises.flatMap((ex) => Array.from({ length: ex.sets }, (_, i) => {
    const display = getInputDisplay(ex.exerciseId, i + 1);
    return { exerciseId: ex.exerciseId, name: subs[ex.exerciseId] || ex.name, ...(subs[ex.exerciseId] ? { substitutedName: subs[ex.exerciseId] } : {}),
      setNumber: i + 1, total: ex.sets, weight: Number(display.weight) || 0,
      // GRAYSON-SET-TYPES-001: a timed set has no reps to repeat, so the lock screen sends him to BEYOND for it.
      reps: isTimed(ex) ? 0 : Number(display.reps) || 0, kind: display.setKind,
      ...(ex.restSeconds !== undefined && !restAdjustedRef.current.has(ex.exerciseId) ? { restSeconds: ex.restSeconds } : {}) };
  }).filter((p) => p.kind !== "WARMUP" && p.kind !== "DROP").map(({ kind: _kind, ...p }) => p));
  const lockScreen = useLockScreenSets({ session, sets, planned: lockScreenPlanned, onApplied: async () => { await refresh(true); } });
  const variantSuggestion = suggestSessionVariant(capacity, shortSleep);
  const plannedExercises = exercisesFor(
    chosenTemplate,
    chosenVariant === "RECOVERY" ? "STANDARD" : chosenVariant,
    customTemplates,
    builtInRoutines,
  );
  // GRAYSON-BLOCK-CYCLE-001: a light week shows (and starts) fewer sets of the same exercises.
  const lightExercises = blockView?.lightToday ? applyLightWeek(plannedExercises, blockView.settings) : plannedExercises;
  // L12 AROUND IT: the preview leaves out what the start will (never every exercise).
  const aroundExercises = lightExercises.filter((exercise) => !roughLeaveOut.has(exercise.exerciseId));
  const suggestedExercises = aroundExercises.length ? aroundExercises : lightExercises;
  const suggestedSummary = describeTemplateSummary(suggestedExercises);
  const estimatedMinutes = estimateWorkoutMinutes(suggestedExercises, restSecondsFor);

  async function openCalibrationPreview() {
    const exercise = suggestedExercises[0];
    if (!exercise || chosenVariant === "RECOVERY") return;
    setCalibrationPreview({ exercise });
    try {
      const [lastSet, cues] = await Promise.all([
        getLastPerformedSetForExercise(chosenTemplate, chosenVariant, exercise.exerciseId),
        getExerciseCues(),
      ]);
      setCalibrationPreview((current) => current?.exercise.exerciseId === exercise.exerciseId
        ? { exercise, ...(lastSet ? { lastSet } : {}), ...(cues.get(exercise.exerciseId) ? { cue: cues.get(exercise.exerciseId)! } : {}) }
        : current);
    } catch (error) {
      setCalibrationPreview((current) => current?.exercise.exerciseId === exercise.exerciseId
        ? { exercise, readError: describeError(error, "Could not read prior performance.") }
        : current);
    }
  }
  // TRAIN-003 (Performance Brief): pure aggregation of already-fetched
  // state, recomputed on every render — no separate query/state needed.
  const progressionCounts = summarizeProgressionSuggestions(currentProgressionSuggestions);

  // CLEANUP-002: gym mode's "Last set" line — the session's most recent set (the same one
  // undoLastSet would undo), with its PR wording when it was a record.


  // GRAYSON-TRAIN-LAYOUT-001: HIDE goes to TRAIN's list with the workout still running; RESUME WORKOUT comes back.
  const exitLive = useCallback(() => {
    setLiveOpen(false);
    setLiveSheet(null);
    requestAnimationFrame(() => resumeButtonRef.current?.focus());
  }, []);

  /**
   * GRAYSON-TRAIN-LAYOUT-001: after a fix from a set row. Removing the set just logged also ends the rest it started,
   * as UNDO did (the input is then ready for that set again); a correction keeps its slot and its rest.
   */
  async function afterLiveFix(fixed: PerformedSet) {
    setProposal((previous) => previous?.exerciseId === fixed.exerciseId ? null : previous);
    const wasNewest = [...sets].sort(compareSetOrder).at(-1)?.id === fixed.id;
    await refresh(true);
    if (!session || !wasNewest) return;
    const fresh = await getPerformedSets(session.id);
    const slotFilled = fresh.some((x) => x.exerciseId === fixed.exerciseId && x.setNumber === fixed.setNumber && (x.setKind ?? "WORKING") === (fixed.setKind ?? "WORKING"));
    const current = await getActiveWorkoutSession();
    if (!slotFilled && current?.activeRestEndsAt) { await skipRest(session.id); restAlert.end(); await refreshSession(); }
  }

  /**
   * GRAYSON-TRAIN-LAYOUT-001: this exercise's logged sets as small rows under DONE SET ("1 · 135 × 14 ✓"). Tapping a
   * row opens today's fix sheet, so fixing is one tap and routine logs stay quiet (undo shows after a fix or a removal).
   * Warm-ups and drops show in their places; a record shows its PR line.
   */
  function liveSetRows(ex: ExercisePrescription) {
    const warmUps = sets.filter((s) => s.exerciseId === ex.exerciseId && s.setKind === "WARMUP").sort(compareSetOrder);
    const logged = Array.from({ length: ex.sets }, (_, i) => i + 1).map((setNumber) => ({ setNumber,
      set: sets.find((s) => s.exerciseId === ex.exerciseId && s.setNumber === setNumber && s.setKind !== "WARMUP" && s.setKind !== "DROP") }));
    // GRAYSON-POLISH-001 R7: the row says lb, as the weight box does.
    const describe = (s: PerformedSet) => s.skipped ? "skipped" : s.durationSec !== undefined
      ? `${s.weight > 0 ? `${s.weight} lb × ` : ""}held ${formatHold(s.durationSec)}` : `${s.weight} lb × ${s.reps}`;
    const fix = (s: PerformedSet) => <SetFixSheet key={`fix-${s.id}`} target={{ set: s }} exerciseName={ex.name}
      onDone={(done) => { setFixingSetId(null); liveFixUndo.show(done); void afterLiveFix(s); }} onCancel={() => setFixingSetId(null)} />;
    if (!warmUps.length && !logged.some((l) => l.set || dropsAt(ex.exerciseId, l.setNumber).length)) return liveFixUndo.node;
    return (
      <div className="live-sets" role="group" aria-label={`${ex.name} sets logged`}>
        {warmUps.map((w) => fixingSetId === w.id ? fix(w) : (
          <button key={w.id} type="button" className="set-fix-row live-sets__row" aria-label={`Fix warm-up ${w.weight} lb × ${w.reps}`} disabled={busy}
            onClick={() => setFixingSetId(w.id)}>Warm-up · {w.weight} lb × {w.reps}</button>
        ))}
        {logged.map(({ setNumber, set }) => {
          if (!set) return dropsAt(ex.exerciseId, setNumber).length ? <div key={setNumber}>{dropRows(ex, setNumber)}</div> : null;
          // VISUAL-001: the earned flash only on the exact set this session just logged, never on a skip.
          const isEarned = !set.skipped && justLoggedKey === inputKey(ex.exerciseId, setNumber);
          return (
            <div key={setNumber}>
              {fixingSetId === set.id ? fix(set) : (
                <button type="button" className={`set-fix-row live-sets__row fade-in${isEarned ? " set-earned" : ""}`} aria-label={`Fix set ${setNumber}`} disabled={busy}
                  onClick={() => setFixingSetId(set.id)}>
                  <span className="live-sets__n">{setNumber}</span>
                  <span>{describe(set)}</span>
                  {set.setKind === "FAILURE" ? <span className="meta" data-set-kind="FAILURE">to failure</span>
                    : set.repsInReserve !== undefined && <span className="meta">{set.repsInReserve} reps left</span>}
                  {set.from === "LOCK_SCREEN" && <span className="meta" data-from-lock-screen>from lock screen</span>}
                  {!set.skipped && <ConfirmIcon size={18} />}
                </button>
              )}
              {dropRows(ex, setNumber)}
              {sessionRecords.has(set.id) && (
                // PR-CARDS-001: a quiet outlined PR tag; no sound, no vibration.
                <p className="meta-strong fade-in pr-line">
                  <span className="pr-tag">PR</span>
                  <span>{describePersonalRecord(sessionRecords.get(set.id)!).replace("NEW PR — ", "")}</span>
                </p>
              )}
            </div>
          );
        })}
        {liveFixUndo.node}
      </div>
    );
  }

  // P4 (one-handed execution mode): "current" is whichever exercise still
  // has an unlogged set, unless the lifter explicitly focused a different
  // one via the compact list. If every exercise is fully logged, "current"
  // stays on the last one so Exercise X of Y still reads sensibly while
  // COMPLETE/PARTIAL is the obvious next tap.
  function loggedSetNumbers(exerciseId: string): Set<number> {
    return new Set(sets.filter((s) => s.exerciseId === exerciseId && s.setKind !== "WARMUP" && s.setKind !== "DROP").map((s) => s.setNumber));
  }
  function isExerciseComplete(ex: { exerciseId: string; sets: number }): boolean {
    const logged = loggedSetNumbers(ex.exerciseId);
    for (let n = 1; n <= ex.sets; n++) if (!logged.has(n)) return false;
    return true;
  }
  function nextUnloggedSetNumber(ex: { exerciseId: string; sets: number }): number | null {
    const logged = loggedSetNumbers(ex.exerciseId);
    for (let n = 1; n <= ex.sets; n++) if (!logged.has(n)) return n;
    return null;
  }
  const firstIncompleteExercise = activeExercises.find((ex) => !isExerciseComplete(ex));
  const currentExercise =
    (focusedExerciseId ? activeExercises.find((ex) => ex.exerciseId === focusedExerciseId) : undefined) ??
    firstIncompleteExercise ??
    activeExercises.at(-1) ??
    null;
  const currentExerciseIndex = currentExercise
    ? activeExercises.findIndex((ex) => ex.exerciseId === currentExercise.exerciseId)
    : -1;
  const currentSetNumber = currentExercise ? nextUnloggedSetNumber(currentExercise) : null;
  const recordedSubstitution = currentExercise
    ? sets.find((set) => set.exerciseId === currentExercise.exerciseId && !set.skipped && set.substitutedName)?.substitutedName
    : undefined;
  const displayedSubstitution = recordedSubstitution || (currentExercise && currentSetNumber !== null ? subs[currentExercise.exerciseId] : undefined);
  // DECLUTTER-001: unlogged sets after the current one, shown as one line.
  let laterOpenSetCount = 0;
  if (currentExercise && currentSetNumber !== null) {
    const logged = loggedSetNumbers(currentExercise.exerciseId);
    for (let n = currentSetNumber + 1; n <= currentExercise.sets; n++) if (!logged.has(n)) laterOpenSetCount++;
  }
  // VISUAL-001 review correction: only one exercise's set rows are ever
  // mounted at a time (currentExercise, above) — the jump rail unmounts
  // the previous exercise's rows entirely and remounts whichever one is
  // selected. A justLoggedKey belonging to an exercise the lifter has
  // since navigated away from would otherwise sit there until they
  // navigate back, at which point that exercise's logged row remounts
  // fresh and replays the one-shot flash for a set that wasn't actually
  // just logged. Clearing it the moment focus leaves its owning exercise
  // — not on a timer, and independent of whether the animation itself
  // got to finish — closes that path without touching the LOG/SAME AS
  // LAST TIME/SKIP/resume guarantees, which never depended on this.
  useEffect(() => {
    if (justLoggedKey && currentExercise && !justLoggedKey.startsWith(`${currentExercise.exerciseId}#`)) {
      setJustLoggedKey(null);
    }
  }, [currentExercise, justLoggedKey]);
  // Overdrive Phase 18 (TRAIN EXECUTION UX): COMPLETE reads as the
  // expected next action only once it actually is one — mid-session it
  // sits at the same visual weight as PARTIAL/STOP (still equally
  // reachable, just not falsely promoted) and only gets full btn-primary
  // emphasis once every exercise is genuinely done. No gating: COMPLETE
  // remains callable exactly as before at any point (Engine/PARTIAL
  // semantics untouched) — this changes only which className it renders
  // with.
  const allExercisesComplete = activeExercises.length > 0 && activeExercises.every((ex) => isExerciseComplete(ex));

  // TRAIN-WAVE-A (Persistent Rest, 2026-09-02): remaining time always
  // recomputed from the absolute `activeRestEndsAt` against `nowTick`,
  // never stored as its own counter — see the state declarations above.
  const restRemainingMs = session?.activeRestEndsAt ? new Date(session.activeRestEndsAt).getTime() - nowTick : null;
  const isResting = restRemainingMs !== null;
  const restComplete = isResting && restRemainingMs <= 0;
  // GRAYSON-TRAIN-REST-001: the one-time highlight and announcement belong to the end he just reached.
  const restJustDone = restComplete && restDoneEnd !== null && restDoneEnd === session?.activeRestEndsAt;

  // GRAYSON-TRAIN-LAYOUT-001: the A · B · C choice. With an active sequence it is the sequence, in its order; without
  // one, his routines in their saved order (the built-ins, then his own).
  const sequenceKeys = sequenceProgramme?.status === "READY" ? new Map(sequenceProgramme.members.map((m) => [m.templateId, m.key])) : null;
  const pickOptions: WorkoutTemplateId[] = sequenceKeys && sequenceKeys.size ? [...sequenceKeys.keys()] : templateOptions;
  if (chosenTemplate && !pickOptions.includes(chosenTemplate)) pickOptions.push(chosenTemplate);
  const pickLabel = (t: WorkoutTemplateId) => sequenceKeys?.get(t) ?? trainTemplateLabel(t, customTemplates);
  // START's accessible name keeps what it starts ("START NEXT · B", "START WORKOUT"); its visible word is START.
  const startLabel = sequenceNeedsReview
    ? "CHOOSE A WORKOUT"
    : sequenceProgramme?.status === "READY" && sequenceProgramme.nextMember && chosenTemplate === sequenceProgramme.nextMember.templateId
      ? chosenVariant === "RECOVERY" ? "START RECOVERY" : `START NEXT · ${sequenceProgramme.nextMember.key}`
      : "START WORKOUT";
  // TDP-2: today's planned run leads the card on a day with no lift, or once the lift is done, so START opens it. A
  // routine he taps takes the card back; a rough week and a RECOVERY suggestion keep it as they do now.
  const cardioWeekLine = cardioWeek && cardioWeek.sessions > 0 && <p className="meta" data-cardio-week>This week. {describeCardioWeek(cardioWeek)}.</p>;
  const leading = besideLift?.leads && !liftPicked && (besideLift.cardio || runInfo?.canStart) && chosenVariant !== "RECOVERY" && !roughPlan?.today?.plan ? besideLift : null;
  const besideCardio = Boolean(besideLift && weekPlanCardio(besideLift.also));
  const besideMinutes = besideLift?.cardio ? `about ${Math.round(runningTotalSeconds(besideLift.cardio.segments) / 60)} min` : "";
  const runWords = (run: NonNullable<TodayBesideLift["run"]>) => [describeRunningPosition(run.position), describeRunningRunType(run.segments), `about ${Math.round(run.totalSeconds / 60)} min`].filter(Boolean).join(" · ");
  const lastWorkoutDate = lastStrengthSession?.startedAt ? new Date(lastStrengthSession.startedAt) : null;
  const lastWorkoutDateLabel = lastWorkoutDate?.toLocaleDateString("en-US",
    Date.now() - lastWorkoutDate.getTime() > 6 * 86_400_000 ? { month: "short", day: "numeric" } : { weekday: "short" });
  const selectedRoutineName = chosenTemplate ? sequenceKeys?.get(chosenTemplate) ?? trainTemplateLabel(chosenTemplate, customTemplates) : null;
  const onShift = useContext(PresenceContext)?.presence?.mode === "ON SHIFT";
  const [lastRoutine, setLastRoutine] = useState<WorkoutSessionRecord | null>(null);
  useEffect(() => {
    let current = true;
    if (active && !session && chosenTemplate && chosenVariant !== "RECOVERY") {
      void getLastRoutineSession(chosenTemplate).then(
        (record) => { if (current) setLastRoutine(record); },
        () => { if (current) setLastRoutine(null); },
      );
    }
    return () => { current = false; };
  }, [active, session, chosenTemplate, chosenVariant, trainHome]);

  const previousRoutine = lastRoutine?.entry.templateId === chosenTemplate ? lastRoutine : null;
  const lastRoutineDays = previousRoutine ? Math.max(0, daysBetween(dayKey(new Date(previousRoutine.entry.startedAt)), dayKey(new Date()))) : null;
  const topSet = previousRoutine?.exercises.flatMap((exercise) => exercise.sets
    // isWorkingSet's own rule; a record set's setKind may be undefined, which exactOptionalPropertyTypes keeps apart
    // from an absent key, so pass it only when present.
    .filter((set) => isWorkingSet({ skipped: set.skipped, ...(set.setKind === undefined ? {} : { setKind: set.setKind }) }))
    .map((set) => ({ ...set, name: set.substitutedName ?? exercise.name })))
    .sort((a, b) => b.weight - a.weight || b.reps - a.reps || (b.durationSec ?? 0) - (a.durationSec ?? 0))[0];

  const currentWeek = trainHome?.weeks?.at(-1);
  const trainPanelOpen = Boolean(routinesOpen || libraryOpen || workoutsOpen || weekOpen || trainPanel || runPlanOpen);
  // GRAYSON-WORKOUT-CARDS-001: the Workouts row's live detail ("9 workouts").
  useEffect(() => {
    if (!active) return;
    let current = true;
    void getWorkoutCardsData().then((data) => { if (current) setWorkoutCount(data.cards.length); }, () => { if (current) setWorkoutCount(null); });
    return () => { current = false; };
  }, [active, programmeRefreshKey, trainHome, session?.id]);
  // TRAIN-003 (Performance Brief), folded into History: read only, derived from what TRAIN already records.
  const trainingSummary = (
    <details className="train-summary bx-more" open={performanceBriefOpen} onToggle={(e) => setPerformanceBriefOpen(e.currentTarget.open)}>
      <summary>TRAINING SUMMARY</summary>
      <div className="equipment-row">
        <p className="tool-label" style={{ marginBottom: 4 }}>LAST</p>
        <p className="card-body" style={{ marginBottom: 12 }}>{describeLastStrengthSession(lastStrengthSession)}</p>
        <p className="tool-label" style={{ marginBottom: 4 }}>PROGRESSION</p>
        <p className="card-body" style={{ marginBottom: 8 }}>{describeProgressionSummary(progressionCounts)}</p>
        {progressionCounts.total > 0 && (
          <WhyDisclosure summary="Exercise detail" style={{ marginBottom: 12 }}>
            <div style={{ marginTop: 8 }}>
              {templateOptions.map((templateId) => (
                <div key={templateId} style={{ marginBottom: 8 }}>
                  <p className="meta" style={{ marginBottom: 2 }}>Template {trainTemplateLabel(templateId, customTemplates)}</p>
                  {currentProgressionSuggestions.filter((entry) => entry.templateId === templateId).map((entry) => (
                    <p key={entry.prescription.exerciseId} className="card-body" style={{ marginBottom: 2 }}>
                      {entry.prescription.name} — {describeRecommendationLabel(entry.suggestion.recommendation)}
                    </p>
                  ))}
                </div>
              ))}
            </div>
          </WhyDisclosure>
        )}
        <p className="tool-label" style={{ marginBottom: 4 }}>RECENT</p>
        {recentStrengthSessions.length === 0
          ? <p className="card-body">{RECENT_STRENGTH_EMPTY}</p>
          : recentStrengthSessions.map((entry) => <p key={entry.id} className="meta" style={{ marginBottom: 2 }}>{describeRecentStrengthEntry(entry)}</p>)}
      </div>
    </details>
  );
  const programmePanel = (
    <TrainingProgrammePanel active={active && trainView === "WORKOUT"} refreshKey={programmeRefreshKey} disabled={busy} startDisabled={!!session} suggestedForm={variantSuggestion.noCheckIn ? null : variantSuggestion.variant} selectedForm={chosenVariant} explicitlyPicked={variantChosenRef.current} onProgrammeChanged={() => void refresh(true)} onStart={(templateId, requestedForm, programmeContext) => {
        const requested = requestedForm ?? chosenVariant;
        const variant = requestedForm ? requested : requested === "RECOVERY" ? "STANDARD" : requested;
        templateChosenRef.current = true; variantChosenRef.current = true;
        setChosenTemplate(templateId); setChosenVariant(variant);
        void handleStart(templateId, variant, programmeContext);
      }} />
  );
  return (
    <div className="screen fade-in train-field train-operator bf" data-training-view={trainView} data-workout-active={Boolean(session)}
      onFocus={(event) => {
        if (event.target !== headingRef.current) return;
        const target = routinesHeadingRef.current ?? (liveOpen ? exerciseHeadingRef.current : null);
        if (target?.getClientRects().length) target.focus({ preventScroll: true });
      }}>
      {calibrationPreview && <CalibrationPreview
        exercise={calibrationPreview.exercise}
        templateLabel={trainTemplateLabel(chosenTemplate, customTemplates)}
        {...(calibrationPreview.lastSet ? { lastSet: calibrationPreview.lastSet } : {})}
        {...(calibrationPreview.cue ? { personalCue: calibrationPreview.cue } : {})}
        {...(calibrationPreview.readError ? { readError: calibrationPreview.readError } : {})}
        onClose={() => { setCalibrationPreview(null); returnToList(); }}
      />}
      {planDraftOpen && <TrainPlanDraft onClose={() => { setPlanDraftOpen(false); returnToList(); }} onSaved={() => { setProgrammeRefreshKey((value) => value + 1); void refresh(true); }} />}
      {/* FIELD ALPHA Phase 2: the identity zone is deliberately quiet, same
          principle TODAY applied (Suit Implementation 01B) for the same
          reason — freed territory belongs to whatever's actually being
          executed below, not to screen chrome. A real <h1> for correct
          heading structure.
          FIELD-001: wrapped in .field-header — the same locked pilot
          "train" glyph TRAIN's own nav tab already uses, plus the
          closing structural rule TODAY-006 established, so TRAIN opens
          on the same instrument header TODAY does. A stable, truthful
          tagline follows — TRAIN's identity is stable across sessions
          (unlike TODAY's own moment-to-moment Engine truth), so a fixed
          statement of what TRAIN is fits here without inventing data. */}
      <OperatorHeader destination="train" headingRef={headingRef} focusable compactOnShift>BEYOND // TRAIN</OperatorHeader>
      {/* GRAYSON-TRAIN-LAYOUT-001 (amends TRAIN-HOME-001): the header, then ONE line, the date and day context. The
          purpose line goes; YOUR TRAINING. stays for screen readers; the eating-window line shows only while a window
          is active (TrainWindowLine renders nothing otherwise). */}
      {!session && trainView === "WORKOUT" && !trainPanelOpen && (completionSummary
        ? <p className="train-purpose">Review what you recorded.</p>
        : <section className="bf train-home" aria-labelledby="train-home-title">
            <h2 id="train-home-title" className="visually-hidden">YOUR TRAINING.</h2>
            <p className="train-home__day" data-train-day><span className="bf-bar__date">{(trainHome?.day ? livedDayDate(trainHome.day.startedAt) : new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })).toUpperCase()}</span>
              {trainHome && !onShift && (() => { const c = describeDayContext(trainHome.day, trainHome.schedule); return <span className="bf-bar__ctx"> · {c.text}{c.basis === "schedule" ? <em> · schedule</em> : null}</span>; })()}</p>
            {/* C4.4: read only after TRAIN's own day read has succeeded, so it never competes with it. */}
            {trainHome && <TrainWindowLine active={active} />}
          </section>)}

      {/* GRAYSON-TRAIN-LAYOUT-001: History, Records and Progress open from TRAIN's list (two taps from anywhere). */}
      {visitedHistory && <div hidden={trainView !== "HISTORY"}>
        {/* The TRAINING SUMMARY panel folds into History. */}
        {/* GRAYSON-POLISH-001 R8: with no workout running, ‹ TRAIN is the way back (as on Progress), not BACK TO WORKOUT. */}
        {!session && <TrainBack onBack={() => openTrainView("WORKOUT")} />}
        {trainView === "HISTORY" && !session && trainingSummary}
        <TrainingHistory focusGarmin={garminHistory} active={active && trainView === "HISTORY"} customTemplates={customTemplates} onClose={() => openTrainView("WORKOUT")} workoutRunning={!!session} />
      </div>}
      {visitedRecords && <div hidden={trainView !== "RECORDS"}>
        {!session && <TrainBack onBack={() => openTrainView("WORKOUT")} />}
        <RecordsList active={active && trainView === "RECORDS"} focusExerciseId={recordsFocus} onClose={() => openTrainView("WORKOUT")} workoutRunning={!!session} />
      </div>}
      {/* GRAYSON-TRAIN-PROGRESS-001: read only; blocks, standards and Garmin runs live inside. */}
      {trainView === "PROGRESS" && <><TrainBack onBack={() => openTrainView("WORKOUT")} /><TrainProgress active={active} /></>}
      <div hidden={trainView !== "WORKOUT" || runningActive}>
      <ConfirmPanel />

      {reading && <p role="status" className="meta">Reading your workout…</p>}
      {readError && (
        <div role="alert" className="equipment-row">
          <p className="card-body">Workout needs a refresh. {readError}</p>
          <button className="btn-secondary" disabled={reading} onClick={async (event) => {
            const button = event.currentTarget;
            // The set inputs return before the re-read settles; if the operator has already moved
            // into one, taking focus away mid-typing loses their selection (it logged 100100 lb).
            if (await refresh(true) && (document.activeElement === button || document.activeElement === document.body || !document.activeElement)) headingRef.current?.focus();
          }}>RETRY WORKOUT READ</button>
        </div>
      )}

      {!reading && !readError && <>

      {/* GRAYSON-TRAIN-LAYOUT-001: one end card. The title and time; what went up (records and next-time increases in
          one short list, or "Same as last time. That counts.", or on a first session of the routine and variant
          FIRST_OF_ROUTINE_LINE); one Delta line with the rest a tap away; the questions
          that need him (KEEP CHANGES, SAVE AS ROUTINE); feel tags; DONE and ASK DELTA. Sets, exercises, volume and the
          recap sit behind Details. No streaks, badges or confetti. TRAIN-WAVE-A: the distinguished closure stays for a
          genuine COMPLETED only; PARTIAL is neutral wording, not fail. */}
      {completionSummary && (() => {
        const c = completionSummary;
        const wentUp = [...c.advisoryChanges.filter((change) => change.up).map((change) => `${change.name}: ${change.after} next time`), ...c.records.map((r) => `Record: ${r.replace(/^NEW PR — /, "")}`)];
        const deltaLines = reviewLines(guidanceNotes);
        return (
          <section className={`train-end fade-in${c.status === "COMPLETED" ? " workout-secured" : ""}`} aria-labelledby="train-end-title">
            <h2 id="train-end-title" ref={completionHeadingRef} tabIndex={-1} className="card-title train-end__title">
              {c.status === "COMPLETED" ? <ConfirmIcon size={20} /> : <span aria-hidden="true" className="diamond" />}
              <span>{c.workoutLabel} {c.status === "COMPLETED" ? "done" : "saved, partial"}{c.durationMinutes !== null ? ` · ${c.durationMinutes} min` : " · time not recorded"}</span>
            </h2>
            {/* Screen readers and the tests that read it keep the canonical outcome words. */}
            <p className="visually-hidden">{c.status === "COMPLETED" ? "WORKOUT COMPLETE" : "WORKOUT SAVED — PARTIAL"}</p>
            {c.status === "PARTIAL" && <p className="meta">{describePartialAdvancementResult(c.sessionType)}</p>}
            <div className="train-end__up" role="group" aria-label="What went up">
              <p className="tool-label">WHAT WENT UP</p>
              {wentUp.length
                ? <ul>{wentUp.map((line, i) => <li key={`${i}-${line}`} className="card-body"><ConfirmIcon size={18} /> {line}</li>)}</ul>
                : c.firstOfRoutine
                  ? <p className="card-body">{FIRST_OF_ROUTINE_LINE}</p>
                  : <p className="card-body">Same as last time. That counts.</p>}
            </div>
            {/* GRAYSON-TRAIN-GUIDED-001: one Delta line; the rest behind "More from Delta". Nothing here was stored beyond his sets and skips. */}
            {deltaLines.length > 0 && <div className="train-delta train-delta--review" role="group" aria-label="What Delta noticed">
              <p className="train-delta__line"><span className="train-delta__who">DELTA</span> {deltaLines[0]}</p>
              {deltaLines.length > 1 && <details className="train-end__more">
                <summary>More from Delta ›</summary>
                <ul className="train-delta__whylist">{deltaLines.slice(1).map((line, i) => <li key={`${i}-${line}`} className="meta">{line}</li>)}</ul>
                <p className="meta">Only your sets and skips were saved. Next time's suggestions come from those, as always.</p>
              </details>}
            </div>}
            {/* X5: Garmin's heart rate and calories, only when a Garmin workout is already matched to this one. */}
            <TrainEndGarmin sessionId={c.sessionId} />
            <p className="meta">Next up: {c.nextLabel}.</p>
            {/* GRAYSON-WORKOUT-CHANGES-001: one question, only when something changed. */}
            {c.routineLabel && <KeepChangesLine sessionId={c.sessionId} routineLabel={c.routineLabel} />}
            {/* GRAYSON-ONE-OFF-001: a one-off can become a routine, only when he taps it. */}
            {c.oneOff && <SaveAsRoutineLine sessionId={c.sessionId} />}
            {/* DELTA-NEXT 4: how the workout felt, as a tag on today's note. */}
            <QuickTags label="How did it feel" tags={["felt-strong", "felt-flat", "short-on-time", "sore"]} />
            {/* GRAYSON-WORKOUT-NOTES-001 (L14): one line for a note on this workout. Never asks; saved with the workout. */}
            <WorkoutNoteLine sessionId={c.sessionId} exerciseId={null} name="this workout" lead="Note" placeholder="Shoulder tight, kept it light" />
            <div className="train-end__acts">
              <button className="btn-secondary" onClick={() => { setCompletionSummary(null); headingRef.current?.focus(); }}>DONE</button>
              {/* ALFRED-007: ask Delta about the workout just finished (Delta is the one name, Design 1). */}
              {/* GRAYSON-WORKOUT-NOTES-001 (L14): Delta reads his notes from this workout when he asks about it. */}
              <button className="btn-secondary" onClick={() => void describeWorkoutNotesForAsk(c.sessionId).catch(() => "").then((notes) => askAlfred(
                `I just finished a ${sentenceCase(c.bodyAreas) || "workout"}: ${c.setsLogged} sets${c.volumeLbs > 0 ? `, ${c.volumeLbs.toLocaleString("en-US")} lb lifted in total` : ""}${c.records.length ? `, ${c.records.length} new PR${c.records.length === 1 ? "" : "s"}` : ""}.${notes ? ` ${notes}` : ""} How does it compare with my last ones, and what should I do next time?`))}>
                ASK DELTA
              </button>
            </div>
            <details className="train-end__details">
              <summary>Details ›</summary>
              <p className="card-body">{sentenceCase(c.bodyAreas) || "Workout"}</p>
              <ReadoutGrid className="train-session-readout">
                <Readout label="EXERCISES" value={`${c.exercisesTouched} / ${c.totalExercises}`} />
                <Readout label="SETS LOGGED" value={c.setsLogged} detail={c.setsSkipped > 0 ? `${c.setsSkipped} skipped` : undefined} />
                {c.durationMinutes !== null && <Readout label="MINUTES" value={c.durationMinutes} />}
              </ReadoutGrid>
              {c.volumeLbs > 0 && <p className="meta">Total lifted: {c.volumeLbs.toLocaleString("en-US")} lb</p>}
              {c.advisoryChanges.some((change) => !change.up) && <div>
                <p className="meta">Next time:</p>
                {c.advisoryChanges.filter((change) => !change.up).map((change) => <p key={change.name} className="card-body">{change.name}: {change.after} (was: {change.before})</p>)}
              </div>}
              <WorkoutRecap sessionId={c.sessionId} />
            </details>
          </section>
        );
      })()}

      {/* GRAYSON-ROUTINE-EDIT-001: the routine list and editor; MY PROGRAMME (A → B → C, activation, day slots) moves
          inside Routines (GRAYSON-TRAIN-LAYOUT-001). */}
      {!completionSummary && routinesOpen && <>
        <RoutinesPanel initialTemplateId={routinesOpen.templateId} workoutActive={Boolean(session)} headingRef={routinesHeadingRef}
          onChanged={async () => { setProgrammeRefreshKey((value) => value + 1); await refresh(true); }}
          onClose={() => { setRoutinesOpen(null); returnToList(); }} />
        {routinesOpen.templateId === null && programmePanel}
      </>}
      {!completionSummary && !routinesOpen && libraryOpen && <TrainLibrary onClose={() => {
        setLibraryOpen(false); returnToList();
        setProgrammeRefreshKey((value) => value + 1);
        void refresh(true);
      }} />}
      {/* GRAYSON-WORKOUT-CARDS-001: each card starts through the start that workout already uses. */}
      {!completionSummary && !routinesOpen && !libraryOpen && workoutsOpen && <WorkoutCards refreshKey={programmeRefreshKey}
        busy={busy} workoutRunning={!!session} restSecondsFor={restSecondsFor}
        lightWeek={(exercises) => blockView?.lightToday ? applyLightWeek(exercises, blockView.settings) : [...exercises]}
        suggested={!session && !!chosenTemplate && chosenVariant !== "RECOVERY" && !sequenceNeedsReview && weekPlanToday !== "REST" && !leading
          ? { templateId: chosenTemplate, minutes: estimatedMinutes, onStart: () => { setWorkoutsOpen(false); void handleStart(); } } : null}
        run={runInfo ? { canStart: runInfo.canStart, onStart: () => { setWorkoutsOpen(false); runningControl.current?.start(); } } : null}
        onStartCardio={(id) => { setWorkoutsOpen(false); runningControl.current?.startCardio(id); }}
        onClose={() => { setWorkoutsOpen(false); returnToList(); }}
        onStartTemplate={(templateId, programmeContext) => {
          setWorkoutsOpen(false); templateChosenRef.current = true; variantChosenRef.current = true;
          void handleStart(templateId, "STANDARD", programmeContext);
        }}
        onOpenHome={() => { setWorkoutsOpen(false); setTrainPanel("HOME"); }}
        onStretchStarted={async () => { setWorkoutsOpen(false); await refresh(); }} />}
      {/* GRAYSON-WEEK-PLAN-001. */}
      {!session && !completionSummary && !routinesOpen && !libraryOpen && weekOpen && (
        <WeekPlan onChanged={async () => { setProgrammeRefreshKey((value) => value + 1); await refresh(false); }} onClose={() => { setWeekOpen(false); returnToList(); }} />
      )}
      {/* Variant and why: STANDARD / REDUCED / RECOVERY and "Why this suggestion". */}
      {!session && !completionSummary && !routinesOpen && !libraryOpen && !weekOpen && trainPanel === "VARIANT" && (
        <section className="train-panel" aria-labelledby="train-variant-title">
          <TrainBack onBack={() => setTrainPanel(null)} />
          <h2 id="train-variant-title" className="section-label">Variant and why</h2>
          <div className="train-chips" role="group" aria-label="Variant">
            {VARIANT_ORDER.map((v) => (
              <button key={v} ref={v === "RECOVERY" ? recoveryChoiceRef : undefined} type="button" className={`chip ${chosenVariant === v ? "chip--selected" : ""}`}
                aria-pressed={chosenVariant === v} onClick={() => { variantChosenRef.current = true; setChosenVariant(v); }}>{v}</button>
            ))}
          </div>
          {sequenceKeys && sequenceKeys.size > 0 && templateOptions.some((id) => !sequenceKeys.has(id)) && (
            <label className="meta">Routine
              <select className="input" value={chosenTemplate} disabled={busy} onChange={(event) => {
                templateChosenRef.current = true;
                setChosenTemplate(event.target.value);
                setPreviewOpen(false);
              }}>
                {templateOptions.map((id) => <option key={id} value={id}>{trainTemplateLabel(id, customTemplates)}</option>)}
              </select>
            </label>
          )}
          <p className="card-body">{describeVariantSuggestion(variantSuggestion)}</p>
          {chosenVariant !== "RECOVERY" && (
            <p className="card-body">
              {sequenceProgramme?.status === "READY" && sequenceProgramme.nextMember
                ? chosenTemplate === sequenceProgramme.nextMember.templateId
                  ? sequenceProgramme.why
                  : sequenceProgramme.members.some((member) => member.templateId === chosenTemplate)
                    ? `You picked ${sequenceProgramme.members.find((member) => member.templateId === chosenTemplate)!.key} · ${trainTemplateLabel(chosenTemplate, customTemplates)} out of order. ${sequenceProgramme.nextMember.key} · ${trainRoutineName(sequenceProgramme.nextMember.name)} is still next. Finishing this workout counts as the one you picked.`
                    : `You picked ${trainTemplateLabel(chosenTemplate, customTemplates)} outside A → B → C. Finishing it leaves ${sequenceProgramme.nextMember.key} · ${trainRoutineName(sequenceProgramme.nextMember.name)} next.`
                : describeTemplateSuggestion(suggestedTemplate, lastAdvancingTemplate)}
            </p>
          )}
          <p className="card-body">{VARIANT_MEANINGS}</p>
          {chosenVariant === "RECOVERY" && <button type="button" className="btn-primary train-start"
            disabled={busy} onClick={() => { setTrainPanelState(null); void handleStart(); }}>START RECOVERY</button>}
        </section>
      )}
      {/* LAUNCH POLISH / LIFE-PATTERN-001: the planned-work question, one tap from the list. */}
      {!session && !completionSummary && !routinesOpen && !libraryOpen && !weekOpen && trainPanel === "PLANNED" && (
        <section className="train-panel" aria-label="Planned work">
          <TrainBack onBack={() => setTrainPanel(null)} />
          <PlannedWorkCard declaration={plannedWorkDeclaration} open={plannedWorkOpen} setOpen={setPlannedWorkOpen} busy={busy}
            onSetPlannedWork={(planned) => void handleSetPlannedWork(planned)} />
        </section>
      )}
      {/* GRAYSON-HOME-STRETCH-001 slice A: HOME's setup and choices (its own file; started through handleStart). */}
      {!session && !completionSummary && !routinesOpen && !libraryOpen && !weekOpen && trainPanel === "HOME" && (
        <section className="train-panel" aria-labelledby="train-home-workouts-title">
          <TrainBack onBack={() => setTrainPanel(null)} />
          <h2 id="train-home-workouts-title" className="section-label">Home workouts</h2>
          <HomeStartChoice busy={busy} startDisabled={!!session} refreshKey={programmeRefreshKey} onChanged={() => { setProgrammeRefreshKey((value) => value + 1); void refresh(true); }}
            onStart={(templateId, programmeContext) => { setTrainPanelState(null); templateChosenRef.current = true; variantChosenRef.current = true; setChosenTemplate(templateId); setChosenVariant("STANDARD"); void handleStart(templateId, "STANDARD", programmeContext); }} />
        </section>
      )}
      {/* GRAYSON-HOME-STRETCH-001 slice B: every stretch routine, one tap deeper than STRETCH (own file). */}
      {!session && !completionSummary && !routinesOpen && !libraryOpen && !weekOpen && trainPanel === "STRETCH" && (
        <section className="train-panel" aria-label="Stretch routines">
          <TrainBack onBack={() => setTrainPanel(null)} />
          <StretchRoutinesPanel busy={busy} startDisabled={!!session} refreshKey={programmeRefreshKey} onStarted={async () => { setTrainPanelState(null); await refresh(); }} />
        </section>
      )}

      {/* GRAYSON-TRAIN-LAYOUT-001: mid-workout, TRAIN's list keeps the workout one tap away. */}
      {session && session.sessionType !== "RECOVERY" && !liveOpen && !completionSummary && !trainPanelOpen && trainView === "WORKOUT" && (
        <CommandSurface>
          <p className="tool-label">WORKOUT IN PROGRESS</p>
          <h2 className="command-title">{`WORKOUT ${trainTemplateLabel(session.templateId, customTemplates)}`}</h2>
          <p className="meta train-suggest-count">{sets.filter((s) => isWorkingSet(s) && s.setKind !== "DROP").length} of {activeExercises.reduce((total, e) => total + e.sets, 0)} sets logged</p>
          <button ref={resumeButtonRef} type="button" className="btn-primary train-start" onClick={() => { setLiveOpen(true); }}>RESUME WORKOUT</button>
        </CommandSurface>
      )}

      {/* GRAYSON-TRAIN-LAYOUT-001: before a workout, one decision and one red. A · B · C (the next one selected; a tap
          picks another, no CHANGE step), the block line, the routine and its count (a tap unfolds the list in place;
          looking never starts a session, REAL-DATA-001), START, then "Or start:" and the check-in line. */}
      {!session && !completionSummary && !trainPanelOpen && trainView === "WORKOUT" && roughOpen && (
        <RoughWeekSheet existing={roughOpen.existing ?? null} draft={roughOpen.draft ?? null} blockRunning={!!blockView?.block && !blockView.block.endedOn && blockView.line !== "Block finished"}
          onCancel={() => setRoughOpen(null)}
          onSaved={(undo, text, days) => { setRoughOpen(null); setRoughSaved({ text, undo, days }); void refresh(false); }} />
      )}
      {!session && !completionSummary && !trainPanelOpen && trainView === "WORKOUT" && !roughOpen && (
        <CommandSurface>
          {chosenVariant !== "RECOVERY" && (
            <div className="train-pick" role="group" aria-label="Routine">
              {pickOptions.map((t) => (
                <button key={t} type="button" className="train-pick__opt" aria-pressed={!leading && chosenTemplate === t} disabled={busy}
                  aria-label={`Workout ${sequenceKeys?.has(t) ? `${sequenceKeys.get(t)} · ` : ""}${trainTemplateLabel(t, customTemplates)}`}
                  onClick={() => { templateChosenRef.current = true; setLiftPicked(true); setChosenTemplate(t); setPreviewOpen(false); }}>
                  {pickLabel(t)}
                </button>
              ))}
            </div>
          )}
          {leading ? <>
            <h2 className="command-title train-start-title">{leading.cardio?.name ?? "Run"}</h2>
            <p className="meta">{leading.cardio ? besideMinutes : runWords(leading.run!)}</p>
            <button type="button" className="btn-primary train-start" disabled={busy} aria-label={leading.cardio ? `START ${leading.cardio.name.toUpperCase()}` : "START RUN"}
              onClick={() => leading.cardio ? runningControl.current?.startCardio(leading.cardio.id) : runningControl.current?.start()}>START</button>
            {cardioWeekLine}
          </> : <>
          {besideLift?.also === "RUN" && besideLift.run && !besideLift.leads && <p className="meta">Then your run: {runWords(besideLift.run)}.</p>}
          {besideLift?.cardio && !besideLift.leads && <p className="meta">Then your cardio: {besideLift.cardio.name}, {besideMinutes}.</p>}
          {besideLift?.also === "STRETCH" && <p className="meta">Your week has a stretch today. STRETCH below starts one.</p>}
          {besideLift && (besideLift.also === "RUN" || besideCardio) && !besideLift.run && !besideLift.cardio && weekPlanToday === "REST" && <p className="meta">No lift on your week today. START still works if you want one.</p>}
          {weekPlanToday === "REST" && (!besideLift || besideLift.also === "NONE") && <p className="meta">Your week says Rest today. START still works if you want to train.</p>}
          {blockView?.line && blockView.week !== null && <p className="meta train-block-line">{blockView.line}</p>}
          {cardioWeekLine}
          {/* L12: one plain line while a rough week runs (or before it starts), with CHANGE and END IT NOW. */}
          {roughSaved && <RoughWeekSaved saved={roughSaved} busy={busy} onUndone={() => { setRoughSaved(null); void refresh(false); }} />}
          <RoughWeekLine today={roughPlan?.today ?? null} busy={busy}
            onChange={() => { setRoughSaved(null); setRoughOpen({ existing: roughPlan?.today?.roughWeek ?? null }); }}
            onChanged={(saved) => { setRoughSaved(saved); void refresh(false); }} />
          {roughPlan?.rest && <p className="meta">Nothing planned today. START still works if you want to train.</p>}
          {roughPlan?.noHomeForm && <p className="meta">No home form for this routine yet. Build one in Home workouts, or start the gym form.</p>}
          {blockView?.lightToday && chosenVariant !== "RECOVERY" && <p className="train-light-week">
            <span>Light week: same weights, fewer sets.</span>{" "}
            <button type="button" className="btn-secondary routine-inline" disabled={busy}
              onClick={() => void setNormalThisWeek().then(() => refresh(true)).catch((e) => setReadError(describeError(e, "That didn't save.")))}>NORMAL THIS WEEK</button>
          </p>}
          {/* GRAYSON-WORKOUT-NOTES-001 (L14): his note on this routine, muted under its name, and NOTE beside the name. */}
          {(() => {
            const title = <h2 className="command-title train-start-title">
              {chosenVariant === "RECOVERY" ? "Recovery session" : selectedRoutineName ? `Workout ${selectedRoutineName}${onShift ? ", after shift" : ""}` : "Workout"}
            </h2>;
            return chosenVariant !== "RECOVERY" && chosenTemplate
              ? <RoutineNoteLine routineId={chosenTemplate} name={selectedRoutineName ? `Workout ${selectedRoutineName}` : "this routine"} busy={busy} title={title} />
              : title;
          })()}
          {chosenVariant !== "RECOVERY" && suggestedExercises.length > 0 && (
            <p className="meta train-routine-line">{suggestedExercises.map((exercise) => exercise.name).join(", ")}</p>
          )}
          {chosenVariant !== "RECOVERY" && lastRoutineDays !== null && (
            <p className="meta train-last-routine">
              <span className="train-routine-line">
                Last {selectedRoutineName}: {lastRoutineDays === 0 ? "today" : `${lastRoutineDays} day${lastRoutineDays === 1 ? "" : "s"} ago`}
                {topSet && `, ${topSet.name}`}
              </span>
              {topSet && <span>{topSet.durationSec === undefined ? `${topSet.weight} x ${topSet.reps}` : `held ${formatHold(topSet.durationSec)}`}</span>}
            </p>
          )}
          {chosenVariant !== "RECOVERY" && (
            <button type="button" className="train-count" aria-expanded={previewOpen} aria-controls="train-preview" onClick={() => setPreviewOpen((v) => !v)}>
              <span><b className="bf-value">{suggestedExercises.length}</b> {suggestedExercises.length === 1 ? "exercise" : "exercises"}{estimatedMinutes !== null ? ` · about ${estimatedMinutes} min` : ""}{chosenVariant === "STANDARD" ? "" : ` · ${chosenVariant}`}</span>
              <span aria-hidden="true" className="train-count__chev">›</span>
            </button>
          )}
          {/* REAL-DATA-001: see the workout before starting it. */}
          {chosenVariant !== "RECOVERY" && previewOpen && (
            <div id="train-preview">
              {suggestedSummary.bodyAreas && <p className="meta">{sentenceCase(suggestedSummary.bodyAreas)}</p>}
              <ol className="train-prescription train-prescription--preview" aria-label="Today's exercises">
                {suggestedExercises.map((exercise, index) => (
                  <li key={exercise.exerciseId}>
                    <span className="train-prescription-index" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                    <span>{exercise.name}</span>
                    <span className="meta">{exercise.sets} × {exercise.repRangeLow}–{exercise.repRangeHigh}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          <button className={`${sequenceNeedsReview ? "btn-secondary" : "btn-primary"} train-start`} disabled={busy || sequenceNeedsReview} aria-label={startLabel} onClick={() => void handleStart()}>
            {sequenceNeedsReview ? "CHOOSE A WORKOUT" : "START"}
          </button>
          {sequenceNeedsReview && <p className="meta">GRAYSON can't tell which workout is next. Check A → B → C in Routines, or pick one above.</p>}
          </>}
          <TrainStartRow pickedTemplateId={chosenTemplate} busy={busy} startDisabled={!!session} refreshKey={programmeRefreshKey}
            run={runInfo ? { canStart: runInfo.canStart, onStart: () => runningControl.current?.start() } : null}
            onStartTemplate={(templateId, programmeContext) => { templateChosenRef.current = true; variantChosenRef.current = true; void handleStart(templateId, "STANDARD", programmeContext); }}
            onStartEmpty={() => void handleStart("", "STANDARD")}
            onOpenHome={() => setTrainPanel("HOME")} onOpenStretch={() => setTrainPanel("STRETCH")}
            onStretchStarted={async () => { await refresh(); }} />
          {/* FIELD-AUTHORITY-001: the check-in gate is one quiet line and one neutral control, under START. */}
          {noCheckIn && (
            <p className="train-check-in-gate">
              <span>Check in for a suggested session.</span>
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => void handleQuickCheckIn()}>QUICK CHECK-IN (ALL GOOD)</button>
            </p>
          )}
        </CommandSurface>
      )}

      {/* GRAYSON-TRAIN-LAYOUT-001: below a hairline, one list in one style. */}
      {!completionSummary && !trainPanelOpen && trainView === "WORKOUT" && (!session || session.sessionType !== "RECOVERY") && (!session || !liveOpen) && (
        <div className="train-options">
          <button type="button" className="btn-secondary train-options__toggle" aria-expanded={optionsOpen} aria-controls="train-options-list"
            onClick={() => setOptionsOpen((open) => !open)}>OPTIONS <span aria-hidden="true">›</span></button>
          {!optionsOpen && <div className="train-options__shortcuts" role="group" aria-label="Training shortcuts">
            <button type="button" className="btn-secondary" onClick={() => { rememberListRow(); setWorkoutsOpen(true); }}>Workouts</button>
            <button type="button" className="btn-secondary" onClick={() => { rememberListRow(); setRoutinesOpen({ templateId: null }); }}>Routines</button>
            <button type="button" className="btn-secondary" onClick={() => { rememberListRow(); setLibraryOpen(true); }}>Library</button>
            <button type="button" className="btn-secondary" onClick={() => openTrainView("HISTORY")}>History</button>
            <button type="button" className="btn-secondary" onClick={() => openTrainView("HISTORY", true)}>Garmin</button>
            <button type="button" className="btn-secondary" onClick={() => openTrainView("RECORDS")}>Records</button>
            <button type="button" className="btn-secondary" onClick={() => openTrainView("PROGRESS")}>Progress</button>
            {!session && <>
              {/* GRAYSON-POLISH-001 R1: Home workouts, Stretch routines and Running plan left the shortcuts, since START's
                  row already starts them; each still opens from OPTIONS' list. */}
              <button type="button" className="btn-secondary" onClick={() => { rememberListRow(); setWeekOpen(true); }}>This week</button>
              <button type="button" className="btn-secondary" onClick={() => { rememberListRow(); setRoughSaved(null); setRoughOpen({ existing: roughPlan?.today?.roughWeek ?? null }); }}>Rough week</button>
            </>}
          </div>}
          {!session && trainHome && <MuscleHistory muscles={trainHome.muscles} muscleSets={trainHome.muscleSets} muscleParts={trainHome.muscleParts} />}
          <div id="train-options-list" hidden={!optionsOpen}>
            <TrainList groups={[
              { label: "PLAN", rows: [
                { label: "Workouts", detail: workoutCount === null ? null : `${workoutCount} ${workoutCount === 1 ? "workout" : "workouts"}`, onOpen: () => { rememberListRow(); setWorkoutsOpen(true); } },
                { label: "Routines", detail: sequenceProgramme?.status === "READY" ? sequenceProgramme.members.map((m) => m.key).join(" → ") : null, onOpen: () => { rememberListRow(); setRoutinesOpen({ templateId: null }); } },
                ...(!session ? [
                  { label: "This week", detail: besideLift?.also === "RUN" ? (weekPlanToday === "REST" ? "Run today" : "Training and a run today")
                    : besideCardio ? (weekPlanToday === "REST" ? "Cardio today" : "Training and cardio today")
                    : besideLift?.also === "STRETCH" && weekPlanToday === "REST" ? "Stretch today"
                    : weekPlanToday === "REST" ? "Rest today" : weekPlanToday === "PLANNED" ? "Training today" : null, onOpen: () => { rememberListRow(); setWeekOpen(true); } },
                  { label: "Variant and why", detail: chosenVariant, onOpen: () => setTrainPanel("VARIANT") },
                  // L12: plan a rough week (or change the one he has).
                  { label: "Rough week", detail: roughPlan?.today ? (roughPlan.today.plan ? "On now" : "Planned") : null, onOpen: () => { rememberListRow(); setRoughSaved(null); setRoughOpen({ existing: roughPlan?.today?.roughWeek ?? null }); } },
                  ...(!workoutFinishedToday ? [{ label: "Planned work", detail: plannedWorkDeclaration === undefined ? null : plannedWorkDeclaration ? "Yes" : "No", onOpen: () => setTrainPanel("PLANNED") }] : []),
                  { label: "Draft my 3-day plan", onOpen: () => { rememberListRow(); setPlanDraftOpen(true); } },
                  ...(chosenVariant !== "RECOVERY" ? [{ label: "Walk through the first exercise", onOpen: () => { rememberListRow(); void openCalibrationPreview(); } }] : []),
                  { label: "Home workouts", onOpen: () => setTrainPanel("HOME") },
                  ...(runInfo ? [{ label: "Running plan", detail: runInfo.detail, onOpen: () => { rememberListRow(); runningControl.current?.openPlan(); } }] : []),
                  { label: "Stretch routines", onOpen: () => setTrainPanel("STRETCH") },
                ] : []),
              ] },
              { label: "LOOK BACK", rows: [
                { label: "History", detail: lastStrengthSession ? `${trainTemplateLabel(lastStrengthSession.templateId, customTemplates)}${lastWorkoutDateLabel ? ` · ${lastWorkoutDateLabel}` : ""}` : null, onOpen: () => openTrainView("HISTORY") },
                { label: "Records", detail: trainHome?.newestRecord ? `${trainHome.newestRecord.exerciseName} ${trainHome.newestRecord.record.weight} × ${trainHome.newestRecord.record.reps}` : null, onOpen: () => openTrainView("RECORDS") },
                { label: "Progress", detail: currentWeek ? currentWeek.sets > 0 ? `${currentWeek.sets} strength sets this week` : "No strength sets this week" : null, onOpen: () => openTrainView("PROGRESS") },
              ] },
              { label: "LEARN", rows: [
                { label: "Library", onOpen: () => { rememberListRow(); setLibraryOpen(true); } },
              ] },
            ]} />
          </div>
        </div>
      )}

      {/* GRAYSON-HOME-STRETCH-001 slice B: a stretch routine plays in its own player and saves itself. */}
      {session && !routinesOpen && session.sessionType === "RECOVERY" && !completionSummary && readStretchPlay(session.id) && (
        <CommandSurface>
          <StretchPlayer session={session} onFinished={async () => { await performDueDayRollover().catch(() => {}); await refresh(); }} />
        </CommandSurface>
      )}
      {session && !routinesOpen && session.sessionType === "RECOVERY" && !completionSummary && !readStretchPlay(session.id) && (
        <CommandSurface>
          <p className="tool-label" style={{ marginBottom: 4 }}>RECOVERY — IN PROGRESS</p>
          <h2 className="command-title" style={{ fontSize: 24, marginBottom: 8 }}>Light movement</h2>
          <p className="card-body" style={{ marginBottom: 12 }}>
            Duration only — how it saves depends on how many minutes you enter.
          </p>
          {/* FIELD ALPHA Phase 2I (accessibility): this exact
              <label><span>label</span></label> + sibling <input> pattern
              (no htmlFor/id, no nesting) is shared verbatim with several
              BodyScreen.tsx fields and never actually associates the
              label with its input — a real axe finding this checkpoint's
              new coverage surfaced. Fixed here (TRAIN-only, in scope);
              BODY's identical instances are out of this checkpoint's
              scope and left untouched. htmlFor/id rather than nesting the
              input inside the label, so .field label's existing
              space-between layout (text above, input below) is
              unchanged. */}
          <div className="field">
            <label htmlFor="recovery-minutes"><span>Minutes</span></label>
            <input
              id="recovery-minutes"
              type="number"
              min={0}
              value={recoveryMinutes}
              onChange={(e) => setRecoveryMinutes(Math.max(0, Number(e.target.value) || 0))}
              className="input"
            />
          </div>
          <p className="meta" style={{ marginBottom: 12 }}>{describeRecoveryPreview(recoveryMinutes)}</p>
          <button
            className="btn-primary"
            style={{ fontSize: 18, padding: "18px var(--space-4)" }}
            disabled={busy}
            onClick={() => void handleCompleteRecovery()}
          >
            END RECOVERY
          </button>
        </CommandSurface>
      )}

      <div hidden={Boolean(completionSummary) || (session ? session.sessionType !== "RECOVERY" : chosenVariant !== "RECOVERY")}>
        <MemoryPanel scope="RECOVERY" contextual active={active && !completionSummary && (session ? session.sessionType === "RECOVERY" : chosenVariant === "RECOVERY")} blocked={busy} />
      </div>
      {/* GRAYSON-TRAIN-LAYOUT-001: the workout IS Gym Mode, full screen: one exercise, one red DONE SET. HIDE goes to
          TRAIN's list with the workout still running (RESUME WORKOUT there comes back); nothing is lost. Everything the
          long live page had is here or one tap away: the exercise sheet (⋯) and the exercise list (the Next peek). */}
      {session && !routinesOpen && session.sessionType !== "RECOVERY" && !completionSummary && liveOpen && !currentExercise && (
        <CommandSurface>
          <p className="tool-label">WORKOUT IN PROGRESS</p>
          <h2 className="command-title">EMPTY WORKOUT</h2>
          {changeSheet?.kind === "ADD"
            ? <AddExerciseSheet sessionId={session.id} today={activeExercises} onChanged={async (id) => { setChangeSheet(null); await afterWorkoutChange(id); }}
                onClose={() => setChangeSheet(null)} />
            : <button type="button" className="btn-primary" disabled={busy} onClick={() => setChangeSheet({ kind: "ADD" })}>ADD EXERCISE</button>}
          <button type="button" className="btn-secondary" disabled={busy} onClick={handleStopClick}>{describeStopAction(hasLoggedAnySet)}</button>
          {showStopConfirm && <div>
            <p className="card-body">{describeStopConfirm(sets.length)}</p>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => void actuallyStop()}>STOP WORKOUT</button>
            <button type="button" className="btn-secondary" onClick={() => setShowStopConfirm(false)}>KEEP GOING</button>
          </div>}
        </CommandSurface>
      )}
      {session && !routinesOpen && session.sessionType !== "RECOVERY" && !completionSummary && liveOpen && currentExercise && (() => {
        const ex = currentExercise;
        const n = currentSetNumber;
        const display = n !== null ? getInputDisplay(ex.exerciseId, n) : null;
        const workingLogged = sets.filter((s) => isWorkingSet(s) && s.setKind !== "DROP").length;
        const prescribed = activeExercises.reduce((total, e) => total + e.sets, 0);
        const next = activeExercises[currentExerciseIndex + 1];
        const routine = `WORKOUT ${trainTemplateLabel(session.templateId, customTemplates)}${session.programmeContext?.form ? (trainTemplateLabel(session.templateId, customTemplates).toUpperCase().includes(session.programmeContext.form) ? "" : ` · ${session.programmeContext.form}`) : session.sessionType === "STANDARD" ? "" : ` · ${session.sessionType}`}`;
        // GRAYSON-SUPERSETS-001 (PR A): in a superset, the cue and the Next peek name what really comes next.
        const group = supersetGroupOf(ex.exerciseId);
        const nameOf = (id: string) => activeExercises.find((e) => e.exerciseId === id)?.name ?? "";
        const cue = group ? supersetCue(group, loggedSetNumbers, ex.exerciseId) : null;
        const roundNext = group && n !== null
          ? afterSupersetSet(group, (id) => id === ex.exerciseId ? new Set([...loggedSetNumbers(id), n]) : loggedSetNumbers(id), ex.exerciseId, n)
          : null;
        const dropParents = sets.filter((s) => s.exerciseId === ex.exerciseId && isWorkingSet(s) && s.setKind !== "DROP" && s.durationSec === undefined).sort(compareSetOrder);
        const finish = (
          <div className="live-finish" role="group" aria-label="Finish">
            {sets.some(isWorkingSet) && !allExercisesComplete && <p className="meta">{describePartialAdvancement(session.sessionType as SessionType)}</p>}
            {/* Drop 4: finishing is a big moment, so COMPLETE and PARTIAL are press-and-hold. */}
            <HoldButton className={allExercisesComplete ? "btn-primary" : "btn-secondary"} style={{ flex: "1 1 100%", minWidth: 0 }} disabled={busy}
              onEarlyRelease={() => setFinishHoldHint(true)} onConfirm={() => void handleCompleteWorkout("COMPLETED")}>COMPLETE</HoldButton>
            <div className="live-finish__row">
              <HoldButton className="btn-secondary" style={{ flex: 1, minWidth: 0 }} disabled={busy}
                onEarlyRelease={() => setFinishHoldHint(true)} onConfirm={() => void handleCompleteWorkout("PARTIAL")}>PARTIAL</HoldButton>
              <button className="btn-secondary" style={{ flex: 1, minWidth: 0 }} disabled={busy} onClick={handleStopClick}>{describeStopAction(hasLoggedAnySet)}</button>
            </div>
            <p className="meta" role="status" style={{ margin: finishHoldHint ? "6px 0 0" : 0 }}>{finishHoldHint ? "Hold to finish." : ""}</p>
            {showStopConfirm && (
              <div className="live-finish__confirm">
                <p className="card-body">{describeStopConfirm(sets.length)}</p>
                <div className="live-finish__row">
                  <button className="btn-secondary" style={{ flex: 1, minWidth: 0 }} disabled={busy} onClick={() => void actuallyStop()}>STOP WORKOUT</button>
                  <button className="btn-secondary" style={{ flex: 1, minWidth: 0 }} onClick={() => setShowStopConfirm(false)}>KEEP GOING</button>
                </div>
              </div>
            )}
          </div>
        );
        return (
          <GymMode
            routineTitle={routine}
            routineNote={readRoutineNote(session.templateId)}
            headingRef={exerciseHeadingRef}
            exercise={ex}
            exerciseIndex={currentExerciseIndex}
            exerciseCount={activeExercises.length}
            progress={{ done: workingLogged, total: prescribed }}
            setNumber={n}
            allComplete={allExercisesComplete}
            setKind={display?.setKind}
            weight={display?.weight ?? ""}
            reps={display?.reps ?? ""}
            ghost={lastPerformedSets[ex.exerciseId]}
            exerciseUntouched={loggedSetNumbers(ex.exerciseId).size === 0}
            sessionExerciseIds={activeExercises.map((e) => e.exerciseId)}
            notice={n !== null && logSetNotice?.key === inputKey(ex.exerciseId, n) ? logSetNotice.message : null}
            busy={busy}
            onAdjustWeight={(delta) => n !== null && adjustWeight(ex.exerciseId, n, delta)}
            onAdjustReps={(delta) => n !== null && adjustReps(ex.exerciseId, n, delta)}
            onSetWeight={(value) => n !== null && patchInput(ex.exerciseId, n, { weight: value })}
            onSetReps={(value) => n !== null && patchInput(ex.exerciseId, n, { reps: value })}
            onLog={() => n !== null && void handleLogSet(ex.exerciseId, n)}
            timedSet={isTimed(ex) && n !== null ? (
              <TimedSet setNumber={n} targetSec={targetSecOf(ex)} disabled={busy}
                value={getInputDisplay(ex.exerciseId, n).durationSec ?? ""}
                onChange={(v) => patchInput(ex.exerciseId, n, { durationSec: v })}
                onStart={(startedAt) => restAlert.hold(session.id, subs[ex.exerciseId] || ex.name, n, targetSecOf(ex), startedAt)} bridgeBuzzes={bridgeHoldsHold}
                onDone={(held) => void handleLogSet(ex.exerciseId, n, held)} />
            ) : undefined}
            onExit={exitLive}
            onNextExercise={() => { setFocusedExerciseId(null); requestAnimationFrame(() => exerciseHeadingRef.current?.focus()); }}
            onSaveCue={async (exerciseId, cue) => {
              const acknowledge = captureCommitFeedback();
              await setExerciseCue(session.beyondDayId, exerciseId, cue);
              acknowledge("LIGHT");
            }}
            context={<>
              {/* GRAYSON-SUPERSETS-001 (PR A): the cue names the next in the group, or the first back on the group's last. */}
              {cue && <p className="meta train-plates" data-superset-cue>Superset · {cue.kind === "THEN" ? "then" : "back to"} {nameOf(cue.exerciseId)}</p>}
              {displayedSubstitution && <p className="meta">{recordedSubstitution ? "Recorded as" : "Recording as"}: {displayedSubstitution}</p>}
              {swapReceipt && swapReceipt.sessionId === session.id && swapReceipt.exerciseId === ex.exerciseId
                && <SwapReceiptLine key={swapReceipt.saved.map((s) => s.eventId).join() || swapReceipt.note} receipt={swapReceipt} onDone={() => setSwapReceipt(null)} />}
            </>}
            delta={<DeltaProposal proposal={proposal && proposal.exerciseId === ex.exerciseId ? proposal : null} why={proposalWhy} busy={busy} onAnswer={answerProposal} onToggleWhy={() => setProposalWhy((v) => !v)} />}
            loggedRows={liveSetRows(ex)}
            rest={isResting && restRemainingMs !== null ? <>
              <RestRing restKey={session.activeRestEndsAt ?? ""} remainingMs={restRemainingMs} clock={formatRestRemaining(restRemainingMs)} totalSec={restStartRef.current ?? null} complete={restComplete} justDone={restJustDone}
                onMinus={() => void handleAdjustRest(-15)} onPlus={() => void handleAdjustRest(15)} onSkip={() => void handleSkipRest()}
                buzz={{ enabled: restBuzz.enabled, onToggle: toggleRestBuzz }} />
              {/* GRAYSON-TRAIN-LOCKSCREEN-001: the lock-screen switch sits under the ring. */}
              <LockScreenSwitch state={lockScreen} />
              <RestAlertSettings alert={restAlert} />
            </> : null}
            nextLabel={roundNext ? `Next: ${nameOf(roundNext.exerciseId)} · set ${roundNext.setNumber}`
              : next ? `Next: ${next.name} · ${next.sets} × ${next.repRangeLow}–${next.repRangeHigh}` : null}
            onOpenList={() => setLiveSheet("LIST")}
            onOpenSheet={() => setLiveSheet("EXERCISE")}
            complete={finish}
            pain={<DeltaPain exerciseName={ex.name} open={painFor === ex.exerciseId} busy={busy} onOpen={() => setPainFor(ex.exerciseId)} onStop={(skip) => void stopForPain(ex.exerciseId, skip)} onCancel={() => setPainFor(null)} />}
            overlays={<>
              {/* The exercise list: every exercise with its sets done, tap to jump, ADD EXERCISE and FINISH. */}
              <LogSheet open={liveSheet === "LIST"} title="EXERCISES" onClose={() => { setLiveSheet(null); setChangeSheet(null); setMoveNote(null); }}
                returnFocusTo={() => {
                  if (!returnToExercise.current) return null;
                  returnToExercise.current = false;
                  return exerciseHeadingRef.current;
                }}>
                {liveSheet === "LIST" && <>
                {/* GRAYSON-SUPERSETS-001 (PR B): what DO NEXT / DO LAST did, with UNDO. */}
                <p className={`set-fix-undo${moveUndo || moveNote ? "" : " set-fix-undo--empty"}`} role="status">
                  {moveUndo ? <><span>{moveUndo.line}</span>
                    <button ref={moveUndoRef} type="button" className="btn-secondary set-fix-undo__btn" disabled={busy} onClick={() => void undoMove()}>UNDO</button></>
                    : moveNote && <span>{moveNote}</span>}
                </p>
                <ol className="live-list" aria-label="Today's exercises">
                  {(() => {
                    // Groups move whole; nothing moves that has sets done, or the group he's on.
                    const groups = supersetGroups(activeExercises);
                    const groupAt = (id: string) => groups.findIndex((g) => g.some((m) => m.exerciseId === id));
                    const on = groupAt(ex.exerciseId);
                    return activeExercises.map((e, i) => {
                    const done = isExerciseComplete(e);
                    const isCurrent = e.exerciseId === ex.exerciseId;
                    const loggedCount = loggedSetNumbers(e.exerciseId).size;
                    const at = groupAt(e.exerciseId);
                    const movable = at >= 0 && at !== on && groups[at]!.every((m) => !sets.some((x) => x.exerciseId === m.exerciseId));
                    const canNext = movable && at !== on + 1;
                    const canLast = movable && at !== groups.length - 1;
                    return <li key={e.exerciseId}>
                      <button type="button" className="live-list__row" aria-current={isCurrent ? "step" : undefined} disabled={busy}
                        aria-label={`${e.name} — ${loggedCount} of ${e.sets} sets${done ? ", complete" : ""}`}
                        onClick={() => { returnToExercise.current = true; setFocusedExerciseId(e.exerciseId); setLiveSheet(null); }}>
                        <span className="live-list__n" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                        <span className="live-list__name" aria-hidden="true">{e.name}</span>
                        <span className="live-list__sets" aria-hidden="true">{done && <span className="diamond" />}{loggedCount}/{e.sets}</span>
                      </button>
                      {(canNext || canLast) && <div className="live-list__moves">
                        {canNext && <button type="button" className="btn-secondary" disabled={busy} aria-label={`Do ${e.name} next`}
                          onClick={() => void handleMove(e.exerciseId, "NEXT", ex.exerciseId)}>DO NEXT</button>}
                        {canLast && <button type="button" className="btn-secondary" disabled={busy} aria-label={`Do ${e.name} last`}
                          onClick={() => void handleMove(e.exerciseId, "LAST", ex.exerciseId)}>DO LAST</button>}
                      </div>}
                    </li>;
                    });
                  })()}
                </ol>
                {/* GRAYSON-WORKOUT-CHANGES-001: ADD EXERCISE, today only until KEEP at the end. */}
                {changeSheet?.kind === "ADD"
                  ? <AddExerciseSheet sessionId={session.id} today={activeExercises} onChanged={async (id) => { setLiveSheet(null); await afterWorkoutChange(id); }} onClose={() => setChangeSheet(null)} />
                  : <div className="train-change-acts"><button type="button" className="btn-secondary" disabled={busy} onClick={() => setChangeSheet({ kind: "ADD" })}>ADD EXERCISE</button></div>}
                {/* GRAYSON-TRAIN-LOCKSCREEN-001: the switch sits under the rest ring while resting, so this sheet shows it
                    only between rests, one switch on screen at a time. It comes before Finish, so the Finish heading
                    sits right on the finish buttons (GRAYSON-POLISH-001 R5). */}
                {/* GRAYSON-REST-ALERT-001: likewise REST ALERT, so he can set it before the first rest. It sits above the
                    lock-screen switch, which stays right on the Finish heading (R5). */}
                {!isResting && <RestAlertSettings alert={restAlert} />}
                {!isResting && <LockScreenSwitch state={lockScreen} />}
                <p className="section-label">Finish</p>
                {!allExercisesComplete && finish}
                {allExercisesComplete && <p className="meta">Every set is logged. COMPLETE is on the workout screen.</p>}
                </>}
              </LogSheet>
              {/* The exercise sheet: everything about this exercise that isn't the set in front of him. */}
              <LogSheet open={liveSheet === "EXERCISE"} title={ex.name.toUpperCase()} onClose={() => { setLiveSheet(null); setChangeSheet(null); setFindByMuscle(false); }}>
                {liveSheet === "EXERCISE" && <div className="live-sheet">
                  {/* GRAYSON-TRAIN-NOTES-001 / HOWTO-001: his note, and how to do it. */}
                  <ExerciseNoteBlock exerciseId={ex.exerciseId} name={ex.name} sessionId={session.id}
                    beside={howToFor(ex.exerciseId) && <button type="button" className="btn-secondary howto-open" aria-label={`How to do ${ex.name}`}
                      onClick={() => setHowToOpen({ id: ex.exerciseId, name: ex.name })}>HOW TO</button>} />
                  {/* GRAYSON-PROGRESSION-RULE-001: his own rule for this lift; not for timed lifts or a step of 0. */}
                  {!isTimed(ex) && ex.incrementLbs > 0 && session.sessionType !== "RECOVERY" && (
                    <ProgressionRuleRow key={ex.exerciseId} exercise={ex} onChange={() => {
                      const sessionType = session.sessionType as "STANDARD" | "REDUCED";
                      void getProgressionSuggestion(session.templateId as WorkoutTemplateId, sessionType, ex.exerciseId, new Date(), ex)
                        .then((next) => setProgressionSuggestions((prev) => ({ ...prev, [ex.exerciseId]: next })), () => undefined);
                    }} />
                  )}
                  <p className="meta train-live-ref">
                    LAST TIME: {lastPerformedSets[ex.exerciseId] ? <>{lastPerformedSets[ex.exerciseId]!.weight} lb x {lastPerformedSets[ex.exerciseId]!.reps}{lastPerformedSets[ex.exerciseId]!.recordedAt && ` · ${new Date(lastPerformedSets[ex.exerciseId]!.recordedAt!).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`}</> : "no recorded set"}
                  </p>
                  <p className="meta train-live-ref">
                    BEST: {bestRecords[ex.exerciseId]
                      ? `${describeRecordCard(bestRecords[ex.exerciseId]!.record)} · ${new Date(bestRecords[ex.exerciseId]!.recordedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`
                      : "No personal record yet"}
                  </p>
                  {/* ULTIMATE-FOUNDATION-002: this lift's curve and recent sessions. */}
                  <LiftHistoryControl exerciseId={ex.exerciseId} exerciseName={ex.name} />
                  {progressionSuggestions[ex.exerciseId] && describeProgressionAdvisory(progressionSuggestions[ex.exerciseId]!) && (
                    <p className="card-body live-sheet__advice">{describeProgressionAdvisory(progressionSuggestions[ex.exerciseId]!)}</p>
                  )}
                  {/* The next set's type and reps left (SET DETAILS), and SKIP SET. */}
                  {n !== null && display && <>
                    <SetDetails value={display} disabled={busy} allowDrop={!isTimed(ex)} onChange={(patch) => patchInput(ex.exerciseId, n, patch)} />
                    <button type="button" className="btn-secondary" disabled={busy} hidden={display.setKind === "WARMUP"}
                      onClick={() => void handleSkipSet(ex.exerciseId, n).then((skipped) => { if (skipped) setLiveSheet(null); })}>SKIP SET {n}</button>
                  </>}
                  {/* GRAYSON-SET-TYPES-001: each logged working set can parent its own drop. */}
                  {dropParents.map((parent) => <button key={parent.id} type="button" className="btn-secondary"
                    aria-label={`Add a drop set after set ${parent.setNumber}`} disabled={busy}
                    onClick={() => { setLiveSheet(null); void handleAddDrop(parent, ex.incrementLbs); }}>ADD DROP AFTER SET {parent.setNumber}</button>)}
                  {/* GRAYSON-WORKOUT-CHANGES-001: SWAP; the free-text substitute and FIND BY MUSCLE below it. */}
                  {changeSheet?.kind === "SWAP" && changeSheet.exerciseId === ex.exerciseId
                    ? <SwapSheet sessionId={session.id} exercise={ex} today={activeExercises} onChanged={async (id) => { setLiveSheet(null); await afterWorkoutChange(id); }} onClose={() => setChangeSheet(null)}
                        onReceipt={(r) => setSwapReceipt(r ? { ...r, sessionId: session.id } : null)} />
                    : <div className="train-change-acts">
                        <button type="button" className="btn-secondary" disabled={busy} aria-label={`Swap ${ex.name}`}
                          onClick={() => setChangeSheet({ kind: "SWAP", exerciseId: ex.exerciseId })}>SWAP</button>
                      </div>}
                  {!loggedSetNumbers(ex.exerciseId).size && (
                    <details className="train-lift-inspect">
                      <summary className="disclosure-row">Progression and substitution</summary>
                      <p className="meta">Session: {describeTemplateSummary(activeExercises).bodyAreas}.</p>
                      <p className="meta">Rest ~60-90s between sets.</p>
                      <input aria-label="Substitute exercise (optional)" type="text" placeholder="Substitute exercise (optional)"
                        value={subs[ex.exerciseId] ?? ""} onChange={(e) => setSubs((prevSubs) => ({ ...prevSubs, [ex.exerciseId]: e.target.value }))}
                        className="input" style={{ marginBottom: 8 }} />
                      {(() => {
                        // TRAIN-CREATE-003: recent substitutions first, then his saved exercise names.
                        const recent = recentSubstitutions[ex.exerciseId] ?? [];
                        const suggestions = [...recent, ...customExerciseNames.filter((name) => !recent.includes(name))];
                        return <div className="live-sheet__chips">
                          {/* GRAYSON-TRAIN-BODYMAP-001: another exercise for the same muscle, filled in like a quick-pick. */}
                          <button type="button" className="btn-secondary" aria-expanded={findByMuscle} onClick={() => setFindByMuscle((v) => !v)}>FIND BY MUSCLE</button>
                          {suggestions.map((name) => <button key={name} type="button" className="btn-secondary" onClick={() => setSubs((prevSubs) => ({ ...prevSubs, [ex.exerciseId]: name }))}>{name}</button>)}
                        </div>;
                      })()}
                      {findByMuscle && (() => {
                        const initialGroup = groupForExercise(ex.exerciseId, customExercisesForMap, undefined, openGroupsForMap);
                        // Keyed on the group: BodyMap reads it on mount, so a group that arrives after the map opened still lands.
                        return <BodyMap key={initialGroup ?? "none"} initialGroup={initialGroup}
                          onPick={(name) => { setSubs((prevSubs) => ({ ...prevSubs, [ex.exerciseId]: name })); setFindByMuscle(false); }}
                          onHowTo={(entry) => setHowToOpen({ id: entry.howToId ?? entry.id, name: entry.name })} />;
                      })()}
                    </details>
                  )}
                  {/* Delta's reasons, when it has a line for this exercise. */}
                  {proposal && proposal.exerciseId === ex.exerciseId && <div className="live-sheet__why">
                    <p className="tool-label">WHY DELTA SUGGESTS {proposal.to} LB</p>
                    <ul className="train-delta__whylist">{proposal.why.map((w) => <li key={w} className="meta">{w}</li>)}</ul>
                  </div>}
                </div>}
              </LogSheet>
              {howToOpen && <ExerciseHowToSheet exerciseId={howToOpen.id} name={howToOpen.name} onClose={() => setHowToOpen(null)} />}
            </>}
          />
        );
      })()}
      </>}
      </div>
      {/* GRAYSON-TRAIN-RUN-001: the running card, live run and plan. While a run is live (or its finish sheet is open)
          the lift content steps aside, so a lift can't start mid-run; the running command refuses mid-lift.
          It sits after the lift content (one mount point, so a live run keeps its state): TRAIN-HOME keeps START
          WORKOUT on the first screen at 360 px and TRAIN opening at the top; a live run still leads, as the lift
          content above it is hidden then. */}
      {trainView === "WORKOUT" && !completionSummary && !session && <RunningPanel active={active} liftActive={!!session} onRunningChange={setRunningActive}
        control={runningControl} onIdleInfo={setRunInfo} idleCard={false} onPlanChange={(open) => { setRunPlanOpen(open); if (!open) returnToList(); }} />}
      {/* #630 review: kept mounted across views (hidden), as before, so an open edit survives HISTORY and back. */}
    </div>
  );
}

/** "chest, legs, and triceps" → "Chest, legs, and triceps" (CSS capitalize would also capitalize "and"). */
const sentenceCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
