import { YearReviewView } from "../systems/YearReviewView";
import { ShotLogSection } from "../body/ShotLog";
import { DailyChecksScreen } from "./DailyChecksScreen";
import { formatDriveBackupAt, getBackupStatus } from "../../../application/autoBackupQueries";
import { backUpToDrive } from "../../../application/driveBackup/driveBackupService";
import { loadGoogleIdentity } from "../../../application/driveBackup/googleAuth";
import { getDropStepPercent, setDropStepPercent } from "../../../application/dropStep";
import type { CaveVitalId } from "../../../application/caveVitals";
import { useHiddenFeatures, setHiddenFeature, type HiddenFeature } from "../../hiddenFeatures";
import { WhatDeltaKnows } from "./WhatDeltaKnows";
import { OperatorContextPanel } from "../../components/OperatorContextPanel";
import { getExerciseNames } from "../../../application/exerciseLibraryQueries";
import { getSavedMeals } from "../../../application/nutritionQueries";
import type { SavedMeal } from "../../../domain/common/types";
import type { ToolsItem } from "../today/shiftClock";
import { ReportView } from "../report/ReportView";
import { MirrorView } from "../weekly/MirrorView";
import { getReportTiming } from "../../../application/reportQueries";
import { wasSeen, seenKey, markSeen } from "../../components/ReportReadyLine";
import { DailyControls } from "../today/TodayScreen";
// Kept in the main bundle: Health Bridge files shared to the app arrive through this screen.
import { HealthImportScreen } from "../health/HealthImportScreen";
import { lazy, memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { db } from "../../../persistence/db";
import { exportBackup, getDaysSinceLastBackup, safetyBackupInner, shareBackup, type SavedCopy } from "../../../persistence/backup";
import { isEncryptedBackupFile } from "../../../application/driveBackup/backupKeys";
import { InsideBackupLine } from "./InsideBackupLine";
import { EncryptedBackupRow } from "./EncryptedBackupRow";
import { LocalBackupUnlock } from "./LocalBackupUnlock";
import { previewAnyRestore, applyAnyRestore, type RestorePreview } from "../../../persistence/restore";
import { getActiveDay, getDayCount, getEventCount, getRecommendationCount } from "../../../application/queries";
import { getAdvisoryNotes } from "../../../application/advisoryQueries";
import { getRecordMismatches, type RecordMismatch } from "../../../application/recordIntegrityQueries";
import type { AdvisoryNote } from "../../../domain/intelligence/types";
import { ENGINE_VERSION } from "../../../engine/evaluate";
import { APP_RELEASE, BUILD_COMMIT, BUILD_TIME } from "../../../app/buildInfo";
import { ReviewScreen } from "../review/ReviewScreen";
import { RecordsExportPanel } from "./RecordsExportPanel";
import type { UnderstandingSource } from "../review/PersonalUnderstanding";
import { SearchScreen } from "../search/SearchScreen";
import type { SearchResult } from "../../../application/searchQueries";
import { WorkScheduleScreen } from "./WorkScheduleScreen";
import { NightsScreen } from "./NightsScreen";
import { WorkRecordScreen } from "./WorkRecordScreen";
import { IntentScreen, type IntentFocus } from "./IntentScreen";
import { NutritionTargetsSettings } from "./NutritionTargetsSettings";
import { AutoBackupSettings } from "./AutoBackupSettings";
import { DriveRestorePicker } from "./DriveRestorePicker";
import { VoiceSettings } from "./VoiceSettings";
import { TodayQuietSettings } from "./TodayQuietSettings";
import { YourNumbersSettings } from "./YourNumbersSettings";
import { StretchSuggestSettings } from "./StretchSuggestSettings";
import { TimeCapsuleSettings } from "./TimeCapsuleSettings";
import { WeeklyCheckInScreen, type WeeklyCalendarDestination } from "../weekly/WeeklyCheckInScreen";
import { LineIcon } from "../../icons/LineIcon";
import { CalendarCheck } from "lucide-react";
import { QuitHabitSettings } from "./QuitHabitSettings";
import { ShotLogSettings } from "./ShotLogSettings";
import { CollapsibleRow } from "../../components/CollapsibleRow";
import { WhyDisclosure } from "../../components/WhyDisclosure";
import { Icon, type IconName } from "../../icons/Icon";
import "./operator.css";
import { OperatorHeader } from "../../components/OperatorHeader";
import { InsideScreen } from "./InsideScreen";
import {
  getCheckInReminderPreference,
  requestCheckInNotificationPermission,
  setCheckInReminderPreference,
  type CheckInReminderPreference,
} from "../../../application/checkInReminderQueries";
import { getRestBuzzPreference, setRestBuzzPreference, type RestBuzzPreference } from "../../../application/restBuzzQueries";
import { formatReminderHour } from "./moreCopy";
import { describeError } from "../../errorMessage";
import { GuidedOverview } from "./GuidedOverview";
import { RoutinesPanel } from "../../components/RoutinesPanel";
import { LifeScreen, type LifeTab } from "./LifeScreen";
import { PeoplePanel } from "../../components/PeoplePanel";
import { HomePanel } from "../../components/HomePanel";
import { CAPABILITY_GROUPS, findCapabilities, RENAMED_CAPABILITY_LABELS, SYSTEM_CAPABILITIES, type CommandSection, type ReflectFocus, type SystemCapability, type SystemDestination } from "../../systemCatalog";
import { PlanTodayScreen } from "./PlanTodayScreen";
import { SystemsReadout } from "../systems/SystemsReadout";
import type { InsightMetric } from "../../../application/bodyInsightsQueries";
import { SavedInboxScreen } from "./SavedInboxScreen";
import { DailyNoteScreen } from "./DailyNoteScreen";
import { CollectionsScreen } from "./CollectionsScreen";
import { HighlightsScreen } from "./HighlightsScreen";
import { SystemsHome } from "./SystemsHome";
import { WelcomeSheet } from "../../components/WelcomeSheet";
import { skipWelcomeOnNextLoad } from "../../welcome";
import { YOU_AREA_EVENT, takePendingYouArea, type YouAreaRequest } from "../../youAreas";

const COMMAND_GROUP_SUMMARY: Record<(typeof CAPABILITY_GROUPS)[number], { eyebrow: string; hint: string }> = {
  Log: { eyebrow: "RECORD", hint: "Record what happened" },
  "On shift": { eyebrow: "TODAY", hint: "Daily controls and privacy" },
  Review: { eyebrow: "LOOK BACK", hint: "Free weekly debrief, progress and history" },
  Plan: { eyebrow: "YOUR PLAN", hint: "Tasks, life, workouts and your schedule" },
  Notes: { eyebrow: "NOTES", hint: "Capture now. Come back when you're ready." },
  Systems: { eyebrow: "STATUS", hint: "Readings, observations and device status" },
  "Backup & recovery": { eyebrow: "DATA SAFETY", hint: "Export, restore or inspect a backup on this device." },
  Settings: { eyebrow: "PREFERENCES", hint: "Adjust nutrition targets, reminders and optional tools." },
};

/**
 * BUNDLE-001: MORE-only screens load on first open, so the main bundle stays under the offline
 * precache limit (Workbox skips files over 2 MiB). Split files are still precached: the service
 * worker caches every built .js, so these open offline too.
 */
const JournalScreen = lazy(() => import("./JournalScreen").then((m) => ({ default: m.JournalScreen })));
const HistoryScreen = lazy(() => import("../history/HistoryScreen").then((m) => ({ default: m.HistoryScreen })));
const Opening = ({ children }: { children: ReactNode }) => <Suspense fallback={<p role="status" className="meta">Opening…</p>}>{children}</Suspense>;

const REMINDER_HOUR_OPTIONS = [6, 7, 8, 9, 12, 17, 18, 19, 20, 21, 22];
const MORE_FAVORITES_KEY = "beyond.more.favorites.v1";
const MORE_RECENTS_KEY = "beyond.more.recents.v1";
const MAX_RECENTS = 5;

function readMoreLabels(key: string, limit = Number.POSITIVE_INFINITY): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "[]");
    // GRAYSON-TRAIN-HOME-001: a pin or recent saved under a renamed label reads as its new label.
    const labels = Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").map((label) => RENAMED_CAPABILITY_LABELS[label] ?? label) : [];
    return [...new Set(labels)].slice(0, limit);
  } catch { return []; }
}

function writeMoreLabels(key: string, labels: string[]) {
  try { localStorage.setItem(key, JSON.stringify(labels)); } catch { /* Navigation preferences are best effort. */ }
}

const GROUP_ICONS: Record<SystemCapability["group"], IconName> = {
  Log: "body", "On shift": "shiftDown", Review: "review", Plan: "schedule", Notes: "decisionJournal",
  Systems: "command", "Backup & recovery": "backup", Settings: "more",
};

const CapabilityRow = memo(function CapabilityRow({ entry, allowFavorite, favorite, isNew, disabled, onRun, onToggle }: {
  entry: SystemCapability; allowFavorite: boolean; favorite: boolean; isNew: boolean; disabled: boolean;
  onRun: (entry: SystemCapability) => void; onToggle: (entry: SystemCapability) => void;
}) {
  return <div className="more-library-row">
    <button type="button" className="command-result" aria-label={`${entry.label} ${entry.description}`} disabled={disabled} onClick={() => onRun(entry)}>
      <Icon name={capabilityIcon(entry)} size={22} />
      <span><strong>{entry.label}{isNew && <small className="pr-tag"> NEW</small>}</strong><span>{entry.description}</span></span>
      <span aria-hidden="true" className="command-result__go">›</span>
    </button>
    {allowFavorite && <button type="button" className="more-library-row__favorite" aria-pressed={favorite} aria-label={`${favorite ? "Remove" : "Add"} ${entry.label} ${favorite ? "from" : "to"} favorites`} onClick={() => onToggle(entry)}>{favorite ? "PINNED" : "PIN"}</button>}
  </div>;
});

function capabilityIcon(entry: SystemCapability): IconName {
  if (entry.label === "RECORD HISTORY") return "history";
  if (entry.label === "SEARCH RECORDS") return "search";
  if (entry.label === "EXERCISE LIBRARY") return "exerciseLibrary";
  if (entry.label === "ROUTINES · WORKOUTS") return "customPrograms";
  if (entry.label === "DECISION JOURNAL") return "decisionJournal";
  if (entry.label === "WORK SCHEDULE" || entry.label.includes("CALENDAR")) return "schedule";
  if (entry.label.includes("BACKUP")) return "backup";
  if (entry.label === "WORKOUT" || entry.label === "TRAIN") return "train";
  if (["YOU", "SLEEP", "MEAL", "WATER", "BODYWEIGHT", "IMPORT HEALTH DATA"].includes(entry.label)) return "body";
  return GROUP_ICONS[entry.group];
}

function resolveMoreLabels(labels: string[]): SystemCapability[] {
  return labels.flatMap((label) => {
    const entry = SYSTEM_CAPABILITIES.find((candidate) => candidate.label === label);
    return entry ? [entry as SystemCapability] : [];
  });
}

// FIELD ALPHA Phase 0 truth-hygiene fix: this was hardcoded at 4 (stale
// since the Drop 02a/schedulePatterns migration) while the live Dexie
// version below in Diagnostics had already moved on to 6 (captureItems,
// then missions/obligations) — the same screen was showing two different
// answers to "what schema is this?" Now reads the live value directly so
// it can't drift again.
const DATA_SCHEMA = db.verno;

const REFLECT_BACK = { DAILY_NOTE: "BACK TO DAILY NOTE", WEEKLY: "BACK TO WEEKLY CHECK-IN", REVIEW: "BACK TO REVIEW" } as const;
export type MoreView = "INSIDE" | "YEAR_REVIEW" | "SHOT_LOG" | "DAILY_CHECKS" | "AUTOMATIONS" | "HIGHLIGHTS" | "COLLECTIONS" | "DAILY_NOTE" | "SNIPPETS" | "BATCOMPUTER" | "REPORT" | "MIRROR" | "DAILY_CONTROLS" | "MENU" | "SYSTEMS" | "PLAN" | "HISTORY" | "REVIEW" | "WEEKLY" | "SEARCH" | "WORK_SCHEDULE" | "WORK_RECORD" | "NIGHTS" | "INTENT" | "JOURNAL" | "HEALTH_IMPORT" | "MEMORY" | "ROUTINES" | "PEOPLE" | "HOME" | "LIFE" | "SAVED" | "FRICTION";

import type { HealthHistoryDestination } from "../../../application/healthRecordQueries";
import type { WholePictureDestination } from "../review/WholePicture";
import { BatcomputerScreen } from "../command/BatcomputerScreen";
import { SnippetsScreen } from "./SnippetsScreen";
import { FrictionScreen } from "./FrictionScreen";
import { AutomationsScreen } from "./AutomationsScreen";

export function MoreScreen({
  inYou = false, onOpenShiftBrief, onOpenRoute, sectionRequest = null,
  onViewChange,
  onOpenCapture,
  captureRequest = 0,
  dailyBanners, dailyRefreshKey = 0, onDailyContextChanged, onBackupChanged,
  active = true,
  navigationRequest = 0,
  coachDeltaRequest = 0,
  lifeTabRequest = null,
  recordFocus = null, memoryFocusId = null, dailyNoteDayId = null, dailyChecksFocus = null, personFocus = null, workRecordFocus = null,
  initialView = "MENU",
  onOpenRecords,
  onOpenMeal,
  onOpenDestination,
  historyDestination = null, onReturnToHealth, onHistoryExit,
  onOpenMetric, onReturnToToday, systemsRefreshKey = 0, onOpenCave,
  reviewDestination = null,
  onReviewDestinationConsumed,
  onReturnToField,
  onOpenEatingWindow,
}: {
  /** L16b: Daily checks' Eating Window row opens FUEL › Eating window. */
  onOpenEatingWindow?: (() => void) | undefined;
  sectionRequest?: CommandSection | null;
  inYou?: boolean;
  onOpenShiftBrief?: () => void;
  /** L16g: Daily checks' "See the day line" opens ROUTE. */
  onOpenRoute?: (() => void) | undefined;
  onViewChange?: (view: MoreView) => void;
  /** COMMAND-CENTER-001: search results outside COMMAND (BODY, TRAIN, TODAY) go through the shell. */
  onOpenDestination?: (destination: Exclude<SystemDestination, { kind: "more" } | { kind: "section" }> | { kind: "tools" }, fromDirectory?: boolean) => boolean;
  historyDestination?: HealthHistoryDestination | null;
  onReturnToHealth?: (() => void) | undefined;
  onHistoryExit?: (() => void) | undefined;
  /** SUIT-001: a SYSTEMS BODY row opens that metric's existing history in BODY. */
  onOpenMetric?: ((metric: InsightMetric) => void) | undefined;
  /** SUIT-001: bumped after a stealth write, so an open SYSTEMS readout re-reads. */
  systemsRefreshKey?: number;
  /** CAVE-DATA D1: SYSTEMS rows open DATA's cave on that vital. */
  onOpenCave?: ((vital: CaveVitalId) => void) | undefined;
  /** SUIT-001: set when TODAY's SYSTEMS line opened the readout. */
  onReturnToToday?: (() => void) | undefined;
  onOpenCapture?: () => void;
  captureRequest?: number;
  dailyBanners?: import("react").ReactNode;
  dailyRefreshKey?: number;
  onDailyContextChanged?: () => void;
  onBackupChanged?: () => void;
  active?: boolean;
  navigationRequest?: number;
  coachDeltaRequest?: number;
  /** GRAYSON-CHALLENGE-LADDER-001: open LIFE at one tab. */
  lifeTabRequest?: { tab: LifeTab; key: number } | null;
  recordFocus?: IntentFocus | null;
  memoryFocusId?: string | null;
  /** CONNECT-002: the lived day a tapped [[link]] opened; null is the current day. */
  dailyNoteDayId?: string | null;
  /** L16h: open Daily checks on this BEYOND day's lived day (a new key repeats the request). */
  dailyChecksFocus?: { dayId: string; key: number } | null;
  /** PEOPLE-PAGE-001: the person a tapped [[name]] opened. */
  personFocus?: string | null;
  /** GRAYSON-WORK-RECORD-001: the item TODAY's WORK_DUE line opened. */
  workRecordFocus?: string | null;
  /** Existing subviews can be opened by SYSTEM; the top-bar icon still opens SEARCH. */
  initialView?: MoreView;
  /** FIND-001: a LIFT or PR result opens TRAIN → RECORDS at that lift's curve. */
  onOpenRecords?: (exerciseId: string) => void;
  /** FIND-001: a MEAL result opens BODY's meal entry. */
  onOpenMeal?: () => void;
  /** NAV-001: DATA can open the existing Whole Picture at its overview or rotation view. */
  reviewDestination?: { key: number; view: WholePictureDestination } | null;
  onReviewDestinationConsumed?: (key: number) => void;
  onReturnToField?: () => void;
} = {}) {
  const [view, setViewState] = useState<MoreView>(initialView);
  // COMMAND-CENTER-001: kept while COMMAND is hidden or a destination is open, like every draft here.
  const [query, setQuery] = useState("");
  // YOU Layout A (spec item 12): a screen opened from YOU's one search goes BACK to that search, with his words and
  // the row he used in focus, as the old box did.
  const [searchReturn, setSearchReturn] = useState<string | null>(null);
  const [searchFocus, setSearchFocus] = useState<string | null>(null);
  const [favoriteLabels, setFavoriteLabels] = useState(() => readMoreLabels(MORE_FAVORITES_KEY));
  const [recentLabels, setRecentLabels] = useState(() => readMoreLabels(MORE_RECENTS_KEY, MAX_RECENTS));
  const hiddenFeatures = useHiddenFeatures();
  const [hiddenError, setHiddenError] = useState(false);
  // MORE-TRIM-001: the browse list shows each destination once; search still finds every one.
  const visibleCapabilities = SYSTEM_CAPABILITIES.filter((entry) => (!("hiddenFeature" in entry) || hiddenFeatures[entry.hiddenFeature]) && !("browse" in entry)
    && (!inYou || !["WORKOUT", "EXERCISE LIBRARY", "ROUTINES · WORKOUTS", "MY MEALS", "FUEL"].includes(entry.label)));
  const favoriteCapabilities = resolveMoreLabels(favoriteLabels);
  const recentCapabilities = resolveMoreLabels(recentLabels).filter((entry) => !favoriteLabels.includes(entry.label));
  const capabilityMatchesFor = (q: string) => q.trim() ? findCapabilities(q).filter((entry) => !("hiddenFeature" in entry) || hiddenFeatures[entry.hiddenFeature]) : [];
  const matches = capabilityMatchesFor(query);
  const [dailyFocus, setDailyFocus] = useState<ToolsItem | "SHIFT_HANDOFF" | "SMALL_STEPS" | "SHIFT_CATCH_UP" | "SHIFT_CHANGE" | null>(captureRequest ? "CAPTURE" : null);
  const [namedMeals, setNamedMeals] = useState<SavedMeal[]>([]);
  const [namedExercises, setNamedExercises] = useState<Record<string, string>>({});
  const [namedReadError, setNamedReadError] = useState(false);
  const [namedRetry, setNamedRetry] = useState(0);
  const [reportNew, setReportNew] = useState(false);
  useEffect(() => { if (captureRequest) setDailyFocus("CAPTURE"); }, [captureRequest]);
  useEffect(() => {
    // YOU Layout A (spec item 12): saved meals and exercise names feed YOU's one search too.
    if (!active || (view !== "MENU" && view !== "SEARCH")) return;
    let current = true; setNamedReadError(false);
    void Promise.all([getSavedMeals(), getExerciseNames()]).then(([meals, exercises]) => {
      if (current) { setNamedMeals(meals); setNamedExercises(exercises); }
    }, () => { if (current) setNamedReadError(true); });
    const readReport = () => void getReportTiming().then((timing) => { if (current) setReportNew(!!timing && !wasSeen(seenKey(timing, new Date()))); }, () => { if (current) setReportNew(false); });
    readReport(); const timer = setInterval(readReport, 60_000);
    return () => { current = false; clearInterval(timer); };
  }, [active, view, systemsRefreshKey, namedRetry]);
  const namedMatchesFor = (q: string): SystemCapability[] => q.trim() ? [
    ...namedMeals.filter((meal) => meal.name.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase())).map((meal): SystemCapability => ({ label: meal.name, description: "Saved meal · choose servings", aliases: [], group: "Log", destination: { kind: "record", target: "meal", mealId: meal.id } })),
    ...Object.entries(namedExercises).filter(([, name]) => name.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase())).map(([exerciseId, name]): SystemCapability => ({ label: name, description: "Exercise · history and sets", aliases: [], group: "Plan", destination: { kind: "exercise", exerciseId } })),
  ] : [];
  const namedMatches = namedMatchesFor(query);
  const [visited, setVisited] = useState(() => new Set<MoreView>([initialView]));
  function openGuidedCapture() {
    if (!onOpenCapture) return;
    onOpenCapture();
  }
  const menuRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const originRef = useRef<{ trigger: HTMLElement | null; scrollY: number } | null>(null);
  const previousView = useRef(view);
  const reviewOrigin = useRef<{ trigger: HTMLElement | null; scrollY: number } | null>(null);
  const [reviewHistory, setReviewHistory] = useState(false);
  /** GRAYSON-SHIFT-TIMELINE-001 slice C: a day opened from YOU › NIGHTS goes back there. */
  const [nightsHistory, setNightsHistory] = useState(false);
  // Review of #1120: only a day opened from Nights goes back to Nights; every other way into HISTORY clears it.
  const openNightDay = (id: string) => { setHistoryFocusDayId(id); setHistoryFocusEventId(null); setReviewHistory(false); setNightsHistory(true); setView("HISTORY"); };
  const [returnToUnderstanding, setReturnToUnderstanding] = useState(false);

  function setView(next: MoreView) {
    setReturnToUnderstanding(false);
    setReflectReturn(null);
    if (view === "HISTORY" && next !== "HISTORY") onHistoryExit?.();
    if (view === "MENU" && next !== "MENU") {
      originRef.current = { trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null, scrollY: window.scrollY };
    }
    if (next !== "WORK_SCHEDULE") setFocusAlerts(false);
    if (next !== "SEARCH") setSearchFocus(null);
    // A screen opened from the search that moves on to the YOU page itself (Shot log settings, a section link) ends
    // the trip from the search: BACK from whatever opens next goes to the YOU page.
    if (next === "MENU") setSearchReturn(null);
    setViewState(next);
    if (next !== view) onViewChange?.(next);
    setVisited((current) => new Set([...current, next]));
  }

  useLayoutEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    if (view === "MENU") {
      const origin = originRef.current;
      const trigger = origin?.trigger;
      if (trigger?.isConnected && menuRef.current?.contains(trigger)) trigger.focus({ preventScroll: true });
      else menuRef.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
      window.scrollTo({ top: origin?.scrollY ?? 0, behavior: "instant" });
    } else if (view === "REVIEW" && reviewOrigin.current) {
      reviewOrigin.current.trigger?.focus({ preventScroll: true });
      window.scrollTo({ top: reviewOrigin.current.scrollY, behavior: "instant" });
      reviewOrigin.current = null;
    } else {
      backRef.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [view, active]);
  // FIND-001: a NOTE or DAY result opens HISTORY with that day open.
  const [journalFocus, setJournalFocus] = useState<string | undefined>(undefined);
  // REFLECT-001: a reflective search entry (or a daily-note link) opens its view at the right place.
  useEffect(() => { if (coachDeltaRequest) setReflectFocus({ key: coachDeltaRequest, focus: "DELTA" }); }, [coachDeltaRequest]);
  const [shotSettingsRequest, setShotSettingsRequest] = useState(0);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [focusAlerts, setFocusAlerts] = useState(false);
  const [projectsRequest, setProjectsRequest] = useState(0);
  const [monthlyRequest, setMonthlyRequest] = useState(0);
  const [weeklyCalendar, setWeeklyCalendar] = useState<{ key: number; panel: WeeklyCalendarDestination } | null>(null);
  const [localLifeTab, setLocalLifeTab] = useState<{ tab: LifeTab; key: number } | null>(null);
  const [reflectFocus, setReflectFocus] = useState<{ key: number; focus: ReflectFocus } | null>(null);
  const [planListRequest, setPlanListRequest] = useState<{ key: number; list: "today" | "next7" | "noDate" | "week" } | null>(null);
  // NAV-REACH-001: a jump between the reflective views (daily note, weekly interview, DELTA, patterns) remembers
  // where it came from, so the back button returns there instead of to the MORE menu.
  const [reflectReturn, setReflectReturn] = useState<"DAILY_NOTE" | "WEEKLY" | "REVIEW" | null>(null);
  const openReflect = (focus: ReflectFocus) => {
    const from = view === "DAILY_NOTE" || view === "WEEKLY" || view === "REVIEW" ? view : null;
    setReflectFocus({ key: Date.now(), focus }); setView(focus === "INTERVIEW" ? "WEEKLY" : "REVIEW");
    setReflectReturn(from);
  };
  const openDailyNoteFromReflect = () => { const from = view === "WEEKLY" || view === "REVIEW" ? view : null; setView("DAILY_NOTE"); setReflectReturn(from); };
  const [historyFocusDayId, setHistoryFocusDayId] = useState<string | null>(historyDestination?.dayId ?? null);
  const [historyFocusEventId, setHistoryFocusEventId] = useState<string | null>(historyDestination?.eventId ?? null);
  // Search-to-navigate (2026-09-02): set only by handleSelectSearchResult below, and cleared by
  // the ordinary "MISSIONS & OBLIGATIONS" menu entry point — see its onOpen below. This is what
  // lets IntentScreen open straight to a specific record from Search without a normal visit to
  // MORE's own menu ever reopening that same stale focus later.
  const [intentFocus, setIntentFocus] = useState<IntentFocus | null>(recordFocus);
  useEffect(() => {
    setReviewHistory(false); setNightsHistory(false); reviewOrigin.current = null;
    setLocalLifeTab(null);
    if (initialView === "WEEKLY") {
      setWeeklyCalendar(null);
      setReflectFocus((focus) => focus?.focus === "INTERVIEW" ? null : focus);
      setReflectReturn(null);
    }
    setIntentFocus(recordFocus);
    setHistoryFocusDayId(historyDestination?.dayId ?? null);
    setHistoryFocusEventId(historyDestination?.eventId ?? null);
    setSearchReturn(null); setSearchFocus(null);
    setView(initialView);
    if (sectionRequest) revealSection(sectionRequest);
  }, [navigationRequest]);

  function handleSelectSearchResult(result: SearchResult) {
    // FIND-001: the new kinds open where they live.
    if ((result.domain === "LIFT" || result.domain === "PR") && result.exerciseId && onOpenRecords) {
      onOpenRecords(result.exerciseId);
      return;
    }
    if (result.domain === "MEAL" && onOpenMeal) {
      onOpenMeal();
      return;
    }
    if (result.domain === "JOURNAL") {
      setJournalFocus(result.id);
      setView("JOURNAL");
      return;
    }
    if (result.domain === "NOTE" || result.domain === "DAY") {
      setHistoryFocusDayId(result.dayId ?? null); setHistoryFocusEventId(null); setNightsHistory(false);
      setView("HISTORY");
      return;
    }
    if (result.domain === "CAPTURE") {
      // Capture has no dedicated browsing surface of its own — TODAY's inbox is the only place
      // it's triaged. Switching tabs is the honest amount of "navigate" available here; scrolling
      // to this exact item would be a false precision claim for a resolved/historical capture
      // that may not even be rendered in TODAY's current inbox.
      onOpenCapture?.();
      return;
    }
    setIntentFocus(
      result.domain === "MISSION" ? { kind: "MISSION", missionId: result.id } : { kind: "OBLIGATION", obligationId: result.id },
    );
    setView("INTENT");
  }
  const [days, setDays] = useState(0);
  const [events, setEvents] = useState(0);
  const [recommendations, setRecommendations] = useState(0);
  const [activeDayYes, setActiveDayYes] = useState(false);
  // Intelligence Spine — I2: informational only, DIAGNOSTIC-tier (same
  // TECHNICAL DETAIL treatment as days/events/recommendations below) —
  // never a claim, never actionable here. See advisoryQueries.ts and
  // .claude/rules/engine.md's advisory.ts entry for the one-way boundary
  // this stays behind.
  const [readState, setReadState] = useState<"loading" | "ready" | "error">("loading");
  const [readError, setReadError] = useState<string | null>(null);
  const [advisoryNotes, setAdvisoryNotes] = useState<AdvisoryNote[]>([]);
  const [recordMismatches, setRecordMismatches] = useState<RecordMismatch[]>([]);
  const [preview, setPreview] = useState<RestorePreview | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  // EVOLUTION R7: the safety copy downloaded before a restore; nothing is replaced until he says he has it.
  const [safetyCopy, setSafetyCopy] = useState<SavedCopy | null>(null);
  // I HAVE THE COPY sits where CONFIRM REPLACE was, so it waits a moment: a second tap can't replace before he's looked.
  const [copyArmed, setCopyArmed] = useState(false);
  const keptCopy = useRef<SavedCopy | null>(null);
  const dropSafetyCopy = () => { if (keptCopy.current) URL.revokeObjectURL(keptCopy.current.url); keptCopy.current = null; setSafetyCopy(null); setCopyArmed(false); };
  useEffect(() => () => { if (keptCopy.current) URL.revokeObjectURL(keptCopy.current.url); }, []);
  useEffect(() => {
    if (!safetyCopy) return;
    const t = window.setTimeout(() => setCopyArmed(true), 1000);
    return () => window.clearTimeout(t);
  }, [safetyCopy]);
  const [lockedFile, setLockedFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [archiveStatus, setArchiveStatus] = useState<string | null>(null);
  const [fileFallback, setFileFallback] = useState(false);
  const [, refreshBackupStatus] = useState(0);
  const backup = getBackupStatus();
  useEffect(() => {
    if (active && view === "MENU" && backup.drive.on) void loadGoogleIdentity().catch(() => {});
  }, [active, view, backup.drive.on]);
  const [busy, setBusy] = useState(false);
  const operationInFlight = useRef(false);
  const readSequence = useRef(0);
  // DECLUTTER Drop 3: backup status lives here now, beside EXPORT BACKUP, instead of as a TODAY reminder.
  const [daysSinceBackup, setDaysSinceBackup] = useState<number | null>(() => getDaysSinceLastBackup());
  const disposedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // REMIND-001: loaded once from localStorage on mount (getCheckInReminderPreference
  // never throws, so no loading state is needed) — every change writes through
  // setCheckInReminderPreference immediately, matching this screen's other
  // immediate-action controls rather than a separate SAVE step.
  // GRAYSON-TRAIN-REST-001: the rest-end buzz, beside the check-in reminder.
  const [restBuzz, setRestBuzzState] = useState<RestBuzzPreference>(getRestBuzzPreference);
  const [dropStep, setDropStep] = useState(getDropStepPercent);
  const updateRestBuzz = (next: RestBuzzPreference) => { setRestBuzzPreference(next); setRestBuzzState(next); };
  const [reminderPreference, setReminderPreference] = useState<CheckInReminderPreference>(() =>
    getCheckInReminderPreference(),
  );
  const [reminderPermissionDenied, setReminderPermissionDenied] = useState(false);

  useEffect(() => {
    disposedRef.current = false;
    if (!active) return;
    void refresh().catch((error) => {
      if (disposedRef.current && isDatabaseClosedError(error)) return;
      console.error("MORE diagnostics refresh failed.", error);
    });
    return () => {
      disposedRef.current = true;
    };
  }, [view, active]);

  async function refresh() {
    const sequence = ++readSequence.current;
    setReadState("loading");
    setReadError(null);
    try {
      const [nextDays, nextEvents, nextRecommendations, activeDay, nextAdvisoryNotes, nextRecordMismatches] = await Promise.all([
        getDayCount(),
        getEventCount(),
        getRecommendationCount(),
        getActiveDay(),
        getAdvisoryNotes(),
        getRecordMismatches(),
      ]);
      if (disposedRef.current || sequence !== readSequence.current) return;
      setDays(nextDays);
      setEvents(nextEvents);
      setRecommendations(nextRecommendations);
      setActiveDayYes(activeDay !== undefined);
      setAdvisoryNotes(nextAdvisoryNotes);
      setRecordMismatches(nextRecordMismatches);
      setReadState("ready");
    } catch (error) {
      if (disposedRef.current || sequence !== readSequence.current) return;
      setReadState("error");
      setReadError(describeError(error, "Could not read diagnostic information."));
    }
  }

  async function handleExportBackup(fromTop = false) {
    if (operationInFlight.current) return;
    operationInFlight.current = true;
    setBusy(true);
    setArchiveStatus(null);
    try {
      await exportBackup();
      setFileFallback(false);
      setArchiveStatus(fromTop ? "Saved to this phone. Set up Google Drive in Backup & recovery for a copy off the phone." : "Backup file downloaded. Keep it somewhere safe.");
    } catch (error) {
      setArchiveStatus(describeError(error, "Could not export backup. Try again."));
    } finally {
      setDaysSinceBackup(getDaysSinceLastBackup());
      operationInFlight.current = false;
      setBusy(false);
    }
  }

  async function handleTopBackup() {
    if (operationInFlight.current) return;
    if (!getBackupStatus().drive.on) return handleExportBackup(true);
    operationInFlight.current = true;
    setBusy(true);
    setArchiveStatus(null);
    setFileFallback(false);
    try {
      const result = await backUpToDrive({ interactive: true });
      onBackupChanged?.();
      if (result.kind === "OK") setArchiveStatus(`Backed up to Drive · ${formatDriveBackupAt(result.at)}.`);
      else {
        setArchiveStatus(result.kind === "PAUSED" ? "Paused, tap to reconnect."
          : "message" in result ? result.message : "Drive backup didn't finish.");
        setFileFallback(true);
      }
    } catch (error) {
      setArchiveStatus(describeError(error, "Drive backup didn't finish."));
      setFileFallback(true);
    } finally {
      setDaysSinceBackup(getDaysSinceLastBackup());
      operationInFlight.current = false;
      setBusy(false);
    }
  }

  // REMIND-001: writes through immediately, matching this screen's other
  // immediate-action controls — no separate SAVE step for a preference
  // this small. Turning on requests permission first (a real, user-
  // initiated gesture, never automatic) — if denied, the preference
  // stays off and reminderPermissionDenied surfaces the plain reason.
  async function handleToggleReminder() {
    if (reminderPreference.enabled) {
      const next: CheckInReminderPreference = { ...reminderPreference, enabled: false };
      setCheckInReminderPreference(next);
      setReminderPreference(next);
      return;
    }
    const permission = await requestCheckInNotificationPermission();
    if (permission !== "granted") {
      setReminderPermissionDenied(true);
      return;
    }
    setReminderPermissionDenied(false);
    const next: CheckInReminderPreference = { ...reminderPreference, enabled: true };
    setCheckInReminderPreference(next);
    setReminderPreference(next);
  }

  function handleChangeReminderHour(hour: number) {
    const next: CheckInReminderPreference = { ...reminderPreference, reminderHour: hour };
    setCheckInReminderPreference(next);
    setReminderPreference(next);
  }

  async function handleFileChosen(file: File | undefined) {
    if (operationInFlight.current || !file) return;
    operationInFlight.current = true;
    setBusy(true);
    setStatus(null);
    try {
      // INSIDE-009: an encrypted backup is unlocked first, then comes back here as an ordinary backup file.
      dropSafetyCopy();
      if (await isEncryptedBackupFile(file)) { setLockedFile(file); setPreview(null); setPendingFile(null); return; }
      setLockedFile(null);
      const p = await previewAnyRestore(file);
      setPreview(p);
      setPendingFile(file);
    } catch (e) {
      setStatus(describeError(e, "Could not read file."));
      setPreview(null);
      setPendingFile(null);
    } finally {
      operationInFlight.current = false;
      setBusy(false);
    }
  }

  /**
   * Restore safety (P0): before replacing anything, automatically export
   * the CURRENT data first — a real rollback file, not just a warning —
   * then apply the restore, then force a full page reload rather than
   * re-fetching each screen's own state individually. A replace-only
   * restore touches every table at once; a full reload is the only way
   * to guarantee every screen (not just whichever ones happen to be
   * mounted right now) reflects it, and matches how drastic the action
   * actually is. Errors are now caught and surfaced instead of leaving
   * an unhandled rejection with no feedback.
   */
  async function handleConfirmRestore() {
    if (operationInFlight.current || !pendingFile) return;
    operationInFlight.current = true;
    setBusy(true);
    setStatus("Backing up current data before restoring...");
    try {
      // Wellbeing export guard: whole when the restore will replace inner records, so a copy of them exists.
      // EVOLUTION R7: a blocked download says nothing, so the restore waits for his I HAVE THE COPY.
      const copy = await exportBackup({ inner: safetyBackupInner(preview?.format === "NATIVE" ? preview.innerKept : null), keep: true });
      dropSafetyCopy();
      keptCopy.current = copy;
      setSafetyCopy(copy);
      setStatus(null);
    } catch (e) {
      setStatus(`Restore failed: ${describeError(e, "the backup could not be applied.")}`);
    } finally {
      operationInFlight.current = false;
      setBusy(false);
    }
  }

  /** EVOLUTION R7: the replace itself, only once he says he has the safety copy. */
  async function handleApplyRestore() {
    if (operationInFlight.current || !pendingFile || !safetyCopy) return;
    operationInFlight.current = true;
    setBusy(true);
    setStatus("Restoring...");
    try {
      await applyAnyRestore(pendingFile);
      skipWelcomeOnNextLoad();
      window.location.reload();
    } catch (e) {
      setStatus(`Restore failed: ${describeError(e, "the backup could not be applied.")}`);
      operationInFlight.current = false;
      setBusy(false);
    }
  }

  function handleCancelRestore() {
    dropSafetyCopy();
    setPreview(null);
    setPendingFile(null);
    setStatus(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleArchive() {
    if (operationInFlight.current) return;
    operationInFlight.current = true;
    setBusy(true);
    setArchiveStatus(null);
    try {
      const result = await shareBackup();
      setArchiveStatus(
        result.shared
          ? "Sent to your share menu — pick where it goes."
          : "No share menu on this device, so the backup file was downloaded instead.",
      );
    } catch (e) {
      setArchiveStatus(describeError(e, "Could not start archive."));
    } finally {
      setDaysSinceBackup(getDaysSinceLastBackup());
      operationInFlight.current = false;
      setBusy(false);
    }
  }

  const SECTION_TARGETS: Record<CommandSection, string> = {
    BACKUP: "safety-heading",
    SHOT_SETTINGS: "command-shot-log",
    BACKUP_ACTION: "command-back-up-now",
    NUTRITION_TARGETS: "command-nutrition-targets",
    QUIT_TRACKER: "command-quit-tracker",
    TIME_CAPSULE: "command-time-capsule",
    REMINDERS: "reminders-heading",
    DIAGNOSTICS: "command-diagnostics",
    GUIDE: "command-guide",
    WELCOME: "command-how-it-works",
    HIDDEN_FEATURES: "command-hidden-features",
  };

  /** A setting lives on this index: show it, open its disclosure, and put focus there. */
  function revealSection(section: CommandSection) {
    if (section === "SHOT_SETTINGS") setShotSettingsRequest((key) => key + 1);
    if (section === "WELCOME") setWelcomeOpen(true);
    setQuery("");
    window.requestAnimationFrame(() => {
      const target = document.getElementById(SECTION_TARGETS[section]);
      if (!target) return;
      for (let parent = target.parentElement; parent; parent = parent.parentElement) if (parent instanceof HTMLDetailsElement) parent.open = true;
      // Disclosures (guide, time capsule, diagnostics) open; their summary takes focus.
      const details = target instanceof HTMLDetailsElement ? target : section === "DIAGNOSTICS" ? target.querySelector("details") : null;
      if (details) details.open = true;
      (details?.querySelector<HTMLElement>("summary") ?? target).focus({ preventScroll: true });
      target.scrollIntoView({ block: "start", behavior: "instant" });
    });
  }

  function runCapability(entry: SystemCapability) {
    const recordRecent = () => {
      const nextRecent = [entry.label, ...recentLabels.filter((label) => label !== entry.label)].slice(0, MAX_RECENTS);
      setRecentLabels(nextRecent); writeMoreLabels(MORE_RECENTS_KEY, nextRecent);
    };
    const destination = entry.destination;
    // SEARCH RECORDS picked from the search itself: it is already open, so put the cursor back in its box.
    if (destination.kind === "more" && destination.view === "SEARCH" && view === "SEARCH") {
      setSearchReturn(null); recordRecent();
      document.querySelector<HTMLInputElement>('input[aria-label="Search everything"]')?.focus({ preventScroll: true });
      return;
    }
    const inside = destination.kind === "daily" || destination.kind === "tools" || destination.kind === "more";
    setSearchReturn(inside && inYou && view === "SEARCH" ? entry.label : null);
    if (destination.kind === "daily") { setDailyFocus(destination.tool); setView("DAILY_CONTROLS"); recordRecent(); }
    else if (destination.kind === "tools") { setDailyFocus(null); setView("DAILY_CONTROLS"); recordRecent(); }
    else if (destination.kind === "more") {
      if (destination.view === "PLAN") setPlanListRequest((request) => ({ key: (request?.key ?? 0) + 1, list: destination.list ?? "today" }));
      if (destination.view === "INTENT") setIntentFocus(null);
      if (destination.view === "JOURNAL") setJournalFocus(undefined);
      if (entry.label === "PROJECTS") setProjectsRequest((key) => key + 1);
      if (entry.label === "MONTHLY REVIEW") setMonthlyRequest((key) => key + 1);
      setLocalLifeTab(entry.label === "HABITS" ? { tab: "Habits", key: Date.now() } : null);
      setWeeklyCalendar(entry.label === "CALENDAR EXPORT" || entry.label === "GOOGLE CALENDAR"
        ? { key: Date.now(), panel: entry.label === "CALENDAR EXPORT" ? "Calendar export" : "Google Calendar sync" } : null);
      setReflectFocus(destination.focus ? { key: Date.now(), focus: destination.focus } : null);
      if (destination.view === "REPORT") void getReportTiming().then((timing) => { if (timing) markSeen(seenKey(timing, new Date())); setReportNew(false); }, () => {});
      setView(destination.view);
      recordRecent();
    } else if (destination.kind === "section") {
      if (view !== "MENU") setView("MENU");
      revealSection(destination.section);
      recordRecent();
    }
    else if (onOpenDestination?.(destination, true)) recordRecent();
  }

  function toggleFavorite(entry: SystemCapability) {
    const next = favoriteLabels.includes(entry.label)
      ? favoriteLabels.filter((label) => label !== entry.label)
      : [...favoriteLabels, entry.label];
    setFavoriteLabels(next); writeMoreLabels(MORE_FAVORITES_KEY, next);
  }

  // PERF-001: rows keep one onRun/onToggle identity (calling the latest code), so a memoized row re-renders only
  // when its own label, PIN state or NEW tag changes, not on every MORE state change.
  const capabilityLatest = useRef({ run: runCapability, toggle: toggleFavorite });
  capabilityLatest.current = { run: runCapability, toggle: toggleFavorite };
  const capabilityActions = useMemo(() => ({
    run: (entry: SystemCapability) => capabilityLatest.current.run(entry),
    toggle: (entry: SystemCapability) => capabilityLatest.current.toggle(entry),
  }), []);
  function renderCapability(entry: SystemCapability, allowFavorite = false) {
    const external = entry.destination.kind !== "more" && entry.destination.kind !== "section";
    return <CapabilityRow key={entry.label} entry={entry} allowFavorite={allowFavorite} favorite={favoriteLabels.includes(entry.label)}
      isNew={entry.label === "AFTER ACTION REPORT" && reportNew} disabled={external && !onOpenDestination} onRun={capabilityActions.run} onToggle={capabilityActions.toggle} />;
  }

  function renderQuickCapability(entry: SystemCapability, source: "favorite" | "recent") {
    return <button key={entry.label} type="button" className="more-library-quick" aria-label={`Open ${source} ${entry.label}`} onClick={() => runCapability(entry)}>
      <Icon name={capabilityIcon(entry)} size={20} /><span>{entry.label}</span>
    </button>;
  }

  /** MORE-HOME-001: the areas in the order MORE shows them, each opened by its row at the top. */
  // YOU Layout A (2026-12-13, spec item 11): on YOU, Settings and Backup & recovery are the top row's two buttons and
  // the two disclosures at the bottom, so the areas list holds the systems only.
  const menuAreas = [...(inYou ? [] : ["Backup & recovery"]), ...CAPABILITY_GROUPS.filter((group) => group !== "Backup & recovery" && group !== "Settings" && visibleCapabilities.some((entry) => entry.group === group)), ...(inYou ? [] : ["Settings"])]
    .map((group) => ({ group, hint: COMMAND_GROUP_SUMMARY[group as (typeof CAPABILITY_GROUPS)[number]].hint }));
  function openArea(group: string) {
    const panel = menuRef.current?.querySelector<HTMLDetailsElement>(`details[data-area="${CSS.escape(group)}"]`);
    if (!panel) return;
    panel.open = true;
    panel.scrollIntoView({ block: "start" });
    panel.querySelector<HTMLElement>("summary")?.focus({ preventScroll: true });
  }
  const openAreaRef = useRef(openArea);
  openAreaRef.current = openArea;
  useEffect(() => {
    if (!inYou) return;
    const open = (event: Event) => { const request = (event as CustomEvent<YouAreaRequest>).detail; request.handled = true; openAreaRef.current(request.area); };
    window.addEventListener(YOU_AREA_EVENT, open);
    const early = takePendingYouArea();
    const frame = early ? requestAnimationFrame(() => openAreaRef.current(early)) : 0;
    return () => { window.removeEventListener(YOU_AREA_EVENT, open); cancelAnimationFrame(frame); };
  }, [inYou]);

  // PERF-001: REVIEW stays mounted (hidden) while MORE shows other views, and it is heavy. Its callbacks keep one
  // identity and call the latest code through a ref, and its focus object changes only with the focus, so
  // ReviewScreen (memo) re-renders only when what it shows changes, not on every MORE state change.
  const latestReview = {
    openSource: (source: UnderstandingSource) => {
      reviewOrigin.current = { trigger: document.querySelector<HTMLElement>('.personal-understanding [aria-pressed="true"]'), scrollY: window.scrollY };
      if (source.kind === "MISSION") { setIntentFocus({ kind: "MISSION", missionId: source.id }); setView("INTENT"); }
      else if (source.kind === "JOURNAL") { setJournalFocus(source.id); setView("JOURNAL"); }
      else if (source.kind === "SCHEDULE") setView("WORK_SCHEDULE");
      else { setView("MENU"); revealSection("NUTRITION_TARGETS"); }
      setReturnToUnderstanding(true);
    },
    openHistory: (id: string) => {
      reviewOrigin.current = { trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null, scrollY: window.scrollY };
      setHistoryFocusDayId(id); setHistoryFocusEventId(null); setReviewHistory(true); setNightsHistory(false); setView("HISTORY");
    },
    openDailyNote: () => openDailyNoteFromReflect(),
    openWeeklyInterview: () => openReflect("INTERVIEW"),
    destinationConsumed: (key: number) => onReviewDestinationConsumed?.(key),
  };
  const reviewLatest = useRef(latestReview);
  reviewLatest.current = latestReview;
  const reviewHandlers = useMemo(() => ({
    openSource: (source: UnderstandingSource) => reviewLatest.current.openSource(source),
    openHistory: (id: string) => reviewLatest.current.openHistory(id),
    openDailyNote: () => reviewLatest.current.openDailyNote(),
    openWeeklyInterview: () => reviewLatest.current.openWeeklyInterview(),
    destinationConsumed: (key: number) => reviewLatest.current.destinationConsumed(key),
  }), []);
  const understandingFocus = useMemo(() => reflectFocus && reflectFocus.focus !== "INTERVIEW" ? { key: reflectFocus.key, view: reflectFocus.focus } : null, [reflectFocus]);

  const backupPanel = (
    <details className="command-group" id="command-backup-panel" data-area="Backup & recovery"><summary className="disclosure-row command-group__control">
        <span className="command-group__name">Backup & recovery</span>
        <span className="command-group__hint">{COMMAND_GROUP_SUMMARY["Backup & recovery"].hint}</span>
      </summary>
      {visibleCapabilities.filter((entry) => entry.group === "Backup & recovery").map((entry) => renderCapability(entry, true))}
      <section className="operational-index-zone" aria-labelledby="safety-heading">
        <h2 id="safety-heading" tabIndex={-1} className="section-label">Data safety</h2>
        <div className="equipment-row">
        <p className="tool-label" style={{ marginBottom: 4, display: "flex", alignItems: "center", gap: 6 }}>
          <Icon name="backup" size={20} />BACKUP
        </p>
        <p className="card-body" style={{ marginBottom: 8 }}>
          A file with everything on this device except Inside records. Nothing leaves unless you share it.
        </p>
        {/* CLEANUP-003 (walk-through finding 12): one backup row — download here, or send it
            through the phone's share menu (the old ARCHIVE row's job). */}
        {/* Accessibility sweep, Dec 26: the two buttons wrap under each other at a large system font instead of spilling. */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button className="btn-secondary" style={{ flex: 1 }} disabled={busy} onClick={() => void handleExportBackup()}>
            EXPORT BACKUP
          </button>
          <button className="btn-secondary" style={{ flex: 1 }} disabled={busy} onClick={() => void handleArchive()}>
            SHARE BACKUP
          </button>
        </div>
        {/* Remounts when Drive backup is set up or turned off, so it checks for the key again. */}
        <EncryptedBackupRow key={String(backup.drive.on)} disabled={busy} />
        {!backup.drive.on && <p className="meta" style={{ marginTop: 8, marginBottom: 0 }}>{describeLastBackup(daysSinceBackup)}</p>}
        <InsideBackupLine />
        </div>

        {/* EXPORT-001: a readable copy of one area for a spreadsheet, beside the backup it is not. */}
        <details className="more-inspection" data-panel="records-export">
          <summary>Readable records (CSV)</summary>
          <RecordsExportPanel />
        </details>

        <details className="more-inspection" data-panel="automatic-backups">
          <summary>Automatic backups & file check</summary>
          <AutoBackupSettings onChanged={() => { refreshBackupStatus((n) => n + 1); onBackupChanged?.(); }} />
        </details>

      {/* Restore is the one genuinely dangerous, rare action on this
          screen — replaces everything on the device. Kept functionally
          identical (same auto-backup-first, preview-before-write
          contract) but visually flagged so it doesn't read as routine —
          a danger-colored left accent (not .eyebrow, which is reserved
          for screen identity/red-authority) instead of a red-bordered
          card, matching the "danger stays distinct from identity red"
          rule at a lower, less card-stack-like weight. */}
        <details className="equipment-row restore-disclosure">
          <summary className="restore-disclosure__summary">
            <span>
              <span className="tool-label restore-disclosure__label">RESTORE — REPLACES ALL DATA</span>
              <span className="meta restore-disclosure__description">Validate and preview a backup before replacing this device's current data.</span>
            </span>
            <span aria-hidden="true" className="disclosure-chevron">›</span>
          </summary>
          <div className="fade-in restore-disclosure__body">
            <p className="card-body" style={{ marginBottom: 12 }}>
              Replace-only restoration. A copy of your current data downloads first, and nothing is replaced until you
              say you have it, so a mistaken restore is recoverable. BEYOND validates the file and shows a preview
              before any data can be replaced. Accepts this app's backup export, its encrypted backup, or a historical BEYOND_BACKUP export.
            </p>
        <input
          ref={fileInputRef}
          type="file"
          className="restore-file-input"
          aria-label="Choose a backup file to restore"
          // Drop 01 acceptance correction (real-device retest, 2026-08-22):
          // no `accept` filter at all, deliberately. A prior attempt
          // listed several MIME variants plus ".json" and still failed on
          // a real Android device — Android's Storage Access Framework
          // filters candidates by whatever MIME type its DocumentsProvider
          // already recorded for that file at download time, which BEYOND
          // cannot reliably control or predict (it can vary by Chrome
          // version/OEM and has been observed not to match ANY specific
          // MIME string, including application/json, for a locally
          // generated blob download) — so no accept list is provably safe
          // against being filtered out on some device. The OS picker's
          // job is only to let the operator choose a candidate file;
          // previewAnyRestore/applyAnyRestore below still fully validate
          // its actual content and reject anything that isn't a
          // recognized BEYOND backup (INVALID_BACKUP_FILE), so accepting
          // every file at the picker level costs nothing in safety.
          disabled={busy}
          onChange={(e) => void handleFileChosen(e.target.files?.[0])}
        />
        {lockedFile && <LocalBackupUnlock file={lockedFile} disabled={busy} onFile={(file) => { setLockedFile(null); void handleFileChosen(file); }} onCancel={() => { setLockedFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; }} />}
        <DriveRestorePicker disabled={busy} onFile={(file) => void handleFileChosen(file)} />
        {preview && (
            <div className="card card--warning restore-preview">
            <p className="card-title" style={{ fontSize: 16 }}>
              This will permanently replace everything currently on this device.
            </p>
            <p className="meta" style={{ marginTop: 8, marginBottom: 8 }}>
              {preview.format === "LEGACY"
                ? `From a historical backup — app ${preview.appVersion}, data schema ${preview.dataSchemaVersion}, exported ${new Date(preview.exportedAt).toLocaleString("en-GB", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}.`
                : `From this app's own backup — database "${preview.databaseName}" version ${preview.databaseVersion}.`}
            </p>
            <p className="meta" style={{ marginBottom: 4 }}>
              Right now on this device: {days} {days === 1 ? "day" : "days"}, {events} events, {recommendations} recommendations.
            </p>
            <p className="meta" style={{ marginBottom: 8 }}>
              In the backup you're about to restore:
            </p>
            {/* Wellbeing export guard: a table the restore keeps as it is here isn't something it brings in. */}
            {preview.tables.filter((t) => preview.format !== "NATIVE" || !preview.innerKept.includes(t.name)).map((t) => (
              <p key={t.name} className="meta" style={{ paddingLeft: 8 }}>{t.name}: {t.rowCount} rows</p>
            ))}
            {/* GRAYSON C8.1: say what happens to this phone's preferences; keys and sign-ins never travel. */}
            <p className="meta" style={{ marginTop: 8 }} data-restore-settings>
              {preview.format === "NATIVE" && preview.settingsCount !== null
                ? `Settings: ${preview.settingsCount} ${preview.settingsCount === 1 ? "preference" : "preferences"} replace this phone's. Keys and sign-ins stay as they are.`
                : "Settings: this backup has none, so this phone keeps its own."}
            </p>
            {preview.format === "NATIVE" && preview.innerKept.length > 0 && <p className="meta" data-restore-inner>
              Inside records: this backup leaves them out, so this phone keeps its own.
            </p>}
            {safetyCopy ? <div data-restore-safety>
              <p className="meta" style={{ marginTop: 8, marginBottom: 8, overflowWrap: "anywhere" }}>
                A copy of what's here now was saved as {safetyCopy.name}. Check that it's in your downloads, then tap I HAVE THE COPY. Nothing is replaced until you do.
              </p>
              <a className="btn-secondary" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 44, marginBottom: 8, textDecoration: "none" }}
                href={safetyCopy.url} download={safetyCopy.name}>DOWNLOAD IT AGAIN</a>
            </div> : <p className="meta" style={{ marginTop: 8, marginBottom: 8 }}>
              A copy of what's here now downloads first, and nothing is replaced until you say you have it.
            </p>}
            <div style={{ display: "flex", gap: 8 }}>
              {safetyCopy
                ? <button className="btn-danger" style={{ flex: 1 }} disabled={busy || !copyArmed} onClick={() => void handleApplyRestore()}>I HAVE THE COPY</button>
                : <button className="btn-danger" style={{ flex: 1 }} disabled={busy} onClick={() => void handleConfirmRestore()}>
                CONFIRM REPLACE
              </button>}
              <button
                className="btn-secondary"
                style={{ flex: 1 }}
                disabled={busy}
                onClick={handleCancelRestore}
              >
                CANCEL
              </button>
            </div>
          </div>
        )}
        {status && <p role="status" className="meta" style={{ marginTop: 8 }}>{status}</p>}
          </div>
        </details>
      </section>
      </details>
  );

  const backToNights = view === "HISTORY" && nightsHistory;
  const backToReview = !backToNights && (returnToUnderstanding || (view === "HISTORY" && reviewHistory));
  const backToHealth = view === "HISTORY" && onReturnToHealth;
  const returnLabel = backToNights ? "BACK TO NIGHTS" : backToReview ? "BACK TO REVIEW" : backToHealth ? "BACK TO YOU"
    : reflectReturn ? REFLECT_BACK[reflectReturn] : onReturnToToday ? "BACK TO TODAY" : inYou ? "BACK TO YOU" : "BACK TO MORE";

  function leaveDestination() {
    if (backToNights) { setHistoryFocusDayId(null); setHistoryFocusEventId(null); setNightsHistory(false); setView("NIGHTS"); return; }
    if (backToReview) {
      if (reviewHistory) {
        setHistoryFocusDayId(null);
        setHistoryFocusEventId(null);
        setReviewHistory(false);
      }
      setView("REVIEW");
      return;
    }
    if (backToHealth) { backToHealth(); return; }
    if (reflectReturn) { setView(reflectReturn); return; }
    if (onReturnToToday) { onReturnToToday(); return; }
    setReviewHistory(false);
    reviewOrigin.current = null;
    setHistoryFocusDayId(null);
    setHistoryFocusEventId(null);
    if (searchReturn) { setSearchFocus(searchReturn); setSearchReturn(null); setView("SEARCH"); return; }
    setView("MENU");
  }

  const trainingPreferences = (
    <div className="equipment-row" data-rest-buzz-setting>
      <p className="tool-label" style={{ marginBottom: 4 }}>BUZZ WHEN REST ENDS</p>
      <p className="card-body" style={{ marginBottom: 8 }}>
        {restBuzz.enabled ? `On, ${restBuzz.strength === "LONG" ? "long" : "short"} buzz.` : "Off."}
      </p>
      <p className="meta" style={{ marginBottom: 8 }}>While TRAIN is open with the screen on.</p>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <button className="btn-secondary" aria-pressed={restBuzz.enabled} aria-label={`Buzz when rest ends: ${restBuzz.enabled ? "turn off" : "turn on"}`}
          onClick={() => updateRestBuzz({ ...restBuzz, enabled: !restBuzz.enabled })}>
          {restBuzz.enabled ? "TURN OFF" : "TURN ON"}
        </button>
        {restBuzz.enabled && (
          // 16 px text and a 44 px target, like every MORE control (MORE-OPERATOR-001's readable-text check).
          <select aria-label="Buzz strength" value={restBuzz.strength} style={{ fontSize: 16, minHeight: 44 }}
            onChange={(e) => updateRestBuzz({ ...restBuzz, strength: e.target.value === "LONG" ? "LONG" : "SHORT" })}>
            <option value="SHORT">Short</option>
            <option value="LONG">Long</option>
          </select>
        )}
      </div>
      {/* GRAYSON-SET-TYPES-001: ADD DROP's step, 5 to 50%. */}
      <label className="meta" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 12 }}>Drop set: lighter by
        <select aria-label="Drop set step" value={dropStep} style={{ fontSize: 16, minHeight: 44 }}
          onChange={(e) => { const n = Number(e.target.value); setDropStepPercent(n); setDropStep(n); }}>
          {Array.from({ length: 10 }, (_, i) => (i + 1) * 5).map((n) => <option key={n} value={n}>{n}%</option>)}
        </select>
      </label>
    </div>
  );

  return (
    <div className={`screen more-operator${view === "REVIEW" ? " more-whole-picture" : ""}${view === "BATCOMPUTER" ? " more-batcomputer" : ""}${view === "LIFE" ? " more-whole-life" : ""}`}>
        <div hidden={view === "MENU"} className={view === "WEEKLY" ? "more-destination hud-legacy" : "more-destination"}>
          <button ref={backRef} type="button" className="btn-secondary more-return" onClick={leaveDestination}>{returnLabel}</button>
          <div hidden={view !== "DAILY_CONTROLS"}>{visited.has("DAILY_CONTROLS") && <DailyControls onReturnToFullTools={() => setDailyFocus(null)} commandFocus={dailyFocus} {...(onOpenShiftBrief ? { onOpenCave: onOpenShiftBrief } : {})} banners={dailyFocus === null ? dailyBanners : undefined} shiftHandoffRefreshKey={dailyRefreshKey} onWorkEnded={() => onDailyContextChanged?.()} onWorkContextChanged={() => onDailyContextChanged?.()} captureRequest={captureRequest} active={active && view === "DAILY_CONTROLS"} openToolsOnMount onOpenBody={(focus) => { onOpenDestination?.(focus ? { kind: "body", focus } : { kind: "workspace", tab: "BODY" }); }} onOpenTrain={() => { onOpenDestination?.({ kind: "workout" }); }} onOpenSystems={() => setView("SYSTEMS")} />}</div>
          {view === "SYSTEMS" && <><SystemsReadout active={active} refreshKey={systemsRefreshKey} onOpenMetric={onOpenMetric} onOpenCave={onOpenCave} /></>}
          {view === "BATCOMPUTER" && <BatcomputerScreen active={active} onInspectSources={() => setView("REVIEW")} onReturnToField={() => onReturnToField?.()} />}
          <div hidden={view !== "SNIPPETS"}>{visited.has("SNIPPETS") && <SnippetsScreen active={active && view === "SNIPPETS"} />}</div>
          <div hidden={view !== "FRICTION"}>{visited.has("FRICTION") && <><OperatorHeader destination="command">YOU // FRICTION</OperatorHeader><FrictionScreen active={active && view === "FRICTION"} /></>}</div>
          {view === "INSIDE" && <><OperatorHeader destination="command">YOU // INSIDE</OperatorHeader><InsideScreen active={active} /></>}
          <div hidden={view !== "AUTOMATIONS"}>{visited.has("AUTOMATIONS") && <><OperatorHeader destination="command">YOU // AUTOMATIONS</OperatorHeader><AutomationsScreen active={active && view === "AUTOMATIONS"} /></>}</div>
          <div hidden={view !== "PLAN"}>{visited.has("PLAN") && <PlanTodayScreen onOpenCapture={onOpenCapture ? openGuidedCapture : undefined} active={active && view === "PLAN"} listRequest={planListRequest} onOpen={(focus) => { setIntentFocus(focus); setView("INTENT"); }} />}</div>
          {view === "HISTORY" && <Opening><HistoryScreen active={active} requestKey={navigationRequest} focusDayId={historyFocusDayId} focusEventId={historyFocusEventId} /></Opening>}
          {view === "YEAR_REVIEW" && <>
            <OperatorHeader destination="body">Year review</OperatorHeader>
            <YearReviewView year={new Date().getFullYear()} openOnEntry />
          </>}
          {view === "SHOT_LOG" && <>
            <OperatorHeader destination="body">Shot log</OperatorHeader>
            <ShotLogSection onOpenSettings={() => { setView("MENU"); revealSection("SHOT_SETTINGS"); }} />
          </>}
          {/* GRAYSON-DAILY-CHECKS-001 (L16b): YOU › Daily checks. */}
          <div hidden={view !== "DAILY_CHECKS"}>{visited.has("DAILY_CHECKS") && <>
            <OperatorHeader destination="body">Daily checks</OperatorHeader>
            <DailyChecksScreen active={active && view === "DAILY_CHECKS"} onOpenEatingWindow={onOpenEatingWindow} onOpenDayLine={onOpenRoute} focusDay={dailyChecksFocus}
              onOpenHabits={() => { setLocalLifeTab({ tab: "Habits", key: Date.now() }); setView("LIFE"); }} />
          </>}</div>
          {view === "WEEKLY" && <WeeklyCheckInScreen calendarRequest={weeklyCalendar} openInterviewKey={reflectFocus?.focus === "INTERVIEW" ? reflectFocus.key : undefined} onOpenDelta={() => openReflect("DELTA")} onOpenPatterns={() => openReflect("PATTERNS")}
            onOpenPlanItem={(obligationId) => { setIntentFocus({ kind: "OBLIGATION", obligationId }); setView("INTENT"); setReflectReturn("WEEKLY"); }}
            onOpenWeekPlanner={() => { setPlanListRequest({ key: Date.now(), list: "week" }); setView("PLAN"); setReflectReturn("WEEKLY"); }}
            onOpenPlans={() => { setPlanListRequest({ key: Date.now(), list: "noDate" }); setView("PLAN"); setReflectReturn("WEEKLY"); }} />}
          {view === "REPORT" && <><OperatorHeader destination="command">AFTER ACTION REPORT</OperatorHeader><ReportView /></>}
          {view === "MIRROR" && <><OperatorHeader destination="command">MIRROR</OperatorHeader><MirrorView /></>}
          <div hidden={view !== "REVIEW"}>{visited.has("REVIEW") && <ReviewScreen monthlyRequest={monthlyRequest} active={active && view === "REVIEW"} onOpenDailyNote={reviewHandlers.openDailyNote} onOpenWeeklyInterview={reviewHandlers.openWeeklyInterview} understandingFocus={understandingFocus} destination={reviewDestination} {...(onReviewDestinationConsumed ? { onDestinationConsumed: reviewHandlers.destinationConsumed } : {})} onOpenUnderstandingSource={reviewHandlers.openSource} onOpenHistory={reviewHandlers.openHistory} onOpenNights={() => setView("NIGHTS")} />}</div>
          {view === "SEARCH" && <SearchScreen onSelectResult={handleSelectSearchResult} onRunCapability={runCapability} hiddenCapability={(entry) => "hiddenFeature" in entry && !hiddenFeatures[entry.hiddenFeature]}
            {...(inYou ? { findGo: (q: string) => [...capabilityMatchesFor(q), ...namedMatchesFor(q)], initialQuery: query, onQueryChange: setQuery, focusLabel: searchFocus } : {})} />}
          <div hidden={view !== "LIFE"}>{visited.has("LIFE") && <><OperatorHeader destination="command">YOU // LIFE</OperatorHeader><LifeScreen active={active && view === "LIFE"} startAtOverview tabRequest={localLifeTab ?? lifeTabRequest} onTask={(id) => { setIntentFocus({ kind: "OBLIGATION", obligationId: id }); setView("INTENT"); }} onNavigate={(destination) => {
            if (destination.kind === "more") setView(destination.view);
            else if (destination.kind === "section") { setView("MENU"); revealSection(destination.section); }
            else onOpenDestination?.(destination);
          }} /></>}</div>
          <div hidden={view !== "PEOPLE"}>{visited.has("PEOPLE") && <><OperatorHeader destination="command">YOU // PEOPLE</OperatorHeader><PeoplePanel active={active && view === "PEOPLE"} focusPerson={personFocus} /></>}</div>
          <div hidden={view !== "HOME"}>{visited.has("HOME") && <><OperatorHeader destination="command">YOU // HOME</OperatorHeader><HomePanel active={active && view === "HOME"} /></>}</div>
          <div hidden={view !== "ROUTINES"}>{visited.has("ROUTINES") && <><OperatorHeader destination="command">YOU // SHIFT ROUTINES</OperatorHeader><RoutinesPanel active={active && view === "ROUTINES"} /></>}</div>
          <div hidden={view !== "SAVED"}>{visited.has("SAVED") && <><OperatorHeader destination="command">YOU // SAVED</OperatorHeader><SavedInboxScreen active={active && view === "SAVED"} /></>}</div>
          <div hidden={view !== "DAILY_NOTE"}>{visited.has("DAILY_NOTE") && <><OperatorHeader destination="command">YOU // DAILY NOTE</OperatorHeader><DailyNoteScreen active={active && view === "DAILY_NOTE"} dayId={dailyNoteDayId} onOpenWeeklyInterview={() => openReflect("INTERVIEW")} onOpenPatterns={() => openReflect("PATTERNS")} onOpenDelta={() => openReflect("DELTA")} /></>}</div>
          <div hidden={view !== "COLLECTIONS"}>{visited.has("COLLECTIONS") && <><OperatorHeader destination="command">YOU // COLLECTIONS</OperatorHeader><CollectionsScreen active={active && view === "COLLECTIONS"} /></>}</div>
          <div hidden={view !== "HIGHLIGHTS"}>{visited.has("HIGHLIGHTS") && <><OperatorHeader destination="command">YOU // HIGHLIGHTS</OperatorHeader><HighlightsScreen active={active && view === "HIGHLIGHTS"} /></>}</div>
          <div hidden={view !== "MEMORY"}>{visited.has("MEMORY") && <><OperatorHeader destination="command">YOU // MEMORY</OperatorHeader><section className="memory-guided-entry" aria-labelledby="memory-guided-heading"><p className="section-label">NOT SURE WHAT TO ADD?</p><h2 id="memory-guided-heading">Let Delta ask one useful question.</h2><p className="meta">Answer one subject, review the exact understanding, then decide whether to save it.</p><button type="button" className="btn-secondary" onClick={() => { setView("MENU"); revealSection("GUIDE"); }}>TEACH DELTA A LITTLE</button></section><OperatorContextPanel active={active && view === "MEMORY"} /><WhatDeltaKnows active={active && view === "MEMORY"} focusId={memoryFocusId} onWhatDeltaReads={() => { const reads = document.querySelector<HTMLDetailsElement>("details.delta-reads"); if (reads) { reads.open = true; reads.scrollIntoView({ block: "start" }); reads.querySelector<HTMLElement>("summary")?.focus(); } }} /></>}</div>
          {view === "WORK_SCHEDULE" && <><OperatorHeader destination="command">YOU // WORK SCHEDULE</OperatorHeader><WorkScheduleScreen focusAlerts={focusAlerts} onOpenFamilyCalendar={inYou ? () => {
            setWeeklyCalendar({ key: Date.now(), panel: "Family calendar" });
            setView("WEEKLY");
          } : undefined} onOpenWorkRecord={() => setView("WORK_RECORD")} /></>}
          {/* GRAYSON-SHIFT-TIMELINE-001 slice C: YOU › NIGHTS. */}
          {view === "NIGHTS" && <><OperatorHeader destination="command">YOU // NIGHTS</OperatorHeader><NightsScreen active={active} onOpenDay={openNightDay} /></>}
          {view === "WORK_RECORD" && <><OperatorHeader destination="command">YOU // WORK RECORD</OperatorHeader><WorkRecordScreen active={active} focusId={workRecordFocus} onOpenSchedule={() => setView("WORK_SCHEDULE")} onOpenTrain={() => { onOpenDestination?.({ kind: "workspace", tab: "TRAIN" }); }} /></>}
          <div hidden={view !== "INTENT"}>{visited.has("INTENT") && <><OperatorHeader destination="command">YOU // MISSIONS & OBLIGATIONS</OperatorHeader><IntentScreen projectsRequest={projectsRequest} active={active && view === "INTENT"} navigationFocus={intentFocus} {...(intentFocus ? { initialFocus: intentFocus } : {})} /></>}</div>
          <div hidden={view !== "JOURNAL"}>{visited.has("JOURNAL") && <><OperatorHeader destination="command">YOU // DECISION JOURNAL</OperatorHeader><Opening><JournalScreen navigationEntryId={journalFocus} active={active && view === "JOURNAL"} {...(onOpenCapture ? { onOpenCapture: openGuidedCapture } : {})} /></Opening></>}</div>
          <div hidden={view !== "HEALTH_IMPORT"}>{visited.has("HEALTH_IMPORT") && <HealthImportScreen active={active && view === "HEALTH_IMPORT"} />}</div>

        </div>
      {/* Keep local settings/disclosures/drafts mounted while inspecting a destination. */}
      <div ref={menuRef} hidden={view !== "MENU"} className="more-control-center">
      {/* FIELD ALPHA Phase 4: identity zone quieted, same principle
          applied to TODAY/TRAIN/BODY — MORE is the SYSTEM surface, not a
          fifth destination competing for its own display title.
          SHELL-001: wrapped in .field-header, matching the identity
          treatment TODAY/TRAIN/BODY already carry — the same locked
          pilot "more" glyph MORE's own nav tab already uses, plus the
          closing structural rule, so all four destinations open the
          same way. No IA change: still the exact same MENU view, same
          heading text/class. */}
      {!inYou && <OperatorHeader destination="command" focusable>MORE</OperatorHeader>}
      {returnToUnderstanding && <button type="button" className="btn-secondary" onClick={() => setView("REVIEW")}>BACK TO REVIEW</button>}
      {/* MORE-HOME-001: MORE opens like YOUR LIFE — date, YOUR SYSTEMS., status cards, areas. NAV-001's
          Backup stays the first action. */}
      <SystemsHome
        inYou={inYou}
        active={active && view === "MENU"}
        refreshKey={daysSinceBackup ?? -1}
        areas={menuAreas}
        busy={busy}
        backup={backup}
        backupStatus={archiveStatus}
        onFileFallback={fileFallback ? () => void handleExportBackup() : undefined}
        onBackUp={() => void handleTopBackup()}
        onSearch={() => { const input = document.getElementById("command-query"); input?.scrollIntoView({ block: "center" }); input?.focus(); }}
        onArea={openArea}
        onGarmin={() => setView("HEALTH_IMPORT")}
        onSchedule={() => setView("WORK_SCHEDULE")}
        onWorkRecord={() => setView("WORK_RECORD")}
        onNights={() => setView("NIGHTS")}
        onDriveSettings={() => { openArea("Backup & recovery"); const auto = menuRef.current?.querySelector<HTMLDetailsElement>('details[data-panel="automatic-backups"]'); if (auto) { auto.open = true; auto.scrollIntoView({ block: "start" }); } }}
      />
      {/* YOU Layout A (Gavin, 2026-12-13, spec item 12): on YOU the header's search is the one search, so the
          "Find a screen or action" box and its results are gone there; what they found, the header search finds. */}
      {!inYou && <>
      <div className="command-search" role="search">
        <label htmlFor="command-query" className="visually-hidden">Find a screen or action</label>
        <Icon name="search" size={20} />
        <input id="command-query" className="command-search__input" type="search" value={query} placeholder="Find a screen or action"
          autoComplete="off" enterKeyHint="go"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter" && [...matches, ...namedMatches][0]) { event.preventDefault(); runCapability([...matches, ...namedMatches][0]!); } }} />
        {query && <button type="button" className="chip command-search__clear" aria-label="Clear search" onClick={() => { setQuery(""); document.getElementById("command-query")?.focus(); }}>CLEAR</button>}
      </div>
      {query.trim() && namedReadError && <p role="alert">Meals and exercises could not be read. <button className="btn-secondary" onClick={() => setNamedRetry((n) => n + 1)}>RETRY NAMES</button></p>}
      <p className="visually-hidden" aria-live="polite">{query.trim() ? (matches.length + namedMatches.length ? `${matches.length + namedMatches.length} ${matches.length + namedMatches.length === 1 ? "result" : "results"}` : "No results") : ""}</p>
      {query.trim() && (
        <div className="command-results" aria-label="Results">
          {matches.length === 0 && namedMatches.length === 0 && <p className="command-results__empty">Nothing called “{query.trim()}”. Try water, sleep, backup or schedule.</p>}
          {CAPABILITY_GROUPS.map((group) => {
            const entries = [...matches, ...namedMatches].filter((entry) => entry.group === group);
            if (!entries.length) return null;
            return <section key={group} aria-label={group}>
              <h2 className="section-label">{group}</h2>
              {entries.map((entry) => renderCapability(entry))}
            </section>;
          })}
          <button type="button" className="btn-secondary" onClick={() => setView("SEARCH")}>Search all records</button>
        </div>
      )}
      </>}
      <div hidden={!inYou && !!query.trim()}>
      {(favoriteCapabilities.length > 0 || recentCapabilities.length > 0) && <section className="more-library" aria-label="Favorites and recent">
        {favoriteCapabilities.length > 0 && <section aria-labelledby="more-favorites-heading">
          <h2 id="more-favorites-heading" className="tool-label">FAVORITES</h2>
          <div className="more-library__quick-list">{favoriteCapabilities.map((entry) => renderQuickCapability(entry, "favorite"))}</div>
        </section>}
        {recentCapabilities.length > 0 && <section aria-labelledby="more-recents-heading">
          <h2 id="more-recents-heading" className="tool-label">RECENT</h2>
          <div className="more-library__quick-list">{recentCapabilities.map((entry) => renderQuickCapability(entry, "recent"))}</div>
        </section>}
      </section>}
      {/* FIELD ALPHA Phase 4B: reorganized by functional meaning
          (OPERATIONS / RECORDS / SYSTEM) rather than historical screen
          order. OPERATIONS entries the operator navigates into
          (Missions & Obligations, Work Schedule, History) reuse
          CollapsibleRow — already established across TODAY/TRAIN as
          "a whole row is the disclosure control" — its onOpen callback
          doesn't care whether "opening" means an inline expand or a
          view-swap, so this is genuine reuse, not a forced fit. Backup/
          Archive/Restore are immediate actions, not navigation, so they
          use .equipment-row instead. */}
      {!inYou && backupPanel}

      {CAPABILITY_GROUPS.filter((group) => group !== "Backup & recovery" && group !== "Settings" && visibleCapabilities.some((entry) => entry.group === group)).map((group) => {
        const summary = COMMAND_GROUP_SUMMARY[group];
        const direct = inYou ? SYSTEM_CAPABILITIES.filter((entry) => entry.group === group && [
          "DELTA", "PATTERNS", "WEEKLY INTERVIEW", "MONTHLY REVIEW", "YEAR REVIEW",
          "PROJECTS", "PEOPLE", "HOME", "WORK RECORD", "NEXT 7", "NO DATE",
          "WORK CONTEXT", "MARK WORK ENDED", "END DAY", "CHECK IN", "SHIFT DOWN", "RESET",
          "MINIMUM DAY", "SMALL STEPS", "DRIVE HOME", "SHIFT CATCH-UP", "SHIFT CHANGE",
        ].includes(entry.label) && (!("hiddenFeature" in entry) || hiddenFeatures[entry.hiddenFeature])) : [];
        return <details className="command-group" key={group} data-area={group}>
          <summary className="disclosure-row command-group__control">
            <span className="command-group__name">{group}</span>
            <span className="command-group__hint">{summary.hint}</span>
          </summary>
          {visibleCapabilities.filter((entry) => entry.group === group).map((entry) => renderCapability(entry, true))}
          {direct.map((entry) => <button key={entry.label} type="button" className="btn-secondary" onClick={() => runCapability(entry)}>{entry.label}</button>)}
        </details>;
      })}

      {/* FIELD ALPHA Phase 4B/4H: RECORDS — historical/review-oriented,
          distinct from OPERATIONS above. History stays a clean single
          entry point per Phase 4H — no charts/trends/summaries added,
          none existed to preserve. */}


      {/* FIELD ALPHA Phase 4C: SYSTEM — BEYOND's own state, the first
          real proof of the SYSTEM STATE grammar outside TODAY/TRAIN's
          .status-strip. Reuses BODY's .instrument-cluster verbatim (a
          grid of independent glance-depth readings is exactly what this
          is) for the NORMAL-tier facts an operator would want at a
          glance; the raw counts and exact build timestamp are TECHNICAL
          DETAIL, not GLANCE content, so they move behind a <details> the
          same way TODAY's WHY panel already tucks away its own machinery
          — one tap from "what's the current state" to "what's actually
          in the database/build," never dumped as a permanent wall of
          numbers. No AVAILABLE ACTION or DEGRADED state is rendered here
          because none currently exists in the app (no update-check
          mechanism, no schema-incompatibility detector) — inventing one
          would be fabricated telemetry, which this checkpoint is
          explicitly forbidden from doing. The former "Data schema"/
          "Dexie" rows both showed the identical db.verno value on the
          same screen; collapsed into one SCHEMA reading.

          Factory Drop 02: APP/BUILD now come from src/app/buildInfo.ts,
          itself derived at build time from package.json's version and
          the actual git commit/timestamp (vite.config.ts's `define`) —
          not a second hand-typed literal. APP stays the deliberate,
          human-bumped release identity (see README's "Versions &
          lineage" for why its value is what it is); BUILD is the thing
          that actually answers "is this the current deployment," since a
          release number nobody remembers to bump can't. ENGINE is
          untouched — Engine architecture, out of scope this Drop, and
          already single-sourced from evaluate.ts's own exported
          constant. */}
      {/* DECLUTTER Drop 3 (owner ruling 2026-09-30): a Settings group.
          Nutrition Targets moved here from BODY; the SYSTEM readings moved
          inside Diagnostic detail so the main list stays short. */}
      <WelcomeSheet open={welcomeOpen} onClose={() => setWelcomeOpen(false)} onPlaceToStart={() => { setWelcomeOpen(false); revealSection("GUIDE"); }}
        returnFocusTo={() => document.getElementById("command-how-it-works")} />
      <details className="command-group" id="command-settings-panel" data-area="Settings"><summary className="disclosure-row command-group__control">
        <span className="command-group__name">Settings</span>
        <span className="command-group__hint">{COMMAND_GROUP_SUMMARY.Settings.hint}</span>
      </summary>
      {inYou && <section className="sys-hero-actions" aria-label="Back up my data">
        {/* Y2 (polish audit): the button had no style here (a plain white box); it takes the app's secondary style. */}
        <button id="command-back-up-now" type="button" className="btn-secondary" disabled={busy} onClick={() => void handleTopBackup()}>
          {backup.drive.on ? "Back up to Drive" : "Back up my data"}
        </button>
        {archiveStatus && <p role="status" className="sys-caption">{archiveStatus}</p>}
        {fileFallback && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void handleExportBackup()}>SAVE A FILE INSTEAD</button>}
      </section>}
      {/* GRAYSON-TAP-FIXES-001: the welcome again, the first row after Back up my data. */}
      <button id="command-how-it-works" type="button" className="btn-secondary" onClick={() => setWelcomeOpen(true)}>How this app works</button>
      {inYou && <button type="button" className="btn-secondary" onClick={() => { setFocusAlerts(true); setView("WORK_SCHEDULE"); }}>Alerts</button>}
      {visibleCapabilities.filter((entry) => entry.group === "Settings").map((entry) => renderCapability(entry, true))}
      <section className="operational-index-zone" aria-labelledby="settings-heading">
      <h2 id="settings-heading" className="section-label">Settings</h2>
      {/* Y4 (polish audit): FUEL sends him to Targets, so it comes first, not below Hidden features. */}
      <div id="command-nutrition-targets" tabIndex={-1}><NutritionTargetsSettings /></div>
      <details id="command-guide" className="more-inspection more-help">
        <summary>A place to start</summary>
        <GuidedOverview active={active && view === "MENU"} canOpenCapture={onOpenCapture !== undefined} onOpenMemory={() => setView("MEMORY")} onOpen={(destination) => {
          if (destination === "CAPTURE") openGuidedCapture();
          else { if (destination === "INTENT") setIntentFocus(null); setView(destination); }
        }} />
      </details>
      {/* GRAYSON-TODAY-CALM-001: TODAY's quiet lines (how many, order, which) and the after-shift rule. */}
      <details id="command-today-lines" className="more-inspection"><summary>TODAY</summary><TodayQuietSettings /></details>
      {/* GRAYSON-YOUR-NUMBERS-001 part 1: the numbers GRAYSON uses about him, his to change. */}
      <details id="command-your-numbers" className="more-inspection"><summary>Your numbers</summary><YourNumbersSettings /></details>
      <details id="command-voice" className="more-inspection"><summary>Voice</summary><VoiceSettings /></details>
      {/* GRAYSON-HOME-STRETCH-001 slice B: TRAIN's stretch suggestion and its windows. */}
      <details id="command-train-settings" className="more-inspection"><summary>Train</summary>{inYou && trainingPreferences}<StretchSuggestSettings /></details>
      <details id="command-hidden-features" className="more-inspection"><summary>Hidden features</summary>
        <p className="meta">These optional tools start hidden. Showing or hiding them never changes records or Engine guidance. This preference stays on this browser.</p>
        {([ ["minimumDay", "Minimum Day"], ["smallSteps", "Small Steps"], ["foodLookup", "Online food lookup"] ] as [HiddenFeature, string][]).map(([feature, label]) => <label key={feature} className="hidden-feature-choice">
          <input type="checkbox" checked={hiddenFeatures[feature]} onChange={(event) => setHiddenError(!setHiddenFeature(feature, event.target.checked))} />Show {label}
        </label>)}
        {hiddenError && <p role="alert">Preference could not be saved. Try again.</p>}
      </details>
      <div id="command-quit-tracker" tabIndex={-1}><QuitHabitSettings /></div>
      {/* GRAYSON-SHOT-LOG-001 L15a: off until he turns it on. */}
      <div id="command-shot-log" tabIndex={-1}><ShotLogSettings openRequest={shotSettingsRequest} label={inYou ? "Shot log settings" : "SHOT LOG"} /></div>
      <details id="command-time-capsule" className="more-inspection"><summary>Time capsule</summary><TimeCapsuleSettings /></details>
      {/* REMIND-001: on-device only — no account, no push service. Fires
          from a live check the next time you open BEYOND after your
          chosen hour, if you haven't checked in yet that day; it cannot
          wake the app in the background, and says so plainly rather than
          implying always-on delivery. */}
      <section className="operational-index-zone" aria-labelledby="reminders-heading">
        <h2 id="reminders-heading" tabIndex={-1} className="section-label">Reminders</h2>
        <div className="equipment-row">
          <p className="tool-label" style={{ marginBottom: 4 }}>DAILY CHECK-IN REMINDER</p>
          <p className="card-body" style={{ marginBottom: 8 }}>
            {reminderPreference.enabled ? `On, after ${formatReminderHour(reminderPreference.reminderHour)}.` : "Off."}
          </p>
          {/* DECLUTTER Drop 2: replaces the cut section intro's key fact. */}
          <p className="meta" style={{ marginBottom: 8 }}>Checked when you open BEYOND, not a push notification.</p>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            {/* LAUNCH POLISH (owner approval 2026-10-01): MORE has no single
                primary action, so routine settings don't wear red. */}
            <button
              className="btn-secondary"
              onClick={() => void handleToggleReminder()}
            >
              {reminderPreference.enabled ? "TURN OFF" : "TURN ON"}
            </button>
            {reminderPreference.enabled && (
              <select
                aria-label="Reminder hour"
                value={reminderPreference.reminderHour}
                onChange={(e) => handleChangeReminderHour(Number(e.target.value))}
              >
                {REMINDER_HOUR_OPTIONS.map((h) => (
                  <option key={h} value={h}>
                    {formatReminderHour(h)}
                  </option>
                ))}
              </select>
            )}
          </div>
          {reminderPermissionDenied && (
            <p className="meta" style={{ marginTop: 8 }}>
              Notification permission was denied. Enable notifications for BEYOND in your browser/device settings to
              use this.
            </p>
          )}
        </div>
        {!inYou && trainingPreferences}
      </section>


      {/* No machinery reveal here (2026-09-30, direct owner ruling): SYSTEM's
          diagnostics are plain technical readouts, so they expand inline
          only. TODAY/TRAIN's WHY disclosures keep the DEPTH-001 reveal. */}
      <div id="command-diagnostics">
      <WhyDisclosure summary="Diagnostic detail">
        <div style={{ marginTop: 8 }}>
          <div className="instrument-cluster">
            <div>
              <p className="meta" style={{ margin: 0 }}>APP</p>
              <p className="status-value">{APP_RELEASE}</p>
            </div>
            <div>
              <p className="meta" style={{ margin: 0 }}>BUILD</p>
              <p className="status-value">{BUILD_COMMIT}</p>
            </div>
            <div>
              <p className="meta" style={{ margin: 0 }}>ENGINE</p>
              <p className="status-value">{ENGINE_VERSION}</p>
            </div>
            <div>
              <p className="meta" style={{ margin: 0 }}>SCHEMA</p>
              <p className="status-value">{String(DATA_SCHEMA)}</p>
            </div>
            <div>
              <p className="meta" style={{ margin: 0 }}>ACTIVE DAY</p>
              <p className="status-value">{readState === "ready" ? (activeDayYes ? "YES" : "NO") : "UNKNOWN"}</p>
            </div>
          </div>
          <DiagRow label="Built" value={BUILD_TIME} />
          {readState === "loading" && <p role="status">Reading diagnostic information…</p>}
          {readState === "error" && <div><p role="alert">{readError} These readings are unavailable.</p><button type="button" className="btn-secondary" onClick={() => void refresh()}>RETRY READINGS</button></div>}
          {readState === "ready" && <>
          <DiagRow label="Days" value={String(days)} />
          <DiagRow label="Events" value={String(events)} />
          <DiagRow label="Recommendations" value={String(recommendations)} />
          {/* Intelligence Spine — I2 (controlled consumption proof,
              approved 2026-08-22): same TECHNICAL DETAIL tier as the raw
              counts above — a real, already-computed derived count, never
              fabricated telemetry (see this section's own doc comment
              above on that doctrine). Purely informational: no button, no
              accept/decline, nothing resembling a Recommendation. Safe
              when zero — indistinguishable in weight from every other
              reading here. */}
          <DiagRow label="Advisory notes" value={String(advisoryNotes.length)} />
          {advisoryNotes.length > 0 && (
            <div style={{ marginTop: 4 }}>
              {advisoryNotes.map((note) => (
                <p key={note.id} className="meta" style={{ margin: "2px 0" }}>{note.message}</p>
              ))}
            </div>
          )}
          {/* WORKOUT-ATOMICITY-001 (option A) and COMMAND-ATOMICITY-002: read-only
              count of saved records and events that disagree (workouts, days,
              check-ins, recommendations, missions, obligations, journal). Same
              technical-detail tier as the readings above; reports only,
              nothing here repairs history. */}
          <DiagRow label="Record mismatches" value={String(recordMismatches.length)} />
          {recordMismatches.length > 0 && (
            <div style={{ marginTop: 4 }}>
              {recordMismatches.map((mismatch, index) => (
                <p key={`${mismatch.area}-${mismatch.kind}-${mismatch.recordId}-${index}`} className="meta" style={{ margin: "2px 0" }}>{mismatch.message}</p>
              ))}
            </div>
          )}
          </>}
        </div>
      </WhyDisclosure>
      </div>
      </section>
      </details>
      {inYou && backupPanel}
      </div>
      </div>
    </div>
  );
}

function DiagRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0" }}>
      <span className="card-body" style={{ margin: 0 }}>{label}</span>
      <span>{value}</span>
    </div>
  );
}

function describeLastBackup(days: number | null): string {
  if (days === null) return "No backup on record yet.";
  if (days === 0) return "Last backup: today.";
  if (days === 1) return "Last backup: yesterday.";
  return `Last backup: ${days} days ago.`;
}

function isDatabaseClosedError(error: unknown): error is Error {
  return error instanceof Error && error.name === "DatabaseClosedError";
}
