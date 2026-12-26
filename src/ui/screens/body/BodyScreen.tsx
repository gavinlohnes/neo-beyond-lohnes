import { LogEntrySheet, type LogEntryTarget } from "../../components/LogEntrySheet";
import { askAlfred } from "../../components/AlfredSheet";
import { getWeighInEvidence } from "../../../application/weighInEvidence";
import { getMeasurements, type MeasurementEntry } from "../../../application/measurementQueries";
import { setWeighInExcluded } from "../../../application/weighInExclusion";
import { MealPlanPanel } from "./MealPlanPanel";
import { EatingWindowSetup } from "./EatingWindowSetup";
import { NotFullyLoggedRow } from "./NotFullyLoggedRow";
import { captureCommitFeedback } from "../../feel/feedback";
import { LogTimeEditor } from "../../components/LogTimeEditor";
import { SleepMetricSheet } from "../today/SleepMetricSheet";
import { WholePicture } from "../review/WholePicture";
import { WeightTrend } from "./WeightTrend";
import { FuelSavedMeals, FuelTodayMeals, SAVED_MEALS_SHOWN } from "./FuelMeals";
import { RepeatAskLine, RepeatGroupLines, useRepeatAsk } from "../../components/MealRepeat";
import { getRecordedHealthDay } from "../../../application/healthRecordQueries";
import type { RecordCorrectionRequest } from "../../recordSheets";
import "../health/healthImport.css";
import "./youHome.css";
import { useSessionDraft } from "../../sessionDrafts";
import { cloneElement, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { TickNumber } from "../../feel/TickNumber";
import { ConfirmBanner } from "../../components/ConfirmBanner";
import { HoldButton } from "../../components/HoldButton";
import { TimeBox } from "../../components/TimeBox";
import { FIX_UNDO_MS, useUndoOpen, useUndoWindow } from "../../hooks/useUndoWindow";
import "../../components/savedMealChanges.css";
import { useDayRolloverRefresh } from "../../hooks/useDayRolloverRefresh";
import { FieldDisclosure } from "../../components/FieldDisclosure";
import { Cave, type CaveRequest } from "../systems/CaveVitals";
import { OperatorHeader } from "../../components/OperatorHeader";
import { openYouArea } from "../../youAreas";
import { FoodHistory } from "./FoodHistory";
import { DataHome } from "./DataHome";
import { BodyDashboard, type DashLog } from "./BodyDashboard";
import { clock24, describeNightOf, describeNightOfDay, livedDayStartFor } from "./youCopy";
import { logWindow, resolveWhen, type WhenChoice } from "../../../application/logTimes";
import "../../components/logSheet.css";
import { Icon } from "../../icons/Icon";
import type { BeyondDay, HydrationEntry, NutritionTargets, SavedMeal } from "../../../domain/common/types";
import {
  logWater,
  correctWater,
  logSleep,
  correctSleep,
  logBodyweight,
  correctBodyweight,
  logProtein,
  correctProtein,
  voidProteinLog,
  voidWaterLog,
  voidSleepLog,
  voidBodyweightLog,
  ensureActiveDay,
} from "../../../application/commands";
import { getLastMainSleep } from "../../../application/systemStatus";
import { getMeasuredSnapshot } from "../../../application/measuredQueries";
import { sleepMinutes as measuredSleepMinutes } from "../../../domain/health/measuredSeries";
import {
  getActiveDay,
  getEffectiveHydrationTotal,
  getHydrationEntries,
  getSleepEntries,
  getBodyweightEntries,
  getProteinEntries,
  getDayProteinTotalG,
  type SleepEntry,
  type BodyweightEntry,
  type ProteinEntry,
} from "../../../application/queries";
import {
  archiveSavedMeal,
  bringBackSavedMeal,
  undoSavedMealEdit,
  correctMealLog,
  createSavedMeal,
  logMeal,
  logMealsAgain,
  updateSavedMeal,
  voidMealLog,
} from "../../../application/nutritionCommands";
import {
  getMealEntries,
  getPreviousDayMeals,
  type RepeatableMeals,
  getRecentSavedMeals,
  getLikelySavedMeals,
  getTotalMealCalories,
  type NutritionEntry,
} from "../../../application/nutritionQueries";
import { searchFoods, type FoodSearchResult } from "../../../application/foodLookupQueries";
import { getBatchDuplicateMealCheck, getSameFoodCheck } from "../../../application/sameFoodQueries";
import type { DuplicateMealPair, SameFoodPair } from "../../../engine/sameFood";
import { ProteinHeadsUpLine } from "../../components/ProteinHeadsUpLine";
import { FitsNowBlock } from "../../components/FitsNowBlock";
import { getDayCalorieTarget, getEffectiveProteinTargetG, getNutritionTargets } from "../../../application/nutritionTargetQueries";
import type { DayCalorieTarget } from "../../../engine/dayTarget";
import {
  formatShortDate,
  getBodyweightHistory,
  type WeighIn,
} from "../../../application/bodyTrendQueries";
import { DailyHealthRecord, HealthOverview, type HealthRecord } from "./DailyHealthRecord";
import { WayIn } from "../../components/Section";
import type { InsightMetric } from "../../../application/bodyInsightsQueries";
import type { HealthEvidenceRequest, HealthHistoryDestination } from "../../../application/healthRecordQueries";
import { HealthHistory } from "./HealthHistory";
import { HealthSources, type SourceSelection } from "./HealthSources";
import { BodyProgress } from "./BodyProgress";
import { QuitTracker } from "./QuitTracker";
import { ShotLogSection, ShotRecordButton, useDoseOnTrend } from "./ShotLog";
import { SHORTCUT_ANCHOR_IDS, type BodyFocus } from "../../shortcuts";
import {
  BODY_WRITE_FAILED,
  BODYWEIGHT_PLAUSIBLE_RANGE,
  BODY_LOG_DELETE_HINT,
  describeBodyweightDeleted,
  describeBodyweightLogged,
  describeCorrectToZero,
  describeSleepDeleted,
  describeWaterDeleted,
  describeImplausibleBodyweight,
  describeImplausibleProtein,
  describeImplausibleSleep,
  describeImplausibleSleepCorrection,
  readSleepDuration,
  describeProteinLogged,
  describeSleepLogged,
  describeWaterLogged,
  formatDuration,
  hoursAndMinutesToTotalMinutes,
  isImplausible,
  PROTEIN_PLAUSIBLE_RANGE,
  SLEEP_PRIMARY_PLAUSIBLE_RANGE,
  SLEEP_SUPPLEMENTAL_PLAUSIBLE_RANGE,
  totalMinutesToHoursAndMinutes,
  WATER_QUICK_ADD_OZ,
} from "./bodyScreenCopy";
import {
  describeCalorieProgress,
  describeMacros,
  describeMealLogged,
  describeRepeatDuplicatesQuestion,
  describeRepeatDuplicatesRemoved,
  describeMealsRelogged,
  describeRepeatMealsButton,
  describeProteinProgress,
  MEAL_DELETE_HINT,
  PROTEIN_DELETE_HINT,
  PROTEIN_CORRECT_TO_ZERO,
  describeProteinDeleted,
  describeSameFoodQuestion,
  describeSameFoodRemoveOne,
  MEALS_TODAY_EMPTY,
  SAVED_MEALS_EMPTY,
} from "./nutritionCopy";
import { describeError, NO_CHANGES_MESSAGE } from "../../errorMessage";
import { endSentence } from "../../sentence";
import { entrySourceLabel } from "../../../application/mealSourceCopy";

/** A just-logged entry: UNDO for the first UNDO_WINDOW_MS (voids it), then CORRECT. */
type Confirmation = { message: string; headEventId: string; dayId: string } | null;
type UndoableLog = "WATER" | "SLEEP" | "BODYWEIGHT" | "PROTEIN";
/** The MEAL_LOGGED events the confirmation's UNDO voids — one, or a whole SAME AS YESTERDAY batch. */
type MealConfirmation = {
  message: string;
  dayId: string;
  mealEventIds: string[];
  /** Where it shows: under the saved meal just logged, or at the top for SAME AS YESTERDAY — always next to the tap. */
  anchor: { savedMealId: string } | "REPEAT";
};

interface MealFormState {
  name: string;
  calories: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
}
const EMPTY_MEAL_FORM: MealFormState = { name: "", calories: "", proteinG: "", carbsG: "", fatG: "" };

interface MealMacroFormState {
  calories: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
}
const EMPTY_MEAL_MACRO_FORM: MealMacroFormState = { calories: "", proteinG: "", carbsG: "", fatG: "" };

/**
 * NUTRITION-001: the same four-numeric-field group is needed by the add-
 * meal form, the edit-meal form, and the correct-a-logged-meal form —
 * extracted once (a module-level function, not a component: pure JSX
 * from props, no state of its own) rather than repeated three times.
 */
/**
 * HOTFIX amendment (owner ruling 2026-10-03): the visible labels are just
 * Calories / Protein (g) / Carbs (g) / Fat (g). `labelPrefix` (e.g. "New meal" / "Edit
 * meal" / "Corrected") now lives only in each input's aria-label, which
 * still contains the visible word, so the accessible NAME stays unique, not just its DOM id — the add-meal
 * form, an in-progress edit, and a correction can all be open on screen
 * at once (independent disclosure/edit/correction state), and a bare
 * "Protein (g)" would also collide with BODY's own PROTEIN station
 * field of the same name. idPrefix only needs to be unique for the
 * id/htmlFor pairing; labelPrefix is what a screen reader user actually
 * hears, so it has to disambiguate on its own.
 */
function renderMealMacroInputs(
  form: MealMacroFormState,
  onChange: (patch: Partial<MealMacroFormState>) => void,
  idPrefix: string,
  labelPrefix: string,
) {
  return (
    <>
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <div className="field" style={{ flex: 1, marginBottom: 0 }}>
          <label htmlFor={`${idPrefix}-calories`}><span>Calories</span></label>
          <input
            id={`${idPrefix}-calories`}
            aria-label={`${labelPrefix} calories`}
            type="number"
            min={0}
            value={form.calories}
            onChange={(e) => onChange({ calories: e.target.value })}
            className="input"
          />
        </div>
        <div className="field" style={{ flex: 1, marginBottom: 0 }}>
          <label htmlFor={`${idPrefix}-protein`}><span>Protein (g)</span></label>
          <input
            id={`${idPrefix}-protein`}
            aria-label={`${labelPrefix} protein (g)`}
            type="number"
            min={0}
            value={form.proteinG}
            onChange={(e) => onChange({ proteinG: e.target.value })}
            className="input"
          />
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <div className="field" style={{ flex: 1, marginBottom: 0 }}>
          <label htmlFor={`${idPrefix}-carbs`}><span>Carbs (g)</span></label>
          <input
            id={`${idPrefix}-carbs`}
            aria-label={`${labelPrefix} carbs (g)`}
            type="number"
            min={0}
            value={form.carbsG}
            onChange={(e) => onChange({ carbsG: e.target.value })}
            className="input"
          />
        </div>
        <div className="field" style={{ flex: 1, marginBottom: 0 }}>
          <label htmlFor={`${idPrefix}-fat`}><span>Fat (g)</span></label>
          <input
            id={`${idPrefix}-fat`}
            aria-label={`${labelPrefix} fat (g)`}
            type="number"
            min={0}
            value={form.fatG}
            onChange={(e) => onChange({ fatG: e.target.value })}
            className="input"
          />
        </div>
      </div>
    </>
  );
}

function parseMealMacros(form: MealMacroFormState): { calories: number; proteinG: number; carbsG: number; fatG: number } | null {
  const calories = Number(form.calories);
  const proteinG = Number(form.proteinG);
  const carbsG = Number(form.carbsG);
  const fatG = Number(form.fatG);
  if (![calories, proteinG, carbsG, fatG].every((n) => Number.isFinite(n) && n >= 0)) return null;
  return { calories, proteinG, carbsG, fatG };
}

/** Presentation only: focused meals expose manual fields and disclose secondary tools. */
function MealSection({ direct, summary, open, onToggle, children }: {
  direct: boolean; summary: string; open: boolean; onToggle: (open: boolean) => void; children: ReactNode;
}) {
  return direct ? <div>{children}</div> : (
    <FieldDisclosure summary={summary} open={open} onToggle={onToggle}>
      {children}
    </FieldDisclosure>
  );
}

export function BodyScreen({ overviewOnly = false, fuelOnly = false, foodLookupEnabled = true, onOpenFoodMetric, onOpenMealPanel, onOpenNutritionTargets, onOpenShotLog, onOpenDailyChecks, onOpenWeekly, onOpenTrainingRecords, onOpenReview, onEditRecord, onAddMealToDay, onOpenSavedMeal, onSearchAllFoods, correctionRequest, sheetFocus, focus = null, focusRequest = 0, overviewRequest = { key: 0, retap: false }, visible = true, refreshKey = 0, returnLabel = "BACK TO TODAY", onReturnToToday, onMealJourneyStateChange, onMealJourneyInFlightChange, evidenceRequest = null, onHealthHistory, onLogWeight, onOpenRecord, onOpenLife, onOpenInside, caveRequest }: {
  overviewOnly?: boolean;
  fuelOnly?: boolean;
  /** FRICTION-001: BODY home's WEIGHT card opens the weight log directly. */
  onLogWeight?: () => void;
  /** BODY-DASH-001: opens the app's existing LOG sheets from the dashboard. */
  onOpenNutritionTargets?: (() => void) | undefined;
  onOpenMealPanel?: ((page: "scan" | "mealTools") => void) | undefined;
  onOpenFoodMetric?: ((metric: InsightMetric) => void) | undefined;
  onOpenRecord?: ((target: DashLog | "myMeals" | "protein" | "foodLookup") => void) | undefined;
  /** L18a: a saved meal's name on FUEL opens the MY MEALS sheet on that meal's servings page. */
  onOpenSavedMeal?: ((mealId: string) => void) | undefined;
  /** L18a: a FUEL search with no saved match opens the MEAL sheet's SEARCH ALL FOODS with the words. */
  onSearchAllFoods?: ((query: string) => void) | undefined;
  /** BODY-DASH-001: Lifestyle's HABITS opens YOUR LIFE, where Habits live. */
  onOpenLife?: (() => void) | undefined;
  /** INSIDE-010: YOU · INSIDE, from CHECK-INS AND PLANS. */
  onOpenInside?: (() => void) | undefined;
  foodLookupEnabled?: boolean;
  onOpenShotLog?: (() => void) | undefined;
  /** L16b: YOU › Daily checks (a top shortcut), and the link from FUEL › Eating window. */
  onOpenDailyChecks?: (() => void) | undefined;
  onOpenWeekly?: (() => void) | undefined;
  onOpenTrainingRecords?: (() => void) | undefined;
  onOpenReview?: ((view: "overview" | "rotation") => void) | undefined;
  onEditRecord?: ((record: HealthRecord, dayId: string) => void) | undefined;
  correctionRequest?: RecordCorrectionRequest | null | undefined;
  sheetFocus?: "protein" | "water" | "sleep" | "weight" | "urge" | "meal";
  evidenceRequest?: HealthEvidenceRequest | null;
  onAddMealToDay?: ((id: string) => void) | undefined;
  onHealthHistory?: ((destination: HealthHistoryDestination) => void) | undefined;
  focus?: BodyFocus | null;
  focusRequest?: number;
  /**
   * Primary navigation to BODY: a shortcut's focused water/meal view ends; a re-tap also closes a
   * locally opened meals or progress view. Every unsaved input stays.
   */
  overviewRequest?: { key: number; retap: boolean };
  /** CAVE-DATA D1: open the cave on a view (TODAY's bands, SYSTEMS rows); each key once. */
  caveRequest?: CaveRequest | undefined;
  visible?: boolean;
  /** Bumped after a write made elsewhere while BODY stays shown (stealth): re-read, keeping every draft. */
  refreshKey?: number;
  returnLabel?: string;
  onReturnToToday?: (() => void) | undefined;
  onMealJourneyStateChange?: ((state: { busy: boolean; dirty: boolean }) => void) | undefined;
  /** Synchronous shell guard: publish before awaiting a command or query. */
  onMealJourneyInFlightChange?: ((busy: boolean) => void) | undefined;
} = {}) {
  const [waterFocused, setWaterFocused] = useState(focus === "water");
  const [fuelEdit, setFuelEdit] = useState<LogEntryTarget | null>(null);
  // L18b (#847's note): a fix or KEEP ONE on FUEL itself lets go of the saved rows' order held after a Log, like a
  // sheet's save does, so the rows follow LIKELY NOW's latest read instead of lagging behind the edit.
  const [fuelChanges, setFuelChanges] = useState(0);
  const refreshAfterFuelChange = () => { setFuelChanges((n) => n + 1); return refresh(); };
  const repeatAsk = useRepeatAsk();
  // L18b: FUEL's ask closes when FUEL is hidden or the lived day changes, so it never comes back stale.
  const dismissRepeatAsk = repeatAsk.dismiss;
  useEffect(() => { if (!visible) dismissRepeatAsk(); }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const [mealFocused, setMealFocused] = useState(focus === "meal");
  const [bodyMealsOpen, setBodyMealsOpen] = useState(false);
  const mealsVisible = fuelOnly || mealFocused || bodyMealsOpen;
  const [progressOpen, setProgressOpen] = useState(false);
  const progressHeading = useRef<HTMLHeadingElement>(null);
  const focusProgress = useRef(false);
  // WHOLE-PICTURE-IN-DATA: the picture opens inside DATA, so BACK TO YOU returns where you were.
  const [pictureOpen, setPictureOpen] = useState(false), [pictureVisited, setPictureVisited] = useState(false);
  function openPicture() { rememberOrigin(); setPictureVisited(true); setPictureOpen(true); requestAnimationFrame(() => { window.scrollTo(0, 0); document.getElementById("data-picture-back")?.focus({ preventScroll: true }); }); }
  const [progressReturnFocus, setProgressReturnFocus] = useState(0);
  const [progressVisited, setProgressVisited] = useState(false);
  const [healthDay, setHealthDay] = useState<string | null>(null);
  const [progressRequest, setProgressRequest] = useState<HealthEvidenceRequest | null>(null);
  const [sourceSelection, setSourceSelection] = useState<SourceSelection | null>(null);
  const sourceOrigin = useRef<{ trigger: HTMLElement | null; scrollY: number; daily: boolean } | null>(null);
  function openSources(selection: SourceSelection, daily = false) {
    if (busyRef.current || foodSearchBusyRef.current) return;
    sourceOrigin.current = { trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null, scrollY: window.scrollY, daily };
    setSourceSelection(selection); setProgressOpen(true);
    requestAnimationFrame(() => { document.getElementById("health-source-heading")?.focus(); window.scrollTo({ top: 0, behavior: "instant" }); });
  }
  function closeSources() {
    const origin = sourceOrigin.current;
    setSourceSelection(null);
    if (origin?.daily) setProgressOpen(false);
    else setProgressReturnFocus((key) => key + 1);
    requestAnimationFrame(() => {
      if (origin?.trigger?.isConnected && origin.trigger.getClientRects().length) origin.trigger.focus({ preventScroll: true });
      else (document.getElementById("insight-view-records") ?? document.getElementById("health-progress-heading"))?.focus({ preventScroll: true });
      window.scrollTo({ top: origin?.scrollY ?? 0, behavior: "instant" });
    });
  }
  const [otherToolsOpen, setOtherToolsOpen] = useState(focus === "urge");
  const [healthHistoryOpen, setHealthHistoryOpen] = useState(false);
  const [healthDaysRequest, setHealthDaysRequest] = useState(0);
  const [readingsReady, setReadingsReady] = useState(false);
  const [readCorrectionKey, setReadCorrectionKey] = useState<number | null>(null);
  const [dataRevision, setDataRevision] = useState(0);
  // NUMBERS-CLEANUP-001: the cave's copy of today's numbers starts folded; the dashboard above leads.
  const [readingsOpen, setReadingsOpen] = useState(false);
  const [progressMetric, setProgressMetric] = useState<InsightMetric>("weight");
  /** Audit Y3: the screen reads WEIGHT when it was opened for weight and still shows weight; otherwise PROGRESS. */
  const [progressForWeight, setProgressForWeight] = useState(false);
  const [trendDetailsOpen, setTrendDetailsOpen] = useState(false);
  const localOrigin = useRef<{ trigger: HTMLElement | null; scrollY: number } | null>(null);
  const readRevision = useRef(0);
  const manualReadFocusPending = useRef(false);
  function rememberOrigin() {
    localOrigin.current = { trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null, scrollY: window.scrollY };
  }
  function restoreOrigin() {
    const origin = localOrigin.current;
    localOrigin.current = null;
    requestAnimationFrame(() => {
      const restored = origin?.trigger?.id ? document.getElementById(origin.trigger.id) : null;
      const target = origin?.trigger?.isConnected && origin.trigger.getClientRects().length ? origin.trigger : restored ?? document.getElementById("body-meals-entry");
      target?.focus({ preventScroll: true });
      window.scrollTo({ top: origin?.scrollY ?? 0, behavior: "instant" });
    });
  }
  function closeTool() {
    if (busyRef.current || foodSearchBusyRef.current) return;
    setSleepOpen(false); setBodyweightOpen(false); setProteinOpen(false);
    setWeighInWhen({ kind: "NOW" }); setWeighInWhenError(null);
    restoreOrigin();
  }
  function openTool(tool: "SLEEP" | "WEIGHT" | "PROTEIN") {
    if (busyRef.current || foodSearchBusyRef.current) return;
    rememberOrigin();
    setSleepOpen(tool === "SLEEP"); setBodyweightOpen(tool === "WEIGHT"); setProteinOpen(tool === "PROTEIN");
    if (tool === "WEIGHT") { setWeighInWhen({ kind: "NOW" }); setWeighInWhenError(null); }
    requestAnimationFrame(() => {
      const panel = document.getElementById(tool === "SLEEP" ? SHORTCUT_ANCHOR_IDS.sleep : tool === "WEIGHT" ? SHORTCUT_ANCHOR_IDS.weight : "body-protein");
      const available = [...(panel?.querySelectorAll<HTMLElement>("input, button") ?? [])].filter((element) => element.getClientRects().length && !element.matches(":disabled"));
      const control = available.find((element) => element.tagName === "INPUT") ?? available.find((element) => element.textContent !== "DONE") ?? available[0];
      control?.focus();
    });
  }
  /** Weight is a cross-day trend; sleep shown from the day before (FRICTION-001) opens all sleep, not an empty day. */
  const [sleepMetricOpen, setSleepMetricOpen] = useState(false);
  function exploreOverview(metric: InsightMetric) {
    if (overviewOnly && metric === "sleep") { setSleepMetricOpen(true); return; }
    const dayWide = metric === "weight" || (metric === "sleep" && !sleepEntries.some((entry) => entry.kind === "PRIMARY"));
    showProgress(metric, dayWide ? undefined : day?.id);
  }
  function showProgress(metric?: InsightMetric, dayId?: string) {
    if (busyRef.current || foodSearchBusyRef.current) return;
    focusProgress.current = true;
    rememberOrigin(); setSourceSelection(null); setProgressOpen(true); setProgressVisited(true); setProgressForWeight(metric === "weight");
    if (metric) setProgressRequest((request) => ({ key: (request?.key ?? 0) + 1, metric, ...(dayId ? { dayId } : {}) }));
    if (progressHeading.current?.getClientRects().length) {
      progressHeading.current.focus({ preventScroll: true });
      focusProgress.current = false;
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }
  useEffect(() => {
    const heading = progressHeading.current;
    if (!visible || !progressOpen || !focusProgress.current || !heading) return;
    heading.focus({ preventScroll: true });
    focusProgress.current = false;
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [visible, progressOpen, progressRequest]);
  useEffect(() => {
    if (!evidenceRequest) return;
    setWaterFocused(false); setMealFocused(false); setBodyMealsOpen(false); setHealthDay(null);
    showProgress(evidenceRequest.metric, evidenceRequest.dayId);
  }, [evidenceRequest]);
  const [managingMealId, setManagingMealId] = useState<string | null>(null);
  const [lookupOpen, setLookupOpen] = useState(focus === "foodLookup");
  // TONIGHT-001 (owner ruling, 2026-10-19): the online lookup isn't on the meal screen;
  // MORE → FOOD LOOKUP opens it here.
  const [lookupReachable, setLookupReachable] = useState(focus === "foodLookup");
  useEffect(() => {
    if (!focus) return;
    mealPositioned.current = false;
    setHealthDay(null); setSourceSelection(null);
    setWaterFocused(focus === "water");
    setMealFocused(focus === "meal" || focus === "foodLookup");
    setBodyMealsOpen(focus === "meal" || focus === "foodLookup");
    setProgressOpen(false); setPictureOpen(false);
    if (!sheetFocus && (focus === "meal" || focus === "foodLookup")) setAddMealOpen(true);
    if (focus === "foodLookup") { setLookupReachable(true); setLookupOpen(true); }
    if (focus === "sleep") setSleepOpen(true);
    if (focus === "weight") setBodyweightOpen(true);
    if (focus === "urge") setOtherToolsOpen(true);
  }, [focus, focusRequest]);
  // CAVE-DATA: which cave view DATA shows. DATA opens on NUMBERS, keeping NAV-001's two-tap paths; an
  // entry from TODAY or SYSTEMS opens its own view; retapping DATA goes back to NUMBERS.
  const caveViewKey = useRef(0);
  const caveFocusPending = useRef<CaveRequest["tab"] | null>(null);
  const [caveView, setCaveView] = useState<CaveRequest | undefined>(undefined);
  useEffect(() => {
    if (!caveRequest?.key) return;
    caveFocusPending.current = caveRequest.tab;
    setProgressOpen(false); setPictureOpen(false); setSourceSelection(null);
    setCaveView({ ...caveRequest, key: ++caveViewKey.current });
  }, [caveRequest?.key]);
  useEffect(() => {
    if (!visible || !caveView || caveFocusPending.current !== caveView.tab) return;
    const control = document.querySelector<HTMLElement>(`#workspace-BODY [data-cave-tab="${caveView.tab}"]`);
    if (!control?.getClientRects().length) return;
    caveFocusPending.current = null;
    control.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [visible, caveView]);
  useEffect(() => {
    if (!overviewRequest.key) return;
    // Supersedes any pending shortcut positioning.
    mealPositioned.current = true;
    if (overviewRequest.retap) { setHealthDay(null); setSourceSelection(null); setPictureOpen(false); setCaveView({ key: ++caveViewKey.current, tab: "lead" }); }
    const shortcutView = waterFocused || mealFocused;
    if (!shortcutView && !(overviewRequest.retap && (bodyMealsOpen || progressOpen))) return;
    // Only the presentation resets; meal, sleep, weight and correction input stay as typed.
    setWaterFocused(false);
    setMealFocused(false);
    setBodyMealsOpen(false);
    setProgressOpen(false);
    // Outside the shortcut, manual macros sit behind a disclosure; keep a typed draft in view there.
    if (Object.values(newMealForm).some((value) => value.trim())) setManualMealEntryOpen(true);
    localOrigin.current = null;
    requestAnimationFrame(() => {
      document.getElementById("meal-surface-heading")?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    });
  }, [overviewRequest.key]);
  function showMealSurface(next: boolean) {
    if (busyRef.current || foodSearchBusyRef.current) return;
    setHealthDay(null); setSourceSelection(null);
    // An explicit local choice supersedes the initial delayed shortcut handoff.
    mealPositioned.current = true;
    if (waterFocused) { setWaterFocused(false); window.scrollTo({ top: 0, behavior: "instant" }); return; }
    if (next) rememberOrigin();
    if (next) { setBodyMealsOpen(true); setMealFocused(focus === "meal"); }
    else { setMealFocused(false); setBodyMealsOpen(false); }
    if (next) requestAnimationFrame(() => { document.getElementById("meal-surface-heading")?.focus(); window.scrollTo({ top: 0, behavior: "instant" }); });
    else restoreOrigin();
  }
  const [day, setDay] = useState<BeyondDay | null>(null);
  useEffect(() => { dismissRepeatAsk(); }, [day?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusyState] = useState(false);
  const busyRef = useRef(false);
  const foodSearchBusyRef = useRef(false);
  function setBusy(next: boolean) {
    busyRef.current = next;
    onMealJourneyInFlightChange?.(next || foodSearchBusyRef.current);
    setBusyState(next);
  }
  // POST-QA STABILIZATION: which station's last log write failed. Shown
  // beside that station's controls (BODY_WRITE_FAILED), not at the shared
  // `error` line, which sits in the water card.
  const [writeFailure, setWriteFailure] = useState<"WATER" | "SLEEP" | "BODYWEIGHT" | "PROTEIN" | null>(null);
  // DECLUTTER Drop 2: sleep, bodyweight and protein are once-a-day logs, so
  // each is a one-line row until tapped. A tracker stays open after logging
  // so its confirmation and undo stay visible.
  // Drop 2: TODAY's MAIN SLEEP row opens BODY with the sleep tracker open.
  const [sleepOpen, setSleepOpen] = useState(focus === "sleep");
  const [bodyweightOpen, setBodyweightOpen] = useState(focus === "weight");
  const [proteinOpen, setProteinOpen] = useState(false);

  // Water
  const [entries, setEntries] = useState<HydrationEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [input, setInput] = useState("");
  const [correctingId, setCorrectingId] = useState<string | null>(null);
  const [correctionInput, setCorrectionInput] = useState("");
  const [waterConfirmation, setWaterConfirmation] = useState<Confirmation>(null);
  const [waterHistoryOpen, setWaterHistoryOpen] = useState(false);
  // Overdrive Phase 18 (REAL-DEVICE ACCEPTANCE CORRECTION, BODY
  // GLANCEABILITY): the manual custom-amount entry is a fallback once
  // quick-add already covers the common case — defaults collapsed so
  // each card reads as "fast action, then more if you need it" instead
  // of a permanently-open form. Progressively disclosed, never removed.
  const [waterManualOpen, setWaterManualOpen] = useState(false);

  // Sleep
  const [sleepEntries, setSleepEntries] = useState<SleepEntry[]>([]);
  const [lastMainSleep, setLastMainSleep] = useState<{ minutes: number; fromGarmin: boolean } | null>(null);
  const [sleepKind, setSleepKind] = useState<"PRIMARY" | "SUPPLEMENTAL">("PRIMARY");
  const [sleepHoursInput, setSleepHoursInput] = useState("");
  const [sleepMinutesInput, setSleepMinutesInput] = useState("");
  const [sleepPendingConfirm, setSleepPendingConfirm] = useState(false);
  const [sleepCorrectingId, setSleepCorrectingId] = useState<string | null>(null);
  const [sleepCorrectionHours, setSleepCorrectionHours] = useState("");
  const [sleepCorrectionMinutes, setSleepCorrectionMinutes] = useState("");
  const [sleepConfirmation, setSleepConfirmation] = useState<Confirmation>(null);
  // DROP 3: messages shown inside the sleep form / the entry being corrected, never up at the water card.
  const [sleepNotice, setSleepNotice] = useState<string | null>(null);
  const [sleepCorrectionNotice, setSleepCorrectionNotice] = useState<string | null>(null);
  // DELETE on water/sleep/bodyweight: a correction's problem is said inside the entry, next to SAVE/DELETE;
  // what DELETE did is said under that log's entries.
  const [bodyLogNotice, setBodyLogNotice] = useState<{ log: "WATER" | "BODYWEIGHT"; message: string } | null>(null);
  const [bodyLogDeleted, setBodyLogDeleted] = useState<{ log: "WATER" | "SLEEP" | "BODYWEIGHT"; message: string } | null>(null);
  const [sleepCorrectionPendingConfirm, setSleepCorrectionPendingConfirm] = useState(false);
  const [sleepHistoryOpen, setSleepHistoryOpen] = useState(false);

  // Bodyweight
  const [bodyweightEntries, setBodyweightEntries] = useState<BodyweightEntry[]>([]);
  const [bodyweightInput, setBodyweightInput] = useState("");
  const [bodyweightPendingConfirm, setBodyweightPendingConfirm] = useState(false);
  // Audit W5: when he weighed on this night, like the water and meal sheets' WHEN row. Back to NOW after each log.
  const [weighInWhen, setWeighInWhen] = useState<WhenChoice>({ kind: "NOW" });
  const [weighInWhenError, setWeighInWhenError] = useState<string | null>(null);
  // Each opening of the weigh-in sheet starts at NOW, so a pick from an earlier visit can't log at the wrong time.
  useEffect(() => { setWeighInWhen({ kind: "NOW" }); setWeighInWhenError(null); }, [focusRequest]);
  const [bodyweightCorrectingId, setBodyweightCorrectingId] = useState<string | null>(null);
  const [bodyweightCorrectionInput, setBodyweightCorrectionInput] = useState("");
  const [bodyweightConfirmation, setBodyweightConfirmation] = useState<Confirmation>(null);
  const [bodyweightHistoryOpen, setBodyweightHistoryOpen] = useState(false);
  // BODY-TIMELINE-001: the transformation timeline, closed until asked for.

  // Protein
  const [proteinEntries, setProteinEntries] = useState<ProteinEntry[]>([]);
  const [proteinInput, setProteinInput] = useState("");
  const [proteinPendingConfirm, setProteinPendingConfirm] = useState(false);
  const [proteinCorrectingId, setProteinCorrectingId] = useState<string | null>(null);
  const [proteinCorrectionInput, setProteinCorrectionInput] = useState("");
  const [proteinConfirmation, setProteinConfirmation] = useState<Confirmation>(null);
  // UNDO-001: each banner offers UNDO for its first UNDO_WINDOW_MS, then CORRECT.
  const waterUndoOpen = useUndoOpen(waterConfirmation);
  const sleepUndoOpen = useUndoOpen(sleepConfirmation);
  const bodyweightUndoOpen = useUndoOpen(bodyweightConfirmation);
  const proteinUndoOpen = useUndoOpen(proteinConfirmation);
  const [undoFailure, setUndoFailure] = useState<{ log: UndoableLog; message: string } | null>(null);
  const [proteinHistoryOpen, setProteinHistoryOpen] = useState(false);
  const [proteinManualOpen, setProteinManualOpen] = useState(false);
  // DROP 1.5: the day's one protein total (protein-only logs + meals), as every screen shows it.
  const [dayProteinG, setDayProteinG] = useState(0);
  // Shown inside the entry being corrected, next to SAVE/DELETE — not up at the water card.
  const [proteinEditNotice, setProteinEditNotice] = useState<string | null>(null);
  const [proteinDeletedMessage, setProteinDeletedMessage] = useState<string | null>(null);
  // "Same food?" after a protein-only log or a meal lands close to the other kind with similar protein.
  const [sameFood, setSameFood] = useState<(SameFoodPair & { anchor: "PROTEIN" | { savedMealId: string } }) | null>(null);
  // What REMOVE ONE did, said where the question was asked.
  const [sameFoodNotice, setSameFoodNotice] = useState<{ anchor: "PROTEIN" | { savedMealId: string }; message: string } | null>(null);
  // DUP-MEAL-002: SAME AS YESTERDAY meals that repeat a meal logged moments before the tap.
  const [repeatDuplicates, setRepeatDuplicates] = useState<DuplicateMealPair[] | null>(null);
  const [repeatDuplicatesNotice, setRepeatDuplicatesNotice] = useState<string | null>(null);

  // Meal Memory (NUTRITION-001)
  const [savedMeals, setSavedMeals] = useState<SavedMeal[]>([]);
  const [mealEntries, setMealEntries] = useState<NutritionEntry[]>([]);
  // HOTFIX (owner ruling 2026-10-03): "Dinner logged · 650 kcal · 45g" with
  // UNDO, for a few seconds only (UNDO_WINDOW_MS). Fixing a meal later is
  // tapping it in TODAY'S MEALS (SAVE or DELETE).
  const [mealConfirmation, setMealConfirmation] = useUndoWindow<MealConfirmation>();
  const [mealHistoryOpen, setMealHistoryOpen] = useState(false);
  // GRAYSON-TAP-FIXES-001: FUEL's Food history opens inside FUEL (it used to switch to YOU's Health history).
  const [foodHistoryOpen, setFoodHistoryOpen] = useState(0);
  // P-FUEL F7: Food history is its own view inside FUEL, with Back; FUEL's page stays mounted (hidden) behind it.
  const [foodHistoryView, setFoodHistoryView] = useState(false);
  const foodHistoryButton = useRef<HTMLButtonElement>(null);
  // P-FUEL (Layout A): Plan my meals is a plain row that opens its draft below it.
  const [mealPlanOpen, setMealPlanOpen] = useState(false);
  useEffect(() => { if (!visible) setFoodHistoryView(false); }, [visible]);
  // GRAYSON-SAVED-MEALS-001 L18a: FUEL's five saved meals in the MEAL sheet's LIKELY NOW order (the same call).
  const [likelyMeals, setLikelyMeals] = useState<SavedMeal[]>([]);
  // SHORTCUTS-001: LOG MEAL opens straight to the meal entry.
  const [addMealOpen, setAddMealOpen] = useState(focus === "meal");
  // BODY-UX-001: manual macro entry starts collapsed — search stays the one
  // visible action until a search comes up empty, a result is picked for
  // review, or the operator explicitly asks for it.
  const [manualMealEntryOpen, setManualMealEntryOpen] = useState(false);
  const [newMealForm, setNewMealForm] = useState<MealFormState>(EMPTY_MEAL_FORM);
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  // GRAYSON-SAVED-MEALS-001 L18c: a saved meal's edit or put-away shows UNDO for FIX_UNDO_MS, as in the MY MEALS sheet.
  const [savedMealUndo, setSavedMealUndo] = useUndoWindow<{ message: string; undo: () => Promise<boolean>; done: string }>(FIX_UNDO_MS);
  const [savedMealNote, setSavedMealNote] = useUndoWindow<string>(FIX_UNDO_MS);
  const [editMealForm, setEditMealForm] = useState<MealFormState>(EMPTY_MEAL_FORM);
  const [correctingMealEventId, setCorrectingMealEventId] = useState<string | null>(null);
  const [mealCorrectionForm, setMealCorrectionForm] = useState<MealMacroFormState>(EMPTY_MEAL_MACRO_FORM);
  // Shown inside the open meal's edit view, next to SAVE — not up at the water card where `error` renders.
  const [mealEditNotice, setMealEditNotice] = useState<string | null>(null);
  // NUTRITION-002 (2026-09-02): USDA FoodData Central search, scoped to the
  // "ADD MEAL" form only — see application/foodLookupQueries.ts's own doc
  // comment. A selected result only ever pre-fills newMealForm below; the
  // operator still reviews/edits and clicks SAVE MEAL themselves.
  const [foodQuery, setFoodQuery] = useState("");
  const [foodSearchBusy, setFoodSearchBusyState] = useState(false);
  function setFoodSearchBusy(next: boolean) {
    foodSearchBusyRef.current = next;
    onMealJourneyInFlightChange?.(next || busyRef.current);
    setFoodSearchBusyState(next);
  }
  const [foodResults, setFoodResults] = useState<FoodSearchResult[] | null>(null);
  const [mealError, setMealError] = useState<string | null>(null);
  // #936 review note 3: on FUEL a saved meal's Log failure shows under the saved meals, beside the button he tapped.
  const [savedLogError, setSavedLogError] = useState<string | null>(null);
  // #961 review note 1: the line goes once today's meals change (a meal logged, fixed or removed anywhere, or a new day), so it
  // never sits beside a later success.
  const mealEntryKey = mealEntries.map((entry) => `${entry.rootEventId}:${entry.headEventId}`).join(",");
  useEffect(() => { setSavedLogError(null); }, [mealEntryKey]);
  const [mealPresetNotice, setMealPresetNotice] = useState<string | null>(null);
  const [mealReadFailed, setMealReadFailed] = useState(false);
  // Preserve the whole post-commit read, including duplicate/same-food checks.
  // Retrying this continuation can never call a save/log command.
  const mealReadRetry = useRef<(() => Promise<void>) | null>(null);
  const mealWriteInFlight = useRef(false);
  const mealPositioned = useRef(false);
  const mealRecoveryFocusPending = useRef(false);
  // An open editor is unsaved input only once a value differs from the saved record it opened
  // with. A record that is no longer listed keeps counting while its editor stays open.
  const savedMealEdit = savedMeals.find((meal) => meal.id === editingMealId);
  const mealEditChanged = editingMealId !== null && (!savedMealEdit || editMealForm.name !== savedMealEdit.name
    || editMealForm.calories !== String(savedMealEdit.calories) || editMealForm.proteinG !== String(savedMealEdit.proteinG)
    || editMealForm.carbsG !== String(savedMealEdit.carbsG) || editMealForm.fatG !== String(savedMealEdit.fatG));
  const mealCorrected = mealEntries.find((entry) => entry.headEventId === correctingMealEventId);
  const mealCorrectionChanged = correctingMealEventId !== null && (!mealCorrected
    || mealCorrectionForm.calories !== String(mealCorrected.effectiveCalories) || mealCorrectionForm.proteinG !== String(mealCorrected.effectiveProteinG)
    || mealCorrectionForm.carbsG !== String(mealCorrected.effectiveCarbsG) || mealCorrectionForm.fatG !== String(mealCorrected.effectiveFatG));
  const waterCorrected = entries.find((entry) => entry.headEventId === correctingId);
  const waterCorrectionChanged = correctingId !== null && (!waterCorrected || correctionInput !== String(waterCorrected.effectiveAmountOz));
  const sleepCorrected = sleepEntries.find((entry) => entry.headEventId === sleepCorrectingId);
  const sleepSaved = sleepCorrected ? totalMinutesToHoursAndMinutes(sleepCorrected.effectiveDurationMinutes) : null;
  const sleepCorrectionChanged = sleepCorrectingId !== null && (!sleepSaved
    || sleepCorrectionHours !== String(sleepSaved.hours) || sleepCorrectionMinutes !== String(sleepSaved.minutes));
  const bodyweightCorrected = bodyweightEntries.find((entry) => entry.headEventId === bodyweightCorrectingId);
  const bodyweightCorrectionChanged = bodyweightCorrectingId !== null && (!bodyweightCorrected || bodyweightCorrectionInput !== String(bodyweightCorrected.effectiveWeightLbs));
  const proteinCorrected = proteinEntries.find((entry) => entry.headEventId === proteinCorrectingId);
  const proteinCorrectionChanged = proteinCorrectingId !== null && (!proteinCorrected || proteinCorrectionInput !== String(proteinCorrected.effectiveGrams));
  const mealDirty = Boolean(foodQuery.trim() || Object.values(newMealForm).some((value) => value.trim()) || mealEditChanged || mealCorrectionChanged);
  useSessionDraft(`${sheetFocus ? "sheet" : fuelOnly ? "fuel" : "body"}-body`, mealDirty || Boolean(sleepHoursInput || sleepMinutesInput || input) || waterCorrectionChanged
    || sleepCorrectionChanged || bodyweightCorrectionChanged || proteinCorrectionChanged);
  useEffect(() => {
    onMealJourneyStateChange?.({ busy: busy || foodSearchBusy, dirty: mealDirty });
  }, [busy, foodSearchBusy, mealDirty, onMealJourneyStateChange]);

  // Nutrition Targets (NUTRITION-003)
  const [nutritionTargets, setNutritionTargets] = useState<NutritionTargets | null>(null);
  const [dayCalorieTarget, setDayCalorieTarget] = useState<DayCalorieTarget | null>(null);
  const [dayTargetWhyOpen, setDayTargetWhyOpen] = useState(false);
  const dayTargetLabel = dayCalorieTarget?.parts.length
    ? `${dayCalorieTarget.parts.map((part, i) => (i ? part.label.toLowerCase() : part.label)).join(", ")}${dayCalorieTarget.floorHeld ? " · held at your floor" : ""}` : undefined;
  const [effectiveProteinTargetG, setEffectiveProteinTargetG] = useState<number | undefined>(undefined);
  // Drop 5: every weigh-in across all days, for the trend, best-since, milestone and goal date.
  const [weightHistory, setWeightHistory] = useState<WeighIn[]>([]);
  const [weighInEvidence, setWeighInEvidence] = useState<Awaited<ReturnType<typeof getWeighInEvidence>> | null>(null);
  const [tapeEntries, setTapeEntries] = useState<MeasurementEntry[] | null>(null);
  const [weightMark, setWeightMark] = useState<{ text: string; undo?: () => Promise<boolean>; rootId?: string } | null>(null);
  // Audit W7 (YOU sprint): FIX on any weigh-in in the Weigh-ins list, not only tonight's.
  const [weighInFix, setWeighInFix] = useState<{ rootId: string; headEventId: string; dayId: string; value: string; notice?: string | undefined } | null>(null);
  const [weighInsOpen, setWeighInsOpen] = useState(false);
  // GRAYSON-SHOT-LOG-001 L15b: dose ticks and the dose line on the weight chart, only while Shot log is on.
  const doseOnTrend = useDoseOnTrend();
  const weightMarkWorking = useRef(false);
  // PR 885 CI: an UNDO tapped while the mark is still saving was silently ignored; it now shows as not ready yet.
  const [weightMarkSaving, setWeightMarkSaving] = useState(false);
  useEffect(() => {
    if (!visible || !readingsReady) return;
    let live = true;
    void getWeighInEvidence().then((result) => { if (live) setWeighInEvidence(result); }).catch(() => { if (live) setWeighInEvidence(null); });
    // GRAYSON-BODY-DATA-001 L17e: his tapes for the lean-mass line. A failed read hides the line rather than showing
    // "waiting" for tapes he has. Tapes are logged inside PROGRESS, so leaving it reads them again.
    void getMeasurements().then((rows) => { if (live) setTapeEntries(rows); }).catch(() => { if (live) setTapeEntries(null); });
    return () => { live = false; };
  }, [visible, readingsReady, weightHistory, progressOpen]);

  async function markWeight(rootId: string, excluded: boolean) {
    if (weightMarkWorking.current) return;
    weightMarkWorking.current = true;
    setWeightMarkSaving(true);
    try {
      const { undo } = await setWeighInExcluded(rootId, excluded);
      setWeightMark({ text: excluded ? "This weigh-in doesn't count." : "This weigh-in counts again.", undo, rootId });
      await refresh();
    } catch { setWeightMark({ text: "Could not update this weigh-in. Check your records and try again.", rootId }); }
    finally { weightMarkWorking.current = false; setWeightMarkSaving(false); }
  }

  async function undoWeightMark() {
    if (!weightMark?.undo || weightMarkWorking.current) return;
    weightMarkWorking.current = true;
    setWeightMarkSaving(true);
    try {
      const undone = await weightMark.undo();
      setWeightMark({ text: undone ? "Undone." : "This weigh-in was changed again.", ...(weightMark.rootId ? { rootId: weightMark.rootId } : {}) });
      await refresh();
    } catch { setWeightMark({ text: "Could not undo this change." }); }
    finally { weightMarkWorking.current = false; setWeightMarkSaving(false); }
  }

  const tagsFor = (row: NonNullable<typeof weighInEvidence>["rows"][number]) =>
    [row.afterSleep && "after sleep", row.kind === "WORK" ? "work night" : row.kind === "RECOVERY" ? "first day off" : row.kind === "OFF" ? "day off" : null,
      row.excluded && "Doesn't count"].filter(Boolean).join(" · ");
  const weighInNotice = weightMark && <div className="weight-weigh-in__notice">
    <p className="meta" role="status">{weightMark.text}</p>
    {weightMark.undo && <button type="button" className="btn-secondary" disabled={weightMarkSaving} onClick={() => void undoWeightMark()}>UNDO</button>}
  </div>;
  // Audit W7: the notice and its UNDO sit by the row that changed; the top copy shows only when no list shows that row.
  const noticeFor = (rootId: string) => weightMark?.rootId === rootId ? weighInNotice : null;
  async function saveWeighInFix() {
    const acknowledge = captureCommitFeedback();
    if (!weighInFix || busyRef.current) return;
    const weight = Number(weighInFix.value);
    if (!Number.isFinite(weight) || weight <= 0) { setWeighInFix({ ...weighInFix, notice: "Enter a positive weight in lbs." }); return; }
    setBusy(true);
    try {
      await correctBodyweight(weighInFix.dayId, weighInFix.headEventId, weight);
      acknowledge("LIGHT");
      setWeighInFix(null);
      // Tonight's "… logged." banner would still show the old weight, and its UNDO would remove the fixed weigh-in.
      if (bodyweightConfirmation?.headEventId === weighInFix.headEventId) setBodyweightConfirmation(null);
      await refresh();
    } catch (e) { setWeighInFix({ ...weighInFix, notice: describeError(e, "Correction failed.") }); }
    finally { setBusy(false); }
  }

  // Drop 5: the previous day's saved meals, for one-tap "same as yesterday".
  const [repeatMeals, setRepeatMeals] = useState<RepeatableMeals | undefined>(undefined);
  const [totalMealCalories, setTotalMealCalories] = useState(0);

  useEffect(() => {
    if (!visible) return;
    void refresh().catch(() => {
      setMealReadFailed(true);
      setMealError("Could not read DATA. Retry readings without saving or logging anything.");
    });
  }, [visible]);
  useEffect(() => {
    if (!visible || refreshKey === 0) return;
    void refresh().catch(() => {
      setMealReadFailed(true);
      setMealError("Could not read DATA. Retry readings without saving or logging anything.");
    });
  }, [refreshKey]);
  // The retained BODY screen does not remount on explicit return/reopen.
  // Recover reads only; keep drafts, confirmations and canonical writes intact.
  useEffect(() => {
    mealRecoveryFocusPending.current = Boolean(visible && mealReadFailed && onReturnToToday);
    if (visible && mealReadFailed) void retryMealRead();
  }, [visible]);

  // App's reopen handoff cannot focus RETURN while recovery disables it.
  // Complete that handoff once reads settle, without taking focus from a
  // control the operator has chosen in the meantime.
  useEffect(() => {
    if (!visible || !mealRecoveryFocusPending.current || busyRef.current || foodSearchBusyRef.current) return;
    // Let the shell finish its heading landing before completing the task handoff.
    // A slow read can outlast the shortcut's positioning timer while RETURN is disabled.
    const frame = requestAnimationFrame(() => {
      const control = document.getElementById("meal-return") as HTMLButtonElement | null;
      if (!control || control.disabled || !control.getClientRects().length || busyRef.current || foodSearchBusyRef.current) return;
      mealRecoveryFocusPending.current = false;
      const active = document.activeElement;
      if (!active || active === document.body || active.id === "meal-surface-heading" || active.closest("[hidden]")) {
        control.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [visible, busy, foodSearchBusy]);

  // Retry can disable its focused button before React commits the enabled
  // destination. Complete this handoff after that commit, never just one RAF.
  useEffect(() => {
    if (!visible || !manualReadFocusPending.current || busy || foodSearchBusy) return;
    const control = mealReadFailed
      ? [...document.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === "RETRY READINGS" && button.getClientRects().length)
      : document.getElementById(onReturnToToday ? "meal-return" : "body-meals-entry") as HTMLButtonElement | null;
    if (!control || control.disabled) return;
    manualReadFocusPending.current = false;
    const active = document.activeElement;
    if (!active || active === document.body || active.closest("[hidden]")) control.focus({ preventScroll: true });
  }, [visible, busy, foodSearchBusy, mealReadFailed, onReturnToToday]);

  async function retryMealRead() {
    if (busyRef.current || foodSearchBusyRef.current) return;
    if (document.activeElement?.textContent === "RETRY READINGS") manualReadFocusPending.current = true;
    setBusy(true);
    try {
      await (mealReadRetry.current ?? refresh)();
      mealReadRetry.current = null;
      setMealReadFailed(false);
      setMealError(null);
    } catch {
      setMealError("Could not refresh the meal readings. Retry readings without saving or logging again.");
    } finally {
      setBusy(false);

    }
  }
  // DROP 0: re-read after a 16:30 rollover; form inputs are separate state and survive.
  useDayRolloverRefresh(refresh);

  // GRAYSON-FLAKES-005: setBusy clears busyRef at once, but the controls stay disabled until React commits. This ref
  // follows the committed state, so the landing below never reads a still-disabled LOG as "no enabled control".
  const busyShownRef = useRef(false);
  useLayoutEffect(() => { busyShownRef.current = busy || foodSearchBusy; }, [busy, foodSearchBusy]);

  // Bring a shortcut/catalog destination into view once it
  // has rendered (BODY and the quit tracker load asynchronously).
  useEffect(() => {
    if (!focus || !visible || mealPositioned.current) return;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      if (onReturnToToday && mealPositioned.current) return;
      // A reopen's recovery read disables the meal controls while it runs. Landing then would skip the disabled LOG
      // for the first enabled field, so wait for the read (the effect's cleanup still ends the wait).
      if (busyRef.current || foodSearchBusyRef.current || busyShownRef.current) { timer = setTimeout(tick, 50); return; }
      const el = document.getElementById(SHORTCUT_ANCHOR_IDS[focus]);
      if (el) {
        const surface = focus === "meal" || focus === "foodLookup" ? el.closest(".body-meals") ?? el : focus === "water" ? el.closest(".body-water") ?? el : el;
        surface.scrollIntoView({ block: "start" });
        // TONIGHT-001: MORE → FOOD LOOKUP lands in the search field.
        if (focus === "foodLookup" && document.getElementById("food-search")) document.getElementById("food-search")!.focus({ preventScroll: true });
        else if (focus === "meal" && onReturnToToday) document.getElementById("meal-return")?.focus({ preventScroll: true });
        else if (!el.contains(document.activeElement)) {
          el.querySelector<HTMLElement>("button:not(:disabled), input:not(:disabled)")?.focus({ preventScroll: true });
        }
        mealPositioned.current = true;
        return;
      }
      if (++tries < 40) timer = setTimeout(tick, 50);
    };
    // A short head start lets the STATUS readings above settle first, so the scroll lands where it stays.
    timer = setTimeout(tick, 250);
    return () => clearTimeout(timer);
  }, [focus, focusRequest]);

  async function refresh() {
    const revision = ++readRevision.current;
    const activeDay = (await (correctionRequest ? getRecordedHealthDay(correctionRequest.dayId) : getActiveDay())) ?? null;
    if (correctionRequest && !activeDay) throw new Error("The source day is unavailable. Nothing changed.");
    const [nextSavedMeals, targets, targetProtein, history, previousMeals, nextWater, waterTotal,
      nextSleep, nextWeight, nextProtein, proteinTotal, nextMeals, calories, nextLastMainSleep, nextDayCalorieTarget, nextLikely] = await Promise.all([
      getRecentSavedMeals(), getNutritionTargets(), getEffectiveProteinTargetG(), getBodyweightHistory(),
      getPreviousDayMeals(activeDay?.id),
      activeDay ? getHydrationEntries(activeDay.id) : Promise.resolve([]),
      activeDay ? getEffectiveHydrationTotal(activeDay.id) : Promise.resolve(0),
      activeDay ? getSleepEntries(activeDay.id) : Promise.resolve([]),
      activeDay ? getBodyweightEntries(activeDay.id) : Promise.resolve([]),
      activeDay ? getProteinEntries(activeDay.id) : Promise.resolve([]),
      activeDay ? getDayProteinTotalG(activeDay.id) : Promise.resolve(0),
      activeDay ? getMealEntries(activeDay.id) : Promise.resolve([]),
      activeDay ? getTotalMealCalories(activeDay.id) : Promise.resolve(0),
      // REAL-DATA-001: with nothing logged, DATA reads the same Garmin night TODAY's tile shows
      // (the owner saw TODAY 7:15 Garmin beside DATA "Not logged" for the same night).
      activeDay && !correctionRequest ? getLastMainSleep(activeDay.id).catch(() => null).then(async (logged) => logged
        ?? await getMeasuredSnapshot().then((m) => m.lastNight ? { minutes: measuredSleepMinutes(m.lastNight), fromGarmin: true } : null, () => null)) : Promise.resolve(null),
      getDayCalorieTarget(activeDay?.id ?? null),
      fuelOnly ? getLikelySavedMeals(new Date(), SAVED_MEALS_SHOWN) : Promise.resolve([] as SavedMeal[]),
    ]);
    // Publish one consistent reading; a delayed older read cannot replace a newer result.
    if (revision !== readRevision.current) return;
    setDay(activeDay); setSavedMeals(nextSavedMeals); setLikelyMeals(nextLikely); setNutritionTargets(targets); setDayCalorieTarget(nextDayCalorieTarget);
    setEffectiveProteinTargetG(targetProtein); setWeightHistory(history); setRepeatMeals(previousMeals);
    setEntries(nextWater); setTotal(waterTotal); setSleepEntries(nextSleep); setLastMainSleep(nextLastMainSleep); setBodyweightEntries(nextWeight);
    setProteinEntries(nextProtein); setDayProteinG(proteinTotal); setMealEntries(nextMeals); setTotalMealCalories(calories);
    setReadCorrectionKey(correctionRequest?.key ?? null);
    setReadingsReady(true); setDataRevision((value) => value + 1);
  }

  const appliedCorrection = useRef<number | null>(null);
  useEffect(() => {
    if (!correctionRequest) return;
    setReadingsReady(false);
    void refresh().catch(() => { setMealReadFailed(true); setMealError("Could not read the source day. Retry without saving."); });
  }, [correctionRequest]);
  useEffect(() => {
    if (!correctionRequest || !readingsReady || readCorrectionKey !== correctionRequest.key || day?.id !== correctionRequest.dayId || appliedCorrection.current === correctionRequest.key) return;
    appliedCorrection.current = correctionRequest.key;
    inspectRecord(correctionRequest.record);
  }, [correctionRequest, readingsReady, readCorrectionKey, day]);

  function inspectRecord(record: HealthRecord) {
    if (busyRef.current || foodSearchBusyRef.current) return;
    rememberOrigin();
    setSleepOpen(false); setBodyweightOpen(false); setProteinOpen(false);
    let inputId: string;
    switch (record.kind) {
      case "MEAL":
        setBodyMealsOpen(true); setMealHistoryOpen(true);
        if (correctingMealEventId !== record.entry.headEventId) beginCorrectMeal(record.entry);
        inputId = `correct-meal-${record.entry.headEventId}-calories`;
        break;
      case "WATER":
        setWaterHistoryOpen(true);
        if (correctingId !== record.entry.headEventId) { setCorrectingId(record.entry.headEventId); setCorrectionInput(String(record.entry.effectiveAmountOz)); setError(null); }
        inputId = "water-correction";
        break;
      case "SLEEP": setSleepOpen(true); setSleepHistoryOpen(true); if (sleepCorrectingId !== record.entry.headEventId) beginCorrectSleep(record.entry); inputId = `sleep-correction-hours-${record.entry.headEventId}`; break;
      case "WEIGHT": setBodyweightOpen(true); setBodyweightHistoryOpen(true); if (bodyweightCorrectingId !== record.entry.headEventId) beginCorrectBodyweight(record.entry); inputId = "weight-correction"; break;
      case "PROTEIN": setProteinOpen(true); setProteinHistoryOpen(true); if (proteinCorrectingId !== record.entry.headEventId) beginCorrectProtein(record.entry); inputId = "protein-correction"; break;
    }
    requestAnimationFrame(() => document.getElementById(inputId)?.focus());
  }

  const mealBanner = mealConfirmation && (
    <div role="status">
      <ConfirmBanner message={mealConfirmation.message} />
    </div>
  );
  const lastWaterAmount = entries.length > 0 ? entries[entries.length - 1]!.effectiveAmountOz : null;
  const lastSleepEntry = sleepEntries.length > 0 ? sleepEntries[sleepEntries.length - 1]! : null;
  const lastBodyweightEntry = bodyweightEntries.length > 0 ? bodyweightEntries[bodyweightEntries.length - 1]! : null;
  // FP-W3/W4: the weigh-in sheet starts at the last weigh-in (and again after each log), ready to nudge.
  // His last weigh-in on any night, not only tonight's (weightHistory holds them all, oldest first).
  const lastWeighInLbs = weightHistory.at(-1)?.weightLbs ?? null;
  useEffect(() => {
    if ((sheetFocus === "weight" || bodyweightOpen) && lastWeighInLbs !== null) setBodyweightInput((now) => now === "" ? String(lastWeighInLbs) : now);
  }, [sheetFocus, bodyweightOpen, lastWeighInLbs, weightHistory.at(-1)?.recordedAt]);
  const lastProteinEntry = proteinEntries.length > 0 ? proteinEntries[proteinEntries.length - 1]! : null;

  // ---- SLEEP ----

  async function handleLogSleep(skipConfirm = false) {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current) return;
    const reading = readSleepDuration(sleepHoursInput, sleepMinutesInput);
    if (!reading.ok) {
      setSleepNotice(reading.message);
      return;
    }
    setSleepNotice(null);
    const { totalMinutes } = reading;
    const range = sleepKind === "PRIMARY" ? SLEEP_PRIMARY_PLAUSIBLE_RANGE : SLEEP_SUPPLEMENTAL_PLAUSIBLE_RANGE;
    if (!skipConfirm && isImplausible(totalMinutes, range)) {
      setSleepPendingConfirm(true);
      return;
    }
    setBusy(true);
    setError(null);
    setWriteFailure(null);
    setSleepPendingConfirm(false);
    try {
      let eventId: string;
      let dayId: string;
      try {
        const activeDay = await ensureActiveDay();
        dayId = activeDay.id;
        eventId = await logSleep(activeDay.id, totalMinutes, sleepKind);
        acknowledge("LIGHT");
      } catch {
        // Nothing was written: drop any earlier banner so it can't read as this save.
        setSleepConfirmation(null);
        setWriteFailure("SLEEP");
        return;
      }
      setSleepHoursInput("");
      setSleepMinutesInput("");
      setSleepKind("PRIMARY");
      // Every log handler here sets its confirmation only AFTER refresh():
      // the banner's CORRECT looks the new entry up in the refreshed list,
      // so showing it earlier made an immediate tap a silent no-op.
      await refresh();
      setSleepConfirmation({ message: describeSleepLogged(totalMinutes), headEventId: eventId, dayId });
    } finally {
      setBusy(false);
    }
  }

  function beginCorrectSleep(entry: SleepEntry) {
    setSleepCorrectingId(entry.headEventId);
    const { hours, minutes } = totalMinutesToHoursAndMinutes(entry.effectiveDurationMinutes);
    setSleepCorrectionHours(String(hours));
    setSleepCorrectionMinutes(String(minutes));
    setSleepCorrectionNotice(null);
    setSleepCorrectionPendingConfirm(false);
    // The correction row lives inside the collapsed history disclosure —
    // called from the just-logged confirmation banner too, where that
    // disclosure may still be closed.
    setSleepHistoryOpen(true);
  }

  async function handleSaveSleepCorrection(skipConfirm = false) {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current || !day || !sleepCorrectingId) return;
    const reading = readSleepDuration(sleepCorrectionHours, sleepCorrectionMinutes);
    const typedZero = `${sleepCorrectionHours}${sleepCorrectionMinutes}`.trim() !== ""
      && Number(sleepCorrectionHours || 0) === 0 && Number(sleepCorrectionMinutes || 0) === 0;
    if (!reading.ok) {
      setSleepCorrectionNotice(typedZero ? describeCorrectToZero("0 min") : reading.message);
      return;
    }
    const { totalMinutes } = reading;
    // DROP 3: a correction gets the same "outside the usual range" check a new log does.
    const entry = sleepEntries.find((e) => e.headEventId === sleepCorrectingId);
    const range = entry?.kind === "SUPPLEMENTAL" ? SLEEP_SUPPLEMENTAL_PLAUSIBLE_RANGE : SLEEP_PRIMARY_PLAUSIBLE_RANGE;
    if (!skipConfirm && isImplausible(totalMinutes, range)) {
      setSleepCorrectionNotice(null);
      setSleepCorrectionPendingConfirm(true);
      return;
    }
    setBusy(true);
    setSleepCorrectionNotice(null);
    setSleepCorrectionPendingConfirm(false);
    try {
      await correctSleep(day.id, sleepCorrectingId, totalMinutes);
      acknowledge("LIGHT");
      setSleepCorrectingId(null);
      if (sleepConfirmation?.headEventId === sleepCorrectingId) setSleepConfirmation(null);
      await refresh();
    } catch (e) {
      setSleepCorrectionNotice(describeError(e, "Correction failed."));
    } finally {
      setBusy(false);
    }
  }

  // ---- BODYWEIGHT ----

  async function handleLogBodyweightAmount(weight: number) {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current || weight <= 0) return;
    setBusy(true);
    setError(null);
    setWriteFailure(null);
    try {
      let eventId: string;
      let dayId: string;
      try {
        const activeDay = await ensureActiveDay();
        dayId = activeDay.id;
        const at = weighInAt(activeDay);
        if (at === null) return;
        eventId = await logBodyweight(activeDay.id, weight, at);
        acknowledge("LIGHT");
      } catch {
        setBodyweightConfirmation(null);
        setWriteFailure("BODYWEIGHT");
        return;
      }
      setWeighInWhen({ kind: "NOW" });
      setBodyweightInput("");
      await refresh();
      setBodyweightConfirmation({ message: describeBodyweightLogged(weight), headEventId: eventId, dayId });
    } finally {
      setBusy(false);
    }
  }

  /** Audit W5: the weigh-in's time on this night (undefined = now), or null after saying why that time can't be used. */
  function weighInAt(activeDay: BeyondDay): string | undefined | null {
    setWeighInWhenError(null);
    let at: string | undefined;
    try { at = resolveWhen(weighInWhen, activeDay.startedAt, new Date(), activeDay.createdAt, null); }
    catch { setWeighInWhenError("Pick a time."); return null; }
    if (at === undefined) return undefined;
    const { start } = logWindow(activeDay.startedAt, activeDay.createdAt);
    const beforeNight = `That's before this night started at ${clock24(start.toISOString())}. Pick a later time.`;
    // A typed clock time earlier than the night's start rolls to the next day (that's how 01:00 lands after midnight),
    // so a far-off result means he meant earlier that afternoon: say that, not "hasn't come yet" (review note on #893).
    if (Date.parse(at) > Date.now()) { setWeighInWhenError(Date.parse(at) - Date.now() > 12 * 60 * 60 * 1000 ? beforeNight : "That time hasn't come yet. Pick now or earlier."); return null; }
    if (Date.parse(at) < start.getTime()) { setWeighInWhenError(beforeNight); return null; }
    return at;
  }

  async function handleLogBodyweight(skipConfirm = false) {
    if (busyRef.current) return;
    const weight = Number(bodyweightInput);
    if (!Number.isFinite(weight) || weight <= 0) {
      setError("Enter a positive weight in lbs.");
      return;
    }
    if (!skipConfirm && isImplausible(weight, BODYWEIGHT_PLAUSIBLE_RANGE)) {
      setBodyweightPendingConfirm(true);
      return;
    }
    setBodyweightPendingConfirm(false);
    await handleLogBodyweightAmount(weight);
  }

  function beginCorrectBodyweight(entry: BodyweightEntry) {
    setBodyweightCorrectingId(entry.headEventId);
    setBodyweightCorrectionInput(String(entry.effectiveWeightLbs));
    setError(null);
    setBodyLogNotice(null);
    setBodyweightHistoryOpen(true);
  }

  async function handleSaveBodyweightCorrection() {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current || !day || !bodyweightCorrectingId) return;
    const weight = Number(bodyweightCorrectionInput);
    if (bodyweightCorrectionInput.trim() !== "" && weight === 0) {
      setBodyLogNotice({ log: "BODYWEIGHT", message: describeCorrectToZero("0 lbs") });
      return;
    }
    if (!Number.isFinite(weight) || weight <= 0) {
      setBodyLogNotice({ log: "BODYWEIGHT", message: "Enter a positive weight in lbs." });
      return;
    }
    setBusy(true);
    setError(null);
    setBodyLogNotice(null);
    try {
      await correctBodyweight(day.id, bodyweightCorrectingId, weight);
      acknowledge("LIGHT");
      setBodyweightCorrectingId(null);
      if (bodyweightConfirmation?.headEventId === bodyweightCorrectingId) setBodyweightConfirmation(null);
      await refresh();
    } catch (e) {
      setBodyLogNotice({ log: "BODYWEIGHT", message: describeError(e, "Correction failed.") });
    } finally {
      setBusy(false);
    }
  }

  // ---- PROTEIN ----

  async function handleLogProteinAmount(grams: number) {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current || grams <= 0) return;
    setBusy(true);
    setError(null);
    setWriteFailure(null);
    try {
      let eventId: string;
      let dayId: string;
      try {
        const activeDay = await ensureActiveDay();
        dayId = activeDay.id;
        eventId = await logProtein(activeDay.id, grams);
        acknowledge("LIGHT");
      } catch {
        setProteinConfirmation(null);
        setWriteFailure("PROTEIN");
        return;
      }
      setProteinInput("");
      setProteinDeletedMessage(null);
      await refresh();
      setProteinConfirmation({ message: describeProteinLogged(grams), headEventId: eventId, dayId });
      await askSameFood(eventId, "PROTEIN", "PROTEIN");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogProtein(skipConfirm = false) {
    if (busyRef.current) return;
    const grams = Number(proteinInput);
    if (!Number.isFinite(grams) || grams <= 0) {
      setError("Enter a positive number of grams.");
      return;
    }
    if (!skipConfirm && isImplausible(grams, PROTEIN_PLAUSIBLE_RANGE)) {
      setProteinPendingConfirm(true);
      return;
    }
    setProteinPendingConfirm(false);
    await handleLogProteinAmount(grams);
  }

  function beginCorrectProtein(entry: ProteinEntry) {
    setProteinCorrectingId(entry.headEventId);
    setProteinEditNotice(null);
    setProteinCorrectionInput(String(entry.effectiveGrams));
    setError(null);
    setProteinHistoryOpen(true);
  }

  async function handleSaveProteinCorrection() {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current || !day || !proteinCorrectingId) return;
    const grams = Number(proteinCorrectionInput);
    // DROP 1.5: "0", "00" and "0.0" all mean "remove it" — say where that is, right here.
    if (proteinCorrectionInput.trim() !== "" && Number.isFinite(grams) && grams === 0) {
      setProteinEditNotice(PROTEIN_CORRECT_TO_ZERO);
      return;
    }
    if (!Number.isFinite(grams) || grams <= 0) {
      setProteinEditNotice("Enter a positive number of grams.");
      return;
    }
    setBusy(true);
    setProteinEditNotice(null);
    try {
      await correctProtein(day.id, proteinCorrectingId, grams);
      acknowledge("LIGHT");
      setProteinCorrectingId(null);
      if (proteinConfirmation?.headEventId === proteinCorrectingId) setProteinConfirmation(null);
      await refresh();
    } catch (e) {
      setProteinEditNotice(describeError(e, "Correction failed."));
    } finally {
      setBusy(false);
    }
  }

  /** DROP 1.5 — DELETE (hold-to-confirm) on a protein-only entry: a void event, never an erase. */
  async function handleDeleteProteinLog(entry: ProteinEntry) {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current || !day) return;
    setBusy(true);
    try {
      if (await voidProteinLog(day.id, entry.rootEventId)) acknowledge("HEAVY");
      setProteinCorrectingId(null);
      setProteinEditNotice(null);
      if (proteinConfirmation && entry.headEventId === proteinConfirmation.headEventId) setProteinConfirmation(null);
      if (sameFood?.protein.id === entry.rootEventId) setSameFood(null);
      await refresh();
      setProteinDeletedMessage(describeProteinDeleted(entry.effectiveGrams, await getDayProteinTotalG(day.id)));
    } catch (e) {
      setProteinEditNotice(describeError(e, "Could not delete this entry."));
    } finally {
      setBusy(false);
    }
  }

  /** Ask "Same food?" when the log just written looks like the other kind logged moments before. */
  async function askSameFood(eventId: string, kind: "PROTEIN" | "MEAL", anchor: "PROTEIN" | { savedMealId: string }) {
    const dayId = (await getActiveDay())?.id;
    if (!dayId) return;
    const pair = await getSameFoodCheck(dayId, { kind, id: eventId });
    setSameFoodNotice(null);
    setSameFood(pair ? { ...pair, anchor } : null);
  }

  /** REMOVE ONE: deletes the protein-only entry — the meal carries calories and macros, so it stays. */
  async function handleSameFoodRemoveOne() {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current || !day || !sameFood) return;
    const { protein, anchor } = sameFood;
    setBusy(true);
    try {
      if (await voidProteinLog(day.id, protein.id)) acknowledge("HEAVY");
      setSameFood(null);
      if (proteinConfirmation && proteinEntries.some((e) => e.rootEventId === protein.id && e.headEventId === proteinConfirmation.headEventId)) {
        setProteinConfirmation(null);
      }
      await refresh();
      setSameFoodNotice({ anchor, message: describeProteinDeleted(protein.grams, await getDayProteinTotalG(day.id)) });
    } catch (e) {
      setError(describeError(e, "Could not remove the entry."));
    } finally {
      setBusy(false);
    }
  }

  /** DUP-MEAL-002: REMOVE on the SAME AS YESTERDAY question voids only the repeated new entries. */
  async function handleRepeatDuplicatesRemove() {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current || !day || !repeatDuplicates) return;
    const pairs = repeatDuplicates;
    setBusy(true);
    try {
      let changed = false;
      for (const pair of pairs) changed = await voidMealLog(day.id, pair.justLogged.id) || changed;
      if (changed) acknowledge("HEAVY");
      setRepeatDuplicates(null);
      // The batch's UNDO would now undo a different set than it says; the totals already show the result.
      if (mealConfirmation?.anchor === "REPEAT") setMealConfirmation(null);
      await refresh();
      setRepeatDuplicatesNotice(describeRepeatDuplicatesRemoved(pairs.map((p) => p.justLogged.name), await getDayProteinTotalG(day.id)));
    } catch (e) {
      setError(describeError(e, "Could not remove the meals."));
    } finally {
      setBusy(false);
    }
  }

  // ---- MEAL MEMORY (NUTRITION-001) ----

  async function handleSearchFoods() {
    if (foodSearchBusyRef.current || !foodQuery.trim()) return;
    setFoodSearchBusy(true);
    try {
      const results = await searchFoods(foodQuery);
      setFoodResults(results);
      // BODY-UX-001: a genuine miss is exactly when manual entry becomes the
      // operator's only path forward, so reveal it automatically here.
      if (results.length === 0) setManualMealEntryOpen(true);
    } finally {
      setFoodSearchBusy(false);
    }
  }

  // A selection only ever pre-fills the form below — it is not saved until
  // the operator reviews it and clicks SAVE MEAL themselves (same "always a
  // proposal, never silently committed" treatment as Capture Intelligence's
  // due-date suggestions).
  function handleSelectFoodResult(result: FoodSearchResult) {
    setNewMealForm({
      name: result.description,
      calories: String(result.calories),
      proteinG: String(result.proteinG),
      carbsG: String(result.carbsG),
      fatG: String(result.fatG),
    });
    setFoodResults(null);
    setFoodQuery("");
    // BODY-UX-001: reveal the pre-filled fields so the operator can review/
    // edit them before SAVE MEAL — a selection is a proposal, not a save.
    setManualMealEntryOpen(true);
  }

  async function handleCreateSavedMeal(logToday: boolean) {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current || mealWriteInFlight.current) return;
    setSavedLogError(null);
    const name = newMealForm.name.trim();
    const macros = parseMealMacros(newMealForm);
    if (!name) {
      setMealError("Enter a meal name.");
      return;
    }
    if (!macros) {
      setMealError("Enter calories/protein/carbs/fat as numbers 0 or more.");
      return;
    }
    setBusy(true);
    mealWriteInFlight.current = true;
    setMealError(null);
    let saved: SavedMeal | null = null;
    try {
      saved = await createSavedMeal({ name, ...macros });
      acknowledge("LIGHT");
      const meal = saved;
      if (logToday) setSavedMeals((meals) => [...meals.filter((item) => item.id !== meal.id), meal]);
      setMealPresetNotice("Meal saved. Use LOG when you eat it.");
      setNewMealForm(EMPTY_MEAL_FORM);
      setAddMealOpen(false);
      setManualMealEntryOpen(false);
      setFoodQuery("");
      setFoodResults(null);
      if (logToday) {
        await logSavedMealToday(saved.id);
        setMealPresetNotice(null);
        return;
      }
      mealReadRetry.current = refresh;
      try {
        await refresh();
        mealReadRetry.current = null;
        setMealReadFailed(false);
      } catch {
        setMealReadFailed(true);
        setMealError("Meal saved. Readings didn’t refresh. Retry readings or reopen Meal.");
      }
    } catch (e) {
      setMealError(saved ? "Meal saved. Logging failed. Use LOG on the saved meal to retry." : describeError(e, "Could not save meal."));
    } finally {
      setBusy(false);
      mealWriteInFlight.current = false;
    }
  }

  function beginEditSavedMeal(meal: SavedMeal) {
    setEditingMealId(meal.id);
    setEditMealForm({
      name: meal.name,
      calories: String(meal.calories),
      proteinG: String(meal.proteinG),
      carbsG: String(meal.carbsG),
      fatG: String(meal.fatG),
    });
    setError(null);
  }

  async function handleSaveMealEdit() {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current || !editingMealId) return;
    const name = editMealForm.name.trim();
    const macros = parseMealMacros(editMealForm);
    if (!name) {
      setError("Enter a meal name.");
      return;
    }
    if (!macros) {
      setError("Enter calories/protein/carbs/fat as numbers 0 or more.");
      return;
    }
    const before = savedMeals.find((meal) => meal.id === editingMealId);
    setBusy(true);
    setError(null);
    setSavedMealNote(null);
    try {
      const after = await updateSavedMeal(editingMealId, { name, ...macros });
      acknowledge("LIGHT");
      setSavedMealUndo(before ? { message: endSentence(`Saved ${after.name}`), undo: () => undoSavedMealEdit(before, after), done: `${before.name} is back as it was.` } : null);
      setEditingMealId(null);
      await refresh();
    } catch (e) {
      setError(describeError(e, "Could not update meal."));
    } finally {
      setBusy(false);
    }
  }

  async function handleArchiveSavedMeal(id: string) {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current) return;
    const name = savedMeals.find((meal) => meal.id === id)?.name ?? "Meal";
    setBusy(true);
    setError(null);
    setSavedMealNote(null);
    try {
      if (await archiveSavedMeal(id)) {
        acknowledge("HEAVY");
        setSavedMealUndo({ message: `${name} put away. Past logs stay.`, undo: () => bringBackSavedMeal(id), done: `${name} is back.` });
      } else { setSavedMealUndo(null); setSavedMealNote(`${name} was already put away.`); } // #895 review note 4: an older UNDO would hide the note.
      if (editingMealId === id) setEditingMealId(null);
      await refresh();
    } catch (e) {
      setError(describeError(e, "Could not put it away."));
    } finally {
      setBusy(false);
    }
  }

  async function handleUndoSavedMeal() {
    const pending = savedMealUndo;
    if (!pending || busyRef.current) return;
    setBusy(true);
    setError(null);
    try {
      const undone = await pending.undo();
      setSavedMealUndo(null);
      setSavedMealNote(undone ? pending.done : "It changed again since, so nothing was undone.");
      await refresh();
    } catch (e) {
      setError(describeError(e, "That didn't undo. Try again."));
    } finally {
      setBusy(false);
    }
  }

  /** Shared continuation; the caller owns the synchronous write guard. */
  async function logSavedMealToday(mealId: string) {
    const acknowledge = captureCommitFeedback();
      const activeDay = await ensureActiveDay();
      const result = await logMeal(activeDay.id, mealId);
      acknowledge("LIGHT");
      setMealConfirmation({
        message: describeMealLogged(result.name, result.calories, result.proteinG),
        dayId: activeDay.id,
        mealEventIds: [result.eventId],
        anchor: { savedMealId: mealId },
      });
      // Once the write succeeds, a failed read must never be described as a
      // failed log (which invites a duplicate retry).
      mealReadRetry.current = async () => {
        await refresh();
        // L18b: the after-log duplicate question is gone; FUEL asks before a second log instead (MealRepeat.tsx).
        await askSameFood(result.eventId, "MEAL", { savedMealId: mealId });
      };
      try {
        await mealReadRetry.current();
        mealReadRetry.current = null;
        setMealReadFailed(false);
      } catch {
        setMealReadFailed(true);
        setMealError("Meal logged. Readings didn’t refresh. Retry readings or reopen Meal.");
      }
  }

  async function handleLogMeal(mealId: string) {
    if (busyRef.current || mealWriteInFlight.current) return;
    mealWriteInFlight.current = true;
    setBusy(true);
    setMealError(null);
    setSavedLogError(null);
    setMealPresetNotice(null);
    setRepeatDuplicates(null);
    setRepeatDuplicatesNotice(null);
    try {
      await logSavedMealToday(mealId);
    } catch (e) {
      (fuelOnly ? setSavedLogError : setMealError)(describeError(e, "Could not log meal."));
    } finally {
      setBusy(false);
      mealWriteInFlight.current = false;
    }
  }

  // GRAYSON-SAVED-MEALS-001 L18b: a second log of a saved meal inside his window asks first, under its row.
  function fuelLog(key: string, mealId: string) {
    if (busyRef.current || mealWriteInFlight.current) return;
    return repeatAsk.guard(key, day?.id ?? null, mealId, () => handleLogMeal(mealId));
  }
  function fuelAskLine(key: string) {
    const ask = repeatAsk.pendingFor(key);
    return ask ? <RepeatAskLine ask={ask} busy={busy || foodSearchBusy} onLogAgain={() => void repeatAsk.logAgain()}
      onFix={(earlier) => { repeatAsk.dismiss(); setFuelEdit({ beyondDayId: earlier.beyondDayId, rootEventId: earlier.rootEventId }); }} /> : null;
  }

  async function handleRepeatMeals() {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current || !repeatMeals) return;
    setBusy(true);
    setError(null);
    setSavedLogError(null);
    setRepeatDuplicates(null);
    setRepeatDuplicatesNotice(null);
    try {
      const activeDay = await ensureActiveDay();
      const results = await logMealsAgain(
        activeDay.id,
        repeatMeals.meals.map((m) => m.savedMealId),
      );
      if (results.length) acknowledge("LIGHT");
      await refresh();
      if (results.length > 0) {
        setMealConfirmation({
          message: describeMealsRelogged(
            results.length,
            formatShortDate(repeatMeals.dayStartedAt),
            results.reduce((sum, r) => sum + r.calories, 0),
            results.reduce((sum, r) => sum + r.proteinG, 0),
          ),
          dayId: activeDay.id,
          mealEventIds: results.map((r) => r.eventId),
          anchor: "REPEAT",
        });
        const repeats = await getBatchDuplicateMealCheck(activeDay.id, results.map((r) => r.eventId));
        setRepeatDuplicates(repeats.length > 0 ? repeats : null);
      }
    } catch (e) {
      setError(describeError(e, "Could not log meals."));
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  function beginCorrectMeal(entry: NutritionEntry) {
    setCorrectingMealEventId(entry.headEventId);
    setMealCorrectionForm({
      calories: String(entry.effectiveCalories),
      proteinG: String(entry.effectiveProteinG),
      carbsG: String(entry.effectiveCarbsG),
      fatG: String(entry.effectiveFatG),
    });
    setMealEditNotice(null);
    setMealHistoryOpen(true);
  }

  /** Tapping the open row again cancels; leaving BODY unmounts it, which cancels too. */
  function toggleMealEdit(entry: NutritionEntry) {
    if (correctingMealEventId === entry.headEventId) {
      setCorrectingMealEventId(null);
      setMealEditNotice(null);
    } else {
      beginCorrectMeal(entry);
    }
  }

  async function handleSaveMealCorrection(entry: NutritionEntry) {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current || !day || correctingMealEventId !== entry.headEventId) return;
    const macros = parseMealMacros(mealCorrectionForm);
    if (!macros) {
      setMealEditNotice("Enter calories, protein, carbs and fat as numbers 0 or more.");
      return;
    }
    if (
      macros.calories === entry.effectiveCalories &&
      macros.proteinG === entry.effectiveProteinG &&
      macros.carbsG === entry.effectiveCarbsG &&
      macros.fatG === entry.effectiveFatG
    ) {
      setMealEditNotice(NO_CHANGES_MESSAGE);
      return;
    }
    setBusy(true);
    setMealEditNotice(null);
    try {
      await correctMealLog(day.id, entry.headEventId, macros);
      acknowledge("LIGHT");
      setCorrectingMealEventId(null);
      await refresh();
    } catch (e) {
      setMealEditNotice(describeError(e, "Could not save."));
    } finally {
      setBusy(false);
    }
  }

  /**
   * UNDO-001: UNDO on a just-logged water/sleep/bodyweight/protein banner —
   * a void event, never an erase, the same as protein's DELETE.
   */
  async function handleUndoLog(log: UndoableLog) {
    const acknowledge = captureCommitFeedback();
    const confirmation = { WATER: waterConfirmation, SLEEP: sleepConfirmation, BODYWEIGHT: bodyweightConfirmation, PROTEIN: proteinConfirmation }[log];
    if (busyRef.current || !confirmation) return;
    const voidLog = { WATER: voidWaterLog, SLEEP: voidSleepLog, BODYWEIGHT: voidBodyweightLog, PROTEIN: voidProteinLog }[log];
    const clear = { WATER: setWaterConfirmation, SLEEP: setSleepConfirmation, BODYWEIGHT: setBodyweightConfirmation, PROTEIN: setProteinConfirmation }[log];
    setBusy(true);
    setUndoFailure(null);
    try {
      if (await voidLog(confirmation.dayId, confirmation.headEventId)) acknowledge("HEAVY");
      clear(null);
      if (log === "PROTEIN" && sameFood?.protein.id === confirmation.headEventId) setSameFood(null);
      await refresh();
    } catch (e) {
      setUndoFailure({ log, message: describeError(e, "Could not undo.") });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  function renderUndoFailure(log: UndoableLog) {
    return undoFailure?.log === log ? (
      <p className="meta meta--error" role="alert" style={{ marginTop: 8 }}>{undoFailure.message}</p>
    ) : null;
  }

  /** UNDO on the just-logged banner: voids what it logged, same as DELETE. */
  async function handleUndoMealLog() {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current || !mealConfirmation) return;
    const { dayId, mealEventIds } = mealConfirmation;
    setBusy(true);
    setError(null);
    try {
      let changed = false;
      for (const id of mealEventIds) changed = await voidMealLog(dayId, id) || changed;
      if (changed) acknowledge("HEAVY");
      setMealConfirmation(null);
      if (repeatDuplicates?.some((p) => mealEventIds.includes(p.justLogged.id))) setRepeatDuplicates(null);
      await refresh();
    } catch (e) {
      setError(describeError(e, "Could not undo."));
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  /** DELETE (hold-to-confirm) in TODAY'S MEALS: a void event, never an erase. */
  async function handleDeleteMealLog(entry: NutritionEntry) {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current || !day) return;
    setBusy(true);
    setError(null);
    try {
      if (await voidMealLog(day.id, entry.rootEventId)) acknowledge("HEAVY");
      setCorrectingMealEventId(null);
      if (mealConfirmation?.mealEventIds.includes(entry.rootEventId)) setMealConfirmation(null);
      await refresh();
    } catch (e) {
      setMealEditNotice(describeError(e, "Could not delete meal."));
    } finally {
      setBusy(false);
    }
  }

  // ---- WATER ----

  async function handleLogWaterAmount(amount: number) {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current || amount <= 0) return;
    setBusy(true);
    setError(null);
    setWriteFailure(null);
    try {
      let eventId: string;
      let dayId: string;
      try {
        const activeDay = await ensureActiveDay();
        dayId = activeDay.id;
        eventId = await logWater(activeDay.id, amount);
        acknowledge("LIGHT");
      } catch {
        setWaterConfirmation(null);
        setWriteFailure("WATER");
        return;
      }
      setInput("");
      await refresh();
      setWaterConfirmation({ message: describeWaterLogged(amount), headEventId: eventId, dayId });
    } finally {
      setBusy(false);
    }
  }

  async function handleLog() {
    const amount = Number(input);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a positive number of ounces.");
      return;
    }
    await handleLogWaterAmount(amount);
  }

  async function handleCorrect(entry: HydrationEntry) {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current || !day) return;
    const amount = Number(correctionInput);
    if (correctionInput.trim() !== "" && amount === 0) {
      setBodyLogNotice({ log: "WATER", message: describeCorrectToZero("0 oz") });
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setBodyLogNotice({ log: "WATER", message: "Enter a positive number of ounces." });
      return;
    }
    setBusy(true);
    setError(null);
    setBodyLogNotice(null);
    try {
      await correctWater(day.id, entry.headEventId, amount);
      acknowledge("LIGHT");
      setCorrectingId(null);
      setCorrectionInput("");
      if (waterConfirmation?.headEventId === entry.headEventId) setWaterConfirmation(null);
      await refresh();
    } catch (e) {
      setBodyLogNotice({ log: "WATER", message: describeError(e, "Correction failed.") });
    } finally {
      setBusy(false);
    }
  }

  /** DELETE (hold-to-confirm) on a water, sleep or bodyweight entry: a void event, never an erase. */
  async function handleDeleteBodyLog(log: "WATER" | "SLEEP" | "BODYWEIGHT", rootEventId: string, deleted: (dayId: string) => Promise<string>) {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current || !day) return;
    const voidLog = { WATER: voidWaterLog, SLEEP: voidSleepLog, BODYWEIGHT: voidBodyweightLog }[log];
    const confirmation = { WATER: waterConfirmation, SLEEP: sleepConfirmation, BODYWEIGHT: bodyweightConfirmation }[log];
    const clearConfirmation = { WATER: setWaterConfirmation, SLEEP: setSleepConfirmation, BODYWEIGHT: setBodyweightConfirmation }[log];
    setBusy(true);
    setBodyLogDeleted(null);
    try {
      if (await voidLog(day.id, rootEventId)) acknowledge("HEAVY");
      if (log === "WATER") setCorrectingId(null);
      if (log === "SLEEP") setSleepCorrectingId(null);
      if (log === "BODYWEIGHT") setBodyweightCorrectingId(null);
      setBodyLogNotice(null);
      if (confirmation && confirmation.dayId === day.id) clearConfirmation(null);
      await refresh();
      setBodyLogDeleted({ log, message: await deleted(day.id) });
    } catch (e) {
      const message = describeError(e, "Could not delete this entry.");
      if (log === "SLEEP") setSleepCorrectionNotice(message);
      else setBodyLogNotice({ log, message });
    } finally {
      setBusy(false);
    }
  }

  const proteinManualEntryForm = (
    <>
      <div className="field">
        <label htmlFor="protein-grams"><span>Protein (g)</span></label>
        <input
          id="protein-grams"
          type="number"
          min={0}
          value={proteinInput}
          onChange={(e) => {
            setProteinInput(e.target.value);
            setProteinPendingConfirm(false);
          }}
          className="input"
        />
      </div>
      {proteinPendingConfirm && (
        <div style={{ marginBottom: 12 }}>
          <p className="meta" style={{ color: "var(--warning)", marginBottom: 8 }}>
            {describeImplausibleProtein(Number(proteinInput) || 0)}
          </p>
          <button className="btn-secondary" disabled={busy} onClick={() => void handleLogProtein(true)}>
            LOG ANYWAY
          </button>
        </div>
      )}
      {!proteinPendingConfirm && (
        <button className="btn-primary" disabled={busy} onClick={() => void handleLogProtein()}>
          LOG PROTEIN
        </button>
      )}
    </>
  );

  const proteinHistoryContent = (<FieldDisclosure
                summary={`${proteinHistoryOpen ? "HIDE" : "SHOW"} TODAY'S ENTRIES (${proteinEntries.length})`}
                open={proteinHistoryOpen}
                onToggle={setProteinHistoryOpen}
              >
                  {proteinEntries.map((entry) => (
                    <div
                      key={entry.rootEventId}
                      style={{ border: "1px solid var(--border-subtle)", borderRadius: "var(--radius)", padding: 12, marginBottom: 8 }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div>
                          <p className="card-title" style={{ marginBottom: 2, fontSize: 16 }}>{entry.effectiveGrams} g</p>
                          <p className="meta">
                            {day ? <LogTimeEditor dayId={day.id} dayStartedAt={day.startedAt} rootEventId={entry.rootEventId} at={entry.at} label="this protein log" onSaved={refresh} /> : null}
                            {entry.correctionCount > 0 ? ` · corrected ${entry.correctionCount}x` : ""}
                          </p>
                        </div>
                        <button className="btn-secondary" style={{ width: "auto", padding: "8px 14px" }} onClick={() => beginCorrectProtein(entry)}>
                          CORRECT
                        </button>
                      </div>
                      {proteinCorrectingId === entry.headEventId && (
                        <div style={{ marginTop: 12 }}>
                          <div style={{ display: "flex", gap: 8 }}>
                            <input
                              type="number"
                              id="protein-correction" aria-label="Corrected amount (g)"
                              value={proteinCorrectionInput}
                              onChange={(e) => {
                                setProteinCorrectionInput(e.target.value);
                                setProteinEditNotice(null);
                              }}
                              className="input"
                              style={{ flex: 1 }}
                            />
                            <button className="btn-primary" style={{ width: "auto", padding: "10px 16px" }} disabled={busy} onClick={() => void handleSaveProteinCorrection()}>
                              SAVE
                            </button>
                          </div>
                          {proteinEditNotice && (
                            <p className="meta" role="status" style={{ margin: "8px 0 0" }}>{proteinEditNotice}</p>
                          )}
                          {/* DROP 1.5: the same hold-to-confirm DELETE meals have. */}
                          <HoldButton
                            className="btn-secondary"
                            style={{ marginTop: 8 }}
                            disabled={busy}
                            hint={PROTEIN_DELETE_HINT}
                            onConfirm={() => void handleDeleteProteinLog(entry)}
                          >
                            DELETE
                          </HoldButton>
                        </div>
                      )}
                    </div>
                  ))}
              </FieldDisclosure>);
  const mealHistoryContent = (<FieldDisclosure
              summary={`${mealHistoryOpen ? "HIDE" : "SHOW"} TODAY'S MEALS (${mealEntries.length})`}
              open={mealHistoryOpen}
              onToggle={setMealHistoryOpen}
            >
                {mealEntries.length === 0 && <p className="card-body">{MEALS_TODAY_EMPTY}</p>}
                {mealEntries.map((entry) => {
                  const editing = correctingMealEventId === entry.headEventId;
                  return (
                  <div
                    key={entry.rootEventId}
                    style={{ border: "1px solid var(--border-subtle)", borderRadius: "var(--radius)", padding: 12, marginBottom: 8 }}
                  >
                    {/* HOTFIX amendment (owner ruling 2026-10-03): the whole row is the
                        control — tap to edit, tap again to cancel. The chevron says so. */}
                    <button
                      type="button"
                      aria-label={`Edit ${entry.name}`}
                      aria-expanded={fuelOnly ? undefined : editing}
                      aria-haspopup={fuelOnly ? "dialog" : undefined}
                      disabled={fuelOnly && (busy || foodSearchBusy)}
                      onClick={() => { if (fuelOnly && day) setFuelEdit({ beyondDayId: day.id, rootEventId: entry.rootEventId }); else toggleMealEdit(entry); }}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        width: "100%",
                        minHeight: 44,
                        padding: 0,
                        background: "none",
                        border: "none",
                        color: "inherit",
                        font: "inherit",
                        textAlign: "left",
                        cursor: "pointer",
                      }}
                    >
                      <span style={{ display: "block", minWidth: 0 }}>
                        <span className="card-title" style={{ display: "block", marginBottom: 2, fontSize: 16 }}>{entry.name}</span>
                        <span className="meta" style={{ display: "block" }}>
                          {describeMacros(entry.effectiveCalories, entry.effectiveProteinG, entry.effectiveCarbsG, entry.effectiveFatG)}
                        </span>
                        <span className="meta" style={{ display: "block" }}>
                          {new Date(entry.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}
                          {entry.correctionCount > 0 ? ` · corrected ${entry.correctionCount}x` : ""}
                          {entrySourceLabel(entry.source) ? ` · ${entrySourceLabel(entry.source)}` : ""}
                        </span>
                      </span>
                      <svg
                        aria-hidden="true"
                        width={16}
                        height={16}
                        viewBox="0 0 24 24"
                        className="disclosure-chevron"
                        style={{ transform: editing ? "rotate(90deg)" : undefined }}
                      >
                        <path d="M9 5 L16 12 L9 19" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="square" strokeLinejoin="miter" />
                      </svg>
                    </button>
                    {editing && (
                      <div className="fade-in" style={{ marginTop: 12 }}>
                        {day && <p className="meta"><LogTimeEditor dayId={day.id} dayStartedAt={day.startedAt} rootEventId={entry.rootEventId} at={entry.at} label={entry.name} onSaved={refresh} /></p>}
                        {renderMealMacroInputs(
                          mealCorrectionForm,
                          (patch) => setMealCorrectionForm((prev) => ({ ...prev, ...patch })),
                          `correct-meal-${entry.headEventId}`,
                          "Corrected",
                        )}
                        {mealEditNotice && (
                          <p className="meta" role="status" style={{ marginBottom: 8 }}>{mealEditNotice}</p>
                        )}
                        <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                          <button className="btn-primary" style={{ flex: 1 }} disabled={busy} onClick={() => void handleSaveMealCorrection(entry)}>
                            SAVE
                          </button>
                          <HoldButton
                            className="btn-secondary"
                            style={{ flex: 1 }}
                            disabled={busy}
                            hint={MEAL_DELETE_HINT}
                            onConfirm={() => void handleDeleteMealLog(entry)}
                          >
                            DELETE
                          </HoldButton>
                        </div>
                      </div>
                    )}
                  </div>
                  );
                })}
            </FieldDisclosure>);
  const waterHistoryContent = (<FieldDisclosure
              summary={`${waterHistoryOpen ? "HIDE" : "SHOW"} TODAY'S ENTRIES (${entries.length})`}
              open={waterHistoryOpen}
              onToggle={setWaterHistoryOpen}
            >
                <p className="card-body" style={{ marginBottom: 12 }}>
                  Correcting or deleting an entry keeps the original on record — nothing is erased.
                </p>
                {entries.map((entry) => (
                  <div
                    key={entry.rootEventId}
                    style={{ border: "1px solid var(--border-subtle)", borderRadius: "var(--radius)", padding: 12, marginBottom: 8 }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div>
                        <p className="card-title" style={{ marginBottom: 2, fontSize: 16 }}>{entry.effectiveAmountOz} oz</p>
                        <p className="meta">
                          {day ? <LogTimeEditor dayId={day.id} dayStartedAt={day.startedAt} rootEventId={entry.rootEventId} at={entry.at} label="this water log" onSaved={refresh} /> : null}
                          {entry.correctionCount > 0 ? ` · corrected ${entry.correctionCount}x` : ""}
                        </p>
                      </div>
                      <button
                        className="btn-secondary"
                        style={{ width: "auto", padding: "8px 14px" }}
                        onClick={() => {
                          setCorrectingId(entry.headEventId);
                          setCorrectionInput(String(entry.effectiveAmountOz));
                          setError(null);
                          setBodyLogNotice(null);
                        }}
                      >
                        CORRECT
                      </button>
                    </div>
                    {correctingId === entry.headEventId && (
                      <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
                        <input
                          type="number"
                          id="water-correction" aria-label="Corrected amount (oz)"
                          value={correctionInput}
                          onChange={(e) => { setCorrectionInput(e.target.value); setBodyLogNotice(null); }}
                          className="input"
                          style={{ flex: 1 }}
                        />
                        <button
                          className="btn-primary"
                          style={{ width: "auto", padding: "10px 16px" }}
                          disabled={busy}
                          onClick={() => void handleCorrect(entry)}
                        >
                          SAVE
                        </button>
                      </div>
                    )}
                    {correctingId === entry.headEventId && <>
                      {bodyLogNotice?.log === "WATER" && <p className="meta" role="status" style={{ margin: "8px 0 0" }}>{bodyLogNotice.message}</p>}
                      <HoldButton className="btn-secondary" style={{ marginTop: 8 }} disabled={busy} hint={BODY_LOG_DELETE_HINT}
                        onConfirm={() => void handleDeleteBodyLog("WATER", entry.rootEventId, async (dayId) => describeWaterDeleted(entry.effectiveAmountOz, await getEffectiveHydrationTotal(dayId)))}>
                        DELETE
                      </HoldButton>
                    </>}
                  </div>
                ))}
            </FieldDisclosure>);
  const sleepHistoryContent = (<FieldDisclosure
                summary={`${sleepHistoryOpen ? "HIDE" : "SHOW"} TODAY'S SLEEP (${sleepEntries.length})`}
                open={sleepHistoryOpen}
                onToggle={setSleepHistoryOpen}
              >
                  {sleepEntries.map((entry) => (
                    <div
                      key={entry.rootEventId}
                      style={{ border: "1px solid var(--border-subtle)", borderRadius: "var(--radius)", padding: 12, marginBottom: 8 }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div>
                          <p className="card-title" style={{ marginBottom: 2, fontSize: 16 }}>
                            {entry.kind === "PRIMARY" ? "Main sleep" : "Nap"} — {formatDuration(entry.effectiveDurationMinutes)}{entry.fromGarmin ? " · Garmin" : ""}
                          </p>
                          <p className="meta">
                            {clock24(entry.recordedAt)}
                            {entry.correctionCount > 0 ? ` · corrected ${entry.correctionCount}x` : ""}
                          </p>
                        </div>
                        <button className="btn-secondary" style={{ width: "auto", padding: "8px 14px" }} onClick={() => beginCorrectSleep(entry)}>
                          CORRECT
                        </button>
                      </div>
                      {sleepCorrectingId === entry.headEventId && (
                        <div style={{ marginTop: 12, display: "flex", gap: 8, alignItems: "flex-end" }}>
                          <div className="field" style={{ flex: 1, marginBottom: 0 }}>
                            <label htmlFor={`sleep-correction-hours-${entry.headEventId}`}><span>Hours</span></label>
                            <input
                              id={`sleep-correction-hours-${entry.headEventId}`}
                              type="number"
                              min={0}
                              step={1}
                              value={sleepCorrectionHours}
                              onChange={(e) => {
                                setSleepCorrectionHours(e.target.value);
                                setSleepCorrectionNotice(null);
                                setSleepCorrectionPendingConfirm(false);
                              }}
                              className="input"
                            />
                          </div>
                          <div className="field" style={{ flex: 1, marginBottom: 0 }}>
                            <label htmlFor={`sleep-correction-minutes-${entry.headEventId}`}><span>Minutes</span></label>
                            <input
                              id={`sleep-correction-minutes-${entry.headEventId}`}
                              type="number"
                              min={0}
                              max={59}
                              step={1}
                              value={sleepCorrectionMinutes}
                              onChange={(e) => {
                                setSleepCorrectionMinutes(e.target.value);
                                setSleepCorrectionNotice(null);
                                setSleepCorrectionPendingConfirm(false);
                              }}
                              className="input"
                            />
                          </div>
                          <button className="btn-primary" style={{ width: "auto", padding: "10px 16px" }} disabled={busy} onClick={() => void handleSaveSleepCorrection()}>
                            SAVE
                          </button>
                        </div>
                      )}
                      {sleepCorrectingId === entry.headEventId && sleepCorrectionNotice && (
                        <p className="meta" role="status" style={{ margin: "8px 0 0" }}>{sleepCorrectionNotice}</p>
                      )}
                      {sleepCorrectingId === entry.headEventId && sleepCorrectionPendingConfirm && (
                        <div style={{ marginTop: 8 }}>
                          <p className="meta" style={{ color: "var(--warning)", marginBottom: 8 }}>
                            {(() => {
                              const reading = readSleepDuration(sleepCorrectionHours, sleepCorrectionMinutes);
                              return reading.ok ? describeImplausibleSleepCorrection(reading.totalMinutes) : "";
                            })()}
                          </p>
                          <button className="btn-secondary" disabled={busy} onClick={() => void handleSaveSleepCorrection(true)}>
                            SAVE ANYWAY
                          </button>
                        </div>
                      )}
                      {sleepCorrectingId === entry.headEventId && (
                        <HoldButton className="btn-secondary" style={{ marginTop: 8 }} disabled={busy} hint={BODY_LOG_DELETE_HINT}
                          onConfirm={() => void handleDeleteBodyLog("SLEEP", entry.rootEventId, async () => describeSleepDeleted(entry.effectiveDurationMinutes))}>
                          DELETE
                        </HoldButton>
                      )}
                    </div>
                  ))}
              </FieldDisclosure>);
  const bodyweightHistoryContent = (<FieldDisclosure
                summary={`${bodyweightHistoryOpen ? "HIDE" : "SHOW"} TODAY'S ENTRIES (${bodyweightEntries.length})`}
                open={bodyweightHistoryOpen}
                onToggle={setBodyweightHistoryOpen}
              >
                  {!bodyweightEntries.some((entry) => entry.rootEventId === weightMark?.rootId) && weighInNotice}
                  {bodyweightEntries.map((entry) => {
                    const source = weighInEvidence?.rows.find((row) => row.rootEventId === entry.rootEventId);
                    return (
                    <div
                      key={entry.rootEventId}
                      className={source?.excluded ? "weight-weigh-in weight-weigh-in--excluded" : "weight-weigh-in"}
                      style={{ border: "1px solid var(--border-subtle)", borderRadius: "var(--radius)", padding: 12, marginBottom: 8 }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div>
                          <p className="card-title" id={`weigh-in-tonight-${entry.rootEventId}`} style={{ marginBottom: 2, fontSize: 16 }}>{entry.effectiveWeightLbs} lbs</p>
                          <p className="meta">
                            {clock24(entry.recordedAt)}
                            {entry.correctionCount > 0 ? ` · corrected ${entry.correctionCount}x` : ""}
                          </p>
                          {source && <p className="meta">{tagsFor(source)}</p>}
                        </div>
                        <div className="weight-weigh-in__actions">
                          {source && <button type="button" className="btn-secondary" disabled={busy} aria-describedby={`weigh-in-tonight-${entry.rootEventId}`}
                            onClick={() => void markWeight(source.rootEventId, !source.excluded)}>
                            {source.excluded ? "COUNT IT" : "DOESN'T COUNT"}</button>}
                          <button className="btn-secondary" disabled={busy} aria-expanded={bodyweightCorrectingId === entry.headEventId}
                            aria-describedby={`weigh-in-tonight-${entry.rootEventId}`} onClick={() => beginCorrectBodyweight(entry)}>FIX</button>
                        </div>
                      </div>
                      {noticeFor(entry.rootEventId)}
                      {bodyweightCorrectingId === entry.headEventId && (
                        <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
                          <input type="number" inputMode="decimal" step={0.1} id="weight-correction" aria-label="Corrected weight (lbs)" value={bodyweightCorrectionInput} onChange={(e) => { setBodyweightCorrectionInput(e.target.value); setBodyLogNotice(null); }} className="input" style={{ flex: 1 }} />
                          <button className="btn-primary" style={{ width: "auto", padding: "10px 16px" }} disabled={busy} onClick={() => void handleSaveBodyweightCorrection()}>
                            SAVE
                          </button>
                        </div>
                      )}
                      {bodyweightCorrectingId === entry.headEventId && <>
                        {bodyLogNotice?.log === "BODYWEIGHT" && <p className="meta" role="status" style={{ margin: "8px 0 0" }}>{bodyLogNotice.message}</p>}
                        <HoldButton className="btn-secondary" style={{ marginTop: 8 }} disabled={busy} hint={BODY_LOG_DELETE_HINT}
                          onConfirm={() => void handleDeleteBodyLog("BODYWEIGHT", entry.rootEventId, async () => describeBodyweightDeleted(entry.effectiveWeightLbs))}>
                          DELETE
                        </HoldButton>
                      </>}
                    </div>
                  ); })}
              </FieldDisclosure>);
  // FP-W1..W4 (YOU polish, 2026-12-13): the weigh-in sheet says its title once (the sheet's own) with one ×, starts at
  // the last weigh-in, nudges it by 1 or 0.1 lb, logs with one white button and offers UNDO on what it just logged.
  const weighInValue = Number(bodyweightInput);
  const pickWeighInWhen = (choice: WhenChoice) => { setWeighInWhen(choice); setWeighInWhenError(null); };
  // The sheet's top line says when this weigh-in will count: the picked time, else now.
  let weighInPreviewAt: string | undefined;
  try { weighInPreviewAt = day ? resolveWhen(weighInWhen, day.startedAt, new Date(), day.createdAt, null) : undefined; } catch { weighInPreviewAt = undefined; }
  const nudgeWeight = (by: number) => {
    const from = Number.isFinite(weighInValue) && weighInValue > 0 ? weighInValue : lastWeighInLbs ?? 0;
    setBodyweightInput(String(Math.max(0, Math.round((from + by) * 10) / 10)));
    setBodyweightPendingConfirm(false);
  };
  const weighInSheet = (<div className="equipment-row weigh-in" id={SHORTCUT_ANCHOR_IDS.weight}>
          <p className="meta weigh-in__when">{day ? describeNightOfDay(day) : "Tonight"} · {clock24(weighInPreviewAt ?? new Date().toISOString())}</p>
          <div className="log-when" role="group" aria-label="When">
            <span className="log-when__key">WHEN</span>
            <button type="button" className="chip" aria-pressed={weighInWhen.kind === "NOW"} disabled={busy} onClick={() => pickWeighInWhen({ kind: "NOW" })}>NOW</button>
            {[30, 60, 120].map((m) => <button type="button" key={m} className="chip" aria-pressed={weighInWhen.kind === "AGO" && weighInWhen.minutes === m} disabled={busy}
              onClick={() => pickWeighInWhen({ kind: "AGO", minutes: m })}>{m < 60 ? `${m} MIN` : `${m / 60} H`} AGO</button>)}
            {/* P-TIME FP-T1: the shared 24-hour box he types four digits into, as the water and meal sheets' WHEN rows. */}
            <TimeBox className="input log-when__at" aria-label="Pick a time" disabled={busy} value={weighInWhen.kind === "AT" ? weighInWhen.hhmm : ""}
              onChange={(hhmm) => pickWeighInWhen(hhmm ? { kind: "AT", hhmm } : { kind: "NOW" })} />
          </div>
          {weighInWhenError && <p className="meta" role="alert" style={{ color: "var(--warning)" }}>{weighInWhenError}</p>}
          <div className="field weigh-in__field">
            <label htmlFor="bodyweight-lbs"><span>Weight (lbs)</span></label>
            <input id="bodyweight-lbs" type="number" inputMode="decimal" step={0.1} min={0} value={bodyweightInput} className="input weigh-in__value"
              onChange={(e) => { setBodyweightInput(e.target.value); setBodyweightPendingConfirm(false); }} />
          </div>
          <div className="weigh-in__steps" role="group" aria-label="Adjust weight">
            {([-1, -0.1, 0.1, 1] as const).map((by) => <button key={by} type="button" className="btn-secondary" disabled={busy} aria-label={`${by > 0 ? "Add" : "Take off"} ${Math.abs(by)} lb`} onClick={() => nudgeWeight(by)}>{by > 0 ? "+" : "−"}{Math.abs(by)}</button>)}
          </div>
          {lastWeighInLbs !== null && <p className="meta">Starts at your last weigh-in, {lastWeighInLbs} lb.</p>}
          {bodyweightPendingConfirm ? (
            <div style={{ marginBottom: 12 }}>
              <p className="meta" style={{ color: "var(--warning)", marginBottom: 8 }}>{describeImplausibleBodyweight(weighInValue || 0)}</p>
              <button className="btn-secondary" disabled={busy} onClick={() => void handleLogBodyweight(true)}>LOG ANYWAY</button>
            </div>
          ) : (
            <button type="button" className="btn-primary weigh-in__log" disabled={busy || !(weighInValue > 0)} onClick={() => void handleLogBodyweight()}>
              LOG BODYWEIGHT
            </button>
          )}
          {writeFailure === "BODYWEIGHT" && <p className="meta meta--error" role="alert" style={{ marginTop: 8 }}>{BODY_WRITE_FAILED}</p>}
          {bodyweightConfirmation && <ConfirmBanner message={bodyweightConfirmation.message} actionLabel="UNDO" disabled={busy} onAction={() => void handleUndoLog("BODYWEIGHT")} />}
          {renderUndoFailure("BODYWEIGHT")}
          {bodyLogDeleted?.log === "BODYWEIGHT" && <p className="meta" role="status">{bodyLogDeleted.message}</p>}
          {bodyweightEntries.length > 0 && <div style={{ marginTop: 16, borderTop: "1px solid var(--border-subtle)", paddingTop: 12 }}>{bodyweightHistoryContent}</div>}
        </div>);
  // Audit W2-W4 (YOU sprint, 2026-12-14): the inline BODYWEIGHT tool is the same form as the weigh-in sheet, always open,
  // started at the last weigh-in, with 0.1 lb steps and a decimal pad. SAME AS LAST (one tap, no confirm) is gone.
  const weightSheetContent = (<div className="equipment-row">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 12 }}>
            <p className="tool-label" style={{ margin: 0 }}>BODYWEIGHT</p>
            <button type="button" className="chip" style={{ flex: "none", padding: "8px 14px" }} disabled={busy} onClick={closeTool}>
              DONE
            </button>
          </div>
          {lastBodyweightEntry && <p className="meta" style={{ marginBottom: 12 }}>Logged {clock24(lastBodyweightEntry.recordedAt)}</p>}
          {/* The sheet's own .equipment-row frame would draw a second divider under this header. */}
          {cloneElement(weighInSheet, { className: "weigh-in weigh-in--inline" })}
        </div>);
  const sleepSheetContent = (<div id={SHORTCUT_ANCHOR_IDS.sleep}>
      {sleepOpen ? (
        <div className="equipment-row">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 12 }}>
            <p className="tool-label" style={{ margin: 0 }}>SLEEP</p>
            <button type="button" className="chip" style={{ flex: "none", padding: "8px 14px" }} disabled={busy} onClick={closeTool}>
              DONE
            </button>
          </div>
          {lastSleepEntry && (
            <p className="meta" style={{ marginBottom: 12 }}>
              {`${lastSleepEntry.kind === "PRIMARY" ? "Main sleep" : "Nap"} · ${clock24(lastSleepEntry.recordedAt)}`}
            </p>
          )}
          <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
            <button
              type="button"
              className={`chip ${sleepKind === "PRIMARY" ? "chip--selected" : ""}`}
              aria-pressed={sleepKind === "PRIMARY"}
              onClick={() => {
                setSleepKind("PRIMARY");
                setSleepPendingConfirm(false);
              }}
            >
              MAIN SLEEP
            </button>
            <button
              type="button"
              className={`chip ${sleepKind === "SUPPLEMENTAL" ? "chip--selected" : ""}`}
              aria-pressed={sleepKind === "SUPPLEMENTAL"}
              onClick={() => {
                setSleepKind("SUPPLEMENTAL");
                setSleepPendingConfirm(false);
              }}
            >
              NAP
            </button>
          </div>
          <p className="card-body" style={{ marginBottom: 12 }}>
            {sleepKind === "PRIMARY"
              ? "Main sleep suggests ending your day on TODAY once logged."
              : "A nap doesn't suggest ending your day — log the sleep that actually closes it out as Main Sleep."}
          </p>
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            <div className="field" style={{ flex: 1, marginBottom: 0 }}>
              <label htmlFor="sleep-hours"><span>Hours</span></label>
              <input
                id="sleep-hours"
                type="number"
                min={0}
                value={sleepHoursInput}
                onChange={(e) => {
                  setSleepHoursInput(e.target.value);
                  setSleepPendingConfirm(false);
                  setSleepNotice(null);
                }}
                className="input"
              />
            </div>
            <div className="field" style={{ flex: 1, marginBottom: 0 }}>
              <label htmlFor="sleep-minutes"><span>Minutes</span></label>
              <input
                id="sleep-minutes"
                type="number"
                min={0}
                max={59}
                value={sleepMinutesInput}
                onChange={(e) => {
                  setSleepMinutesInput(e.target.value);
                  setSleepPendingConfirm(false);
                  setSleepNotice(null);
                }}
                className="input"
              />
            </div>
          </div>
          {sleepPendingConfirm && (
            <div style={{ marginBottom: 12 }}>
              <p className="meta" style={{ color: "var(--warning)", marginBottom: 8 }}>
                {(() => {
                  const reading = readSleepDuration(sleepHoursInput, sleepMinutesInput);
                  return reading.ok ? describeImplausibleSleep(reading.totalMinutes) : "";
                })()}
              </p>
              <button className="btn-secondary" disabled={busy} onClick={() => void handleLogSleep(true)}>
                LOG ANYWAY
              </button>
            </div>
          )}
          {sleepNotice && (
            <p className="meta" role="status" style={{ marginTop: 0, marginBottom: 8 }}>{sleepNotice}</p>
          )}
          {!sleepPendingConfirm && (
            <button className="btn-primary" disabled={busy} onClick={() => void handleLogSleep()}>
              LOG SLEEP
            </button>
          )}
          {writeFailure === "SLEEP" && (
            <p className="meta meta--error" role="alert" style={{ marginTop: 8 }}>
              {BODY_WRITE_FAILED}
            </p>
          )}
          {sleepConfirmation && (
            <ConfirmBanner message={sleepConfirmation.message} />
          )}
          {renderUndoFailure("SLEEP")}
          {bodyLogDeleted?.log === "SLEEP" && <p className="meta" role="status">{bodyLogDeleted.message}</p>}

          {sleepEntries.length > 0 && (
            <div style={{ marginTop: 16, borderTop: "1px solid var(--border-subtle)", paddingTop: 12 }}>
              {sleepHistoryContent}
            </div>
          )}
        </div>
      ) : (
        null
      )}
      </div>);
  const waterSheetContent = (<div className="equipment-row" id={SHORTCUT_ANCHOR_IDS.water}>
        <p className="tool-label" style={{ marginBottom: 12 }}>HYDRATION</p>
        {/* Overdrive Phase 18 (PHONE WIDTH + BODY GLANCEABILITY): quick-add
            and "repeat last" used to share one flexWrap row — at a real
            narrow-Android content width their combined minimum widths sat
            right at the wrap boundary, an unpredictable break. Separate
            rows remove the ambiguity entirely and read as two distinct
            fast actions rather than one crowded strip. */}
        <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
          {WATER_QUICK_ADD_OZ.map((amount) => (
            <button
              key={amount}
              className="btn-secondary"
              style={{ flex: 1, minWidth: 60 }}
              disabled={busy}
              onClick={() => void handleLogWaterAmount(amount)}
            >
              +{amount} oz
            </button>
          ))}
        </div>
        <button
          className="btn-secondary"
          style={{ marginBottom: 8 }}
          disabled={busy || lastWaterAmount === null}
          onClick={() => lastWaterAmount !== null && void handleLogWaterAmount(lastWaterAmount)}
        >
          {lastWaterAmount !== null ? `Repeat last (${lastWaterAmount} oz)` : "Repeat last"}
        </button>
        <FieldDisclosure
          summary={`${waterManualOpen ? "HIDE" : "SHOW"} MANUAL ENTRY`}
          open={waterManualOpen}
          onToggle={setWaterManualOpen}
        >
          <div className="field">
            <label htmlFor="water-custom-oz"><span>Custom (oz)</span></label>
            <input id="water-custom-oz" type="number" min={0} value={input} onChange={(e) => setInput(e.target.value)} className="input" />
          </div>
          <button className="btn-primary" disabled={busy} onClick={() => void handleLog()}>
            LOG WATER
          </button>
        </FieldDisclosure>
        {writeFailure === "WATER" && (
          <p className="meta meta--error" role="alert" style={{ marginTop: 8 }}>
            {BODY_WRITE_FAILED}
          </p>
        )}
        {waterConfirmation && (
          <ConfirmBanner message={waterConfirmation.message} />
        )}
        {renderUndoFailure("WATER")}
        {bodyLogDeleted?.log === "WATER" && <p className="meta" role="status">{bodyLogDeleted.message}</p>}
        {error && <p className="meta meta--error" style={{ marginTop: 8 }}>{error}</p>}

        {entries.length > 0 && (
          <div style={{ marginTop: 16, borderTop: "1px solid var(--border-subtle)", paddingTop: 12 }}>
            {waterHistoryContent}
            {waterHistoryOpen && <button className="btn-secondary" disabled={busy} onClick={() => { setWaterHistoryOpen(false); restoreOrigin(); }}>BACK TO RECORDS</button>}
          </div>
        )}
      </div>);

  /**
   * L18d (Design 1 item 14a, his yes of 2026-12-12): FUEL's row is four buttons, sentence case. Log a meal opens the
   * MEAL sheet (search, SEARCH ALL FOODS, quick add, new meal, talk); Tell Delta what you ate is FUEL's red button above. Targets moved
   * to a quiet link under the totals, Water to the water section's own buttons, Protein only to a row under Today's
   * meals, Meal tools and Food lookup to rows under this one, and the meal plan is its own section lower down.
   */
  const fuelTools = <>
    <div role="group" aria-label="Food tools" className="fuel-actions">
      <button type="button" className="btn-secondary" onClick={() => onOpenRecord?.("meal")}>Log a meal</button>
      <button type="button" className="btn-secondary" onClick={() => onOpenMealPanel?.("scan")}>Scan barcode</button>
      <button type="button" className="btn-secondary" onClick={() => onOpenRecord?.("myMeals")}>My meals</button>
      <button type="button" className="btn-secondary" ref={foodHistoryButton} onClick={() => { setFoodHistoryView(true); setFoodHistoryOpen((n) => n + 1); }}>Food history</button>
    </div>
    <ul className="fuel-rows" aria-label="More food tools">
      <li><button type="button" className="fuel-row" onClick={() => onOpenMealPanel?.("mealTools")}>Meal tools<span className="meta"> Corrections, label and spoken entries</span></button></li>
      {foodLookupEnabled && <li><button type="button" className="fuel-row" onClick={() => onOpenRecord?.("foodLookup")}>Food lookup<span className="meta"> Look up a food online</span></button></li>}
      {/* P-FUEL F8: Daily checks moved out of the eating window's form to its own row. */}
      {onOpenDailyChecks && <li><button type="button" className="fuel-row" onClick={onOpenDailyChecks}>Daily checks<span className="meta"> Fasts, habits and the day's checks</span></button></li>}
      <li><button type="button" className="fuel-row" aria-expanded={mealPlanOpen} aria-controls="fuel-meal-plan" onClick={() => setMealPlanOpen((o) => !o)}>Plan my meals<span className="meta"> Draft 3 or 7 days and a grocery list</span></button></li>
    </ul>
    {mealPlanOpen && <div id="fuel-meal-plan"><MealPlanPanel titled={false} /></div>}
  </>;
  // #903 review note 4: on FUEL, WHY THIS TARGET sits under the totals it explains, not below water and the window.
  const whyThisTarget = dayCalorieTarget?.parts.length ? <>
    <button type="button" className="chip" aria-expanded={dayTargetWhyOpen} onClick={() => setDayTargetWhyOpen((open) => !open)}>WHY THIS TARGET</button>
    {dayTargetWhyOpen && <p className="meta">Weekly target {dayCalorieTarget.base} · {dayCalorieTarget.parts.map((part) => `${part.label} ${part.kcal >= 0 ? "+" : ""}${part.kcal}`).join(" · ")}{dayCalorieTarget.floorHeld ? " · held at your floor" : ""}</p>}
  </> : null;
  const mealFieldPrefix = fuelOnly ? "fuel-" : "";
  // Dec 28 dry-run sweep (Gavin, 2026-12-25): "Your saved meals" with its Log buttons sits right under the totals, so a
  // saved meal logs without a scroll at 360 px. Today's meals, water and the window follow; the rest of Layout A holds.
  const fuelSavedMeals = (
          <FuelSavedMeals likely={likelyMeals} all={savedMeals} entries={mealEntries} busy={busy || foodSearchBusy} visible={visible} writesElsewhere={`${refreshKey}:${fuelChanges}`}
            onLog={(mealId) => void fuelLog(`row:${mealId}`, mealId)}
            askMealId={repeatAsk.pending?.key.startsWith("row:") ? repeatAsk.pending.key.slice(4) : null}
            rowExtra={(mealId) => fuelAskLine(`row:${mealId}`)}
            onOpenMeal={(mealId) => onOpenSavedMeal?.(mealId)}
            onOpenAll={() => onOpenRecord?.("myMeals")}
            onSearchAllFoods={(words) => onSearchAllFoods?.(words)}
            confirmationFor={mealConfirmation && mealConfirmation.anchor !== "REPEAT" ? mealConfirmation.anchor.savedMealId : null}
            confirmation={mealBanner} />
  );
  const fuelSavedLogError = savedLogError && <p className="meta" role="alert">{savedLogError}</p>;
  const mealSheetContent = (<div hidden={!mealsVisible || (!fuelOnly && progressOpen)} className="equipment-row" id={fuelOnly ? "fuel-food" : SHORTCUT_ANCHOR_IDS.meal}>
        {mealsVisible && <div className="meal-summary" role="group" aria-label="Nutrition recorded today">
          {!fuelOnly && <p className="card-title">{dayCalorieTarget?.kcal
            ? describeCalorieProgress(totalMealCalories, dayCalorieTarget.kcal, mealEntries.length > 0, dayTargetLabel)
            : mealEntries.length === 0 ? "No meals logged yet" : `${totalMealCalories} kcal logged today`}</p>}
          {!fuelOnly && whyThisTarget}
          {!fuelOnly && <p className="meta">{effectiveProteinTargetG !== undefined
            ? describeProteinProgress(dayProteinG, effectiveProteinTargetG)
            : dayProteinG === 0 ? "No protein logged yet" : `${dayProteinG} g protein today (meals + protein logs)`}</p>}
          {/* GRAYSON-FITS-NOW-001: one line, the best of his own meals that fit what's left today. */}
          {/* GRAYSON-PROTEIN-HEADSUP-001: one quiet line when protein has run well under target on several logged days. */}
          <ProteinHeadsUpLine refreshKey={dataRevision} onShowMeals={onOpenRecord ? () => onOpenRecord("meal") : undefined} />
          {/* L16e (review N4): when FUEL opens on the meals, the full FITS NOW block below says it; no repeat here. */}
          {!(mealFocused && savedMeals.length > 0) && <FitsNowBlock compact busy={busy} refreshKey={dataRevision} />}
        </div>}
        {onReturnToToday && mealDirty && <p className="meta" style={{ marginBottom: 12 }}>
          Unsaved details stay here while you return to TODAY.
        </p>}
        {mealFocused && error && <p className="meta" role="alert">{error}</p>}
        {mealError && <p className="meta" role="alert" style={{ marginBottom: 12 }}>{mealError}</p>}
        {mealReadFailed && (
          <button className="btn-secondary" disabled={busy || foodSearchBusy} onClick={() => void retryMealRead()}>
            RETRY READINGS
          </button>
        )}
        {mealPresetNotice && <p className="meta" role="status" style={{ marginBottom: 12 }}>{mealPresetNotice}</p>}
        {/* FUEL's food section (Layout A, with #936 and #951): Today's meals (open), Protein only, then the button row and
            the tool rows. Your saved meals sit higher, under the totals, and Tell Delta just above this section. BODY's and
            the LOG sheet's meal views keep their layout. */}
        {fuelOnly && <>
          {mealFocused && savedMeals.length > 0 && <h2 className="section-label">Log a saved meal</h2>}
          {mealFocused && savedMeals.length > 0 && <FitsNowBlock busy={busy} refreshKey={dataRevision} onLog={(mealId) => void fuelLog(`fits:${mealId}`, mealId)}
            rowExtra={(mealId) => fuelAskLine(`fits:${mealId}`)} />}
          <FuelTodayMeals entries={mealEntries} disabled={busy || foodSearchBusy}
            above={<RepeatGroupLines beyondDayId={day?.id ?? null} refreshKey={mealEntries} busy={busy || foodSearchBusy} onChanged={refreshAfterFuelChange} />}
            onOpen={(entry) => { if (day) setFuelEdit({ beyondDayId: day.id, rootEventId: entry.rootEventId }); }} />
          {/* L18d: Protein only stays one tap, as a row under the meals it adds to. */}
          <ul className="fuel-rows" aria-label="Protein"><li><button type="button" className="fuel-row" onClick={() => onOpenRecord?.("protein")}>Protein only<span className="meta"> A shake or bar without a meal</span></button></li></ul>
          {fuelTools}
        </>}
        {!fuelOnly && <>
        <p className="tool-label" style={{ marginBottom: 4 }}>MY MEALS</p>
        <p className={mealFocused ? "meta" : "recommendation-title"} style={{ marginBottom: 2 }}>
          {mealEntries.length} {mealEntries.length === 1 ? "meal" : "meals"} logged today
        </p>
        {!mealFocused && <p className="meta" style={{ marginBottom: 12 }}>
          Protein from meals and protein-only entries share today’s total.
        </p>}
        </>}

        {/* Drop 5: one tap logs the previous day's saved meals again. Hidden
            once today already has every one of them, so it can't double up. */}
        {mealConfirmation?.anchor === "REPEAT" && <div style={{ marginBottom: 12 }}>{mealBanner}</div>}
        {repeatDuplicatesNotice && <p className="meta" role="status" style={{ marginBottom: 12 }}>{repeatDuplicatesNotice}</p>}
        {repeatMeals && !alreadyLoggedAll(repeatMeals, mealEntries) && (
          <div style={{ marginBottom: 12 }}>
            <button className="btn-secondary" disabled={busy} onClick={() => void handleRepeatMeals()}>
              {describeRepeatMealsButton(repeatMeals.isPreviousLivedDay, formatShortDate(repeatMeals.dayStartedAt), repeatMeals.meals.length)}
            </button>
            <p className="meta" style={{ marginTop: 4 }}>
              From {formatShortDate(repeatMeals.dayStartedAt)}: {repeatMeals.meals.map((m) => m.name).join(", ")}
            </p>
          </div>
        )}

        {!fuelOnly && mealFocused && savedMeals.length > 0 && <h2 className="section-label">Log a saved meal</h2>}
        {/* L16e: the eating window alert's tap (?go=meal) lands here with the meals that fit, best for protein first. */}
        {!fuelOnly && mealFocused && savedMeals.length > 0 && <FitsNowBlock busy={busy} refreshKey={dataRevision} onLog={(mealId) => void handleLogMeal(mealId)} />}
        {!fuelOnly && savedMealUndo && <div className="saved-meal-undo" data-saved-meal-undo><p role="status" className="meta">{savedMealUndo.message}</p><button type="button" className="btn-secondary" disabled={busy} aria-label={`UNDO ${savedMealUndo.message}`} onClick={() => void handleUndoSavedMeal()}>UNDO</button></div>}
        {!fuelOnly && !savedMealUndo && savedMealNote && <p role="status" className="meta" data-saved-meal-note>{savedMealNote}</p>}
        {fuelOnly ? null : savedMeals.length === 0 ? (
          <p className="card-body" style={{ marginBottom: 12 }}>{SAVED_MEALS_EMPTY}</p>
        ) : (
          savedMeals.map((meal) => (
            <div
              key={meal.id}
              role="group"
              aria-label={`Saved meal ${meal.name}`}
              style={{ border: "1px solid var(--border-subtle)", borderRadius: "var(--radius)", padding: 12, marginBottom: 8 }}
            >
              <p className="card-title" style={{ marginBottom: 2, fontSize: 16 }}>{meal.name}</p>
              <p className="meta" style={{ marginBottom: 8 }}>
                {meal.calories} kcal · {meal.proteinG} g protein
              </p>
              <details className="health-meal-details"><summary>Carbs and fat</summary><p className="meta">{meal.carbsG} g carbs · {meal.fatG} g fat</p></details>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn-primary" style={{ flex: 1 }} disabled={busy} onClick={() => void handleLogMeal(meal.id)}>
                  LOG
                </button>
              </div>
              {mealConfirmation &&
                mealConfirmation.anchor !== "REPEAT" &&
                mealConfirmation.anchor.savedMealId === meal.id &&
                mealBanner}
              <MealSection direct={!mealFocused}
                summary={`${managingMealId === meal.id ? "HIDE" : "SHOW"} MANAGE ${meal.name}`}
                open={managingMealId === meal.id}
                onToggle={(open) => setManagingMealId(open ? meal.id : null)}
              >
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button
                  className="btn-secondary"
                  style={{ flex: 1 }}
                  disabled={busy}
                  onClick={() => (editingMealId === meal.id ? setEditingMealId(null) : beginEditSavedMeal(meal))}
                >
                  {editingMealId === meal.id ? "CANCEL" : "EDIT"}
                </button>
                {/* P-FUEL FP-M12: the same hold as MY MEALS' PUT AWAY, with UNDO and BRING BACK. */}
                <HoldButton className="btn-secondary" style={{ flex: 1 }} disabled={busy} hint="Hold to put it away." onConfirm={() => void handleArchiveSavedMeal(meal.id)}>
                  PUT AWAY
                </HoldButton>
                </div>
              {editingMealId === meal.id && (
                <div className="fade-in" style={{ marginTop: 12 }}>
                  <div className="field">
                    <label htmlFor={`${mealFieldPrefix}edit-meal-name-${meal.id}`}><span>Edit meal name</span></label>
                    <input
                      id={`${mealFieldPrefix}edit-meal-name-${meal.id}`}
                      type="text"
                      value={editMealForm.name}
                      onChange={(e) => setEditMealForm((prev) => ({ ...prev, name: e.target.value }))}
                      className="input"
                    />
                  </div>
                  {renderMealMacroInputs(
                    editMealForm,
                    (patch) => setEditMealForm((prev) => ({ ...prev, ...patch })),
                    `${mealFieldPrefix}edit-meal-${meal.id}`,
                    "Edit meal",
                  )}
                  <button className="btn-primary" disabled={busy} onClick={() => void handleSaveMealEdit()}>
                    SAVE MEAL
                  </button>
                </div>
              )}
              </MealSection>
            </div>
          ))
        )}

        <FieldDisclosure
          summary={`${addMealOpen ? "HIDE" : "SHOW"} ADD MEAL`}
          open={addMealOpen}
          onToggle={setAddMealOpen}
        >
          {foodLookupEnabled && lookupReachable && <MealSection direct={!mealFocused} summary={`${lookupOpen ? "HIDE" : "SHOW"} FOOD LOOKUP (ONLINE)`}
            open={lookupOpen} onToggle={setLookupOpen}>
          <div className="field">
            <label htmlFor="food-search"><span>Search USDA food database</span></label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                id="food-search"
                type="text"
                value={foodQuery}
                disabled={foodSearchBusy}
                onChange={(e) => setFoodQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleSearchFoods();
                }}
                className="input"
                style={{ flex: 1 }}
              />
              <button
                type="button"
                className="btn-secondary"
                style={{ width: "auto", padding: "8px 16px" }}
                disabled={foodSearchBusy || !foodQuery.trim()}
                onClick={() => void handleSearchFoods()}
              >
                {foodSearchBusy ? "SEARCHING..." : "SEARCH"}
              </button>
            </div>
          </div>
          {foodResults !== null && (
            <div style={{ marginBottom: 8 }}>
              {foodResults.length === 0 ? (
                <p className="meta">No results — enter macros manually below.</p>
              ) : (
                foodResults.map((result) => (
                  <button
                    key={result.fdcId}
                    type="button"
                    className="btn-secondary"
                    style={{ width: "100%", textAlign: "left", marginBottom: 4 }}
                    onClick={() => handleSelectFoodResult(result)}
                  >
                    {result.description}
                    {result.brandOwner ? ` (${result.brandOwner})` : ""} —{" "}
                    {describeMacros(result.calories, result.proteinG, result.carbsG, result.fatG)} per{" "}
                    {result.servingDescription}
                  </button>
                ))
              )}
            </div>
          )}
          </MealSection>}
          {/* TONIGHT-001: with the lookup off this screen, manual macros are the direct path (amends BODY-UX-001). */}
          <MealSection direct={mealFocused || !lookupReachable} summary={`${manualMealEntryOpen ? "HIDE" : "SHOW"} MANUAL MACROS`}
            open={manualMealEntryOpen} onToggle={setManualMealEntryOpen}>
            <div className="field">
              <label htmlFor={`${mealFieldPrefix}new-meal-name`}><span>New meal name</span></label>
              <input
                id={`${mealFieldPrefix}new-meal-name`}
                type="text"
                value={newMealForm.name}
                onChange={(e) => setNewMealForm((prev) => ({ ...prev, name: e.target.value }))}
                className="input"
              />
            </div>
            {renderMealMacroInputs(
              newMealForm,
              (patch) => setNewMealForm((prev) => ({ ...prev, ...patch })),
              `${mealFieldPrefix}new-meal`,
              "New meal",
            )}
            <p className="meta">{sheetFocus === "meal" ? "Save a reusable meal here. Use LOG when you eat it." : "Save this meal and record it today, or keep it for later."}</p>
            {sheetFocus !== "meal" && <button className="btn-primary" disabled={busy} onClick={() => void handleCreateSavedMeal(true)}>
              SAVE &amp; LOG
            </button>}
            <button className="btn-secondary" disabled={busy} onClick={() => void handleCreateSavedMeal(false)}>{sheetFocus === "meal" ? "SAVE FOR REUSE" : "SAVE ONLY"}</button>
          </MealSection>
        </FieldDisclosure>

        {!fuelOnly && mealConfirmation &&
          mealConfirmation.anchor !== "REPEAT" &&
          !savedMeals.some((m) => m.id === (mealConfirmation.anchor as { savedMealId: string }).savedMealId) &&
          mealBanner}

        {!fuelOnly && mealEntries.length > 0 && (
          <div style={{ marginTop: 16, borderTop: "1px solid var(--border-subtle)", paddingTop: 12 }}>
            {mealHistoryContent}
          </div>
        )}
        {!fuelOnly && <MealPlanPanel />}
      </div>);
  /** DATA-HOME-001: one handler per view, shared by DATA's buttons and its shortcuts so they can't drift. */
  function openHealthDays() {
    setProgressOpen(false);
    setPictureOpen(false);
    setSourceSelection(null);
    setCaveView({ key: ++caveViewKey.current, tab: "lead" });
    setHealthHistoryOpen(true);
    setHealthDaysRequest((key) => key + 1);
    requestAnimationFrame(() => document.querySelector<HTMLElement>('#workspace-BODY section.data-history')?.scrollIntoView({ block: "start" }));
  }


  /** YOU's one Progress row: the progress screen on its weight trend, titled PROGRESS (the card's Trend › is WEIGHT). */
  function openProgressHome() { showProgress("weight"); setProgressForWeight(false); }
  // YOU Layout A: the last weigh-in named by its night, with its clock time ("Day off Sat, Dec 12 · 16:05").
  const lastWeighInRow = weightHistory.length ? weighInEvidence?.rows.find((row) => row.recordedAt === weightHistory.at(-1)!.recordedAt) : undefined;
  const lastWeighInLabel = lastWeighInRow ? `${describeNightOf(livedDayStartFor(lastWeighInRow.recordedAt), lastWeighInRow.kind)} · ${clock24(lastWeighInRow.recordedAt)}` : undefined;
  /* GRAYSON-TAP-FIXES-001: Settings and Backup one tap from the top; both stay at the bottom of YOU. */
  const youTopRow = <div className="you-top-shortcuts" role="group" aria-label="Quick links">
    <button type="button" className="btn-secondary" onClick={() => openYouArea("Settings")}>Settings</button>
    <button type="button" className="btn-secondary" onClick={() => openYouArea("Backup & recovery")}>Backup</button>
    {onOpenDailyChecks && <button type="button" className="btn-secondary" onClick={onOpenDailyChecks}>Daily checks</button>}
  </div>;
  const dashboard = (section: "health" | "nutrition" | "water") => <BodyDashboard section={section} day={day} now={new Date()} busy={busy || foodSearchBusy} refreshKey={dataRevision} waterCompact={fuelOnly && section === "water"}
      water={{ totalOz: total, entries }} sleep={lastMainSleep}
      weight={{ history: weightHistory, goalLbs: nutritionTargets?.goalWeightLbs }}
      nutrition={{ calories: totalMealCalories, mealsLogged: mealEntries.length, proteinG: dayProteinG, proteinTargetG: effectiveProteinTargetG, dayCalorieTargetKcal: dayCalorieTarget?.kcal }}
      waterConfirmation={waterConfirmation?.message ?? null} waterConfirmationKey={waterConfirmation?.headEventId ?? null} onAddWater={(oz) => void handleLogWaterAmount(oz)} onUndoWater={() => void handleUndoLog("WATER")}
      onOpen={(metric) => fuelOnly ? onOpenFoodMetric?.(metric === "protein" ? "protein" : metric === "water" ? "water" : "calories") : metric === "sleep" ? setSleepMetricOpen(true) : showProgress(metric === "nutrition" ? "calories" : metric)}
      onLog={onOpenRecord ?? (onLogWeight ? (target) => { if (target === "weight") onLogWeight(); } : undefined)}
      onOpenHabits={onOpenLife} {...(section === "health" ? { lastWeighInLabel, topRow: youTopRow } : {})} />;

  // P-FUEL (Layout A, his pick, with the Dec 28 sweep's move): the totals with "Change targets in YOU", Your saved meals,
  // water and the eating window, Tell Delta what you ate, then Today's meals. Plan my meals and Meal tools stay last.
  if (fuelOnly) return <div className="screen body-field body-meals">
    <OperatorHeader destination="body" focusable>FUEL</OperatorHeader>
    {foodHistoryView && <div className="fuel-history-view">
      <FoodHistory openRequest={foodHistoryOpen} visible={visible} disabled={busy || foodSearchBusy} refreshKey={dataRevision} onAddMeal={onAddMealToDay} onRecordsChanged={refresh}
        onBack={() => {
          setFoodHistoryView(false);
          requestAnimationFrame(() => foodHistoryButton.current?.focus());
        }} />
    </div>}
    <div className="fuel-page" hidden={foodHistoryView}>
    {dashboard("nutrition")}
    {whyThisTarget && <div className="fuel-why" role="group" aria-label="Why this target">{whyThisTarget}</div>}
    {/* L18d · Targets option A (GRAYSON-PLAIN-WORDS): the editor stays in YOU › Settings; FUEL keeps one quiet link. */}
    {onOpenNutritionTargets && <button type="button" className="text-button fuel-targets-link" onClick={onOpenNutritionTargets}>Change targets in YOU</button>}
    {fuelSavedMeals}
    {fuelSavedLogError}
    {/* P-FUEL Layout A item 2: water and the eating window side by side; the window takes the row while its form is open. */}
    <div className="fuel-pair">
      {dashboard("water")}
      <EatingWindowSetup active={visible} />
    </div>
    {/* P-FUEL Layout A item 3, after D1 (#922): FUEL's one red button, after water and the eating window as the order
        holds, opens Delta with "I ate " ready (as the eating window's alert does), so a meal Delta works out logs here. */}
    <button type="button" className="btn-primary fuel-tell-delta" onClick={() => askAlfred("I ate ")}>Tell Delta what you ate</button>
    {mealSheetContent}
    </div>
    <LogEntrySheet holdRemove target={fuelEdit} onBusyChange={onMealJourneyInFlightChange} onClose={() => setFuelEdit(null)} onChanged={refreshAfterFuelChange} />
  </div>;

  const weighIns = (!!weighInEvidence?.rows.length && <FieldDisclosure summary="Weigh-ins" open={weighInsOpen} onToggle={(open) => { setWeighInsOpen(open); if (!open) setWeighInFix(null); }}>
            {weighInsOpen && <ul className="weight-weigh-ins">
              {[...weighInEvidence.rows].reverse().map((row) => <li key={row.rootEventId} className={row.excluded ? "weight-weigh-in--excluded" : undefined}>
                <span id={`weigh-in-row-${row.rootEventId}`}>{row.weightLbs} lb · {weighInDate(row.recordedAt)} · {clock24(row.recordedAt)}</span>
                {tagsFor(row) && <p className="meta">{tagsFor(row)}</p>}
                <div className="weight-weigh-in__actions">
                  <button type="button" className="btn-secondary" aria-describedby={`weigh-in-row-${row.rootEventId}`} onClick={() => void markWeight(row.rootEventId, !row.excluded)}>
                    {row.excluded ? "COUNT IT" : "DOESN'T COUNT"}</button>
                  {row.beyondDayId && <button type="button" className="btn-secondary" disabled={busy} aria-expanded={weighInFix?.rootId === row.rootEventId} aria-describedby={`weigh-in-row-${row.rootEventId}`}
                    onClick={() => setWeighInFix(weighInFix?.rootId === row.rootEventId ? null : { rootId: row.rootEventId, headEventId: row.headEventId, dayId: row.beyondDayId!, value: String(row.weightLbs) })}>FIX</button>}
                </div>
                {weighInFix?.rootId === row.rootEventId && <div className="weight-weigh-in__fix">
                  <label className="visually-hidden" htmlFor={`weigh-in-fix-${row.rootEventId}`}>Fixed weight (lbs)</label>
                  <input id={`weigh-in-fix-${row.rootEventId}`} className="input" type="number" inputMode="decimal" step={0.1} min={0} value={weighInFix.value}
                    onChange={(e) => setWeighInFix({ ...weighInFix, value: e.target.value, notice: undefined })} />
                  <button type="button" className="btn-secondary" disabled={busy} onClick={() => void saveWeighInFix()}>SAVE</button>
                  {weighInFix.notice && <p className="meta" role="status">{weighInFix.notice}</p>}
                </div>}
                {noticeFor(row.rootEventId)}
              </li>)}
            </ul>}
          </FieldDisclosure>);
  // YOU Layout A (Gavin, 2026-12-13, "option 1"): the weight trend's full instrument (pace, goal steps, lean mass, the
  // weigh-ins that don't count) lives on the WEIGHT screen, folded under the chart, so the page above shows each thing once.
  const weightInstrument = <FieldDisclosure summary="Trend details" open={trendDetailsOpen} onToggle={setTrendDetailsOpen}>
    <div className="body-progress-card data-weight-instrument"><WeightTrend history={weightHistory} goalWeightLbs={nutritionTargets?.goalWeightLbs} pacePercent={nutritionTargets ? nutritionTargets.weightChangeTargetPercentPerWeek ?? null : undefined} steps evidence={weighInEvidence} onExclude={(id) => void markWeight(id, true)} dose={doseOnTrend}
      leanMass={tapeEntries && nutritionTargets ? { entries: tapeEntries, heightInches: nutritionTargets.heightInches } : undefined} /></div>
  </FieldDisclosure>;
  if (overviewOnly) return <div className="screen body-field body-home you-home">
    <SleepMetricSheet open={sleepMetricOpen} onClose={() => setSleepMetricOpen(false)} onAllRecords={() => { setSleepMetricOpen(false); showProgress("sleep"); }}
      onLog={onOpenRecord ? () => { setSleepMetricOpen(false); onOpenRecord("sleep"); } : undefined} />
    <OperatorHeader destination="body" focusable>YOU</OperatorHeader>
    {onReturnToToday && !(progressOpen && returnLabel === "BACK TO FUEL") && <button type="button" className="btn-secondary" onClick={onReturnToToday}>{returnLabel}</button>}
    {/* Spec items 1-6: the night, the top row, weight, the three tiles and lifestyle. */}
    <div hidden={progressOpen || pictureOpen}>{dashboard("health")}</div>
    {/* Spec item 7, folded to seven (Gavin, 2026-12-25, his pick and "Merge with out me"): Weight, Photos, Measurements
        and Health progress were four ways into one progress screen, which has its own TRENDS, MEASUREMENTS and PHOTOS
        buttons and a picker with every measure, so they are one Progress row that opens on the weight trend. Your
        rotation was Whole picture's Rotation tab (and the cave's FILE still holds it), so it folds into Whole picture.
        Nothing is removed: the weight card's Trend › still opens WEIGHT. */}
    <div hidden={progressOpen || pictureOpen}><DataHome compact busy={busy || foodSearchBusy} onLogWeight={onLogWeight} onSleep={() => setSleepMetricOpen(true)} shortcuts={[]} groups={[
      { heading: "PROGRESS", shortcuts: [
        { label: "Progress", onOpen: openProgressHome },
      ] },
      { heading: "RECORDS", shortcuts: [
        { label: "Health history", onOpen: openHealthDays },
        { label: "Whole picture", onOpen: openPicture },
        ...(onOpenTrainingRecords ? [{ label: "Training records", onOpen: onOpenTrainingRecords }] : []),
        ...(onOpenShotLog ? [{ label: "Shot log", onOpen: onOpenShotLog }] : []),
      ] },
      { heading: "CHECK-INS AND PLANS", shortcuts: [
        ...(onOpenWeekly ? [{ label: "Weekly check-in", onOpen: onOpenWeekly }] : []),
        ...(onOpenInside ? [{ label: "Inside", onOpen: onOpenInside }] : []),
        ...(onOpenLife ? [{ label: "Life", onOpen: onOpenLife }] : []),
      ] },
    ]} /></div>
    {/* Spec item 8: the cave is one row of views, closed until one is picked; YOU itself is the numbers. LOG stays: it is
        the cave's own record of what it said and what was recorded today, not a second way to log. */}
    <div hidden={progressOpen || pictureOpen}><Cave initial={{ tab: "lead" }} request={caveView} onOpenMetric={(metric) => showProgress(metric)}
      onOpenUnderstanding={onOpenReview ? () => onOpenReview("overview") : undefined}
      onOpenWholePicture={openPicture}
      onInspectDay={(id) => { openHealthDays(); setHealthDay(id); }} /></div>
    {/* Review of #513: the read-failure alert stays visible. */}
    {!progressOpen && !pictureOpen && mealReadFailed && <p role="alert">Could not refresh DATA.<button type="button" className="btn-secondary" onClick={() => void retryMealRead()}>RETRY READINGS</button></p>}
    {/* Spec item 9: tonight's records with their clock times, then "Not fully logged" as a switch, then older days. */}
    <section aria-labelledby="you-on-record" className="bf bf-panel bf-panel--wide data-history" hidden={progressOpen || pictureOpen}><h2 id="you-on-record" className="bf-panel__label">ON RECORD{day ? <span className="data-history__night"><span className="visually-hidden"> · </span>{describeNightOfDay(day)}</span> : null}</h2>
      {!healthDay && readingsReady && day && <DailyHealthRecord water={entries} sleep={sleepEntries} weight={bodyweightEntries} protein={proteinEntries} meals={mealEntries} disabled={busy} onInspect={(record) => onEditRecord?.(record, day.id)} />}
      {/* GRAYSON-MISSION-REVIEW-001 slice A: "Not fully logged" under the day's food. */}
      {!healthDay && readingsReady && day && <NotFullyLoggedRow dayId={day.id} disabled={busy} />}
      {/* NUMBERS-CLEANUP-001: tonight's totals, each a way into its records, stay one tap away in a closed disclosure. */}
      <div className="data-readings"><FieldDisclosure summary="Today's readings" open={readingsOpen} onToggle={setReadingsOpen}>
        <section aria-label="Today's numbers">{readingsReady ? <HealthOverview day={day} calories={totalMealCalories} protein={dayProteinG} water={total} sleep={sleepEntries} lastMainSleep={lastMainSleep} showWeight={false} weight={weightHistory} mealEntries={mealEntries} calorieCopy={dayCalorieTarget?.kcal ? describeCalorieProgress(totalMealCalories, dayCalorieTarget.kcal, mealEntries.length > 0, dayTargetLabel) : "Logged meals"} proteinCopy={describeProteinProgress(dayProteinG, effectiveProteinTargetG)} onExplore={exploreOverview} /> : <p role="status">Reading recorded information…</p>}</section>
      </FieldDisclosure></div>
      <HealthHistory open={healthHistoryOpen} onOpenChange={setHealthHistoryOpen} active={visible && !progressOpen} daysRequest={healthDaysRequest} summary="Browse recorded health days and Garmin"
        days={{ onAddMeal: onAddMealToDay, onRecordsChanged: refresh, selected: healthDay, disabled: busy, refreshKey: dataRevision, onHistory: onHealthHistory, onSelect: setHealthDay, onExplore: showProgress, onInspect: (selection) => openSources(selection, true) }} />
    </section>
    <div hidden={!pictureOpen}>
      <button id="data-picture-back" type="button" className="btn-secondary" onClick={() => { setPictureOpen(false); restoreOrigin(); }}>BACK TO YOU</button>
      {pictureVisited && <WholePicture active={visible && pictureOpen} onOpenHistory={onHealthHistory ? (dayId) => onHealthHistory({ dayId }) : undefined} />}
    </div>
    <div hidden={!progressOpen}>
      <button type="button" className="btn-secondary" onClick={() => { setProgressOpen(false); setSourceSelection(null); if (returnLabel === "BACK TO FUEL") onReturnToToday?.(); else restoreOrigin(); }}>{returnLabel === "BACK TO FUEL" ? returnLabel : "BACK TO YOU"}</button>
      {/* Y3 (2026-12-13): the screen says WEIGHT while it shows weight; the view itself is unchanged. */}
      <section hidden={sourceSelection !== null}><h2 ref={progressHeading} id="health-progress-heading" tabIndex={-1}>{progressForWeight && progressMetric === "weight" ? "WEIGHT" : "PROGRESS"}</h2>{progressVisited && <BodyProgress weighIns={<>{!(weighInsOpen && weighInEvidence?.rows.some((row) => row.rootEventId === weightMark?.rootId)) && weighInNotice}{weighIns}{weightInstrument}</>} onMetricChange={setProgressMetric} active={visible && progressOpen && sourceSelection === null} refreshKey={dataRevision} weightHistory={weightHistory} goalWeightLbs={nutritionTargets?.goalWeightLbs} request={progressRequest} returnFocusRequest={progressReturnFocus} onSources={(selection) => openSources(selection)} />}</section>
      {sourceSelection && <HealthSources selection={sourceSelection} revision={dataRevision} active={visible && progressOpen} activeDayId={day?.id} returnLabel={sourceOrigin.current?.daily ? "BACK TO DAY" : "BACK TO TREND"} allowHistoricalCorrection onCorrect={(record, sourceDayId) => onEditRecord?.(record, sourceDayId ?? day!.id)} onHistory={onHealthHistory} onClose={closeSources} />}
    </div>
  </div>;

  if (correctionRequest) return <div className="record-correction">
    <p className="meta">Source day: {day ? new Date(day.startedAt).toLocaleString("en-GB", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "Reading…"}. Corrections preserve the original entry.</p>
    {mealReadFailed ? <div role="alert"><p>{mealError}</p><button type="button" className="btn-secondary" onClick={() => void refresh().then(() => setMealReadFailed(false)).catch(() => setMealReadFailed(true))}>RETRY SOURCE DAY</button></div> : !readingsReady || day?.id !== correctionRequest.dayId ? <p role="status">Reading source records…</p> : correctionRequest.record.kind === "WATER" ? waterHistoryContent : correctionRequest.record.kind === "SLEEP" ? sleepHistoryContent : correctionRequest.record.kind === "WEIGHT" ? bodyweightHistoryContent : correctionRequest.record.kind === "PROTEIN" ? proteinHistoryContent : mealHistoryContent}
  </div>;
  if (sheetFocus === "protein") return <div className="body-log-sheet">
    {lastProteinEntry && <button className="btn-secondary" disabled={busy} onClick={() => void handleLogProteinAmount(lastProteinEntry.effectiveGrams)}>REPEAT LAST ({lastProteinEntry.effectiveGrams} g)</button>}
    {proteinManualEntryForm}
    {writeFailure === "PROTEIN" && <p role="alert">{BODY_WRITE_FAILED}</p>}
    {proteinConfirmation && <ConfirmBanner message={proteinConfirmation.message} />}
    {renderUndoFailure("PROTEIN")}{proteinDeletedMessage && <p role="status">{proteinDeletedMessage}</p>}{proteinHistoryContent}
  </div>;
  if (sheetFocus) return <div className="body-log-sheet">{sheetFocus === "water" ? waterSheetContent : sheetFocus === "sleep" ? sleepSheetContent : sheetFocus === "weight" ? weighInSheet : sheetFocus === "meal" ? mealSheetContent : <QuitTracker initiallyOpen openRequest={focusRequest} onBusyChange={onMealJourneyInFlightChange} />}</div>;
  return (
    <div className={`screen fade-in body-field${mealFocused ? " body-meals" : ""}${waterFocused ? " body-water" : ""}`}>
      <OperatorHeader destination="body" headingId="meal-surface-heading" focusable>
        {waterFocused ? "DATA // WATER" : mealsVisible ? "DATA // MEALS" : progressOpen ? "DATA // PROGRESS" : "DATA // TODAY"}
      </OperatorHeader>
      <div hidden={waterFocused || mealsVisible || progressOpen}>
        <HealthHistory open={healthHistoryOpen} onOpenChange={setHealthHistoryOpen} active={visible && !waterFocused && !mealsVisible && !progressOpen}
          days={{ onAddMeal: onAddMealToDay, onRecordsChanged: refresh, selected: healthDay, disabled: busy || foodSearchBusy, refreshKey: dataRevision, onHistory: onHealthHistory,
            // Clearing the selection only changes the view, so it is allowed even while BODY is busy
            // (closing history then never leaves a past day selected out of sight).
            onSelect: (start) => { if (start === null || (!busyRef.current && !foodSearchBusyRef.current)) setHealthDay(start); }, onExplore: showProgress, onInspect: (selection) => openSources(selection, true) }} />
      </div>
      {!waterFocused && !mealsVisible && !progressOpen && !healthDay && (readingsReady ? <HealthOverview day={day}
        onExplore={exploreOverview} calories={totalMealCalories} protein={dayProteinG} water={total} sleep={sleepEntries} lastMainSleep={lastMainSleep}
        weight={weightHistory} mealEntries={mealEntries}
        calorieCopy={dayCalorieTarget?.kcal ? describeCalorieProgress(totalMealCalories, dayCalorieTarget.kcal, mealEntries.length > 0, dayTargetLabel) : "Logged from meals · no calorie target"}
        proteinCopy={describeProteinProgress(dayProteinG, effectiveProteinTargetG)} /> : <p className="meta" role="status">Loading recorded information…</p>)}
      <div className="meal-navigation">
        <button id="body-meals-entry" className="btn-secondary" disabled={busy || foodSearchBusy}
          onClick={() => { if (progressOpen) { setProgressOpen(false); restoreOrigin(); } else showMealSurface(!mealsVisible); }}>
          {waterFocused || mealsVisible || progressOpen ? "TODAY" : "OPEN MEALS"}
        </button>
        {!waterFocused && !mealsVisible && !progressOpen && <button id="body-progress-entry" className="btn-secondary" disabled={busy || foodSearchBusy} onClick={() => showProgress()}>YOUR PROGRESS</button>}
        {onReturnToToday && <button id="meal-return" className="btn-secondary"
          disabled={busy || foodSearchBusy} onClick={onReturnToToday}>{returnLabel}</button>}
      </div>
      <section hidden={!progressOpen || sourceSelection !== null} aria-labelledby="health-progress-heading">
        <h2 ref={progressHeading} id="health-progress-heading" tabIndex={-1} className="insights-title">Your progress</h2>
        {progressVisited && <BodyProgress active={visible && progressOpen && sourceSelection === null} refreshKey={dataRevision} weightHistory={weightHistory} goalWeightLbs={nutritionTargets?.goalWeightLbs} request={progressRequest} returnFocusRequest={progressReturnFocus}
          onSources={(selection) => openSources(selection)} />}
      </section>
      {sourceSelection && <div hidden={!progressOpen}><HealthSources selection={sourceSelection} revision={dataRevision} active={visible && progressOpen} activeDayId={healthDay === null ? day?.id : undefined}
        returnLabel={sourceOrigin.current?.daily ? "BACK TO DAY" : "BACK TO TREND"}
        onClose={closeSources} onHistory={onHealthHistory}
        onCorrect={(record) => { setProgressOpen(false); inspectRecord(record); }} /></div>}
      <div hidden={mealsVisible || progressOpen || healthDay !== null}>
      {waterFocused && <p className="water-focused-total" role="status">{readingsReady ? `${total} oz recorded today` : "Reading today’s water…"}</p>}
      {mealReadFailed && <div role="alert"><p className="meta">{mealError}</p><button className="btn-secondary" disabled={busy || foodSearchBusy} onClick={() => void retryMealRead()}>RETRY READINGS</button></div>}
      {/* WATER — one consolidated instrument row: current total, fastest
          actions, custom fallback, collapsed history. FIELD ALPHA Phase
          3: .equipment-row, not .card — a logging tool, not a floating
          card; .tool-label, not .eyebrow — that's reserved for identity. */}
      {waterSheetContent}

      {/* SLEEP — FIELD ALPHA Phase 3: .equipment-row, not .card; leads
          with the reading itself (duration, .recommendation-title, same
          value-forward register HYDRATION already used) with kind/
          timestamp as .meta machine metadata underneath, instead of one
          undifferentiated prose sentence. */}
      {sleepSheetContent}

      {/* BODYWEIGHT — FIELD ALPHA Phase 3: same reading-forward pattern as SLEEP. */}
      {bodyweightOpen ? (
        weightSheetContent
      ) : (
        null
      )}

      {/* PROTEIN — FIELD ALPHA Phase 3: same value-forward pattern as
          HYDRATION (a cumulative daily total, not a single point-in-time
          reading like SLEEP/BODYWEIGHT). */}
      {proteinOpen ? (
        <div className="equipment-row" id="body-protein">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 12 }}>
            <p className="tool-label" style={{ margin: 0 }}>PROTEIN</p>
            <button type="button" className="chip" style={{ flex: "none", padding: "8px 14px" }} disabled={busy} onClick={closeTool}>
              DONE
            </button>
          </div>
          {lastProteinEntry && (
            <button
              className="btn-secondary"
              style={{ marginBottom: 12 }}
              disabled={busy}
              onClick={() => void handleLogProteinAmount(lastProteinEntry.effectiveGrams)}
            >
              REPEAT LAST ({lastProteinEntry.effectiveGrams} g)
            </button>
          )}
          {lastProteinEntry ? (
            <FieldDisclosure
              summary={`${proteinManualOpen ? "HIDE" : "SHOW"} MANUAL ENTRY`}
              open={proteinManualOpen}
              onToggle={setProteinManualOpen}
            >
              {proteinManualEntryForm}
            </FieldDisclosure>
          ) : (
            <div className="fade-in">{proteinManualEntryForm}</div>
          )}
          {writeFailure === "PROTEIN" && (
            <p className="meta meta--error" role="alert" style={{ marginTop: 8 }}>
              {BODY_WRITE_FAILED}
            </p>
          )}
          {proteinConfirmation && (
            <ConfirmBanner message={proteinConfirmation.message} />
          )}
          {renderUndoFailure("PROTEIN")}
          {proteinDeletedMessage && (
            <p className="meta" role="status" style={{ marginTop: 8 }}>{proteinDeletedMessage}</p>
          )}

          {proteinEntries.length > 0 && (
            <div style={{ marginTop: 16, borderTop: "1px solid var(--border-subtle)", paddingTop: 12 }}>
              {proteinHistoryContent}
            </div>
          )}
        </div>
      ) : (
        null
      )}

      <div className="health-actions" role="group" aria-label="More recording actions">
        <button className="btn-secondary" aria-label="Open SLEEP" disabled={busy} onClick={() => openTool("SLEEP")}>SLEEP</button>
        <button className="btn-secondary" aria-label="Open BODYWEIGHT" disabled={busy} onClick={() => openTool("WEIGHT")}>BODYWEIGHT</button>
        <button className="btn-secondary" aria-label="Open PROTEIN ONLY" disabled={busy} onClick={() => openTool("PROTEIN")}>PROTEIN ONLY</button>
        <ShotRecordButton disabled={busy} />
      </div>
      <ShotLogSection />
      {readingsReady && <DailyHealthRecord water={entries} sleep={sleepEntries} weight={bodyweightEntries}
        protein={proteinEntries} meals={mealEntries} disabled={busy || foodSearchBusy} onInspect={inspectRecord} />}
      <FieldDisclosure summary={`${otherToolsOpen ? "HIDE" : "SHOW"} OTHER DATA TOOLS`} open={otherToolsOpen} onToggle={setOtherToolsOpen}>
        <QuitTracker initiallyOpen={focus === "urge"} openRequest={focus === "urge" ? focusRequest : 0} />
        <p className="meta">Nutrition targets are editable in YOU → Settings → Targets.</p>
      </FieldDisclosure>
      </div>

      {/* MEAL MEMORY — NUTRITION-001 (High-Risk Drop): a small reusable
          preset library ("the sandwich I always make"), not a food
          database — no barcode, no recipe, no serving ontology, no goal.
          Logging a SavedMeal snapshots its current macros into immutable
          MEAL_LOGGED history (hydration-style correction chain); editing
          or archiving the preset afterward never touches a past log.
          Effective meal protein also counts toward Minimum Day, alongside
          protein-only logs (application/queries.ts's getMinimumDayStatus) —
          this station's own reading stays a meal COUNT, distinct from the
          PROTEIN station's own gram total above, so the two are never
          visually conflated. */}
      {mealSheetContent}
    </div>
  );
}

function alreadyLoggedAll(repeat: RepeatableMeals, today: readonly NutritionEntry[]): boolean {
  const remaining = new Map<string, number>();
  for (const e of today) if (e.savedMealId) remaining.set(e.savedMealId, (remaining.get(e.savedMealId) ?? 0) + 1);
  return repeat.meals.every((m) => {
    const left = remaining.get(m.savedMealId) ?? 0;
    if (left === 0) return false;
    remaining.set(m.savedMealId, left - 1);
    return true;
  });
}

/** A lone weigh-in's date: "Oct 22", with the year when it isn't this year. */
const weighInDate = (at: string) => new Date(at).getFullYear() === new Date().getFullYear()
  ? formatShortDate(at) : new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
