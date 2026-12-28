import { useHiddenFeatures } from "../ui/hiddenFeatures";
// Their stylesheets stay in the start bundle: several define shared classes TODAY uses too
// (e.g. operator.css's command surfaces), so they must never wait for a lazy screen.
import "../ui/screens/train/operator.css";
import "../ui/screens/systems/systems.css";
import "../ui/screens/review/review.css";
import "../ui/screens/review/weightDetails.css";
import "../ui/screens/review/personalUnderstanding.css";
import "../ui/screens/health/healthImport.css";
import "../ui/screens/body/bodyProgress.css";
import "../ui/screens/today/reflect.css";
import "../ui/components/alfred.css";
import "../ui/screens/more/operator.css";
import { LogNavButton } from "../ui/components/QuickLogRow";
import { RecordSheets } from "../ui/components/RecordSheets";
import type { RecordCorrectionRequest, RecordSheetTarget } from "../ui/recordSheets";
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { watchForUpdates } from "./swUpdateCheck";
import { importBridgeFiles, type HealthSyncResult } from "../application/healthSync";
import { takeSharedHealthFiles } from "../ui/screens/health/sharedHealthFiles";
import { GarminSyncLine } from "../ui/components/GarminSyncLine";
import { markGarminSyncRequested, takeGarminSyncRequest } from "../ui/healthSyncRequest";
import { HELPER_SYNC_URL, SyncGarminLink, bridgeSyncUrl, isAndroid, recordSyncSent } from "../ui/screens/today/MeasuredSheet";
import { markBridgeOutdated } from "../ui/bridgeHandoff";
import { takeBridgeTapsFromUrl } from "../ui/bridgeTaps";
import type { HealthEvidenceRequest, HealthHistoryDestination } from "../application/healthRecordQueries";
import type { InsightMetric } from "../application/bodyInsightsQueries";
import { readBootPhase } from "../ui/screens/today/bootMode";
import { PresenceContext, readPresence, type Presence } from "../ui/presence";
import { TodayScreen } from "../ui/screens/today/TodayScreen";
import type { TrainDestination } from "../ui/screens/train/TrainScreen";
import type { MoreView } from "../ui/screens/more/MoreScreen";
import { FrictionSheet } from "../ui/components/FrictionSheet";
import { BodyScreen } from "../ui/screens/body/BodyScreen"; // shared with TODAY already, so splitting it saves nothing
// BUNDLE-002: TRAIN and MORE load on first visit, so the start bundle stays well under the
// 2 MiB offline precache limit as BEYOND grows. Each is precached as its own file, so offline still works.
const TrainScreen = lazy(() => import("../ui/screens/train/TrainScreen").then((m) => ({ default: m.TrainScreen })));
const MoreScreen = lazy(() => import("../ui/screens/more/MoreScreen").then((m) => ({ default: m.MoreScreen })));
// Fetch them quietly once TODAY has settled, so the first tap on TRAIN or MORE is instant.
export function preloadLazyScreens() { void import("../ui/screens/train/TrainScreen"); void import("../ui/screens/more/MoreScreen"); }
if (typeof window !== "undefined") window.setTimeout(preloadLazyScreens, 2000);
// DRIVE-HOME-001: the hands-free screen loads only when opened.
const DriveHome = lazy(() => import("../ui/components/DriveHome").then((m) => ({ default: m.DriveHome })));
import { DRIVE_HOME_EVENT } from "../ui/driveHomeEvent";
import { INSIDE_OPEN_EVENT, openInside, parseInsideShortcut } from "../ui/insideNav";
import { OPEN_RECORD_EVENT, type OpenRecordTarget } from "../ui/openRecordEvent";
const TabLoading = () => <p className="meta" role="status">Loading…</p>;
import type { WholePictureDestination } from "../ui/screens/review/WholePicture";
import { Icon, type IconName } from "../ui/icons/Icon";
import { RootErrorBoundary } from "../ui/components/RootErrorBoundary";
import { CcIcon } from "../ui/cc/ccIcons";
import { HeaderSearchContext, HeaderAlfredContext, EmblemContext, StealthToggleContext } from "../ui/components/OperatorHeader";
import { ASK_ALFRED_EVENT, DO_IN_BEYOND_EVENT, FIND_FOOD_EVENT, AlfredSheet } from "../ui/components/AlfredSheet";
import { EDIT_MEAL_EVENT, type EditMealDraft } from "../ui/components/MealCardExtras";
import { AlfredBrief } from "../ui/components/AlfredBrief";
import { AlfredWeek } from "../ui/components/AlfredWeek";
import { StealthOverlay } from "../ui/components/StealthOverlay";
import { getStealth, setStealth } from "../application/stealthQueries";
import { BackupDueLine } from "../ui/components/BackupDueLine";
import { NotesSweep } from "../ui/components/NotesSweep";
import { TimeCapsuleOpened } from "../ui/components/TimeCapsuleOpened";
import { ReportReadyLine } from "../ui/components/ReportReadyLine";
import { getActiveWorkoutSession, getPerformedSets } from "../application/trainQueries";
import { maybeSendCheckInReminder } from "../application/checkInReminderQueries";
import { performDueDayRollover, subscribeToDayRollover } from "../application/commands";
import { nextRolloverBoundaryAfter, workoutHoldsRollover } from "../engine/dayRollover";
import { getNextDayRolloverCheckAt } from "../application/dayRolloverQueries";
import { parseShortcut, type BodyFocus } from "../ui/shortcuts";
import { positionPrimaryDestination, positionRevealedSurface } from "../ui/navigationPosition";
import { VisionMode } from "../ui/vision/VisionMode";
import type { CaveRequest, CaveTab } from "../ui/screens/systems/CaveVitals";
import type { CaveVitalId } from "../application/caveVitals";
import { SessionDraftProvider, useHasSessionDrafts } from "../ui/sessionDrafts";
import type { IntentFocus } from "../ui/screens/more/IntentScreen";
import type { CommandSection, SystemDestination } from "../ui/systemCatalog";
import { SnippetExpander } from "../ui/components/SnippetExpander";
import { WelcomeSheet } from "../ui/components/WelcomeSheet";
import { whenBootDone } from "../ui/components/BootSequence";
import { markWelcomeSeen, welcomeDue } from "../ui/welcome";
import { useShiftBySchedule } from "../ui/hooks/useShiftBySchedule";

// BODY and COMMAND stay valid in saved navigation. Both belong to the visible YOU tab.
type Tab = "TODAY" | "FUEL" | "TRAIN" | "BODY" | "COMMAND";
const TAB_LABEL: Record<Tab, string> = { TODAY: "TODAY", FUEL: "FUEL", TRAIN: "TRAIN", BODY: "YOU", COMMAND: "YOU" };
function workspaceSelector(tab: Tab) {
  return tab === "BODY" || tab === "COMMAND" ? "#workspace-BODY, #workspace-COMMAND" : `#workspace-${tab}`;
}
const CC_TAB_ICON = { TODAY: CcIcon.today, FUEL: CcIcon.meal, TRAIN: CcIcon.train, BODY: CcIcon.body };

/**
 * Harvest Checkpoint 0 (PWA update safety): registerType is "prompt" and
 * injectRegister is null (vite.config.ts) — nothing auto-reloads an open
 * tab. This hook is the ONLY thing that registers the service worker now,
 * and needRefresh only flips true once a new version has finished
 * installing in the background; the user decides when (if ever) to apply
 * it. Deliberately no UI for offlineReady — that's not an interruption
 * risk and the checkpoint doesn't ask for that toast.
 */
function AppUpdateBanner() {
  const hasDrafts = useHasSessionDrafts();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    // PWA-001: a resumed app checks for a new version too (see swUpdateCheck.ts). Registered once per page load.
    onRegisteredSW(_url, registration) { if (registration) watchForUpdates(registration); },
  });

  if (!needRefresh) return null;

  return (
    <div
      className="card card--action fade-in"
      style={{
        position: "fixed",
        left: "var(--gutter)",
        right: "var(--gutter)",
        // Harvest Checkpoint 7 (phone hardening): index.html sets
        // viewport-fit=cover for edge-to-edge display, which requires
        // respecting env(safe-area-inset-*) wherever content sits near a
        // screen edge — otherwise a device with a home-indicator/gesture
        // inset (bottom) renders this UNDER it. calc() with an env()
        // fallback is a no-op (adds 0px) on any device without one.
        bottom: "calc(76px + env(safe-area-inset-bottom, 0px))",
        zIndex: 50,
        marginBottom: 0,
        maxWidth: 480 - 24,
        marginInline: "auto",
      }}
    >
      {/* SHELL-001: .eyebrow is reserved for a screen's own IDENTITY
          (locked, Suit Layer 01) — this is a system notification, not an
          identity label, so it uses the same neutral .tool-label every
          other utility surface's own header does. */}
      <p className="tool-label" style={{ marginBottom: 4 }}>SYSTEM UPDATE READY</p>
      <p className="card-body" style={{ marginBottom: 12 }}>
        A newer version of BEYOND is available. Saved records are kept. Updating reloads the app; finish any unsaved input first.
      </p>
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn-primary" style={{ flex: 1 }} onClick={() => { if (!hasDrafts || window.confirm("Updating reloads BEYOND and clears unfinished input. Update now?")) void updateServiceWorker(true); }}>
          UPDATE NOW
        </button>
        <button className="btn-secondary" style={{ flex: 1 }} onClick={() => setNeedRefresh(false)}>
          LATER
        </button>
      </div>
    </div>
  );
}

/** Fire just after the boundary, so the rollover check sees it as elapsed. */
const ROLLOVER_TIMER_MARGIN_MS = 1000;

/** CAVE-DATA D1: counts cave requests across App mounts, so DATA opens each one once. */
let caveRequests = 0;

export function App() {
  return <SessionDraftProvider><VisionMode /><AppWorkspaces /></SessionDraftProvider>;
}

function AppWorkspaces() {
  const hiddenFeatures = useHiddenFeatures();
  // Drop 7: a home-screen shortcut (?go=…) opens BODY at the right control.
  // Read once, then dropped from the URL so a reload doesn't repeat it.
  const [shortcut] = useState(() => parseShortcut(window.location.search));
  // GARMIN-002 SEND TO BEYOND: the service worker parks shared Health Bridge files and opens ?share=health.
  const [sharedHealth] = useState(() => new URLSearchParams(window.location.search).get("share") === "health");
  const [sharedInbox] = useState(() => new URLSearchParams(window.location.search).get("share") === "inbox");
  // SYNC-002: files sent back right after SYNC GARMIN import straight away and land on TODAY.
  // ALFRED-001: the man in the chair, from the header or LOG.
  // BRIDGE-MOMENTS-001: the Bridge's "Shift's done" notification opens BEYOND on ?alfred=debrief.
  const [alfredLaunch] = useState(() => new URLSearchParams(window.location.search).get("alfred"));
  // GRAYSON-WINDOW-ALERT-001: the "Eating window open" notification opens BEYOND on ?alfred=meal, Delta ready for the meal.
  const [alfredOpen, setAlfredOpen] = useState(alfredLaunch === "debrief" || alfredLaunch === "meal");
  const [driveOpen, setDriveOpen] = useState(false);
  useEffect(() => { const open = () => setDriveOpen(true); window.addEventListener(DRIVE_HOME_EVENT, open); return () => window.removeEventListener(DRIVE_HOME_EVENT, open); }, []);
  // CONNECT-002: a tapped link opens where its record lives.
  const [dailyNoteDayId, setDailyNoteDayId] = useState<string | null>(null);
  // L16h: Daily checks opened on one BEYOND day's lived day (TODAY's "Log the night"); the key repeats a request.
  const [dailyChecksFocus, setDailyChecksFocus] = useState<{ dayId: string; key: number } | null>(null);
  const [personFocus, setPersonFocus] = useState<string | null>(null);
  const [workRecordFocus, setWorkRecordFocus] = useState<string | null>(null);
  const openRecordRef = useRef<(target: OpenRecordTarget) => void>(() => {});
  openRecordRef.current = (target) => {
    if (target.kind === "TASK") openMore("INTENT", { kind: "OBLIGATION", obligationId: target.id });
    else if (target.kind === "PROJECT") openMore("INTENT");
    else if (target.kind === "DAY") { if (openMore("DAILY_NOTE")) setDailyNoteDayId(target.id); }
    else if (target.kind === "PERSON") { if (openMore("PEOPLE")) setPersonFocus(target.id); }
    else if (target.kind === "JOURNAL") openMore("JOURNAL");
    else if (target.kind === "WORK_RECORD") { if (openMore("WORK_RECORD")) setWorkRecordFocus(target.id); }
    else if (target.kind === "MEMORY") { if (openMore("MEMORY", null, false)) setMemoryFocusId(target.id); }
    else openMore("HIGHLIGHTS");
  };
  useEffect(() => { const open = (e: Event) => openRecordRef.current((e as CustomEvent<OpenRecordTarget>).detail); window.addEventListener(OPEN_RECORD_EVENT, open); return () => window.removeEventListener(OPEN_RECORD_EVENT, open); }, []);
  const [alfredDraft, setAlfredDraft] = useState<{ key: number; text: string; send?: boolean } | undefined>(alfredLaunch === "debrief" ? { key: 1, text: "Shift debrief: " } : alfredLaunch === "meal" ? { key: 1, text: "I ate " } : undefined);
  useEffect(() => {
    if (!alfredLaunch) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("alfred");
    window.history.replaceState(null, "", url.toString());
  }, [alfredLaunch]);
  useEffect(() => {
    const onAsk = (e: Event) => { setAlfredDraft((d) => ({ key: (d?.key ?? 0) + 1, text: (e as CustomEvent<string>).detail })); setAlfredOpen(true); };
    const onDo = (e: Event) => { setAlfredDraft((d) => ({ key: (d?.key ?? 0) + 1, text: (e as CustomEvent<string>).detail, send: true })); setAlfredOpen(true); };
    window.addEventListener(ASK_ALFRED_EVENT, onAsk); window.addEventListener(DO_IN_BEYOND_EVENT, onDo);
    return () => { window.removeEventListener(ASK_ALFRED_EVENT, onAsk); window.removeEventListener(DO_IN_BEYOND_EVENT, onDo); };
  }, []);
  // GRAYSON-PLAN-FRESH-001: a Health Bridge too old for the plan link sends Chrome back on ?bridge=update; open
  // KEY MOMENT ALERTS (MORE → Work schedule), which says to update the Bridge.
  const [bridgeUpdate] = useState(() => new URLSearchParams(window.location.search).get("bridge") === "update");
  useEffect(() => {
    if (!bridgeUpdate) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("bridge");
    window.history.replaceState(null, "", url.toString());
    markBridgeOutdated();
    openMore("WORK_SCHEDULE");
  }, [bridgeUpdate]);
  // L16f: END FAST / CLOSE WINDOW tapped on Health Bridge's lock screen timer arrive on ?bm=; TODAY's card says what was saved.
  useEffect(() => { void takeBridgeTapsFromUrl(); }, []);
  const [oneTapSync] = useState(() => sharedHealth && takeGarminSyncRequest());
  // SYNC-002: the SYNC GARMIN home-screen shortcut (?go=sync) remembers the request and opens the Bridge.
  const [syncShortcut] = useState(() => new URLSearchParams(window.location.search).get("go") === "sync" && isAndroid());
  const [garminSync, setGarminSync] = useState<"syncing" | { result: HealthSyncResult } | { error: string } | null>(oneTapSync ? "syncing" : null);
  // SHORTCUTS-001: START WORKOUT opens TRAIN; the others open BODY.
  const [tab, setTab] = useState<Tab>(() => ((sharedHealth && !oneTapSync) || sharedInbox ? "COMMAND" : shortcut === "workout" ? "TRAIN" : "TODAY"));
  const tabRef = useRef(tab);
  tabRef.current = tab;
  // Screen instances are session-local. Hiding a destination never discards its forms.
  const [visited, setVisited] = useState(() => new Set<Tab>([tab]));
  // A direct TRAIN/BODY launch has no TODAY yet to publish the effective suit.
  // Read the same phase/pin without writing any domain state. Once TODAY mounts,
  // its live state owns the tokens; an obsolete startup read cannot overwrite it.
  const todayVisited = visited.has("TODAY");
  useEffect(() => {
    if (todayVisited) return;
    let current = true;
    let generation = 0;
    async function refreshSuit() {
      const request = ++generation;
      try {
        const phase = await readBootPhase();
        if (current && request === generation) document.documentElement.dataset.suitMode = phase ?? "UNSET";
      } catch { /* Keep operation available if the optional presentation read fails. */ }
    }
    const firstBoundary = nextRolloverBoundaryAfter(new Date());
    void refreshSuit();
    const timer = window.setInterval(() => void refreshSuit(), 60_000);
    // A direct shortcut can keep TODAY unmounted while a workout defers rollover.
    let boundaryTimer: ReturnType<typeof setTimeout>;
    function armBoundary(boundary = nextRolloverBoundaryAfter(new Date())) {
      boundaryTimer = setTimeout(() => {
        // An early callback must keep the same deadline, not skip to tomorrow.
        if (Date.now() < boundary.getTime()) { armBoundary(boundary); return; }
        void refreshSuit(); armBoundary();
      }, Math.max(1, boundary.getTime() - Date.now()));
    }
    armBoundary(firstBoundary);
    const resume = () => {
      if (document.visibilityState !== "visible") return;
      void refreshSuit();
      clearTimeout(boundaryTimer); armBoundary();
    };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pageshow", resume);
    const unsubscribe = subscribeToDayRollover(() => void refreshSuit());
    return () => { current = false; window.clearInterval(timer); clearTimeout(boundaryTimer); document.removeEventListener("visibilitychange", resume); window.removeEventListener("pageshow", resume); unsubscribe(); };
  }, [todayVisited]);
  useEffect(() => () => { delete document.documentElement.dataset.suitMode; }, []);
  const [todayRefreshKey, setTodayRefreshKey] = useState(0);
  // PRESENCE-001: the shift-aware line under every other screen's title; re-read each minute and on change.
  const [presence, setPresence] = useState<Presence | null>(null);
  const [presenceTick, setPresenceTick] = useState(0);
  useEffect(() => { const t = window.setInterval(() => setPresenceTick((n) => n + 1), 60_000); return () => window.clearInterval(t); }, []);
  useEffect(() => { let live = true; void readPresence().then((p) => { if (live) setPresence(p); }, () => {}); return () => { live = false; }; }, [presenceTick, tab, todayRefreshKey]);
  // SUIT-001: stealth writes while BODY or SYSTEMS stays shown behind it; they re-read on this.
  const [stealthWrites, setStealthWrites] = useState(0);
  // SUIT-001: stealth hides the screen, not the data. It stays on across reloads until exited.
  const [stealthOn, setStealthOn] = useState(() => getStealth());
  const stealthOnRef = useRef(stealthOn);
  const restoreStealthFocus = useRef(false);
  function changeStealth(on: boolean) {
    if (on === stealthOnRef.current) return;
    stealthOnRef.current = on;
    restoreStealthFocus.current = !on;
    setStealth(on);
    setStealthOn(on);
    // Close any open sheet behind it; the screens and their drafts stay as they were.
    if (on) for (const dialog of document.querySelectorAll<HTMLDialogElement>("dialog[open]")) dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
  }
  useEffect(() => {
    if (stealthOn || !restoreStealthFocus.current) return;
    restoreStealthFocus.current = false;
    // React has removed inert before we return focus to the retained workspace.
    const frame = requestAnimationFrame(() => {
      const emblem = [...document.querySelectorAll<HTMLElement>(`:is(${workspaceSelector(tabRef.current)}) .operator-emblem`)].find((element) => element.getClientRects().length);
      emblem?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [stealthOn]);
  const [workEndedKey, setWorkEndedKey] = useState(0);
  // GRAYSON-SHIFT-TIMELINE-001: the shift starts and ends on his schedule when nothing was tapped; screens re-read when it does.
  useShiftBySchedule(() => { setWorkEndedKey((k) => k + 1); setTodayRefreshKey((k) => k + 1); });
  const [bodyFocus, setBodyFocus] = useState<BodyFocus | null>(null);
  const closingRecordSheet = useRef(false);
  const recordOrigin = useRef<HTMLElement | null>(null);
  const correctionKey = useRef(0);
  const [recordMealRequest, setRecordMealRequest] = useState<{ id?: string; query?: string; form?: EditMealDraft; page?: "scan" | "mealTools"; key: number } | null>(null);
  const [recordCorrection, setRecordCorrection] = useState<RecordCorrectionRequest | null>(null);
  const [pastMealDayId, setPastMealDayId] = useState<string>();
  const [recordSheet, setRecordSheet] = useState<RecordSheetTarget | null>(shortcut === "workout" ? null : shortcut);
  const [bodyRequest, setBodyRequest] = useState(0);
  const [healthEvidence, setHealthEvidence] = useState<HealthEvidenceRequest | null>(null);
  const [healthHistory, setHealthHistory] = useState<HealthHistoryDestination | null>(null);
  const [healthHistoryOrigin, setHealthHistoryOrigin] = useState(false);
  // Primary navigation to BODY ends a shortcut's focused view; a BODY re-tap also returns to the Daily Record.
  const [bodyOverviewRequest, setBodyOverviewRequest] = useState<{ key: number; retap: boolean }>({ key: 0, retap: false });
  const [mealOrigin, setMealOrigin] = useState<{ tab: Tab; scrollY: number; trigger: HTMLElement | null } | null>(null);

  const mealInFlight = useRef(false);
  const updateMealInFlight = useCallback((busy: boolean) => { mealInFlight.current = busy; }, []);

  const positions = useRef<Partial<Record<Tab, { scrollY: number; trigger: HTMLElement | null }>>>({});
  const navigation = useRef(0);
  const taskFocus = useRef<Partial<Record<Tab, HTMLElement>>>({});
  useEffect(() => {
    function rememberFocus(event: FocusEvent) {
      const element = event.target;
      if (!(element instanceof HTMLElement)) return;
      const pane = element.closest<HTMLElement>('[id^="workspace-"]');
      if (pane && element.closest(workspaceSelector(tabRef.current))) taskFocus.current[tabRef.current] = element;
    }
    document.addEventListener("focusin", rememberFocus);
    return () => document.removeEventListener("focusin", rememberFocus);
  }, []);
  useEffect(() => {
    let frame = 0;
    function revealWriting() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const element = document.activeElement;
        if (element instanceof HTMLElement && element.matches("input, textarea, select") && element.getClientRects().length) positionRevealedSurface(element);
      });
    }
    window.addEventListener("resize", revealWriting);
    window.visualViewport?.addEventListener("resize", revealWriting);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", revealWriting);
      window.visualViewport?.removeEventListener("resize", revealWriting);
    };
  }, []);
  const [todayToolsOpen, setTodayToolsOpen] = useState(false);
  const [captureRequest, setCaptureRequest] = useState(0);
  const [toolsRequest, setToolsRequest] = useState(0);
  const [captureOrigin, setCaptureOrigin] = useState<Tab | null>(null);
  const [moreRequest, setMoreRequest] = useState(0);
  const [lifeTabRequest, setLifeTabRequest] = useState<{ tab: "Habits"; key: number } | null>(null);
  /** CAVE-DATA D1: TODAY's bands and SYSTEMS rows open DATA's cave on a view; each request counts up across mounts. */
  const [caveRequest, setCaveRequest] = useState<CaveRequest | undefined>(undefined);
  const [memoryFocusId, setMemoryFocusId] = useState<string | null>(null);
  const [intentFocus, setIntentFocus] = useState<IntentFocus | null>(null);
  useEffect(() => {
    if (!shortcut) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("go");
    window.history.replaceState(null, "", url.toString());
  }, [shortcut]);
  // INSIDE-010: the FEEL and MY TOOLS icon shortcuts, and any screen's openInside(), open YOU · INSIDE.
  const [insideShortcut] = useState(() => parseInsideShortcut(window.location.search));
  useEffect(() => {
    // A named part (FEEL, MY TOOLS) takes focus itself on YOU · INSIDE; with none, the screen's heading does.
    const open = (event: Event) => { openMoreRef.current("INSIDE", (event as CustomEvent<string | null>).detail === null); };
    window.addEventListener(INSIDE_OPEN_EVENT, open);
    return () => window.removeEventListener(INSIDE_OPEN_EVENT, open);
  }, []);
  useEffect(() => {
    if (!insideShortcut) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("go");
    window.history.replaceState(null, "", url.toString());
    openInside(insideShortcut);
  }, [insideShortcut]);
  const [trainDestination, setTrainDestination] = useState<TrainDestination | null>(shortcut === "workout" ? "WORKOUT" : null);
  // FIND-001: a LIFT/PR search result opens TRAIN → RECORDS at that lift; the top-bar icon opens SEARCH.
  const [trainRecordsFocus, setTrainRecordsFocus] = useState<string | null>(null);
  const [coachDeltaRequest, setCoachDeltaRequest] = useState(0);
  const [commandSection, setCommandSection] = useState<CommandSection | null>(null);
  const [moreView, setMoreView] = useState<MoreView>(sharedHealth && !oneTapSync ? "HEALTH_IMPORT" : sharedInbox ? "SAVED" : "MENU");
  const [reviewDestination, setReviewDestination] = useState<{ key: number; view: WholePictureDestination } | null>(null);
  useEffect(() => {
    if (!sharedHealth && !sharedInbox) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("share");
    window.history.replaceState(null, "", url.toString());
  }, [sharedHealth, sharedInbox]);
  useEffect(() => {
    if (!syncShortcut) return;
    markGarminSyncRequested();
    // Chrome may hold an app launch that no tap started; the line on TODAY offers the same link to tap.
    void bridgeSyncUrl().then((url) => { try { recordSyncSent(url); window.location.assign(url); } catch { /* the line below stays */ } }, () => { try { window.location.assign(HELPER_SYNC_URL); } catch { /* the line below stays */ } });
  }, [syncShortcut]);
  useEffect(() => {
    if (!oneTapSync) return;
    let current = true;
    void takeSharedHealthFiles().then(async (files) => {
      if (!files.length) throw new Error("Nothing arrived from the Health Bridge.");
      const result = await importBridgeFiles(files);
      if (!current) return;
      setGarminSync({ result }); setTodayRefreshKey((key) => key + 1); setStealthWrites((key) => key + 1);
    }).catch((e: unknown) => { if (current) setGarminSync({ error: e instanceof Error ? e.message : "The files couldn't be read." }); });
    return () => { current = false; };
  }, [oneTapSync]);
  // SUIT-001: the readout was opened from TODAY's SYSTEMS line, so it offers the way back.
  const [commandTodayOrigin, setCommandTodayOrigin] = useState(false);
  const [continuityResolved, setContinuityResolved] = useState(false);

  useEffect(() => {
    let current = true;
    // DAY-ROLLOVER-001: runs before the workout-continuity read below, so
    // any screen's own first-mount getActiveDay() call already sees a
    // rolled-over day rather than a stale, already-closed one — same
    // "resolve real state before first render" shape this gate already
    // existed for. Best-effort, matching maybeSendCheckInReminder's own
    // posture just below: a failed rollover check must never trap the
    // operator on the loading surface, and simply leaves the day as it
    // was until the next opportunity (next app open, or after an
    // in-progress workout ends — see TrainScreen.tsx's own post-
    // completion call for that case, since this mount-time check alone
    // can't catch a boundary crossed while a workout is still running).
    void performDueDayRollover()
      .catch(() => {})
      .then(() =>
        getActiveWorkoutSession()
          .then(async (activeWorkout) => {
            // An explicit shortcut wins over workout continuity; the workout
            // stays active and TRAIN still resumes it when opened.
            if (!current || !activeWorkout || shortcut || insideShortcut) return;
            // REAL-DATA-001: only a workout in use takes the launch (the same 2-hour idle rule as the
            // 16:30 roll). An older one stays resumable from TRAIN and shows on TODAY as WORKOUT
            // STILL OPEN; it no longer opens BEYOND on TRAIN two days later.
            const sets = await getPerformedSets(activeWorkout.id);
            const lastActivityAt = sets.reduce((latest, set) => (set.recordedAt > latest ? set.recordedAt : latest), activeWorkout.startedAt);
            if (!current || !workoutHoldsRollover(new Date(lastActivityAt), new Date())) return;
            setTrainDestination("WORKOUT");
            setVisited((current) => new Set([...current, "TRAIN"]));
            setTab("TRAIN");
          })
          .catch(() => {
            // Continuity restoration is defensive. A failed local read must
            // not trap the operator on the loading surface; the existing root
            // error/recovery paths remain available from the normal app shell.
          }),
      )
      .finally(() => {
        if (current) setContinuityResolved(true);
      });
    return () => {
      current = false;
    };
  }, []);

  // GRAYSON-TAP-FIXES-001: the welcome, once per device, after the boot sequence, on a plain open only: never
  // over a resumed workout, a share-sheet entry, a ?go= shortcut, a Delta deep link or a restore.
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  useEffect(() => {
    if (!continuityResolved) return;
    const special = !!shortcut || sharedHealth || sharedInbox || !!alfredLaunch || bridgeUpdate || syncShortcut || tabRef.current !== "TODAY";
    if (special || !welcomeDue()) return;
    return whenBootDone(() => { markWelcomeSeen(); setWelcomeOpen(true); });
  }, [continuityResolved]);

  // REMIND-001: a best-effort, fire-and-forget check on every app mount —
  // idempotent per calendar day (maybeSendCheckInReminder's own
  // last-sent bookkeeping) and a no-op whenever the reminder preference
  // is disabled (the default), so this never surprises an operator who
  // hasn't opted in. Deliberately not re-checked on an interval while
  // the app stays open — this only ever fires on open/reload, a known,
  // honest limitation (see persistence/checkInReminder.ts's own doc
  // comment), not an attempt at true background delivery.
  useEffect(() => {
    void maybeSendCheckInReminder().catch(() => {
      // Never let a reminder-check failure affect the rest of the app.
    });
  }, []);

  /**
   * ROLLOVER-ON-RESUME (direct owner mission, 2026-09-21): the mount-time
   * gate above only ever runs once, on cold load — a PWA/tab that stays
   * backgrounded across 16:30 and is then simply brought back to the
   * foreground (no reload) would otherwise not see the boundary until
   * some other action happened to trigger a fresh getActiveDay() read.
   * Both `visibilitychange` and `pageshow` are listened for since a real
   * browser doesn't reliably fire only one of them for every resume path
   * (iOS/Safari's bfcache restores in particular lean on `pageshow`);
   * either firing while the page is actually visible re-checks. No UI
   * effect of its own — same fire-and-forget, best-effort posture as
   * every other call site — and performDueDayRollover's own in-flight
   * memoization (see its doc comment in application/commands.ts) makes
   * two overlapping resume events collapse into at most one real
   * rollover, never two.
   */
  useEffect(() => {
    function handleResume() {
      if (document.visibilityState !== "visible") return;
      void performDueDayRollover().catch(() => {
        // Best-effort, matching every other performDueDayRollover call
        // site — a failed check here has no visible effect either way.
      });
    }
    document.addEventListener("visibilitychange", handleResume);
    window.addEventListener("pageshow", handleResume);
    return () => {
      document.removeEventListener("visibilitychange", handleResume);
      window.removeEventListener("pageshow", handleResume);
    };
  }, []);

  /**
   * DROP 0 (stale numbers after the 16:30 roll): the resume listener above
   * only helps when the app was hidden. An app left open on screen across
   * 16:30 never fires it, so this also arms a timer for the next boundary
   * and re-checks when it fires, then re-arms. Re-armed on every return to
   * the foreground too, since a phone can suspend timers while the screen is
   * off. Screens re-read through useDayRolloverRefresh when a rollover
   * actually happens.
   */
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current = true;
    let generation = 0;
    async function arm() {
      const request = ++generation;
      clearTimeout(timer);
      const now = new Date();
      // Once 16:30 is held, wake at the workout's idle deadline instead of
      // tomorrow. New sets are rechecked atomically by the command, and a
      // held check then schedules the new deadline.
      const checkAt = await getNextDayRolloverCheckAt(now)
        .catch(() => new Date(now.getTime() + 30_000));
      if (!current || request !== generation) return;
      const delay = Math.max(1, checkAt.getTime() - Date.now() + ROLLOVER_TIMER_MARGIN_MS);
      timer = setTimeout(() => {
        void performDueDayRollover()
          .catch(() => {})
          .finally(() => { if (current && request === generation) void arm(); });
      }, delay);
    }
    function handleVisible() {
      if (document.visibilityState === "visible") void arm();
    }
    void arm();
    document.addEventListener("visibilitychange", handleVisible);
    return () => {
      current = false;
      generation += 1;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", handleVisible);
    };
  }, []);

  function rememberPosition() {
    const element = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    positions.current[tab] = { scrollY: window.scrollY, trigger: element?.closest(workspaceSelector(tab)) ? element : taskFocus.current[tab] ?? null };
  }

  /** L16b: Daily checks' Eating Window row: FUEL, with the Eating window section open and focused. */
  function openEatingWindow() {
    if (!canNavigate()) return;
    showTab("FUEL", false, false);
    let tries = 0;
    const reveal = () => {
      const panel = [...document.querySelectorAll<HTMLDetailsElement>("#workspace-FUEL details.eating-setup")].find((e) => e.getClientRects().length);
      if (!panel) { if (tries++ < 120) requestAnimationFrame(reveal); return; }
      panel.open = true;
      panel.scrollIntoView({ block: "start" });
      panel.querySelector<HTMLElement>("summary")?.focus({ preventScroll: true });
    };
    requestAnimationFrame(reveal);
  }

  function showTab(destination: Tab, restore = true, focus = true) {
    rememberPosition();
    setVisited((current) => new Set([...current, destination]));
    setTab(destination);
    const request = ++navigation.current;
    const position = restore ? positions.current[destination] : undefined;
    // Wait for the retained pane to become visible. A newer navigation owns position/focus.
    requestAnimationFrame(() => {
      if (request !== navigation.current || !focus) return;
      const selector = workspaceSelector(destination);
      const target = position?.trigger;
      if (target?.isConnected && target.closest(selector) && target.getClientRects().length) target.focus({ preventScroll: true });
      else {
        // BUNDLE-002: a lazily loaded screen's heading may arrive a few frames later on first visit.
        let tries = 0;
        const focusHeading = () => {
          if (request !== navigation.current) return;
          const heading = [...document.querySelectorAll<HTMLElement>(`:is(${selector}) h1`)].find((element) => element.getClientRects().length);
          if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
          else if (tries++ < 120) requestAnimationFrame(focusHeading);
        };
        focusHeading();
      }
      if (position) window.scrollTo({ top: position.scrollY, behavior: "instant" });
      else positionPrimaryDestination();
    });
  }

  // Session navigation only: retained panes keep their own drafts and query.
  // Browser Back/Forward restores the same destination without remounting it.
  const historyReady = useRef(false);
  const restoringHistory = useRef(false);
  useEffect(() => {
    const state = { beyondNavigation: true, tab, moreView, commandTodayOrigin };
    if (!historyReady.current) {
      window.history.replaceState(state, "");
      historyReady.current = true;
    } else if (restoringHistory.current) restoringHistory.current = false;
    else if (window.history.state?.tab !== tab || window.history.state?.moreView !== moreView) window.history.pushState(state, "");
  }, [tab, moreView, commandTodayOrigin]);
  useEffect(() => {
    function restore(event: PopStateEvent) {
      const state = event.state;
      if (closingRecordSheet.current) { closingRecordSheet.current = false; return; }
      if (recordSheet || state?.recordSheet) {
        if (mealInFlight.current) { window.history.forward(); return; }
        setPastMealDayId(state?.recordSheet === "meal" && typeof state.pastMealDayId === "string" ? state.pastMealDayId : undefined);
        setRecordSheet(state?.recordSheet ?? null);
        if (!state?.beyondNavigation || state.tab === tab) return;
        // Catalog food sheets live over FUEL, but Back closes the sheet to its original result.
        // For a forward entry the sheet supplies its own focus.
        restoringHistory.current = true;
        setMoreView(state.moreView);
        setMoreRequest((key) => key + 1);
        showTab(state.tab, true, !state.recordSheet);
        return;
      }
      // Retained panes must not leave a native modal in the top layer on Back.
      for (const dialog of document.querySelectorAll<HTMLDialogElement>("dialog[open]")) dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
      if (!state?.beyondNavigation || !["TODAY", "FUEL", "TRAIN", "BODY", "COMMAND"].includes(state.tab)) return;
      if (mealInFlight.current) { window.history.forward(); return; }
      const legacyLibrary = state.tab === "COMMAND" && state.moreView === "EXERCISE_LIBRARY";
      const legacyRoutines = state.tab === "COMMAND" && state.moreView === "CUSTOM_TEMPLATES";
      const destination: Tab = legacyLibrary || legacyRoutines ? "TRAIN" : state.tab;
      const view = destination === "BODY" || legacyLibrary || legacyRoutines ? "MENU" : state.moreView;
      restoringHistory.current = destination !== tab || view !== moreView;
      setCommandTodayOrigin(state.commandTodayOrigin === true);
      setCommandSection(null);
      if (view !== moreView) {
        setMoreView(view);
        setMoreRequest((key) => key + 1);
      }
      if (legacyLibrary || legacyRoutines) {
        setTrainRecordsFocus(null);
        setTrainDestination(legacyLibrary ? "LIBRARY" : "ROUTINES");
      }
      showTab(destination);
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [tab, moreView, recordSheet]);

  function canNavigate() { return !mealInFlight.current; }

  // INSIDE-010: the INSIDE_OPEN_EVENT listener is set once, so it reaches openMore through this ref.
  const openMoreRef = useRef<(view: MoreView, focusHeading: boolean) => boolean>(() => false);
  openMoreRef.current = (view, focusHeading) => openMore(view, null, focusHeading);
  function openMore(view: MoreView, focus: IntentFocus | null = null, focusHeading = true, section: CommandSection | null = null) {
    if (!canNavigate()) return false;
    setCommandTodayOrigin(tab === "TODAY" && view !== "MENU");
    setHealthHistoryOrigin(false); setHealthHistory(null);
    setIntentFocus(focus); setMemoryFocusId(null); setDailyNoteDayId(null); setPersonFocus(null); setWorkRecordFocus(null); setDailyChecksFocus(null);
    setCommandSection(section);
    setMoreView(view);
    setMoreRequest((key) => key + 1);
    showTab("COMMAND", false);
    const request = navigation.current;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (request !== navigation.current || !focusHeading) return;
      const heading = [...document.querySelectorAll<HTMLElement>("#workspace-COMMAND h1")].find((element) => element.getClientRects().length);
      if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
    }));
    return true;
  }

  function openDataReview(view: WholePictureDestination) {
    if (!canNavigate()) return false;
    setReviewDestination((current) => ({ key: (current?.key ?? 0) + 1, view }));
    return openMore("REVIEW", null, false);
  }

  function openTrain(destination: TrainDestination) {
    if (!canNavigate()) return false;
    setTrainRecordsFocus(null);
    setTrainDestination(destination);
    showTab("TRAIN", false);
    return true;
  }

  function showYouHealth(restore = false, focus = true) {
    setCommandSection(null);
    setMoreView("MENU");
    setMoreRequest((key) => key + 1);
    showTab("BODY", restore, focus);
  }

  function openPrimaryTab(destination: Tab) {
    if (!canNavigate()) return false;
    setHealthHistoryOrigin(false); setHealthEvidence(null);
    // PR #228 review R2: a Capture return belongs to that Capture visit only.
    setCaptureOrigin(null);
    if (destination === "BODY") {
      // A shortcut's focused view and its return belong to that shortcut visit only.
      // BODY keeps every unsaved input; only the presentation goes back to the Daily Record.
      setMealOrigin(null);
      setBodyFocus(null);
      setBodyOverviewRequest(({ key }) => ({ key: key + 1, retap: true }));
    }
    if (destination === "BODY") showYouHealth();
    else showTab(destination, destination !== tab);
    return true;
  }

  function openRecordSheet(target: RecordSheetTarget, mealDayId?: string, homeTab?: "FUEL") {
    if (!canNavigate()) return;
    if (!recordSheet) recordOrigin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (target !== "record") setRecordCorrection(null);
    const pastDayId = target === "meal" ? mealDayId : undefined;
    setPastMealDayId(pastDayId);
    const movesTab = !!homeTab && tab !== homeTab;
    if (movesTab) showTab(homeTab, false, false);
    const next = { ...window.history.state, ...(movesTab ? { tab: homeTab, recordMovesTab: true } : {}), recordSheet: target, pastMealDayId: pastDayId };
    if (recordSheet) window.history.replaceState(next, "");
    else window.history.pushState(next, "");
    setRecordSheet(target);
  }
  function closeRecordSheet() {
    if (!canNavigate()) return;
    setPastMealDayId(undefined);
    setRecordSheet(null);
    if (window.history.state?.recordSheet) { closingRecordSheet.current = window.history.state.recordMovesTab !== true; window.history.back(); }
  }
  function leaveRecordSheet(action: () => void) {
    if (!canNavigate()) return;
    setPastMealDayId(undefined);
    setRecordSheet(null);
    window.history.replaceState({ ...window.history.state, recordSheet: null, recordMovesTab: undefined, pastMealDayId: undefined }, "");
    action();
  }

  function openBody(target?: BodyFocus) {
    if (!canNavigate()) return false;
    if (target) { openRecordSheet(target); return true; }
    setHealthEvidence(null); setHealthHistoryOrigin(false);
    if (tab !== "BODY") setMealOrigin({ tab, scrollY: window.scrollY, trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null });
    setBodyFocus(target ?? null);
    setBodyRequest((key) => key + 1);
    showYouHealth();
    return true;
  }

  function openBodyEvidence(metric: InsightMetric) {
    if (!canNavigate()) return;
    setMealOrigin({ tab, scrollY: window.scrollY, trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null });
    setBodyFocus(null); setHealthEvidence((request) => ({ key: (request?.key ?? 0) + 1, metric }));
    setHealthHistoryOrigin(false); showYouHealth(false, false);
  }

  function openHealthHistory(destination: HealthHistoryDestination) {
    if (!canNavigate()) return;
    if (!openMore("HISTORY", null, false)) return;
    setHealthHistory(destination); setHealthHistoryOrigin(true);
  }

  function returnFromBody() {
    if (!canNavigate()) return;
    // The origin is used once; a later shortcut records a new one. No inputs are discarded.
    const destination = mealOrigin?.tab ?? "TODAY";
    if (mealOrigin) positions.current[destination] = { ...mealOrigin, trigger: mealOrigin.trigger?.isConnected
      ? mealOrigin.trigger : destination === "TODAY" ? document.querySelector<HTMLElement>(bodyFocus === "water" ? '[aria-label="Log water in DATA"]' : '[aria-label="Log a meal in DATA"]') : taskFocus.current[destination] ?? null };
    showTab(destination);
    setMealOrigin(null);
    setTodayRefreshKey((key) => key + 1);
  }

  // COMMAND-CENTER-001: COMMAND's search reaches every catalog destination (TODAY's SYSTEM dialog is retired).
  function openSystemDestination(destination: SystemDestination | { kind: "tools" }, fromDirectory = false): boolean {
    if (destination.kind === "record") {
      if (!canNavigate()) return false;
      setRecordMealRequest(destination.mealId ? { id: destination.mealId, key: ++correctionKey.current } : null);
      openRecordSheet(destination.target, undefined, fromDirectory ? "FUEL" : undefined); return true;
    }
    if (destination.kind === "exercise") { if (!openTrain("RECORDS")) return false; setTrainRecordsFocus(destination.exerciseId); return true; }
    if (destination.kind === "body") {
      if (fromDirectory && (destination.focus === "meal" || destination.focus === "water" || destination.focus === "foodLookup")) {
        if (!canNavigate()) return false;
        openRecordSheet(destination.focus, undefined, "FUEL");
        return true;
      }
      return openBody(destination.focus);
    }
    if (destination.kind === "workout") return openTrain("WORKOUT");
    // GRAYSON-TRAIN-HOME-001: MORE's ROUTINES · WORKOUTS is TRAIN's one routines list.
    if (destination.kind === "library") return openTrain("LIBRARY");
    if (destination.kind === "routines") return openTrain("ROUTINES");
    if (destination.kind === "workspace") return openPrimaryTab(destination.tab);
    if (destination.kind === "capture") { openCapture(); return true; }
    if (destination.kind === "stealth") { changeStealth(true); return true; }
    if (destination.kind === "drive") { setDriveOpen(true); return true; }
    if (destination.kind === "tools") return openMore("DAILY_CONTROLS");
    if (destination.kind === "more") return openMore(destination.view);
    return false;
  }

  /** CAVE-DATA D1 (Gavin, 2026-10-28, option A): the cave lives in DATA; open it there on a view. */
  function openCave(view: CaveTab, vital?: CaveVitalId) {
    if (!canNavigate()) return false;
    setHealthHistoryOrigin(false); setHealthEvidence(null); setMealOrigin(null); setBodyFocus(null);
    setCaveRequest({ key: ++caveRequests, tab: view, vital });
    showYouHealth(false, false);
    return true;
  }

  /** COMMAND-CENTER-001: the header emblem goes to TODAY's root, from anywhere. */
  function goTodayRoot() {
    if (!canNavigate()) return;
    setCaptureOrigin(null);
    setHealthHistoryOrigin(false);
    setHealthEvidence(null);
    showTab("TODAY", false);
  }

  // FREE-HELPER-002: the free helper hands an unknown food to MEAL's free search, not to a paid estimate.
  useEffect(() => {
    const find = (e: Event) => {
      const query = (e as CustomEvent<string>).detail;
      if (!query) return;
      setAlfredOpen(false);
      setRecordMealRequest({ query, key: ++correctionKey.current });
      openRecordSheet("meal");
    };
    // GRAYSON-MEAL-LOOKUP-001 default 4: a meal card's EDIT opens NEW MEAL prefilled from the card.
    const editCard = (e: Event) => {
      const form = (e as CustomEvent<EditMealDraft>).detail;
      if (!form) return;
      setAlfredOpen(false);
      setRecordMealRequest({ form, key: ++correctionKey.current });
      openRecordSheet("meal");
    };
    window.addEventListener(FIND_FOOD_EVENT, find);
    window.addEventListener(EDIT_MEAL_EVENT, editCard);
    return () => { window.removeEventListener(FIND_FOOD_EVENT, find); window.removeEventListener(EDIT_MEAL_EVENT, editCard); };
  });
  function openCapture() { openRecordSheet("note"); }

  if (!continuityResolved) {
    return (
      <main className="screen" aria-busy="true">
        <p className="meta" role="status">Restoring active operation…</p>
      </main>
    );
  }

  const you = tab === "BODY" || tab === "COMMAND";
  const youLanding = you && (tab === "BODY" || moreView === "MENU");
  const fuel = tab === "FUEL";

  return (
    <EmblemContext.Provider value={goTodayRoot}>
    <PresenceContext.Provider value={{ presence, openToday: goTodayRoot }}>
    <HeaderSearchContext.Provider value={() => { openMore("SEARCH"); }}>
    <HeaderAlfredContext.Provider value={() => setAlfredOpen(true)}>
      <SnippetExpander />
    <StealthToggleContext.Provider value={() => changeStealth(!stealthOnRef.current)}>
    {/* Everything behind stealth is inert: not focusable, not read, not tappable. */}
    <div inert={stealthOn} style={{ paddingBottom: "calc(64px + env(safe-area-inset-bottom, 0px))" }}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <main id="main-content" tabIndex={-1}>
        {visited.has("TODAY") && <div id="workspace-TODAY" className={tab === "TODAY" ? "tab-enter" : undefined} hidden={tab !== "TODAY"}>
          {/* TODAY shows its own mode and next action at full size, so it has no presence line. */}
          <PresenceContext.Provider value={null}>
          <RootErrorBoundary active={tab === "TODAY"}>
            <TodayScreen
              active={tab === "TODAY"}
              mealRefreshKey={todayRefreshKey}
              onReturnFromCapture={captureOrigin ? () => { showTab(captureOrigin); setCaptureOrigin(null); } : undefined}
              onWorkEnded={() => setWorkEndedKey((k) => k + 1)}
              onWorkContextChanged={() => setWorkEndedKey((k) => k + 1)}
              shiftHandoffRefreshKey={workEndedKey}
              onViewCommitments={(id) => openMore("INTENT", id ? { kind: "OBLIGATION", obligationId: id } : null)}
              onOpenPlan={() => openMore("PLAN")}
              onOpenLife={() => openMore("LIFE")}
              onOpenHabits={() => { if (openMore("LIFE")) setLifeTabRequest((r) => ({ tab: "Habits", key: (r?.key ?? 0) + 1 })); }}
              onOpenTrain={openTrain}
              openToolsOnMount={todayToolsOpen}
              onOpenBody={openBody}
              onOpenHealthEvidence={openBodyEvidence}
              onOpenRecord={(target) => openRecordSheet(target)}
              onOpenWeeklyReview={() => openMore("REVIEW")}
              onOpenCoach={(destination) => {
                if (destination === "TRAIN") openTrain("WORKOUT");
                else { openMore(destination === "JOURNAL" ? "JOURNAL" : destination === "WEEKLY" ? "WEEKLY" : "REVIEW"); if (destination === "DELTA") setCoachDeltaRequest((n) => n + 1); }
              }}
              onOpenSystems={() => { openMore("SYSTEMS"); }}
              onOpenBackup={() => { openMore("MENU", null, false, "BACKUP_ACTION"); }}
              onOpenCave={(tab) => { openCave(tab); }}
              onOpenDailyChecks={(dayId) => { if (openMore("DAILY_CHECKS", null, false)) setDailyChecksFocus((f) => ({ dayId, key: (f?.key ?? 0) + 1 })); }}
              toolsRequest={toolsRequest}
              brief={<AlfredBrief recessed active={tab === "TODAY" && !alfredOpen} refreshKey={`${todayRefreshKey}|${workEndedKey}`} onOpen={() => setAlfredOpen(true)} />}
              review={(onAvailable) => <AlfredWeek active={tab === "TODAY"} onAvailabilityChange={onAvailable} />}
              banners={garminSync ? <GarminSyncLine state={garminSync} onDismiss={() => setGarminSync(null)} />
                : syncShortcut ? <div className="backup-due" role="status"><div className="backup-due__row" style={{ justifyContent: "space-between" }}><p className="tool-label" style={{ margin: 0 }}>If the Bridge didn't open, tap</p><SyncGarminLink /></div></div> : undefined}
            />
          </RootErrorBoundary>
          </PresenceContext.Provider>
        </div>}
        {visited.has("TRAIN") && <div id="workspace-TRAIN" className={tab === "TRAIN" ? "tab-enter" : undefined} hidden={tab !== "TRAIN"}>
          <RootErrorBoundary active={tab === "TRAIN"}><Suspense fallback={<TabLoading />}><TrainScreen active={tab === "TRAIN"} destination={trainDestination} recordsFocus={trainRecordsFocus}
            onDestinationConsumed={() => setTrainDestination(null)} /></Suspense></RootErrorBoundary>
        </div>}
        {visited.has("FUEL") && <div id="workspace-FUEL" className={fuel ? "tab-enter" : undefined} hidden={!fuel}>
          <RootErrorBoundary active={fuel}><BodyScreen fuelOnly visible={fuel} refreshKey={stealthWrites}
            foodLookupEnabled={hiddenFeatures.foodLookup} onOpenFoodMetric={openBodyEvidence}
            onOpenMealPanel={(page) => { if (canNavigate()) { setRecordMealRequest({ page, key: ++correctionKey.current }); openRecordSheet("meal"); } }}
            onAddMealToDay={(id) => openRecordSheet("meal", id)}
            onOpenSavedMeal={(id) => { if (canNavigate()) { setRecordMealRequest({ id, key: ++correctionKey.current }); openRecordSheet("myMeals"); } }}
            onSearchAllFoods={(query) => { if (canNavigate()) { setRecordMealRequest({ query, key: ++correctionKey.current }); openRecordSheet("meal"); } }}
            onOpenNutritionTargets={() => openMore("MENU", null, false, "NUTRITION_TARGETS")}
            onOpenDailyChecks={() => openMore("DAILY_CHECKS", null, false)}
            onOpenRecord={(target) => openRecordSheet(target)} onMealJourneyInFlightChange={updateMealInFlight} /></RootErrorBoundary>
        </div>}
        {(visited.has("BODY") || visited.has("COMMAND")) && <div id="workspace-BODY" className={youLanding ? "tab-enter" : undefined} hidden={!youLanding}>
          <RootErrorBoundary active={youLanding}><BodyScreen overviewOnly onOpenShotLog={() => openMore("SHOT_LOG", null, false)} onOpenDailyChecks={() => openMore("DAILY_CHECKS", null, false)}
            onOpenWeekly={() => openMore("WEEKLY", null, false)} onAddMealToDay={(id) => openRecordSheet("meal", id)} onOpenTrainingRecords={() => openTrain("RECORDS")} onOpenReview={openDataReview} onEditRecord={(record, dayId) => { setRecordCorrection({ key: ++correctionKey.current, record, dayId }); openRecordSheet("record"); }} focus={bodyFocus} focusRequest={bodyRequest} overviewRequest={bodyOverviewRequest} caveRequest={caveRequest} visible={youLanding} refreshKey={stealthWrites}
            evidenceRequest={healthEvidence} onHealthHistory={openHealthHistory} onLogWeight={() => openRecordSheet("weight")} onOpenRecord={(target) => openRecordSheet(target)} onOpenLife={() => openMore("LIFE")} onOpenInside={() => openInside()}
            onReturnToToday={mealOrigin ? returnFromBody : undefined} returnLabel={mealOrigin ? `BACK TO ${TAB_LABEL[mealOrigin.tab]}` : "BACK TO TODAY"}
            onMealJourneyInFlightChange={updateMealInFlight} /></RootErrorBoundary>
        </div>}
        {(visited.has("COMMAND") || visited.has("BODY")) && <div id="workspace-COMMAND" className={tab === "COMMAND" ? "tab-enter" : undefined} hidden={!you}>
          <RootErrorBoundary active={you}><Suspense fallback={<TabLoading />}><MoreScreen inYou onOpenEatingWindow={openEatingWindow} onOpenShiftBrief={() => { openCave("brief"); }} onOpenRoute={() => { openCave("route"); }} coachDeltaRequest={coachDeltaRequest} lifeTabRequest={lifeTabRequest} onViewChange={(view) => {
            setMoreView(view);
            if (tab === "BODY" && view !== "MENU") {
              setVisited((current) => new Set([...current, "COMMAND"]));
              setTab("COMMAND");
            }
          }} active={you} sectionRequest={commandSection} initialView={moreView} navigationRequest={moreRequest} recordFocus={intentFocus} memoryFocusId={memoryFocusId} dailyNoteDayId={dailyNoteDayId} dailyChecksFocus={dailyChecksFocus} personFocus={personFocus} workRecordFocus={workRecordFocus} reviewDestination={reviewDestination}
            onReviewDestinationConsumed={(key) => setReviewDestination((current) => current?.key === key ? null : current)}
            historyDestination={healthHistory} onHistoryExit={() => setHealthHistoryOrigin(false)} onBackupChanged={() => setTodayRefreshKey((k) => k + 1)}
            onReturnToHealth={healthHistoryOrigin ? () => { setHealthHistoryOrigin(false); showYouHealth(true); } : undefined}
            onOpenCapture={openCapture} captureRequest={captureRequest} dailyRefreshKey={workEndedKey} onDailyContextChanged={() => setWorkEndedKey((key) => key + 1)} dailyBanners={<>
                <BackupDueLine onDriveBackedUp={() => setTodayRefreshKey((k) => k + 1)} />
                <NotesSweep refreshKey={workEndedKey} onSwept={() => setTodayRefreshKey((k) => k + 1)} />
                <TimeCapsuleOpened />
                <ReportReadyLine />
              </>}
            onOpenRecords={(exerciseId) => {
              if (!canNavigate()) return;
              setTrainDestination(null); setTrainRecordsFocus(exerciseId); showTab("TRAIN", false);
            }}
            onOpenMeal={() => openBody("meal")}
            onOpenMetric={openBodyEvidence}
            systemsRefreshKey={stealthWrites}
            onOpenCave={(vital) => { openCave("vitals", vital); }}
            onReturnToToday={commandTodayOrigin && moreView !== "MENU" ? () => { setCommandTodayOrigin(false); showTab("TODAY"); } : undefined}
            onReturnToField={() => { setCommandTodayOrigin(false); showTab("TODAY"); }}
            onOpenDestination={openSystemDestination} /></Suspense></RootErrorBoundary>
        </div>}
      </main>

      {driveOpen && <Suspense fallback={null}><DriveHome open onClose={() => setDriveOpen(false)} onSaved={() => { setTodayRefreshKey((key) => key + 1); setStealthWrites((key) => key + 1); }} /></Suspense>}
      <RecordSheets pastMealDayId={pastMealDayId} onAlfred={() => setAlfredOpen(true)} mealRequest={recordMealRequest} correctionRequest={recordCorrection} target={recordSheet} open={openRecordSheet} close={closeRecordSheet} onBusy={updateMealInFlight}
        onSaved={() => { setTodayRefreshKey((key) => key + 1); setStealthWrites((key) => key + 1); }}
        onHistory={(metric) => leaveRecordSheet(() => { openBodyEvidence(metric); setMealOrigin((origin) => origin ? { ...origin, trigger: recordOrigin.current } : null); })}
        onWorkout={() => leaveRecordSheet(() => openTrain("WORKOUT"))}
        onChecks={() => leaveRecordSheet(() => openMore("DAILY_CHECKS", null, false))}
        onNotes={() => leaveRecordSheet(() => { setCaptureRequest((key) => key + 1); openMore("DAILY_CONTROLS"); })} />
      <AppUpdateBanner />

      {/* SHELL-001: extracted from per-render inline style objects into
          named .shell-nav* classes (global.css) — same fixed position,
          same --surface-1 "Utility Belt" material (Suit Implementation
          01B, directive 8: a distinct material so the belt reads as its
          own fixed piece of equipment, not a transparent tab strip),
          same touch regions/labels/IA. Nothing about what App.test.tsx
          already locks in (44px touch targets, 700-weight selected
          cue, the red structural tick, aria-current) changed — only
          how it's expressed. */}
      {/* POLISH-002: the prototype's tab bar — a 2 px red top indicator on the current tab. */}
      <nav className="shell-nav cc-nav" aria-label="Primary">
        <div className="cc-nav-in">
          {(["TODAY", "FUEL", "LOG", "TRAIN", "BODY"] as const).map((t) => {
            // OWNER-GO-001 (Gavin: "Go"): LOG lives in the middle of the bottom bar, on every tab,
            // where either thumb reaches it and it covers nothing. It opens the same LOG sheet.
            if (t === "LOG") return (
              // P-LOG b: a tap still opens the sheet; a hold opens the quick row (Water, Weigh-in, Delta).
              <LogNavButton key="LOG" onOpen={() => openRecordSheet("log")} onWeighIn={() => openRecordSheet("weight")} onDelta={() => setAlfredOpen(true)}
                onSaved={() => { setTodayRefreshKey((key) => key + 1); setStealthWrites((key) => key + 1); }}>
                <span className="shell-nav__log-mark" aria-hidden="true">{CcIcon.plus()}</span>
                <span>LOG</span>
              </LogNavButton>
            );
            const TabIcon = CC_TAB_ICON[t];
            const current = t === "BODY" ? you : tab === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => openPrimaryTab(t)}
                aria-current={current ? "page" : undefined}
                className={`shell-nav__item${current ? " shell-nav__item--active" : ""}`}
              >
                <TabIcon />
                <span>{TAB_LABEL[t]}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
    {stealthOn && <StealthOverlay onExit={() => changeStealth(false)} onLogged={() => { setTodayRefreshKey((key) => key + 1); setStealthWrites((n) => n + 1); }} />}
    </StealthToggleContext.Provider>
<<<<<<< HEAD
    <AlfredSheet open={alfredOpen} onClose={() => { setAlfredOpen(false); setAlfredDraft(undefined); }} onSaved={() => { setTodayRefreshKey((key) => key + 1); setStealthWrites((key) => key + 1); setWorkEndedKey((key) => key + 1); }} onOpenTrain={() => { openTrain("WORKOUT"); }} onOpenTonight={() => { showTab("TODAY", false); }} onOpenRecord={(source) => {
=======
    {/* GRAYSON-FRICTION-001: the one FRICTION sheet, with the screen he was on. */}
    <FrictionSheet screen={frictionScreen(tab, moreView)} />
    <AlfredSheet open={alfredOpen} onClose={() => { setAlfredOpen(false); setAlfredDraft(undefined); }} onSaved={() => { setTodayRefreshKey((key) => key + 1); setStealthWrites((key) => key + 1); setWorkEndedKey((key) => key + 1); }} onOpenTrain={() => { openTrain("WORKOUT"); }} onOpenRecord={(source) => {
>>>>>>> origin/master
      const opened = source.kind === "MISSION" ? openMore("INTENT", { kind: "MISSION", missionId: source.id })
        : source.kind === "OBLIGATION" ? openMore("INTENT", { kind: "OBLIGATION", obligationId: source.id })
        : (source.kind === "MEMORY" || source.kind === "PERSONAL_FACT") || source.kind === "ALFRED_MEMORY" ? openMore("MEMORY", null, false)
        : source.kind === "PROJECT" ? openMore("INTENT")
        : source.kind === "ROUTINE" ? openMore("ROUTINES")
        : source.kind === "SCHEDULE" ? openMore("WORK_SCHEDULE") : openMore("HISTORY");
      if (opened) { if ((source.kind === "MEMORY" || source.kind === "PERSONAL_FACT")) setMemoryFocusId(source.id); if (source.kind === "DAY") setHealthHistory({ dayId: source.id }); setAlfredOpen(false); }
    }} draft={alfredDraft} />
    <WelcomeSheet open={welcomeOpen} onClose={() => setWelcomeOpen(false)} onPlaceToStart={() => { setWelcomeOpen(false); openMore("MENU", null, false, "GUIDE"); }} />
    </HeaderAlfredContext.Provider>
    </HeaderSearchContext.Provider>
    </PresenceContext.Provider>
    </EmblemContext.Provider>
  );
}

/** GRAYSON-FRICTION-001: the screen a friction note names, in the words on his tab bar. */
function frictionScreen(tab: Tab, view: MoreView): string {
  if (tab !== "BODY" && tab !== "COMMAND") return tab;
  if (view === "MENU") return "YOU";
  const words = view.toLowerCase().replace(/_/g, " ");
  return `YOU · ${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}
