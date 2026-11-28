import { LockScreenSwitch, useLockScreenSets } from "./LockScreenSets";
import type { PlannedSet } from "../../../application/lockScreenSets";
import { ExerciseNoteBlock } from "../../components/ExerciseNoteLine";
import { BodyMap } from "../../components/BodyMap";
import { groupForExercise } from "../../../application/exerciseByMuscle";
import type { CustomExercise } from "../../../domain/workout/customExercise";
import { WorkoutRecap } from "./WorkoutRecap";
import { SetDetails } from "./SetDetails";
import { isWorkingSet, compareSetOrder, formatHold, isTimed, targetSecOf } from "../../../domain/workout/types";
import { TimedSet } from "./TimedSet";
import { TrainLibrary } from "./TrainLibrary";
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
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { haptic } from "../../feel/haptics";
import { describeError } from "../../errorMessage";
import { ConfirmIcon, Icon } from "../../icons/Icon";
import { CommandSurface } from "../../components/CommandSurface";
import { OperatorHeader } from "../../components/OperatorHeader";
import "../more/systemsHome.css";
import { QuickTags } from "../../components/QuickTags";
import { Readout, ReadoutGrid } from "../../components/ReadoutGrid";
import "./operator.css";
import "./trainFoundation.css";
import "./trainLive.css";
import { CalendarDays, History as HistoryIcon, Trophy } from "lucide-react";
import { CommandBar, Panel, SourceTag, Sparkline } from "../../foundation/primitives";
import { getTrainHome, type TrainHome } from "../../../application/trainHomeQueries";
import { describeDayContext } from "../../../application/dayContext";
import { Section } from "../../components/Section";
import { describePlates, describeWarmUpFor, usesBarbellPlates } from "./plates";
import { RecordsList } from "./RecordsList";
import { TrainingHistory } from "./TrainingHistory";
import { LiftHistoryControl } from "./LiftHistory";
import { workoutVolumeLbs } from "../../../application/trainHistoryQueries";
import { rememberRestAdjustment, restStartSeconds } from "../../../application/restMemory";
import { SetFixSheet, useSetFixUndo } from "./SetFixSheet";
import { restEndBuzz, shouldBuzzRestEnd } from "../../feel/restEndBuzz";
import { getRestBuzzPreference, setRestBuzzPreference, type RestBuzzPreference } from "../../../application/restBuzzQueries";
import { RunningPanel } from "./RunningSession";
import { ExerciseHowToSheet } from "../../components/ExerciseHowToSheet";
import { howToFor } from "../../../domain/workout/exerciseHowTo";
import { GymMode } from "./GymMode";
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
import { dropWeight } from "../../../application/dropStep";
import { applyLightWeek, blockStartWeight, getBlockView, setNormalThisWeek, type BlockView } from "../../../application/trainingBlock";
import { AddExerciseSheet, KeepChangesLine, SaveAsRoutineLine, SwapSheet } from "./WorkoutChanges";
import { getLastNumbers, getWorkoutPlan } from "../../../application/workoutChanges";
import { getProgrammeView, type SequenceProgrammeView } from "../../../application/trainingProgrammeQueries";
import { getCustomExercises } from "../../../application/exerciseLibraryQueries";
import { deriveCapacity } from "../../../engine/capacity";
import { suggestSessionVariant } from "../../../engine/trainSuggestion";
import type { ProgressionSuggestion } from "../../../engine/progression";
import { useRedCapacityOverrideGate } from "../../hooks/useRedCapacityOverrideGate";
import { useDayRolloverRefresh } from "../../hooks/useDayRolloverRefresh";
import { getLighterLift } from "../../../application/lighterNightQueries";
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
  undoLastSet,
} from "../../../application/trainCommands";
import {
  describeLastStrengthSession,
  describeLastSessionLine,
  describePartialAdvancement,
  describePartialAdvancementResult,
  describeProgressionAdvisory,
  describeProgressionSummary,
  describeRecentStrengthEntry,
  describeRecommendationLabel,
  describeRecoveryPreview,
  describeStopAction,
  describeStopConfirm,
  describeTemplateSuggestion,
  describeTemplateSummary,
  describeVariantSuggestion,
  RECENT_STRENGTH_EMPTY,
  summarizeProgressionSuggestions,
  templateLabel,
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
const REST_COMPRESS_AFTER_MS = 8000;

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
  advisoryChanges: { name: string; before: string; after: string }[];
  /** Drop 4: records set this session, in logged order, already worded for display. */
  records: string[];
  /** Drop 4: total weight × reps across logged (non-skipped) sets — workoutVolumeLbs, the one volume rule. */
  volumeLbs: number;
  /** GRAYSON-WORKOUT-CHANGES-001: the routine's label for the end-of-workout question (strength workouts only). */
  routineLabel?: string;
  /** GRAYSON-ONE-OFF-001: an empty workout with no routine (offers SAVE AS ROUTINE). */
  oneOff?: boolean;
}

/**
 * TONIGHT-001: TODAY's morning call opens TRAIN with the operator's choice already
 * made: the full session (STANDARD) or the short one (REDUCED). TRAIN's own flow,
 * including the RED override, still governs the start.
 */
export type TrainDestination = "HISTORY" | "RECORDS" | "RECOVERY" | "WORKOUT" | "WORKOUT_STANDARD" | "WORKOUT_REDUCED"
  /**
   * GRAYSON-ONE-OFF-001: TODAY's START and START EMPTY. TRAIN starts the workout through its own START path (the RED
   * override question, the in-flight guard, an open session resumed rather than doubled), then shows it live.
   */
  | "START_PLANNED" | "START_PLANNED_REDUCED" | "START_EMPTY"
  /** GRAYSON-TRAIN-HOME-001: MORE's ROUTINES · WORKOUTS opens TRAIN's one routines list. */
  | "ROUTINES";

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
  const [capacityForm, setCapacityForm] = useState<SessionType>("STANDARD");
  // DECLUTTER-001: the template/variant override chips sit behind one
  // CHANGE tap so START WORKOUT stays on the first screen. Opens itself for
  // the TODAY → RECOVERY handoff, whose focus target is the RECOVERY chip.
  const [overridePickerOpen, setOverridePickerOpen] = useState(destination === "RECOVERY");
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
  const [bestRecords, setBestRecords] = useState<Record<string, RecordCard>>({});
  const focusValues = useRef<Record<string, string>>({});
  function openTrainView(view: "WORKOUT" | "HISTORY" | "RECORDS" | "PROGRESS") {
    setTrainView(view);
    if (view === "RECORDS") setVisitedRecords(true);
    if (view === "HISTORY") setVisitedHistory(true);
  }
  useEffect(() => { if (recordsFocus) openTrainView("RECORDS"); }, [recordsFocus]);
  // GYM-001: the full-screen gym view over the active workout.
  const [gymModeOpen, setGymModeOpen] = useState(false);
  const gymModeButtonRef = useRef<HTMLButtonElement>(null);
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
  // counter this state would need to pause/resume itself. `restTouchedAt`
  // drives the ambient-compression window: reset on every rest-widget
  // interaction (including a fresh rest just starting), read against
  // `nowTick` to decide whether the widget has been idle long enough to
  // compress.
  const [nowTick, setNowTick] = useState(Date.now());
  const [restTouchedAt, setRestTouchedAt] = useState(Date.now());
  // TRAIN-CREATE-002: the operator's own custom templates, loaded once per
  // refresh() cycle (same pattern as lastStrengthSession/etc. above) —
  // exercisesFor/templateLabel take this as an explicit argument rather
  // than reading component state themselves, so they stay pure functions.
  const [customTemplates, setCustomTemplates] = useState<CustomWorkoutTemplate[]>([]);
  // GRAYSON-ROUTINE-EDIT-001: A, B and C in force, the live workout's exercises as they were when it started, and the
  // routine editor (null closed; a template id opens straight into that routine).
  const [builtInRoutines, setBuiltInRoutines] = useState<Record<string, ExercisePrescription[]>>({});
  const [sessionExercises, setSessionExercises] = useState<ExercisePrescription[] | null>(null);
  const [routinesOpen, setRoutinesOpen] = useState<{ templateId: string | null } | null>(null);
  // GRAYSON-WORKOUT-CHANGES-001: SWAP (on the current exercise) or ADD EXERCISE, open on the live workout.
  // GRAYSON-WEEK-PLAN-001: null without a week plan; else whether today is planned or Rest. And the week view.
  const [weekPlanToday, setWeekPlanToday] = useState<"PLANNED" | "REST" | null>(null);
  const [weekOpen, setWeekOpen] = useState(false);
  // GRAYSON-TRAIN-HOME-001: the exercise library, in the workout card's place.
  const [libraryOpen, setLibraryOpen] = useState(false);
  // GRAYSON-BLOCK-CYCLE-001: the block in force (its line, and whether today is a light week).
  const [blockView, setBlockView] = useState<BlockView | null>(null);
  const [changeSheet, setChangeSheet] = useState<{ kind: "SWAP"; exerciseId: string } | { kind: "ADD" } | null>(null);
  const [sequenceProgramme, setSequenceProgramme] = useState<SequenceProgrammeView | null>(null);
  const [programmeRefreshKey, setProgrammeRefreshKey] = useState(0);
  // TRAIN-CREATE-003: names only, offered as substitution quick-picks
  // alongside recentSubstitutions — never a foreign-key reference, same
  // free-text substitutedName field as today.
  const [customExerciseNames, setCustomExerciseNames] = useState<string[]>([]);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const completionHeadingRef = useRef<HTMLHeadingElement>(null);
  const exerciseHeadingRef = useRef<HTMLHeadingElement>(null);
  const recoveryChoiceRef = useRef<HTMLButtonElement>(null);
  const destinationConsumedRef = useRef(false);
  const { guard, ConfirmPanel } = useRedCapacityOverrideGate();

  useEffect(() => {
    if (!session?.activeRestEndsAt) return;
    const interval = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [session?.activeRestEndsAt]);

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
    if (buzz) restEndBuzz(restBuzz.strength);
  }, [nowTick, session?.activeRestEndsAt, restBuzz]);
  const toggleRestBuzz = () => {
    const next = { ...restBuzz, enabled: !restBuzz.enabled };
    setRestBuzzPreference(next);
    setRestBuzz(next);
  };

  useEffect(() => {
    if (active) void refresh(hasReadRef.current);
  }, [active]);
  // DROP 0: re-read after a 16:30 rollover (never during a workout — rollover waits for it to end).
  useDayRolloverRefresh(refresh);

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
    onDestinationConsumed?.();
    if (!session && destination === "RECOVERY") { variantChosenRef.current = true; setChosenVariant("RECOVERY"); setOverridePickerOpen(true); }
    if (!session && (destination === "WORKOUT_STANDARD" || destination === "WORKOUT_REDUCED")) {
      variantChosenRef.current = true;
      setChosenVariant(destination === "WORKOUT_STANDARD" ? "STANDARD" : "REDUCED");
    }
    // GRAYSON-ONE-OFF-001: START from TODAY, from a fresh read (review of #734).
    if (destination === "START_PLANNED" || destination === "START_PLANNED_REDUCED" || destination === "START_EMPTY") void startFromToday(destination);
    if (destination === "ROUTINES") { setWeekOpen(false); setLibraryOpen(false); setRoutinesOpen({ templateId: null }); }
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
    setCapacityForm(suggestion.variant === "RESET" ? "STANDARD" : suggestion.variant);

    const programmeView = await getProgrammeView();
    setSequenceProgramme(programmeView.sequence);
    // GRAYSON-WEEK-PLAN-001: his week plan's routine for today first, when he has one.
    const weekPlanned = programmeView.revision.programme?.mode === "WEEK_PLAN" ? programmeView.planned.templateId : null;
    setWeekPlanToday(programmeView.revision.programme?.mode === "WEEK_PLAN" ? (weekPlanned === null ? "REST" : "PLANNED") : null);
    const nextTemplate = weekPlanned !== null
      ? weekPlanned
      : programmeView.sequence?.status === "READY" && programmeView.sequence.nextMember
        ? programmeView.sequence.nextMember.templateId
        : await suggestTemplateForNextWorkout();
    setSuggestedTemplate(nextTemplate);
    if (!preserveChoice) templateChosenRef.current = false;
    if (!templateChosenRef.current) setChosenTemplate(nextTemplate);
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
        : lighterShort ? "REDUCED"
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
      setSets([]);
      setProgressionSuggestions({});
      setLastPerformedSets({});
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
      setProgressionSuggestions({});
      setLastPerformedSets({});
      setRecentSubstitutions({});
      return;
    }
    const templateId = activeSession.templateId as WorkoutTemplateId;
    const sessionType = activeSession.sessionType as "STANDARD" | "REDUCED";
    // GRAYSON-ROUTINE-EDIT-001: the routine as it was when this workout started; an edit saved since applies next time.
    // GRAYSON-WORKOUT-CHANGES-001: with today's adds, swaps and removals.
    const exercises = (await getWorkoutPlan(activeSession)).today;
    setSessionExercises(exercises);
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
    const template = weekPlanned ?? (view.sequence?.nextMember ? view.sequence.nextMember.templateId : await suggestTemplateForNextWorkout());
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

  function reportOperationFailure(error: unknown) {
    // A command or a subsequent read may have failed. Never offer an
    // automatic write replay: reconcile canonical state first.
    setReadError(`The operation could not finish updating the screen. Read the saved workout before trying again. ${describeError(error, "Workout information is temporarily unavailable.")}`);
  }

  /**
   * Item 4/5: what a set's inputs should show by default — the previous
   * set of the SAME exercise already logged this session, else what was
   * logged last time this exercise was trained in this exact context,
   * else nothing (a true first-ever set genuinely has no basis to
   * suggest, so it stays empty rather than showing a 0 that could be
   * mistaken for an already-recorded value).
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
    return suggestion ? { weight: String(suggestion.weight), reps: String(suggestion.reps) } : { weight: "", reps: "" };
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
   * automatically starts rest — shared by handleLogSet and
   * handleLogExactRepeat below, the two paths that actually commit a set
   * (handleSkipSet does not: skipping isn't "doing a set," nothing to
   * rest from). Resets restTouchedAt so the freshly-started rest opens
   * expanded, not immediately compressed from whatever idle window a
   * prior rest left behind.
   */
  async function startRestAfterCommit(exerciseId: string) {
    if (!session) return;
    // REST-MEMORY-001: the rest you settled on for this exercise last time, else the default.
    // GRAYSON-ROUTINE-EDIT-001: the routine's rest is where it starts, until a ± in this workout moves it.
    const start = restStartSeconds(exerciseId, activeExercises.find((ex) => ex.exerciseId === exerciseId)?.restSeconds, restAdjustedRef.current.has(exerciseId));
    restExerciseRef.current = exerciseId;
    restStartRef.current = start;
    await startRest(session.id, start);
    const now = Date.now();
    setRestTouchedAt(now);
    // The ticking effect below only advances `nowTick` once its 1s
    // interval fires, which would leave the very first render of a fresh
    // rest reading against a stale `nowTick` (however old it was before
    // this rest started) for up to a second — set it fresh here too so
    // the initial countdown is correct immediately, not after a beat.
    setNowTick(now);
    await refreshSession();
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
      if (parent && session.activeRestEndsAt) await skipRest(session.id);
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
        await refreshSession();
      } else if (display.setKind !== "WARMUP") await startRestAfterCommit(exerciseId);
    } catch (error) {
      if (committed) setReadError(`Your set was recorded. Refresh the workout before continuing. ${describeError(error, "Updated workout information is unavailable.")}`);
      else setReadError(`Could not confirm set recording. Read the saved workout before trying again. ${describeError(error, "Workout information is temporarily unavailable.")}`);
    } finally {
      setWriteRef.current = false;
      setBusy(false);
    }
  }

  /**
   * P4: exact repeat of a prior set in one tap — logs directly with the
   * suggested weight/reps rather than filling the input first and
   * requiring a separate LOG tap. Same logSet call handleLogSet makes;
   * this only skips the "fill, then submit" round trip when the values
   * are already known to be exactly what was suggested.
   */
  async function handleLogExactRepeat(exerciseId: string, setNumber: number, suggestion: LastSetInfo) {
    if (busy || setWriteRef.current || !session) return;
    setWriteRef.current = true;
    setBusy(true);
    let committed = false;
    try {
      await logSet(
        session.beyondDayId,
        session.id,
        exerciseId,
        setNumber,
        suggestion.weight,
        suggestion.reps,
        subs[exerciseId] || undefined,
        { setKind: "WORKING", ...(getInputDisplay(exerciseId, setNumber).repsInReserve ? { repsInReserve: Number(getInputDisplay(exerciseId, setNumber).repsInReserve) } : {}) },
      );
      committed = true;
      haptic("SET_LOGGED");
      const fresh = await getPerformedSets(session.id);
      setSets(fresh);
      setJustLoggedKey(inputKey(exerciseId, setNumber));
      offerProposal(exerciseId, suggestion.weight, suggestion.reps, { ...getInputDisplay(exerciseId, setNumber), setKind: "WORKING" }, fresh);
      await startRestAfterCommit(exerciseId);
    } catch (error) {
      if (committed) setReadError(`Your set was recorded. Refresh the workout before continuing. ${describeError(error, "Updated workout information is unavailable.")}`);
      else setReadError(`Could not confirm set recording. Read the saved workout before trying again. ${describeError(error, "Workout information is temporarily unavailable.")}`);
    } finally {
      setWriteRef.current = false;
      setBusy(false);
    }
  }

  /**
   * TRAIN-WAVE-A (Set Commit Choreography, 2026-09-02): undoes only the
   * set this session most recently committed — offered only while
   * justLoggedKey still points at it (cleared here, and naturally
   * superseded the moment any other set is logged), so this can never
   * reach back into an arbitrary earlier set. The rest that commit
   * started is no longer valid for a set that didn't happen, so it's
   * cleared too, and the input reverts to its normal suggested default
   * (getInputDisplay/suggestedInputFor already handle that once the set
   * no longer appears in `sets`) — ready for the lifter to re-enter.
   */
  async function handleUndoLastSet() {
    const acknowledge = captureCommitFeedback();
    if (busy || setWriteRef.current || !session) return;
    // GRAYSON-TRAIN-GUIDED-001 (review on #627): a proposal never outlives the set it was based on.
    setProposal(null);
    setWriteRef.current = true;
    setBusy(true);
    try {
      if (await undoLastSet(session.beyondDayId, session.id)) acknowledge("HEAVY");
      await skipRest(session.id);
      setSets(await getPerformedSets(session.id));
      setJustLoggedKey(null);
      await refreshSession();
    } catch (error) {
      reportOperationFailure(error);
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
      if (session.activeRestEndsAt) await skipRest(session.id);
      await logSet(session.beyondDayId, session.id, parent.exerciseId, parent.setNumber, dropWeight(parent.weight, incrementLbs), parent.reps,
        parent.substitutedName, { setKind: "DROP", dropOf: parent.id });
      feedback("LIGHT");
      setSets(await getPerformedSets(session.id));
      await refreshSession();
    } catch (error) {
      reportOperationFailure(error);
    } finally {
      setWriteRef.current = false; setBusy(false);
    }
  }

  function handleTouchRest() {
    setRestTouchedAt(Date.now());
  }

  async function handleAdjustRest(deltaSeconds: number) {
    if (!session) return;
    setRestTouchedAt(Date.now());
    try {
      await adjustRest(session.id, deltaSeconds);
      rememberRestAdjustment(restExerciseRef.current, deltaSeconds, restStartRef.current ?? undefined);
      // The next ± builds on this one; later sets of this exercise start from the remembered length.
      if (restStartRef.current !== null) restStartRef.current += deltaSeconds;
      if (restExerciseRef.current) {
        restAdjustedRef.current.add(restExerciseRef.current);
        try { localStorage.setItem(`beyond:rest-adjusted:${session.id}`, JSON.stringify([...restAdjustedRef.current])); } catch { /* Storage may be unavailable. */ }
      }
      await refreshSession();
    } catch (error) {
      reportOperationFailure(error);
    }
  }

  async function handleSkipRest() {
    if (!session) return;
    try {
      await skipRest(session.id);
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
    if (use) patchInput(proposal.exerciseId, proposal.nextSetNumber, { weight: String(proposal.to) });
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
      setSets(await getPerformedSets(session.id));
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
      const durationMinutes = Number.isFinite(startedAtMs)
        ? Math.max(0, Math.round((Date.now() - startedAtMs) / 60000))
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

      acknowledge("HEAVY");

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
        durationMinutes,
        nextLabel: await (async () => {
          const programme = await getProgrammeView();
          return programme.sequence?.status === "READY" && programme.sequence.nextMember
            ? `${programme.sequence.nextMember.key} · ${programme.sequence.nextMember.name}`
            : `Template ${await suggestTemplateForNextWorkout()}`;
        })(),
        advisoryChanges,
        records,
        volumeLbs,
        ...((sessionType === "STANDARD" || sessionType === "REDUCED") && templateId ? { routineLabel: templateLabel(templateId, customTemplates) } : {}),
        ...((sessionType === "STANDARD" || sessionType === "REDUCED") && !templateId ? { oneOff: true } : {}),
      });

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
  const suggestedExercises = blockView?.lightToday ? applyLightWeek(plannedExercises, blockView.settings) : plannedExercises;
  const suggestedSummary = describeTemplateSummary(suggestedExercises);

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
  function describeGymLastSet(): { label: string; record?: string } | undefined {
    const last = [...sets].sort(compareSetOrder).at(-1);
    if (!last) return undefined;
    const name = activeExercises.find((ex) => ex.exerciseId === last.exerciseId)?.name ?? last.exerciseId;
    const label = `${name} ${last.setKind === "WARMUP" ? "warm-up" : `#${last.setNumber}`} — ${last.skipped ? "skipped" : `${last.weight} × ${last.reps}`}`;
    const record = sessionRecords.get(last.id);
    return record ? { label, record: describePersonalRecord(record).replace("NEW PR — ", "") } : { label };
  }

  // GYM-POLISH-001: closing gym mode hands keyboard focus back to its button.
  const closeGymMode = useCallback(() => {
    setGymModeOpen(false);
    requestAnimationFrame(() => gymModeButtonRef.current?.focus());
  }, []);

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
  const restCompressed = isResting && nowTick - restTouchedAt > REST_COMPRESS_AFTER_MS;
  // GRAYSON-TRAIN-REST-001: the one-time highlight and announcement belong to the end he just reached.
  const restJustDone = restComplete && restDoneEnd !== null && restDoneEnd === session?.activeRestEndsAt;

  const programmePanel = (
    <TrainingProgrammePanel active={active && trainView === "WORKOUT"} refreshKey={programmeRefreshKey} disabled={busy} startDisabled={!!session} capacityForm={capacityForm} selectedForm={chosenVariant} onProgrammeChanged={() => void refresh(true)} onStart={(templateId, requestedForm, programmeContext) => {
        const requested = requestedForm ?? chosenVariant;
        const variant = requestedForm ? requested : requested === "RECOVERY" ? "STANDARD" : requested;
        templateChosenRef.current = true; variantChosenRef.current = true;
        setChosenTemplate(templateId); setChosenVariant(variant);
        void handleStart(templateId, variant, programmeContext);
      }} />
  );
  return (
    <div className="screen fade-in train-field train-operator bf" data-training-view={trainView} data-workout-active={Boolean(session)}>
      {calibrationPreview && <CalibrationPreview
        exercise={calibrationPreview.exercise}
        templateLabel={templateLabel(chosenTemplate, customTemplates)}
        {...(calibrationPreview.lastSet ? { lastSet: calibrationPreview.lastSet } : {})}
        {...(calibrationPreview.cue ? { personalCue: calibrationPreview.cue } : {})}
        {...(calibrationPreview.readError ? { readError: calibrationPreview.readError } : {})}
        onClose={() => setCalibrationPreview(null)}
      />}
      {planDraftOpen && <TrainPlanDraft onClose={() => setPlanDraftOpen(false)} onSaved={() => { setProgrammeRefreshKey((value) => value + 1); void refresh(true); }} />}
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
      <OperatorHeader destination="train" headingRef={headingRef} focusable>BEYOND // TRAIN</OperatorHeader>
      {/* TRAIN-HOME-001 (Gavin's pick "A", 2026-11-09): TRAIN opens like YOUR LIFE, MORE and DATA — the date,
          YOUR TRAINING. and its purpose line — kept compact so START WORKOUT still lands on the first phone
          screen (DECLUTTER-001). Hidden during a workout: the live session view is unchanged. */}
      {!session && trainView === "WORKOUT" && (completionSummary
        ? <p className="train-purpose">Review what you recorded.</p>
        : <section className="bf train-home" aria-labelledby="train-home-title">
            {/* VISUAL-FOUNDATION-002 (Gavin, 2026-11-14): the foundation's command bar replaces the hero. TRAIN-HOME-001's
                heading stays for screen readers and its purpose line stays in the bar. No bar action: START WORKOUT lives
                on the suggested workout, so there is only ever one way to start. */}
            <h2 id="train-home-title" className="visually-hidden">YOUR TRAINING.</h2>
            <CommandBar eyebrow="TRAIN // STRENGTH" context={<>
              <p className="bf-bar__day" data-train-day><span className="bf-bar__date">{new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toUpperCase()}</span>
                {trainHome && (() => { const c = describeDayContext(trainHome.day, trainHome.schedule); return <span className="bf-bar__ctx">{c.text}{c.basis === "schedule" ? <em> · schedule</em> : null}</span>; })()}</p>
              <p className="train-purpose">Prepare your workout. You choose the session.</p>
              {/* C4.4: read only after TRAIN's own day read has succeeded, so it never competes with it. */}
              {trainHome && <TrainWindowLine active={active} />}
            </>} />
          </section>)}

      <div className="train-switcher" role="group" aria-label="Training views">
        {(["WORKOUT", "HISTORY", "RECORDS", "PROGRESS"] as const).map((view) => <button key={view} type="button"
          className="btn-secondary" aria-pressed={trainView === view} onClick={() => openTrainView(view)}>{view}</button>)}
      </div>
      {visitedHistory && <div hidden={trainView !== "HISTORY"}><TrainingHistory active={active && trainView === "HISTORY"} customTemplates={customTemplates} onClose={() => openTrainView("WORKOUT")} /></div>}
      {visitedRecords && <div hidden={trainView !== "RECORDS"}><RecordsList active={active && trainView === "RECORDS"} focusExerciseId={recordsFocus} onClose={() => openTrainView("WORKOUT")} /></div>}
      {/* GRAYSON-TRAIN-PROGRESS-001: one tap from today's workout, read only. */}
      {trainView === "PROGRESS" && <TrainProgress active={active} />}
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

      {completionSummary && (
        <div
          // TRAIN-WAVE-A (Workout Secured, 2026-09-02): the distinguished
          // closure treatment is a genuine COMPLETED outcome only — a
          // PARTIAL save is real, honest history (Decision Register:
          // "neutral wording, not fail"), but it isn't the thing DONOR-001's
          // feedback grammar calls "the strongest routine TRAIN closure";
          // giving it the same earned spectacle would cheapen what
          // COMPLETED actually means.
          className={`fade-in${completionSummary.status === "COMPLETED" ? " workout-secured" : ""}`}
          style={{ padding: "var(--space-6) 0", marginBottom: "var(--space-5)" }}
        >
          <h2 ref={completionHeadingRef} tabIndex={-1} className="card-title" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {completionSummary.status === "COMPLETED" ? (
              <ConfirmIcon size={20} />
            ) : (
              <span aria-hidden="true" className="diamond" />
            )}
            {completionSummary.status === "COMPLETED" ? "WORKOUT COMPLETE" : "WORKOUT SAVED — PARTIAL"}
          </h2>
          <p className="card-body" style={{ marginBottom: 8 }}>
            {sentenceCase(completionSummary.bodyAreas) || "Workout"}
          </p>
          <ReadoutGrid className="train-session-readout">
            <Readout label="EXERCISES" value={`${completionSummary.exercisesTouched} / ${completionSummary.totalExercises}`} />
            <Readout label="SETS LOGGED" value={completionSummary.setsLogged} detail={completionSummary.setsSkipped > 0 ? `${completionSummary.setsSkipped} skipped` : undefined} />
            {completionSummary.durationMinutes !== null && <Readout label="MINUTES" value={completionSummary.durationMinutes} />}
          </ReadoutGrid>
          {completionSummary.status === "PARTIAL" && (
            <p className="meta" style={{ marginBottom: 8 }}>
              {describePartialAdvancementResult(completionSummary.sessionType)}
            </p>
          )}
          {completionSummary.volumeLbs > 0 && (
            <p className="meta" style={{ marginBottom: 4 }}>Volume: {completionSummary.volumeLbs.toLocaleString("en-US")} lb</p>
          )}
          <WorkoutRecap sessionId={completionSummary.sessionId} />
          {completionSummary.records.length > 0 && (
            <div style={{ marginTop: 8, marginBottom: 8 }}>
              <p className="meta" style={{ marginBottom: 4 }}>
                {completionSummary.records.length === 1 ? "1 new PR:" : `${completionSummary.records.length} new PRs:`}
              </p>
              {completionSummary.records.map((r, i) => (
                <p key={`${i}-${r}`} className="card-body" style={{ margin: 0 }}>{r}</p>
              ))}
            </div>
          )}
          {/* GRAYSON-TRAIN-GUIDED-001: one consolidated review; nothing here was stored beyond your sets and skips. */}
          {guidanceNotes.length > 0 && <div className="train-delta train-delta--review" role="group" aria-label="What Delta noticed">
            <p className="train-delta__line"><span className="train-delta__who">WHAT DELTA NOTICED</span></p>
            <ul className="train-delta__whylist">{reviewLines(guidanceNotes).map((line, i) => <li key={`${i}-${line}`} className="meta">{line}</li>)}</ul>
            <p className="meta">Only your sets and skips were saved. Next time's suggestions come from those, as always.</p>
          </div>}
          <p className="meta" style={{ marginBottom: 8 }}>Next up: {completionSummary.nextLabel}.</p>
          {completionSummary.advisoryChanges.length > 0 && (
            <div style={{ marginTop: 8, marginBottom: 8 }}>
              <p className="meta" style={{ marginBottom: 4 }}>Next time:</p>
              {completionSummary.advisoryChanges.map((c) => (
                <p key={c.name} className="card-body" style={{ margin: 0, display: "flex", alignItems: "center", gap: 6 }}>
                  <ConfirmIcon size={20} />
                  {c.name}: {c.after} (was: {c.before})
                </p>
              ))}
            </div>
          )}
          {/* GRAYSON-WORKOUT-CHANGES-001: one question, only when something changed. */}
          {completionSummary.routineLabel && <KeepChangesLine sessionId={completionSummary.sessionId} routineLabel={completionSummary.routineLabel} />}
          {/* GRAYSON-ONE-OFF-001: a one-off can become a routine, only when he taps it. */}
          {completionSummary.oneOff && <SaveAsRoutineLine sessionId={completionSummary.sessionId} />}
          {/* DELTA-NEXT 4: how the workout felt, as a tag on today's note. */}
          <QuickTags label="How did it feel" tags={["felt-strong", "felt-flat", "short-on-time", "sore"]} />
          {/* ALFRED-007: ask Alfred about the workout just finished. */}
          <button className="btn-secondary" style={{ marginTop: 8, width: "auto", padding: "8px 16px", marginRight: 8 }} onClick={() => askAlfred(
            `I just finished a ${sentenceCase(completionSummary.bodyAreas) || "workout"}: ${completionSummary.setsLogged} sets${completionSummary.volumeLbs > 0 ? `, ${completionSummary.volumeLbs.toLocaleString("en-US")} lb volume` : ""}${completionSummary.records.length ? `, ${completionSummary.records.length} new PR${completionSummary.records.length === 1 ? "" : "s"}` : ""}. How does it compare with my last ones, and what should I do next time?`)}>
            ASK ALFRED
          </button>
          <button className="btn-secondary" style={{ marginTop: 8, width: "auto", padding: "8px 16px" }} onClick={() => {
            setCompletionSummary(null);
            headingRef.current?.focus();
          }}>
            DONE
          </button>
        </div>
      )}

      {/* FIELD-AUTHORITY-001: the check-in gate is one short line and one neutral control.
          START WORKOUT below stays the screen's only red. */}
      {!session && !completionSummary && noCheckIn && (
        <p className="train-check-in-gate">
          <span>Check in for a suggested session.</span>
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => void handleQuickCheckIn()}>
            QUICK CHECK-IN (ALL GOOD)
          </button>
        </p>
      )}

      {/* FIELD ALPHA Phase 2B: the pre-session picker IS the one decision
          on screen right now (what to train) — TRAIN's own PRIMARY
          DECISION moment before execution starts, same .command-surface
          role TODAY's dominant recommendation uses. The "why suggested"
          reasoning (variant/template rationale + what STANDARD/REDUCED/
          RECOVERY generically mean) sits behind disclosure.
          DECLUTTER-001 (direct owner ruling, 2026-09-30): the template/
          variant chips now sit behind one CHANGE tap instead of always
          being visible. The current choice is always shown in the summary
          line and override stays one tap away, so START WORKOUT lands on
          the first phone screen. */}
      {/* GRAYSON-ROUTINE-EDIT-001: the routine list and editor open in the workout card's place, before START. */}
      {!completionSummary && routinesOpen && (
        <RoutinesPanel initialTemplateId={routinesOpen.templateId} workoutActive={Boolean(session)}
          onChanged={async () => { setProgrammeRefreshKey((value) => value + 1); await refresh(true); }}
          onClose={() => setRoutinesOpen(null)} />
      )}
      {/* GRAYSON-WEEK-PLAN-001: the week opens in the workout card's place. */}
      {!session && !completionSummary && !routinesOpen && libraryOpen && <TrainLibrary onClose={() => setLibraryOpen(false)} />}
      {!session && !completionSummary && !routinesOpen && !libraryOpen && weekOpen && (
        <WeekPlan onChanged={async () => { setProgrammeRefreshKey((value) => value + 1); await refresh(false); }} onClose={() => setWeekOpen(false)} />
      )}
      {!session && !completionSummary && !routinesOpen && !libraryOpen && !weekOpen && (
        <CommandSurface>
          <p className="tool-label" style={{ marginBottom: 4 }}>
            {weekPlanToday ? "YOUR WEEK" : sequenceProgramme?.status === "READY" ? "YOUR PROGRAMME" : noCheckIn ? "DEFAULT WORKOUT" : "SUGGESTED WORKOUT"}
          </p>
          {weekPlanToday === "REST" && <p className="meta" style={{ marginBottom: 8 }}>Your week says Rest today. START still works if you want to train.</p>}
          {blockView?.line && blockView.week !== null && <p className="meta" style={{ marginBottom: 4 }}>{blockView.line}</p>}
          {blockView?.lightToday && chosenVariant !== "RECOVERY" && <p className="train-light-week" style={{ marginBottom: 8 }}>
            <span>Light week: same weights, fewer sets.</span>{" "}
            <button type="button" className="btn-secondary routine-inline" disabled={busy}
              onClick={() => void setNormalThisWeek().then(() => refresh(true)).catch((e) => setReadError(describeError(e, "That didn't save.")))}>NORMAL THIS WEEK</button>
          </p>}
          <h2 className="command-title">
            {chosenVariant === "RECOVERY" ? "Recovery session" : sentenceCase(suggestedSummary.bodyAreas) || "Workout"}
          </h2>
          {chosenVariant !== "RECOVERY" && (
            <p className="meta train-suggest-count" style={{ marginBottom: 12 }}>
              <b className="bf-value">{suggestedExercises.length}</b> exercises · <b className="bf-value">{suggestedExercises.reduce((total, exercise) => total + exercise.sets, 0)}</b> prescribed sets
            </p>
          )}

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 12 }}>
            <p className="meta-strong" style={{ margin: 0 }}>
              {chosenVariant === "RECOVERY"
                ? "RECOVERY"
                : `WORKOUT ${templateLabel(chosenTemplate, customTemplates)}${chosenVariant === "STANDARD" ? "" : ` · ${chosenVariant}`}`}
            </p>
            <button
              type="button"
              className="chip"
              style={{ flex: "none", padding: "8px 14px" }}
              aria-expanded={overridePickerOpen}
              aria-controls="train-override-picker"
              onClick={() => setOverridePickerOpen((open) => !open)}
            >
              {overridePickerOpen ? "DONE" : "CHANGE"}
            </button>
          </div>

          {overridePickerOpen && (
            <div id="train-override-picker">
              <p className="meta" style={{ marginBottom: 6 }}>Template</p>
              <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
                {templateOptions.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`chip ${chosenTemplate === t ? "chip--selected" : ""}`}
                    style={{ flex: "none", padding: "8px 16px" }}
                    aria-pressed={chosenTemplate === t}
                    disabled={chosenVariant === "RECOVERY"}
                    onClick={() => { templateChosenRef.current = true; setChosenTemplate(t); }}
                  >
                    {templateLabel(t, customTemplates)}
                  </button>
                ))}
              </div>

              <p className="meta" style={{ marginBottom: 6 }}>Variant</p>
              <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
                {VARIANT_ORDER.map((v) => (
                  <button
                    key={v}
                    ref={v === "RECOVERY" ? recoveryChoiceRef : undefined}
                    type="button"
                    className={`chip ${chosenVariant === v ? "chip--selected" : ""}`}
                    style={{ flex: "none", padding: "8px 14px" }}
                    aria-pressed={chosenVariant === v}
                    onClick={() => { variantChosenRef.current = true; setChosenVariant(v); }}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            className="btn-primary"
            style={{ fontSize: 18, padding: "18px var(--space-4)" }}
            disabled={busy || sequenceNeedsReview}
            onClick={() => void handleStart()}
          >
            {sequenceNeedsReview
              ? "CHOOSE A WORKOUT"
              : sequenceProgramme?.status === "READY" && sequenceProgramme.nextMember && chosenTemplate === sequenceProgramme.nextMember.templateId
                ? chosenVariant === "RECOVERY" ? "START RECOVERY" : `START NEXT · ${sequenceProgramme.nextMember.key}`
                : "START WORKOUT"}
          </button>
          {sequenceNeedsReview && <p className="meta">The active sequence cannot name a safe next member from current evidence. Review it below, or use CHANGE to make a direct choice.</p>}
          {/* GRAYSON-HOME-STRETCH-001 slice A: HOME beside the gym start (its own file; started through handleStart). */}
          <HomeStartChoice busy={busy} startDisabled={!!session} refreshKey={programmeRefreshKey} onChanged={() => { setProgrammeRefreshKey((value) => value + 1); void refresh(true); }}
            onStart={(templateId, programmeContext) => { templateChosenRef.current = true; variantChosenRef.current = true; setChosenTemplate(templateId); setChosenVariant("STANDARD"); void handleStart(templateId, "STANDARD", programmeContext); }} />
          {/* GRAYSON-HOME-STRETCH-001 slice B: a stretch routine that fits the hour, and every routine a tap deeper (own file). */}
          <StretchRoutinesPanel busy={busy} startDisabled={!!session} refreshKey={programmeRefreshKey} onStarted={async () => { await refresh(); }} />

          {/* REAL-DATA-001: see the workout before starting it. The owner's real backup had 10 of 12
              workouts abandoned within seconds; looking should never cost an abandoned session. */}
          {chosenVariant !== "RECOVERY" && (
            <>
              <ol className="train-prescription train-prescription--preview" aria-label="Today's exercises">
                {suggestedExercises.map((exercise, index) => (
                  <li key={exercise.exerciseId}>
                    <span className="train-prescription-index" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                    <span>{exercise.name}</span>
                    <span className="meta">{exercise.sets} × {exercise.repRangeLow}–{exercise.repRangeHigh}</span>
                  </li>
                ))}
              </ol>
              <div className="train-routine-acts">
                <button type="button" className="btn-secondary" disabled={busy} aria-label={`Edit workout ${templateLabel(chosenTemplate, customTemplates)}`}
                  onClick={() => setRoutinesOpen({ templateId: chosenTemplate })}>EDIT</button>
                <button type="button" className="btn-secondary" disabled={busy} onClick={() => setRoutinesOpen({ templateId: null })}>ROUTINES</button>
                <button type="button" className="btn-secondary" disabled={busy} onClick={() => setWeekOpen(true)}>THIS WEEK</button>
                {/* GRAYSON-TRAIN-HOME-001: the exercise library, one tap from TRAIN. */}
                <button type="button" className="btn-secondary" disabled={busy} onClick={() => setLibraryOpen(true)}>LIBRARY</button>
                {/* GRAYSON-ONE-OFF-001: a blank workout; never moves the A, B, C turn. */}
                <button type="button" className="btn-secondary" disabled={busy} onClick={() => void handleStart("", "STANDARD")}>EMPTY WORKOUT</button>
              </div>
              <button type="button" className="btn-secondary" style={{ marginTop: 12 }} onClick={() => void openCalibrationPreview()}>
                PREVIEW CALIBRATION
              </button>
              <button type="button" className="btn-secondary" style={{ marginTop: 8 }} onClick={() => setPlanDraftOpen(true)}>
                DRAFT MY 3-DAY PLAN
              </button>
            </>
          )}


          <WhyDisclosure summary="Why this suggestion" style={{ marginTop: 12 }}>
            <div style={{ marginTop: 8 }}>
              <p className="card-body" style={{ marginBottom: 6 }}>{describeVariantSuggestion(variantSuggestion)}</p>
              {chosenVariant !== "RECOVERY" && (
                <p className="card-body" style={{ marginBottom: 6 }}>
                  {sequenceProgramme?.status === "READY" && sequenceProgramme.nextMember
                    ? chosenTemplate === sequenceProgramme.nextMember.templateId
                      ? sequenceProgramme.why
                      : sequenceProgramme.members.some((member) => member.templateId === chosenTemplate)
                        ? `You chose sequence member ${sequenceProgramme.members.find((member) => member.templateId === chosenTemplate)!.key} · ${templateLabel(chosenTemplate, customTemplates)} out of order. The active sequence currently names ${sequenceProgramme.nextMember.key} · ${sequenceProgramme.nextMember.name} next. A qualifying completion advances from the member actually completed.`
                        : `You chose ${templateLabel(chosenTemplate, customTemplates)} directly. It is not a member of the active A → B → C sequence, so completing it will not advance that sequence. ${sequenceProgramme.nextMember.key} · ${sequenceProgramme.nextMember.name} remains next.`
                    : describeTemplateSuggestion(suggestedTemplate, lastAdvancingTemplate)}
                </p>
              )}
              <p className="card-body">{VARIANT_MEANINGS}</p>
            </div>
          </WhyDisclosure>
        </CommandSurface>
      )}

      {!session && !completionSummary && (() => {
        // VISUAL-FOUNDATION-002: TRAIN's numbers, from what it already records. LAST SESSION opens TRAINING SUMMARY's
        // details (Gavin, 2026-11-14: "Keep last session"); THIS WEEK opens HISTORY; NEWEST RECORD opens RECORDS.
        const thisWeek = trainHome?.weeks?.at(-1) ?? null;
        const weekly = trainHome?.weeks?.map((w) => w.sets) ?? [];
        const rec = trainHome?.newestRecord ?? null;
        const last = lastStrengthSession;
        return (
          <div className="bf train-numbers">
            <Panel headingId="train-last" wide icon={<HistoryIcon size={18} />} label="LAST SESSION" source={last ? <SourceTag>LOGGED</SourceTag> : null}
              onOpen={() => setPerformanceBriefOpen(true)} openLabel="Open TRAINING SUMMARY" data={{ "data-train": "last" }}>
              {last ? <>
                <p className="bf-value">{last.workingSetCount}<small> working {last.workingSetCount === 1 ? "set" : "sets"}</small></p>
                <p className="train-num-meta">{describeLastSessionLine(last, customTemplates)}</p>
              </> : <p className="bf-value"><span className="bf-none">No sessions yet</span></p>}
            </Panel>
            <Panel headingId="train-week" icon={<CalendarDays size={18} />} label="THIS WEEK" source={trainHome?.anyTraining ? <SourceTag>LOGGED</SourceTag> : null}
              onOpen={() => openTrainView("HISTORY")} openLabel="Open training history" data={{ "data-train": "week" }}>
              {thisWeek && trainHome?.anyTraining ? <>
                {/* Review of #516 (DENSITY-001): an empty week says so in words, as the weekly check-in does. */}
                {thisWeek.sessions > 0 ? <>
                  <p className="bf-value">{thisWeek.sessions}<small> {thisWeek.sessions === 1 ? "session" : "sessions"}</small></p>
                  <p className="train-num-meta">{thisWeek.sets} working {thisWeek.sets === 1 ? "set" : "sets"}</p>
                </> : <p className="bf-value"><span className="bf-none">No workouts this week.</span></p>}
                <Sparkline values={weekly} tone="own" />
                <p className="train-num-meta">Sets by week, last 8</p>
              </> : <p className="bf-value"><span className="bf-none">No sessions yet</span></p>}
            </Panel>
            <Panel headingId="train-record" icon={<Trophy size={18} />} label="NEWEST RECORD" source={rec ? <SourceTag>LOGGED</SourceTag> : null}
              onOpen={() => openTrainView("RECORDS")} openLabel="Open records" data={{ "data-train": "record" }}>
              {rec ? <>
                <p className="bf-value">{rec.record.weight}<small> lb × {rec.record.reps}</small></p>
                <p className="train-num-meta">{rec.exerciseName} · {rec.record.kind === "HEAVIEST" ? "heaviest" : "most reps"} · {new Date(rec.recordedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</p>
              </> : <p className="bf-value"><span className="bf-none">No records yet</span></p>}
            </Panel>
          </div>
        );
      })()}

      {/* Gavin, 2026-11-23: "Move the Train my Program down." Before a workout it leads here; during one it sits below the live workout. */}
      {!session && programmePanel}


      {/* TRAIN-003 (Performance Brief): read-only derived intelligence,
          subordinate to the CommandSurface picker above — deliberately
          NOT a second .command-surface (no dominant decision lives
          here, the picker above already claims that territory).
          Renders only pre-workout, matching exactly when refresh()
          loads its data (see refresh() above) — never shown, and never
          queried, while a session is ACTIVE.
          FIELD-001 (Review Correction): collapsed by default behind the
          same CollapsibleRow primitive RESET/SHIFT DOWN already use for
          their own non-prominent state — real Inspect-tier depth, not
          something that should consume full footprint before the one
          actual pre-workout decision is made. */}
      {!session && !completionSummary && performanceBriefOpen && (
        <Section id="train-summary" eyebrow="TRAINING SUMMARY" title="Last session">
          <div className="equipment-row">
            <p className="tool-label" style={{ marginBottom: 4 }}>LAST</p>
            <p className="card-body" style={{ marginBottom: 12 }}>{describeLastStrengthSession(lastStrengthSession)}</p>

            <p className="tool-label" style={{ marginBottom: 4 }}>PROGRESSION</p>
            <p className="card-body" style={{ marginBottom: recentStrengthSessions.length > 0 || progressionCounts.total > 0 ? 8 : 0 }}>
              {describeProgressionSummary(progressionCounts)}
            </p>
            {progressionCounts.total > 0 && (
              <WhyDisclosure summary="Exercise detail" style={{ marginBottom: 12 }}>
                <div style={{ marginTop: 8 }}>
                  {templateOptions.map((templateId) => (
                    <div key={templateId} style={{ marginBottom: 8 }}>
                      <p className="meta" style={{ marginBottom: 2 }}>Template {templateLabel(templateId, customTemplates)}</p>
                      {currentProgressionSuggestions
                        .filter((entry) => entry.templateId === templateId)
                        .map((entry) => (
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
            {recentStrengthSessions.length === 0 ? (
              <p className="card-body">{RECENT_STRENGTH_EMPTY}</p>
            ) : (
              recentStrengthSessions.map((entry) => (
                <p key={entry.id} className="meta" style={{ marginBottom: 2 }}>
                  {describeRecentStrengthEntry(entry)}
                </p>
              ))
            )}
            <button
              className="btn-secondary"
              style={{ marginTop: 12 }}
              onClick={() => setPerformanceBriefOpen(false)}
            >
              COLLAPSE
            </button>
          </div>
        </Section>
      )}
      {/* LAUNCH POLISH (owner approval 2026-10-01): the suggested workout leads;
          the planned-work question sits under it instead of above it.
          LIFE-PATTERN-001: it is the "more" section, so it comes last and stays one tap away. */}
      {!session && !completionSummary && !workoutFinishedToday && (
        <details className="train-planned-work bx-more"><summary>PLANNED WORK</summary><PlannedWorkCard
          declaration={plannedWorkDeclaration}
          open={plannedWorkOpen}
          setOpen={setPlannedWorkOpen}
          busy={busy}
          onSetPlannedWork={(planned) => void handleSetPlannedWork(planned)}
        /></details>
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
      {session && !routinesOpen && session.sessionType !== "RECOVERY" && !completionSummary && (
        <>
          {/* Canonical session orientation stays compact so recording leads.
              Gym Mode is the same optional full-screen operating shortcut. */}
              {/* GYM-FOUNDATION-001: the live workout's command bar (TRAIN // LIVE, the workout, GYM MODE) and its two
                  numbers as foundation numerals. Same counts, same GYM MODE; presentation only. */}
              <section className="bf train-session-state train-live-state" aria-label="Session progress">
                <div className="bf-bar train-session-tools">
                  <div className="bf-bar__id">
                    <p className="bf-bar__eyebrow" aria-hidden="true"><span className="bf-slashes">///</span> TRAIN // LIVE</p>
                    <p className="meta-strong train-live-title">WORKOUT {templateLabel(session.templateId, customTemplates)}{session.programmeContext?.form ? (templateLabel(session.templateId, customTemplates).toUpperCase().includes(session.programmeContext.form) ? "" : ` · ${session.programmeContext.form}`) : session.sessionType === "STANDARD" ? "" : ` · ${session.sessionType}`} — in progress</p>
                  </div>
                  <button ref={gymModeButtonRef} type="button" className="bf-bar__log train-live-gym" onClick={() => setGymModeOpen(true)}>GYM MODE</button>
                </div>
                <div className="train-live-numbers">
                  <div className="train-live-num"><p className="train-live-num__label">EXERCISES DONE</p><p className="bf-value">{activeExercises.filter(isExerciseComplete).length}<small> / {activeExercises.length}</small></p></div>
                  <div className="train-live-num"><p className="train-live-num__label">SETS LOGGED</p><p className="bf-value">{sets.filter((s) => isWorkingSet(s) && s.setKind !== "DROP").length}<small> of {activeExercises.reduce((total, exercise) => total + exercise.sets, 0)}</small></p></div>
                </div>
                <p className="meta train-live-meta">{sets.filter((set) => set.skipped).length} skipped</p>
              </section>

          {/* GYM-001: a full-screen, one-handed view of the same session. */}
          {gymModeOpen && currentExercise && (
            <GymMode
              exercise={currentExercise}
              exerciseIndex={currentExerciseIndex}
              exerciseCount={activeExercises.length}
              setNumber={currentSetNumber}
              allComplete={allExercisesComplete}
              weight={currentSetNumber !== null ? getInputDisplay(currentExercise.exerciseId, currentSetNumber).weight : ""}
              reps={currentSetNumber !== null ? getInputDisplay(currentExercise.exerciseId, currentSetNumber).reps : ""}
              setDetails={currentSetNumber !== null ? getInputDisplay(currentExercise.exerciseId, currentSetNumber) : {}}
              onSetDetails={(patch) => currentSetNumber !== null && patchInput(currentExercise.exerciseId, currentSetNumber, patch)}
              ghost={lastPerformedSets[currentExercise.exerciseId]}
              exerciseUntouched={loggedSetNumbers(currentExercise.exerciseId).size === 0}
              sessionExerciseIds={activeExercises.map((ex) => ex.exerciseId)}
              restDone={restJustDone}
              restLabel={
                isResting && restRemainingMs !== null
                  ? restComplete
                    ? "REST COMPLETE"
                    : `RESTING · ${formatRestRemaining(restRemainingMs)}`
                  : null
              }
              notice={
                currentSetNumber !== null && logSetNotice?.key === inputKey(currentExercise.exerciseId, currentSetNumber)
                  ? logSetNotice.message
                  : null
              }
              busy={busy}
              onAdjustWeight={(delta) => currentSetNumber !== null && adjustWeight(currentExercise.exerciseId, currentSetNumber, delta)}
              onAdjustReps={(delta) => currentSetNumber !== null && adjustReps(currentExercise.exerciseId, currentSetNumber, delta)}
              onSetWeight={(value) => currentSetNumber !== null && patchInput(currentExercise.exerciseId, currentSetNumber, { weight: value })}
              onSetReps={(value) => currentSetNumber !== null && patchInput(currentExercise.exerciseId, currentSetNumber, { reps: value })}
              onLog={() => currentSetNumber !== null && void handleLogSet(currentExercise.exerciseId, currentSetNumber)}
              timedSet={isTimed(currentExercise) && currentSetNumber !== null ? (
                <TimedSet setNumber={currentSetNumber} targetSec={targetSecOf(currentExercise)} disabled={busy}
                  value={getInputDisplay(currentExercise.exerciseId, currentSetNumber).durationSec ?? ""}
                  onChange={(v) => patchInput(currentExercise.exerciseId, currentSetNumber, { durationSec: v })}
                  onDone={(held) => void handleLogSet(currentExercise.exerciseId, currentSetNumber, held)} />
              ) : undefined}
              onSkip={() => currentSetNumber !== null && void handleSkipSet(currentExercise.exerciseId, currentSetNumber)}
              onExit={closeGymMode}
              onNextExercise={() => setFocusedExerciseId(null)}
              lastSet={describeGymLastSet()}
              onUndoLastSet={() => void handleUndoLastSet()}
              delta={<>
                {/* GRAYSON-TRAIN-FINISH-3: Delta in Gym mode, the same proposal and pain stop as the workout view. */}
                <DeltaProposal proposal={proposal && proposal.exerciseId === currentExercise.exerciseId ? proposal : null} why={proposalWhy} busy={busy} onAnswer={answerProposal} onToggleWhy={() => setProposalWhy((v) => !v)} />
                <DeltaPain exerciseName={currentExercise.name} open={painFor === currentExercise.exerciseId} busy={busy} onOpen={() => setPainFor(currentExercise.exerciseId)} onStop={(skip) => void stopForPain(currentExercise.exerciseId, skip)} onCancel={() => setPainFor(null)} />
              </>}
              onSaveCue={async (exerciseId, cue) => {
    const acknowledge = captureCommitFeedback();
                await setExerciseCue(session.beyondDayId, exerciseId, cue);
                acknowledge("LIGHT");
              }}
            />
          )}

          <h2 className="section-label section-label--field">Current exercise</h2>

          {/* P4/Overdrive Phase 12, FIELD ALPHA Phase 2B: the focused
              exercise IS TRAIN's PRIMARY EXECUTION surface — the same
              .command-surface/.command-title territory TODAY's dominant
              recommendation uses, not a lighter left-bar-only treatment.
              Everything the lifter needs for the set they're on right
              now, and nothing else competing for attention. */}
          {currentExercise && (
            <CommandSurface key={currentExercise.exerciseId}>
              <p className="meta train-live-eyebrow">
                Exercise {currentExerciseIndex + 1} of {activeExercises.length}
              </p>
              <h2 ref={exerciseHeadingRef} tabIndex={-1} className="command-title" style={{ marginBottom: 4 }}>{currentExercise.name}</h2>
              {/* GRAYSON-TRAIN-NOTES-001: his note under the name, NOTE beside HOW TO. GRAYSON-TRAIN-HOWTO-001: how to do it,
                  over the workout; rest keeps counting behind the sheet. */}
              <ExerciseNoteBlock exerciseId={currentExercise.exerciseId} name={currentExercise.name}
                beside={howToFor(currentExercise.exerciseId) && <button type="button" className="btn-secondary howto-open" aria-label={`How to do ${currentExercise.name}`}
                  onClick={() => setHowToOpen({ id: currentExercise.exerciseId, name: currentExercise.name })}>HOW TO</button>} />
              {howToOpen && <ExerciseHowToSheet exerciseId={howToOpen.id} name={howToOpen.name} onClose={() => setHowToOpen(null)} />}
              {/* SUPERSET-001: a plain cue; it changes no order, rest or logging. */}
              {(() => { const prev = activeExercises[currentExerciseIndex - 1]; const next = activeExercises[currentExerciseIndex + 1];
                return currentExercise.supersetWithNext && next ? <p className="meta train-plates">Superset: then {next.name}, back to back</p>
                  : prev?.supersetWithNext ? <p className="meta train-plates">Superset with {prev.name}</p> : null; })()}
              <p className="meta-strong" style={{ marginBottom: 8 }}>
                {currentExercise.sets} sets x {currentExercise.repRangeLow}-{currentExercise.repRangeHigh} reps
                {currentSetNumber !== null ? ` · Set ${currentSetNumber} of ${currentExercise.sets}` : " · All sets logged"}
              </p>
              {displayedSubstitution && (
                <p className="meta" style={{ marginBottom: 8 }}>
                  {recordedSubstitution ? "Recorded as" : "Recording as"}: {displayedSubstitution}
                </p>
              )}
              {/* FIELD ALPHA Phase 2F: previous performance is
                  machine/system-derived context, not prose directed at the
                  lifter — restrained mono (.meta) rather than .card-body. */}
              {lastPerformedSets[currentExercise.exerciseId] && (
                <p className="meta train-live-ref" style={{ marginBottom: 4 }}>
                  LAST TIME: {lastPerformedSets[currentExercise.exerciseId]!.weight} lb x{" "}
                  {lastPerformedSets[currentExercise.exerciseId]!.reps}
                  {lastPerformedSets[currentExercise.exerciseId]!.recordedAt && ` · ${new Date(lastPerformedSets[currentExercise.exerciseId]!.recordedAt!).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`}
                </p>
              )}
              {!lastPerformedSets[currentExercise.exerciseId] && (
                <p className="meta train-live-ref" style={{ marginBottom: 4 }}>LAST TIME: no recorded set</p>
              )}
              <p className="meta train-live-ref" style={{ marginBottom: 8 }}>
                BEST: {bestRecords[currentExercise.exerciseId]
                  ? `${describeRecordCard(bestRecords[currentExercise.exerciseId]!.record)} · ${new Date(bestRecords[currentExercise.exerciseId]!.recordedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`
                  : "No personal record yet"}
              </p>
              {/* ULTIMATE-FOUNDATION-002: this lift's curve and recent sessions,
                  in place — the set inputs and rest timer below stay as they are.
                  Inside the per-exercise surface, so it closes when the exercise changes. */}
              <LiftHistoryControl exerciseId={currentExercise.exerciseId} exerciseName={currentExercise.name} />
              {/* GRAYSON-TRAIN-GUIDED-001: Delta speaks once, only on clear evidence; you decide. */}
              <DeltaProposal proposal={proposal && proposal.exerciseId === currentExercise.exerciseId ? proposal : null} why={proposalWhy} busy={busy} onAnswer={answerProposal} onToggleWhy={() => setProposalWhy((v) => !v)} />
              {/* DECLUTTER-001 (Drop 1): only the current set — the first one
                  not yet logged or skipped — gets the full input row. Finished
                  sets stay as one-line summaries; later sets are counted in a
                  single "N more sets" line instead of each showing its own
                  steppers and LOG button. */}
              {sets.filter((s) => s.exerciseId === currentExercise.exerciseId && s.setKind === "WARMUP").sort(compareSetOrder).map((s) => fixingSetId === s.id
                ? <SetFixSheet key={s.id} target={{ set: s }} exerciseName={currentExercise.name}
                    onDone={(done) => { setFixingSetId(null); liveFixUndo.show(done); void refresh(true); }} onCancel={() => setFixingSetId(null)} />
                : <p key={s.id} className="meta train-set-fix-line">Warm-up · {s.weight} lb × {s.reps}
                    <button type="button" className="btn-secondary train-set-fix" aria-label={`Fix warm-up ${s.weight} lb × ${s.reps}`} disabled={busy} onClick={() => setFixingSetId(s.id)}>FIX</button></p>)}
              {[...sets].sort(compareSetOrder).at(-1)?.setKind === "WARMUP" && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void handleUndoLastSet()}>UNDO WARM-UP</button>}
              {Array.from({ length: currentExercise.sets }, (_, i) => i + 1).map((setNumber) => {
                const ex = currentExercise;
                const loggedSet = sets.find((s) => s.exerciseId === ex.exerciseId && s.setNumber === setNumber && s.setKind !== "WARMUP" && s.setKind !== "DROP");
                const display = getInputDisplay(ex.exerciseId, setNumber);
                const suggestion = suggestedInputFor(ex.exerciseId, setNumber);
                if (loggedSet) {
                  // Overdrive Phase 15 (motion-language expansion): this
                  // <p> replaces the unlogged <div> above at the same key —
                  // a different element type at the same key is always a
                  // fresh DOM mount to React, so fade-in genuinely plays
                  // exactly once, right when the set is actually logged.
                  // ConfirmIcon only for a real logged set, never for
                  // SKIPPED — skip stays neutral, per the established
                  // "neutral wording, not fail" rule for skip/partial.
                  //
                  // VISUAL-001: the earned-salience flash (.set-earned) is
                  // additionally gated on this being the exact set this
                  // session just logged — a SKIP never earns it (matches
                  // ConfirmIcon's own skip exclusion above), and no set
                  // from a resumed session earns it either (justLoggedKey
                  // starts null on mount).
                  const isEarned = !loggedSet.skipped && justLoggedKey === inputKey(ex.exerciseId, setNumber);
                  return (
                    <div key={setNumber} style={{ marginBottom: 4 }}>
                      {/* LAUNCH POLISH (owner approval 2026-10-01): UNDO sits on the logged
                          set's own line, so the next set's LOG stays clear of the screen edge.
                          GRAYSON-SET-TYPES-001: with ADD DROP beside UNDO and FIX, it wraps at 320 px. */}
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <p
                          className={`meta fade-in${isEarned ? " set-earned" : ""}`}
                          style={{ margin: 0, display: "flex", alignItems: "center", gap: 6 }}
                        >
                          {!loggedSet.skipped && <ConfirmIcon size={20} />}
                          #{setNumber} — {loggedSet.skipped ? "SKIPPED" : loggedSet.durationSec !== undefined
                            ? `${loggedSet.weight > 0 ? `${loggedSet.weight} lb · ` : ""}held ${formatHold(loggedSet.durationSec)}`
                            : `${loggedSet.weight} lb x ${loggedSet.reps}`}
                          {loggedSet.setKind === "FAILURE" ? <span className="meta" data-set-kind="FAILURE"> · to failure</span>
                            : loggedSet.repsInReserve !== undefined && <span className="meta"> · {loggedSet.repsInReserve} reps left</span>}
                          {loggedSet.from === "LOCK_SCREEN" && <span className="meta" data-from-lock-screen> · from lock screen</span>}
                        </p>
                        {/* TRAIN-WAVE-A (Set Commit Choreography): undo is only ever
                            offered for the exact set this session just committed —
                            `isEarned` already carries that same restriction, so this
                            can never reach back into an arbitrary earlier set. */}
                        {isEarned && (
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ width: "auto", padding: "2px 10px", fontSize: 16, flex: "none" }}
                            disabled={busy}
                            onClick={() => void handleUndoLastSet()}
                          >
                            UNDO
                          </button>
                        )}
                        {/* GRAYSON-TRAIN-EDIT-001: any logged set, not only the last, opens the fix sheet. */}
                        <button type="button" className="btn-secondary train-set-fix" aria-label={`Fix set ${setNumber}`} disabled={busy}
                          onClick={() => setFixingSetId(loggedSet.id)}>FIX</button>
                        {/* GRAYSON-SET-TYPES-001: one tap adds a lighter drop set straight after this one, no rest. */}
                        {!loggedSet.skipped && loggedSet.durationSec === undefined && <button type="button" className="btn-secondary train-set-fix" aria-label={`Add a drop set after set ${setNumber}`} disabled={busy}
                          onClick={() => void handleAddDrop(loggedSet, ex.incrementLbs)}>ADD DROP</button>}
                      </div>
                      {dropRows(ex, setNumber)}
                      {fixingSetId === loggedSet.id && <SetFixSheet target={{ set: loggedSet }} exerciseName={ex.name}
                        onDone={(done) => { setFixingSetId(null); liveFixUndo.show(done); void refresh(true); }} onCancel={() => setFixingSetId(null)} />}
                      {sessionRecords.has(loggedSet.id) && (
                        // PR-CARDS-001: a quiet outlined PR tag; no sound, no vibration.
                        <p className="meta-strong fade-in pr-line">
                          <span className="pr-tag">PR</span>
                          <span>{describePersonalRecord(sessionRecords.get(loggedSet.id)!).replace("NEW PR — ", "")}</span>
                        </p>
                      )}
                    </div>
                  );
                }
                // A drop whose set was removed still shows (and can be fixed) under its number.
                if (setNumber !== currentSetNumber) return dropsAt(ex.exerciseId, setNumber).length ? <div key={setNumber}>{dropRows(ex, setNumber)}</div> : null;
                // Overdrive Phase 18 (REAL-DEVICE ACCEPTANCE CORRECTION,
                // TRAIN EXECUTION UX + PHONE WIDTH): the old single-row
                // "# − [lb] + lb x − [reps] + " adjuster packed ~7 fixed-
                // width controls into one line — comfortably wider than a
                // real Android content width, forcing an unpredictable
                // wrap. Two stacked WEIGHT/REPS rows (flex-grown input
                // between fixed 44px −/+ buttons) fit any phone width
                // without wrapping, and read as plainly labeled fields
                // instead of a symbol-decoded strip. Same adjustWeight/
                // adjustReps/handleLogSet/handleSkipSet calls — no new
                // behavior, only clearer layout. FIELD ALPHA Phase 2:
                // LOG (and SAME AS LAST TIME) enlarged to match the
                // dominant-surface primary-action treatment — the single
                // most important control on the whole screen.
                return (
                  <div key={setNumber} style={{ marginBottom: 14 }}>
                    {dropRows(ex, setNumber)}
                    {/* Exact repeat stays one tap; LOG is the primary action for the displayed inputs. */}
                    {suggestion && display.setKind !== "WARMUP" && !isTimed(ex) && (
                      <button
                        className="btn-secondary"
                        style={{ marginBottom: 8, fontSize: 16, padding: "12px var(--space-4)" }}
                        disabled={busy}
                        onClick={() => void handleLogExactRepeat(ex.exerciseId, setNumber, suggestion)}
                      >
                        SET {setNumber}: SAME AS LAST TIME — {suggestion.weight} lb x {suggestion.reps}
                      </button>
                    )}
                    {(!suggestion || isTimed(ex)) && <p className="meta-strong" style={{ marginBottom: 6 }}>Set {setNumber}</p>}
                    {/* SUIT-002 (TRAIN INPUT VELOCITY): direct entry is the
                        primary interaction within each row — inputMode gives
                        the correct mobile keyboard (decimal for weight,
                        numeric for reps), the aria-label carries set number +
                        unit so a screen reader user gets all three required
                        facts from the field itself, and onFocus selects the
                        prefilled value so typing replaces it immediately
                        instead of appending after it. Larger font/weight
                        than the 44px −/+ steppers beside it makes direct
                        entry the visually obvious way in, not just the
                        technically-available one. No behavioral change to
                        adjustWeight/patchInput/handleLogSet — same calls,
                        same empty-string passthrough. */}
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                      <span className="meta train-live-field" style={{ flexShrink: 0 }}>WEIGHT</span>
                      <button
                        className="btn-secondary"
                        style={{ width: 44, minWidth: 44, padding: 0, flexShrink: 0 }}
                        aria-label={`Decrease set ${setNumber} weight`}
                        onClick={() => adjustWeight(ex.exerciseId, setNumber, -ex.incrementLbs)}
                      >
                        -
                      </button>
                      <input
                        type="number"
                        inputMode="decimal"
                        placeholder={focusValues.current[`${ex.exerciseId}#${setNumber}:weight`] || "lb"}
                        aria-label={`Set ${setNumber} weight in pounds`}
                        value={display.weight}
                        onFocus={() => {
                          focusValues.current[`${ex.exerciseId}#${setNumber}:weight`] = display.weight;
                          patchInput(ex.exerciseId, setNumber, { weight: "" });
                        }}
                        onBlur={(e) => { if (!e.currentTarget.value) patchInput(ex.exerciseId, setNumber, { weight: focusValues.current[`${ex.exerciseId}#${setNumber}:weight`] ?? "" }); }}
                        onChange={(e) => patchInput(ex.exerciseId, setNumber, { weight: e.target.value })}
                        className="input train-live-input"
                        style={{ flex: 1, textAlign: "center" }}
                      />
                      <button
                        className="btn-secondary"
                        style={{ width: 44, minWidth: 44, padding: 0, flexShrink: 0 }}
                        aria-label={`Increase set ${setNumber} weight`}
                        onClick={() => adjustWeight(ex.exerciseId, setNumber, ex.incrementLbs)}
                      >
                        +
                      </button>
                    </div>
                    {/* PLATES-001: what to load, for free-weight barbell lifts. Display only. */}
                    {usesBarbellPlates(ex.name) && describePlates(Number(display.weight)) && <p className="meta train-plates" aria-live="polite">{describePlates(Number(display.weight))}</p>}
                    {usesBarbellPlates(ex.name) && setNumber === 1 && describeWarmUpFor(Number(display.weight)) && <p className="meta train-plates">{describeWarmUpFor(Number(display.weight))} · a suggestion, not logged</p>}
                    {isTimed(ex) ? (
                      <TimedSet setNumber={setNumber} targetSec={targetSecOf(ex)} value={display.durationSec ?? ""} disabled={busy}
                        onChange={(v) => patchInput(ex.exerciseId, setNumber, { durationSec: v })}
                        onDone={(held) => void handleLogSet(ex.exerciseId, setNumber, held)} />
                    ) : (
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                      <span className="meta train-live-field" style={{ flexShrink: 0 }}>REPS</span>
                      <button
                        className="btn-secondary"
                        style={{ width: 44, minWidth: 44, padding: 0, flexShrink: 0 }}
                        aria-label={`Decrease set ${setNumber} repetitions`}
                        onClick={() => adjustReps(ex.exerciseId, setNumber, -1)}
                      >
                        -
                      </button>
                      <input
                        type="number"
                        inputMode="numeric"
                        placeholder={focusValues.current[`${ex.exerciseId}#${setNumber}:reps`] || "reps"}
                        aria-label={`Set ${setNumber} repetitions`}
                        value={display.reps}
                        onFocus={() => {
                          focusValues.current[`${ex.exerciseId}#${setNumber}:reps`] = display.reps;
                          patchInput(ex.exerciseId, setNumber, { reps: "" });
                        }}
                        onBlur={(e) => { if (!e.currentTarget.value) patchInput(ex.exerciseId, setNumber, { reps: focusValues.current[`${ex.exerciseId}#${setNumber}:reps`] ?? "" }); }}
                        onChange={(e) => patchInput(ex.exerciseId, setNumber, { reps: e.target.value })}
                        className="input train-live-input"
                        style={{ flex: 1, textAlign: "center" }}
                      />
                      <button
                        className="btn-secondary"
                        style={{ width: 44, minWidth: 44, padding: 0, flexShrink: 0 }}
                        aria-label={`Increase set ${setNumber} repetitions`}
                        onClick={() => adjustReps(ex.exerciseId, setNumber, 1)}
                      >
                        +
                      </button>
                    </div>
                    )}
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        className="btn-primary"
                        style={{ flex: 1, fontSize: 18, padding: "18px var(--space-4)" }}
                        disabled={busy}
                        onClick={() => void handleLogSet(ex.exerciseId, setNumber)}
                      >
                        {display.setKind === "WARMUP" ? "LOG WARM-UP" : "LOG"}
                      </button>
                      <button
                        className="btn-secondary"
                        style={{ flex: 1 }}
                        disabled={busy}
                        hidden={display.setKind === "WARMUP"}
                        onClick={() => void handleSkipSet(ex.exerciseId, setNumber)}
                      >
                        SKIP
                      </button>
                    </div>
                    {logSetNotice?.key === inputKey(ex.exerciseId, setNumber) && (
                      <p className="meta" role="status" style={{ margin: "8px 0 0" }}>{logSetNotice.message}</p>
                    )}
                    <SetDetails value={display} disabled={busy} allowDrop={!isTimed(ex)} onChange={(patch) => patchInput(ex.exerciseId, setNumber, patch)} />
                  </div>
                );
              })}
              {currentSetNumber === null && firstIncompleteExercise && (
                <button type="button" className="btn-primary" disabled={busy} onClick={() => {
                  setFocusedExerciseId(null);
                  requestAnimationFrame(() => exerciseHeadingRef.current?.focus());
                }}>
                  CONTINUE — {firstIncompleteExercise.name}
                </button>
              )}
              {liveFixUndo.node}
              {/* GRAYSON-TRAIN-GUIDED-001: below the set inputs, so LOG stays where the thumb expects it. */}
              <DeltaPain exerciseName={currentExercise.name} open={painFor === currentExercise.exerciseId} busy={busy} onOpen={() => setPainFor(currentExercise.exerciseId)} onStop={(skip) => void stopForPain(currentExercise.exerciseId, skip)} onCancel={() => setPainFor(null)} />
              {/* GRAYSON-WORKOUT-CHANGES-001: SWAP out of the fold; the free-text substitute stays inside it. */}
              {changeSheet?.kind === "SWAP" && changeSheet.exerciseId === currentExercise.exerciseId
                ? <SwapSheet sessionId={session.id} exercise={currentExercise} today={activeExercises} onChanged={afterWorkoutChange} onClose={() => setChangeSheet(null)} />
                : <div className="train-change-acts">
                    <button type="button" className="btn-secondary" disabled={busy} aria-label={`Swap ${currentExercise.name}`}
                      onClick={() => setChangeSheet({ kind: "SWAP", exerciseId: currentExercise.exerciseId })}>SWAP</button>
                  </div>}
              <details className="train-lift-inspect">
                <summary className="disclosure-row">Progression and substitution</summary>
                <p className="meta">Session: {describeTemplateSummary(activeExercises).bodyAreas}.</p>
                <p className="meta">Rest ~60-90s between sets.</p>
              {progressionSuggestions[currentExercise.exerciseId] &&
                describeProgressionAdvisory(progressionSuggestions[currentExercise.exerciseId]!) && (
                  <p className="card-body" style={{ fontWeight: 600, color: "var(--text-1)", marginBottom: 8 }}>
                    {describeProgressionAdvisory(progressionSuggestions[currentExercise.exerciseId]!)}
                  </p>
                )}

              {!loggedSetNumbers(currentExercise.exerciseId).size && (
                <>
                  <input
                    aria-label="Substitute exercise (optional)"
                    type="text"
                    placeholder="Substitute exercise (optional)"
                    value={subs[currentExercise.exerciseId] ?? ""}
                    onChange={(e) => setSubs((prev) => ({ ...prev, [currentExercise.exerciseId]: e.target.value }))}
                    className="input"
                    style={{ marginBottom: 8 }}
                  />
                  {(() => {
                    // TRAIN-CREATE-003: recent-usage history takes priority
                    // order first (genuine past behavior), then any saved
                    // CustomExercise name not already covered — a single
                    // merged, deduplicated suggestion row.
                    const recent = recentSubstitutions[currentExercise.exerciseId] ?? [];
                    const suggestions = [...recent, ...customExerciseNames.filter((n) => !recent.includes(n))];
                    return (
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
                        {/* GRAYSON-TRAIN-BODYMAP-001: another exercise for the same muscle, filled in like a quick-pick. */}
                        <button type="button" className="btn-secondary" style={{ width: "auto", padding: "4px 10px", fontSize: 16 }}
                          aria-expanded={findByMuscle} onClick={() => setFindByMuscle((v) => !v)}>FIND BY MUSCLE</button>
                        {suggestions.map((name) => (
                          <button
                            key={name}
                            type="button"
                            className="btn-secondary"
                            style={{ width: "auto", padding: "4px 10px", fontSize: 16 }}
                            onClick={() => setSubs((prev) => ({ ...prev, [currentExercise.exerciseId]: name }))}
                          >
                            {name}
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                  {findByMuscle && (() => {
                    const initialGroup = groupForExercise(currentExercise.exerciseId, customExercisesForMap, undefined, openGroupsForMap);
                    // Keyed on the group: BodyMap reads it on mount, so a group that arrives after the map opened still lands.
                    return <BodyMap key={initialGroup ?? "none"} initialGroup={initialGroup}
                    onPick={(name) => { setSubs((prev) => ({ ...prev, [currentExercise.exerciseId]: name })); setFindByMuscle(false); }}
                    onHowTo={(entry) => setHowToOpen({ id: entry.howToId ?? entry.id, name: entry.name })} />;
                  })()}
                </>
              )}

              </details>
              {laterOpenSetCount > 0 && (
                <p className="meta" style={{ margin: "4px 0 0" }}>
                  {laterOpenSetCount === 1 ? "1 more set" : `${laterOpenSetCount} more sets`}
                </p>
              )}
            </CommandSurface>
          )}

          {/* TRAIN-WAVE-A (Persistent Rest + Ambient timer, 2026-09-02):
              a real absolute-timestamp rest timer — replaces the STATUS
              strip's old static "Rest ~60-90s" claim with an actual,
              reload-surviving countdown. Compresses to a single-line
              ambient row (a real button, matching CollapsibleRow's own
              "the whole row is the control" precedent) after
              REST_COMPRESS_AFTER_MS of no interaction; any touch —
              including the compressed row itself — restores full ±/SKIP
              controls. Deliberately its own small block rather than
              CollapsibleRow: that component models a one-way "tap to
              open a different view," not a timer-driven two-way
              expand/compress the widget drives itself. */}
          {isResting && restRemainingMs !== null && (
            <div className="equipment-row" style={{ marginBottom: 16 }}>
              <p className="visually-hidden" role="status">{restJustDone ? "Rest complete." : ""}</p>
              {restCompressed ? (
                <button
                  type="button"
                  className="equipment-row equipment-row--control"
                  style={{ padding: 0, border: "none" }}
                  aria-label="Expand rest timer controls"
                  onClick={handleTouchRest}
                >
                  <p className={`meta${restJustDone ? " train-rest-done" : ""}`} style={{ margin: 0 }}>
                    {restComplete ? "REST COMPLETE" : `RESTING · ${formatRestRemaining(restRemainingMs)}`}
                    {currentExercise && currentSetNumber !== null
                      ? ` — Next: ${currentExercise.name} Set ${currentSetNumber}`
                      : ""}
                  </p>
                </button>
              ) : (
                <>
                  <p className={`tool-label${restJustDone ? " train-rest-done" : ""}`} style={{ marginBottom: 4 }}>{restComplete ? "REST COMPLETE" : "RESTING"}</p>
                  <p className="meta-strong train-live-rest" style={{ marginBottom: 8 }}>{formatRestRemaining(restRemainingMs)}</p>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ width: 44, minWidth: 44, padding: 0, flexShrink: 0 }}
                      aria-label="Subtract 15 seconds from rest"
                      onClick={() => void handleAdjustRest(-15)}
                    >
                      −15
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ width: 44, minWidth: 44, padding: 0, flexShrink: 0 }}
                      aria-label="Add 15 seconds to rest"
                      onClick={() => void handleAdjustRest(15)}
                    >
                      +15
                    </button>
                    <button type="button" className="btn-secondary" style={{ flex: 1 }} onClick={() => void handleSkipRest()}>
                      SKIP REST
                    </button>
                  </div>
                  {/* GRAYSON-TRAIN-REST-001: one tap to silence (or bring back) the buzz mid-workout. */}
                  <button type="button" className="btn-secondary train-rest-buzz" aria-pressed={restBuzz.enabled} onClick={toggleRestBuzz}>
                    Buzz when rest ends: {restBuzz.enabled ? "On" : "Off"}
                  </button>
                </>
              )}
            </div>
          )}

          {/* FIELD-001 (Review Correction): jump rail + Finish share one
              .field-recede cut — the execution surface above is the one
              thing that owns the field; navigation and wrap-up are both
              real, frequently-needed capability (never hidden behind
              disclosure — this is a spatial cut, not reduced access),
              but neither should visually compete with the exercise
              actually in progress. One shared gap, not one per item,
              matches the exact grammar TODAY-006's own Support zone
              already established. */}
          <div className="field-recede">
          {/* Overdrive Phase 12, FIELD ALPHA Phase 2B (NEXT): compact
              horizontal jump rail — subordinate to the execution surface
              above, a shared top rule (.equipment-row) rather than a
              second bespoke inline border. Same tap-to-jump behavior
              (setFocusedExerciseId); includes the current exercise too
              (chip--selected) so the rail alone shows whole-session
              progress. Exercise names stay in the aria-label so the
              compact numeric/fraction display never loses the accessible
              name. */}
          {activeExercises.length > 1 && (
            <div className="equipment-row train-exercise-picker">
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {activeExercises.map((ex, i) => {
                  const done = isExerciseComplete(ex);
                  const isCurrent = ex.exerciseId === currentExercise?.exerciseId;
                  const loggedCount = loggedSetNumbers(ex.exerciseId).size;
                  return (
                    <button
                      key={ex.exerciseId}
                      type="button"
                      className={`chip ${isCurrent ? "chip--selected" : ""}`}
                      style={{ flex: "none", display: "flex", alignItems: "center", gap: 6, padding: "8px 12px" }}
                      aria-pressed={isCurrent}
                      aria-label={`${ex.name} — ${loggedCount} of ${ex.sets} sets${done ? ", complete" : ""}`}
                      disabled={busy}
                      onClick={() => setFocusedExerciseId(ex.exerciseId)}
                    >
                      {done && <span aria-hidden="true" className="diamond" />}
                      <span aria-hidden="true">{i + 1}</span>
                      <span aria-hidden="true" className="meta" style={{ color: isCurrent ? "var(--text-1)" : undefined }}>
                        {loggedCount}/{ex.sets}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* GRAYSON-WORKOUT-CHANGES-001: ADD EXERCISE below the exercise list; today only until KEEP at the end. */}
          {changeSheet?.kind === "ADD"
            ? <AddExerciseSheet sessionId={session.id} today={activeExercises} onChanged={afterWorkoutChange} onClose={() => setChangeSheet(null)} />
            : <div className="train-change-acts">
                <button type="button" className="btn-secondary" disabled={busy} onClick={() => setChangeSheet({ kind: "ADD" })}>ADD EXERCISE</button>
              </div>}

          <p className="section-label">Finish</p>

          <div className="equipment-row">
            {/* FRICTION-001 (owner approval 2026-10-22): the rotation note matters only once PARTIAL is a
                real choice — a set logged and the workout not yet complete. */}
            {sets.some(isWorkingSet) && !allExercisesComplete
              && <p className="meta" style={{ marginBottom: 8 }}>{describePartialAdvancement(session.sessionType as SessionType)}</p>}
            {/* FIELD ALPHA Phase 2K (real-device density test, phone-width
                fix): .btn-primary/.btn-secondary both set width:100% —
                without flex:1 here, three such buttons each demand their
                own full container width. flex:1 alone still wasn't
                enough at 320-375px: flex items default to min-width:auto,
                which floors shrinking at the widest unbreakable word
                ("COULDN'T"), still forcing real overflow — minWidth:0
                lets a button's own text wrap onto a second line instead.
                Pre-existing gap (no browser test previously verified
                this), not a Phase 2 regression. */}
            {/* GRAYSON-TRAIN-LOCKSCREEN-001: the current set on the lock screen, off until he turns it on. */}
            <LockScreenSwitch state={lockScreen} />
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {/* Drop 4: finishing is a big moment, so COMPLETE and PARTIAL are
                  press-and-hold (ROADMAP 1.0 design rule). Logging a set stays one tap.
                  AUDIT-FIX: COMPLETE takes its own row; three across clipped it to "COMPLET" at 360px. */}
              <HoldButton
                className={allExercisesComplete ? "btn-primary" : "btn-secondary"}
                style={{ flex: "1 1 100%", minWidth: 0 }}
                disabled={busy}
                onEarlyRelease={() => setFinishHoldHint(true)}
                onConfirm={() => void handleCompleteWorkout("COMPLETED")}
              >
                COMPLETE
              </HoldButton>
              <HoldButton
                className="btn-secondary"
                style={{ flex: 1, minWidth: 0 }}
                disabled={busy}
                onEarlyRelease={() => setFinishHoldHint(true)}
                onConfirm={() => void handleCompleteWorkout("PARTIAL")}
              >
                PARTIAL
              </HoldButton>
              <button className="btn-secondary" style={{ flex: 1, minWidth: 0 }} disabled={busy} onClick={handleStopClick}>
                {describeStopAction(hasLoggedAnySet)}
              </button>
            </div>
            <p className="meta" role="status" style={{ margin: finishHoldHint ? "6px 0 0" : 0 }}>
              {finishHoldHint ? "Hold to finish." : ""}
            </p>
            {showStopConfirm && (
              <div style={{ marginTop: 12, padding: 12, border: "1px solid var(--border-strong)", borderRadius: "var(--radius)" }}>
                <p className="card-body" style={{ marginBottom: 12 }}>{describeStopConfirm(sets.length)}</p>
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="btn-primary" style={{ flex: 1, minWidth: 0 }} disabled={busy} onClick={() => void actuallyStop()}>
                    STOP WORKOUT
                  </button>
                  <button className="btn-secondary" style={{ flex: 1, minWidth: 0 }} onClick={() => setShowStopConfirm(false)}>
                    KEEP GOING
                  </button>
                </div>
              </div>
            )}
          </div>
          </div>
        </>
      )}
      </>}
      </div>
      {/* GRAYSON-TRAIN-RUN-001: the running card, live run and plan. While a run is live (or its finish sheet is open)
          the lift content steps aside, so a lift can't start mid-run; the running command refuses mid-lift.
          It sits after the lift content (one mount point, so a live run keeps its state): TRAIN-HOME keeps START
          WORKOUT on the first screen at 360 px and TRAIN opening at the top; a live run still leads, as the lift
          content above it is hidden then. */}
      {trainView === "WORKOUT" && !completionSummary && !session && <RunningPanel active={active} liftActive={!!session} onRunningChange={setRunningActive} />}
      {/* #630 review: kept mounted across views (hidden), as before, so an open edit survives HISTORY and back. */}
      {session && !routinesOpen && <div className="train-programme-after" hidden={trainView !== "WORKOUT"}>{programmePanel}</div>}
    </div>
  );
}

/** "chest, legs, and triceps" → "Chest, legs, and triceps" (CSS capitalize would also capitalize "and"). */
const sentenceCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
