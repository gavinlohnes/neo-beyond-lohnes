import "./logWhenDate.css";
import { livedDayDate } from "../livedDay";
import { FastCapture } from "./FastCapture";
import { MealPlanPanel } from "../screens/body/MealPlanPanel";
import { HoldButton } from "./HoldButton";
import { captureCommitFeedback } from "../feel/feedback";
import { useHiddenFeatures } from "../hiddenFeatures";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { LogSheet } from "./LogSheet";
import { getEatingWindowView, windowFuelLine } from "../../application/eatingWindow";
import { getNutritionTargets } from "../../application/nutritionTargetQueries";
import { waterTargetLine } from "../../application/waterTarget";
import { resolveWhen, shiftPointAt, type ShiftPoint, type WhenChoice } from "../../application/logTimes";
import { getLoggableDays, type LoggableDay } from "../../application/loggableDays";
import { BodyScreen } from "../screens/body/BodyScreen";
import type { RecordCorrectionRequest, RecordSheetTarget } from "../recordSheets";
import type { SavedMeal } from "../../domain/common/types";
import { ensureActiveDay, logWater, voidWaterLog } from "../../application/commands";
import { logCaffeine, removeCaffeine } from "../../application/caffeine";
import { CaffeineChips, CaffeineDrinksEditor } from "./CaffeineDrinks";
import { CaffeineDays } from "../screens/systems/CaffeineTonight";
import { TalkButton } from "../speech/TalkButton";
import { readDictationSettings } from "../speech/dictationSettings";
import { HeardPreview } from "./HeardPreview";
import { foodQuery, interpret } from "../../application/helper/freeHelper";
import { readHelperContext } from "../../application/helper/helperContext";
import { buildPlanningContext } from "../../application/alfred/personalContext";
import { describeProposal, type AlfredProposal } from "../../application/alfred/alfredActions";
import type { ProposalContext } from "../../application/alfred/contextActions";
import { getActiveDay, getHydrationEntries } from "../../application/queries";
import { FitsNowBlock } from "./FitsNowBlock";
import { endSentence } from "../sentence";
import { RepeatAskLine, useRepeatAsk } from "./MealRepeat";
import { getSavedMeals, getLikelySavedMeals, getPutAwaySavedMeals, findSavedMealByBarcode, barcodeForms } from "../../application/nutritionQueries";
import { logMeal, logManualMeal, updateSavedMeal, archiveSavedMeal, bringBackSavedMeal, undoSavedMealEdit, voidMealLog, createSavedMeal, MAX_SERVINGS } from "../../application/nutritionCommands";
import { FIX_UNDO_MS, useUndoWindow } from "../hooks/useUndoWindow";
import "./savedMealChanges.css";
import { getFoodDiary, type FoodDiary } from "../../application/foodDiaryQueries";
import { datesForClock, LogClockDate } from "./LogTimeEditor";
import { LogEntrySheet, type LogEntryTarget } from "./LogEntrySheet";
import { LogHome } from "./LogHome";
import { searchFoods, type FoodSearchResult } from "../../application/foodLookupQueries";
import { lookupBarcode } from "../../application/barcodeLookup";
import { entrySourceLabel, OFF_COMMUNITY_LINE } from "../../application/mealSourceCopy";
import { BarcodeScanner } from "./BarcodeScanner";
import { LabelPhotoPage, type LabelFoodLog } from "./LabelPhotoPage";
import { readFoodLookupSettings } from "../../application/foodLookup";
import { useDayRolloverRefresh } from "../hooks/useDayRolloverRefresh";
import { useSessionDraft } from "../sessionDrafts";
import { describeError } from "../errorMessage";
import { CcIcon } from "../cc/ccIcons";
import { ShotLogSheetBody, useShotLog } from "../screens/body/ShotLog";
import { DecimalBox } from "./DecimalBox";
import { TimeBox } from "./TimeBox";
import { clock24 } from "../formatTime";

type Receipt = { message: string; undo: () => Promise<unknown>; warning?: string; history?: "water" | "protein"; notes?: boolean };
/**
 * OWNER-GO-001 (Gavin: "When I log some stuff it says delete or undo. That can go away"): the receipt
 * is the message only, and it leaves by itself. Corrections stay in DATA's history.
 */
function ReceiptItem({ receipt, dismiss }: { receipt: Receipt; dismiss: () => void }) {
  useEffect(() => { const timer = setTimeout(dismiss, 3500); return () => clearTimeout(timer); }, []);
  return <div className="record-receipt confirm-banner"><p>{receipt.message}</p>{receipt.warning && <p>{receipt.warning}</p>}</div>;
}
type MealForm = { name: string; calories: string; proteinG: string; carbsG: string; fatG: string };
const EMPTY: MealForm = { name: "", calories: "", proteinG: "", carbsG: "", fatG: "" };
/** FOOD-001: a food from the USDA search or an Open Food Facts barcode, before it is logged. */
type FoundFood = FoodSearchResult & { source: "USDA" | "OFF"; /** GRAYSON-MEAL-LOOKUP-001: the barcode as a string (leading zeros kept). */ code?: string };
const SOURCE_CREDIT = { USDA: "Food data: USDA FoodData Central.", OFF: "Product data © Open Food Facts contributors (ODbL)." } as const;
/** "100 g" → 100: a per-weight food is logged by grams, anything else by servings. */
const gramsOf = (serving: string) => { const m = /^(\d+(?:\.\d+)?)\s*g$/i.exec(serving.trim()); return m ? Number(m[1]) : null; };
const round1 = (n: number) => Math.round(n * 10) / 10;
const TITLE = { protein: "PROTEIN ONLY", water: "WATER", meal: "MEAL", log: "LOG", sleep: "SLEEP", weight: "BODYWEIGHT", note: "NOTE", urge: "URGE", myMeals: "MY MEALS", foodLookup: "FOOD LOOKUP", record: "CORRECT RECORD", shot: "SHOT", caffeine: "CAFFEINE" } as const;
const FIELDS = { calories: "Calories", proteinG: "Protein (g)", carbsG: "Carbs (g), optional", fatG: "Fat (g), optional" } as const;
/** Slice B: an older kept meal's record id that is a barcode (any source but USDA, whose FDC ids are digits too). */
function recordBarcode(meal: SavedMeal): string | undefined {
  return meal.source && meal.source !== "usda" && meal.sourceId && /^\d{6,14}$/.test(meal.sourceId) ? meal.sourceId : undefined;
}
function parse(form: MealForm) {
  if (!form.name.trim() || !form.calories.trim() || !form.proteinG.trim()) throw new Error("Enter a name, calories and protein.");
  const macros = { name: form.name.trim(), calories: Number(form.calories), proteinG: Number(form.proteinG), carbsG: Number(form.carbsG || 0), fatG: Number(form.fatG || 0) };
  if (![macros.calories, macros.proteinG, macros.carbsG, macros.fatG].every((n) => Number.isFinite(n) && n >= 0)) throw new Error("Use nonnegative amounts.");
  return macros;
}

/** The shell owns one stable modal. Drafts live here, never in persistent storage. */
export function RecordSheets({ pastMealDayId, mealRequest, correctionRequest, target, open, close, onSaved, onBusy, onHistory, onWorkout, onChecks, onNotes, onAlfred }: {
  pastMealDayId?: string | undefined;
  mealRequest?: { id?: string; query?: string; form?: { name: string; calories: number; proteinG: number; carbsG: number; fatG: number }; page?: "scan" | "mealTools"; key: number } | null;
  correctionRequest?: RecordCorrectionRequest | null;
  target: RecordSheetTarget | null; open: (target: RecordSheetTarget) => void; close: () => void;
  onSaved: () => void; onBusy: (busy: boolean) => void; onHistory: (metric: "water" | "protein") => void; onWorkout: () => void; onNotes: () => void;
  /** L16b: +LOG › CHECKS opens YOU › Daily checks. */
  onChecks?: (() => void) | undefined;
  /** ALFRED-001: LOG's first option — say it in plain words. */
  onAlfred?: () => void;
}) {
  const hiddenFeatures = useHiddenFeatures();
  const [busy, setBusyState] = useState(false); const busyRef = useRef(false);
  // LOG-TIME-001: when the drink or meal happened; NOW unless the operator says otherwise.
  const [when, setWhen] = useState<WhenChoice>({ kind: "NOW" });
  // GRAYSON WHEN upgrade: which lived day it lands on (null = today) and the recent days he can choose.
  const [logDayId, setLogDayId] = useState<string | null>(null);
  const [clockDate, setClockDate] = useState<{ dayId: string; hhmm: string; later: boolean } | null>(null);
  const queuedDay = target === "meal" ? pastMealDayId : undefined;
  const [dayRead, setDayRead] = useState<{ requested?: string | undefined; days: LoggableDay[] }>({ days: [] });
  const loggableDays = dayRead.requested === queuedDay ? dayRead.days : [];
  const handedDayUnavailable = !!queuedDay && !loggableDays.some((d) => d.id === queuedDay && !d.isToday);
  const chosenDay = logDayId ? loggableDays.find((d) => d.id === logDayId) ?? null : null;
  const pastClock = queuedDay && chosenDay && when.kind === "AT"
    ? datesForClock(when.hhmm, chosenDay.startedAt, chosenDay.createdAt) : null;
  const pickLater = when.kind === "AT" && clockDate?.dayId === logDayId && clockDate.hhmm === when.hhmm && clockDate.later;
  const todayShift = loggableDays.find((d) => d.isToday)?.shift ?? null;
  /** Where the next log lands: the chosen earlier day, or today's (opened if needed), and when on it. */
  async function place(): Promise<{ id: string; at: string | undefined; on: string; startedAt: string }> {
    if (handedDayUnavailable || (logDayId && !chosenDay)) throw new Error("DAY_NOT_FOUND: that recorded day is unavailable. Reopen it from YOU → Health history.");
    const day = chosenDay ?? await ensureActiveDay();
    const at = whenOn(day);
    if (chosenDay && at === undefined) throw new Error(`LOG_TIME_NEEDED: pick when on ${dayWords(chosenDay)}.`);
    return { id: day.id, at, startedAt: day.startedAt, on: chosenDay ? (chosenDay.label === "Yesterday" ? " yesterday" : ` on ${chosenDay.label}`) : "" };
  }
  function whenOn(day: { startedAt: string; createdAt: string }) {
    return (pickLater ? pastClock?.later : undefined) ?? resolveWhen(when, day.startedAt, new Date(), day.createdAt, chosenDay ? chosenDay.shift : todayShift);
  }
  /**
   * GRAYSON-SAVED-MEALS-001 L18b: the day and time the next log would land on, without opening a day, so a second log
   * of a saved meal inside his window asks first. No day yet means nothing to repeat; a bad pick lets `place()` say so.
   */
  async function guardMealLog(key: string, mealId: string, run: () => unknown) {
    if (busyRef.current) return;
    const day = handedDayUnavailable || (logDayId && !chosenDay) ? null : chosenDay ?? await getActiveDay().catch(() => undefined) ?? null;
    const at = day ? whenOn(day) : undefined;
    await sheetAsk.guard(key, day?.id ?? null, mealId, run, at ? new Date(at) : undefined);
  }
  const askLine = (key: string) => {
    const ask = sheetAsk.pendingFor(key);
    return ask ? <RepeatAskLine ask={ask} busy={busy} onLogAgain={() => void sheetAsk.logAgain()} onFix={(earlier) => { sheetAsk.dismiss(); setEditTarget({ beyondDayId: earlier.beyondDayId, rootEventId: earlier.rootEventId }); }} /> : null;
  };
  const resetWhen = () => { setWhen({ kind: "NOW" }); setLogDayId(null); };
  /** P-LOG-2 FP-M8: on an earlier day there is no "now", so LOG stays grey until a time is picked, and says so beside it. */
  const needsTime = chosenDay !== null && whenOn(chosenDay) === undefined;
  const needsTimeLine = needsTime && chosenDay ? <p className="meta log-needs-time" data-log-needs-time>Pick when on {dayWords(chosenDay)} first, above.</p> : null;
  // GRAYSON-DICTATE-001: TALK on the meal list (logging to today only). Saved meals he names become "I heard" cards
  // with the sheet's WHEN applied when saved; the first food it didn't match goes into the search box; other words
  // show as "Didn't catch: …" until the sheet closes.
  const [mealHeard, setMealHeard] = useState<{ words: string; cards: AlfredProposal[]; context: ProposalContext } | null>(null);
  const [mealMissed, setMealMissed] = useState<string[]>([]);
  const [mealTalkSaved, setMealTalkSaved] = useState<string | null>(null);
  useEffect(() => { setMealHeard(null); setMealMissed([]); setMealTalkSaved(null); }, [target]);
  async function heardMeal(words: string) {
    setMealHeard(null); setMealMissed([]); setMealTalkSaved(null);
    if (!readDictationSettings().sort) { setQuery(words); setOnline(null); return; }
    try {
      const result = interpret(words, await readHelperContext());
      const meals = result.cards.filter((c) => c.kind === "log_meal" && !!c.saved_meal_id);
      const missed = [...result.cards.filter((c) => !meals.includes(c)).map(describeProposal)];
      // Everything said here is food, so a clause without "ate" is read as if it had it.
      let searched = false;
      for (const clause of result.unknown) {
        const food = searched ? null : foodQuery(clause) ?? foodQuery(`ate ${clause}`);
        if (food) { setQuery(food); setOnline(null); searched = true; } else missed.push(clause);
      }
      setMealMissed(missed);
      if (meals.length) {
        // The day is opened now, as LOG would, so the context read here still holds when he taps SAVE ALL.
        await ensureActiveDay();
        setMealHeard({ words, cards: meals, context: await buildPlanningContext(false) });
      }
    } catch { setQuery(words); setOnline(null); }
  }
  async function placeHeard(cards: AlfredProposal[]): Promise<AlfredProposal[]> {
    const day = await place();
    return cards.map((c) => (c.kind === "log_meal" && day.at ? { ...c, at: day.at } : c));
  }
  function setBusy(next: boolean) { busyRef.current = next; setBusyState(next); onBusy(next); }
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState(""); const [meals, setMeals] = useState<SavedMeal[]>([]);
  const [likely, setLikely] = useState<SavedMeal[]>([]); const [readState, setReadState] = useState<"loading" | "ready" | "error">("loading");
  const [retry, setRetry] = useState(0);
  // GRAYSON-SAVED-MEALS-001 L18c: a saved meal's edit, put-away and bring-back each show an UNDO for FIX_UNDO_MS; the
  // meals he put away wait under "Put away (n)" at the end of MY MEALS, each with BRING BACK.
  const [putAway, setPutAway] = useState<SavedMeal[]>([]); const [awayOpen, setAwayOpen] = useState(false);
  const [mealUndo, setMealUndo] = useUndoWindow<{ message: string; undo: () => Promise<boolean>; done: string }>(FIX_UNDO_MS);
  const [mealNote, setMealNote] = useUndoWindow<string>(FIX_UNDO_MS);
  useDayRolloverRefresh(() => setRetry((key) => key + 1)); const [lastWater, setLastWater] = useState<number | null>(null);
  const [page, setPage] = useState<"list" | "new" | "quick" | "portion" | "edit" | "waterDetails" | "mealTools" | "food" | "scan" | "label">("list");
  // FOOD-001: the day's diary, the online search's results, and the food chosen from them.
  const [diary, setDiary] = useState<FoodDiary | null>(null);
  // TIMELINE-EDIT-001: the day the diary belongs to, and the entry open for a fix.
  const [diaryDayId, setDiaryDayId] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<LogEntryTarget | null>(null);
  const sheetAsk = useRepeatAsk();
  const [online, setOnline] = useState<{ query: string; state: "searching" | "done"; results: FoodSearchResult[] } | null>(null);
  const [food, setFood] = useState<FoundFood | null>(null); const [amount, setAmount] = useState("1");
  const [scanNote, setScanNote] = useState<string | null>(null);
  // GRAYSON-LABEL-SCAN-001 slice B: the barcode Open Food Facts didn't know, kept for the meal he saves next from the
  // label or NEW MEAL, so his copy is found first next time. Dropped once he leaves those pages.
  const [missedCode, setMissedCode] = useState<string | null>(null);
  useEffect(() => { if (page !== "scan" && page !== "label" && page !== "new") setMissedCode(null); }, [page]);
  // Slice B: the saved-meal editor's barcode field: add, change, or empty it to remove.
  const [editBarcode, setEditBarcode] = useState("");
  const editBarcodeDigits = editBarcode.replace(/\s/g, "");
  const editBarcodeOk = editBarcodeDigits === "" || /^\d{6,14}$/.test(editBarcodeDigits);
  const keptBarcode = () => (missedCode && readFoodLookupSettings().barcodeKeep ? { barcode: missedCode } : {});
  const [mealId, setMealId] = useState<string | null>(null); const [servings, setServings] = useState(1);
  // L18b: an unanswered ask never outlives what it asked about. LOG AGAIN runs the log as it stood at the first tap, so
  // leaving the sheet, its page or the meal, or changing servings, WHEN, the day or the clock pick closes the ask.
  const dismissAsk = sheetAsk.dismiss;
  const whenKey = JSON.stringify(when);
  // Not `open`: App passes a new one on each render (its once-a-minute tick too), which would drop a tap mid-check.
  useEffect(() => { dismissAsk(); }, [target, page, mealId, servings, whenKey, logDayId, pickLater, query]); // eslint-disable-line react-hooks/exhaustive-deps
  const [form, setForm] = useState<MealForm>(EMPTY); const [quick, setQuick] = useState<MealForm>({ ...EMPTY, name: "Quick add" });
  const [saveNext, setSaveNext] = useState(true); const [edit, setEdit] = useState<MealForm>(EMPTY);
  const [receipts, setReceipts] = useState<(Receipt & { id: number })[]>([]);
  const receiptId = useRef(0);
  const receiptKind = (receipt: Receipt) => receipt.notes ? "note" : receipt.history ?? "meal";
  function addReceipt(receipt: Receipt) {
    const next = { ...receipt, id: ++receiptId.current };
    setReceipts((old) => [...old.filter((entry) => receiptKind(entry) !== receiptKind(receipt)), next]);
  }
  const dismissReceipt = (id: number) => setReceipts((old) => old.filter((entry) => entry.id !== id));
  useSessionDraft("record-sheet-meal", Object.values(form).some(Boolean) || !!quick.calories || !!quick.proteinG);
  useSessionDraft("record-sheet-edit", page === "edit");
  const [bodyFocus, setBodyFocus] = useState<"water" | "sleep" | "weight" | "urge" | "meal" | "foodLookup" | "protein" | null>(null);
  const [bodyRequest, setBodyRequest] = useState(0);
  // GRAYSON-SHOT-LOG-001 L15a: the shot log's view (SHOT shows only while it's on); a fresh form each time it opens.
  const shotLog = useShotLog();
  const [shotRound, setShotRound] = useState(0);
  useEffect(() => { if (target === "shot") setShotRound((r) => r + 1); }, [target]);
  // Opening a sheet always starts on TODAY. A reload of the list (a saved-meal edit, a rollover) keeps the chosen day
  // while it's still offered; if it isn't, DAY and WHEN return to TODAY/NOW together, so a time picked for an earlier
  // day never lands on today (review note on #621).
  useLayoutEffect(() => { setLogDayId(queuedDay ?? null); setWhen({ kind: "NOW" }); }, [target, queuedDay]);
  useEffect(() => {
    if (target !== "water" && target !== "meal" && target !== "myMeals") return;
    let live = true;
    const keep = (days: LoggableDay[]) => {
      setDayRead({ requested: queuedDay, days });
      setLogDayId((id) => {
        if (id === null || id === queuedDay || days.some((d) => d.id === id)) return id;
        setWhen({ kind: "NOW" });
        return null;
      });
    };
    getLoggableDays(new Date(), queuedDay).then((days) => { if (live) keep(days); }, () => { if (live) keep([]); });
    return () => { live = false; };
  }, [target, queuedDay, retry]);
  useLayoutEffect(() => {
    setMealUndo(null); setMealNote(null); setAwayOpen(false);
    if (!target) return;
    setError(null); setPage("list");
    if (target === "record" && correctionRequest) {
      const kind = correctionRequest.record.kind;
      setBodyFocus(kind === "MEAL" ? "meal" : kind === "PROTEIN" ? "protein" : kind === "WEIGHT" ? "weight" : kind === "WATER" ? "water" : "sleep"); setBodyRequest((key) => key + 1);
    }
    if (target === "protein" || target === "sleep" || target === "weight" || target === "urge" || target === "foodLookup") { setBodyFocus(target); setBodyRequest((key) => key + 1); }
  }, [target, correctionRequest]);
  useEffect(() => {
    // GRAYSON-SAVED-MEALS-001 L18a review: a closed sheet forgets its read, so the next open waits for a fresh one
    // (a meal saved since the last open must be found, not reported unavailable).
    if (!target) { setReadState("loading"); return; }
    let current = true; setReadState("loading");
    Promise.all([getSavedMeals(), getLikelySavedMeals(), getPutAwaySavedMeals(), getActiveDay().then(async (day) => day ? { water: (await getHydrationEntries(day.id)).at(-1)?.effectiveAmountOz ?? null, diary: await getFoodDiary(day.id), dayId: day.id } : { water: null, diary: null, dayId: null })])
      .then(([all, ranked, away, { water, diary: today, dayId }]) => { if (current) { setMeals(all); setLikely(ranked); setPutAway(away); setLastWater(water); setDiary(today); setDiaryDayId(dayId); setReadState("ready"); } })
      .catch(() => { if (current) setReadState("error"); });
    return () => { current = false; };
  }, [target, retry]);
  // GRAYSON C4.6: on the water sheet, today's total against his own target (only when he set one).
  const [waterTarget, setWaterTarget] = useState<string | null>(null);
  useEffect(() => {
    if (target !== "water") return;
    let current = true;
    void Promise.all([getNutritionTargets(), getActiveDay()]).then(async ([targets, day]) => {
      const total = day ? (await getHydrationEntries(day.id)).reduce((sum, e) => sum + e.effectiveAmountOz, 0) : 0;
      if (current) setWaterTarget(waterTargetLine(total, targets.waterTargetOz));
    }, () => { if (current) setWaterTarget(null); });
    return () => { current = false; };
  }, [target, retry]);
  // GRAYSON C4.8b · 8: while logging a meal, where the eating window stands and protein against it.
  const [windowLine, setWindowLine] = useState<string | null>(null);
  useEffect(() => {
    if (target !== "meal") return;
    let current = true;
    void getEatingWindowView().then((v) => {
      if (!current) return;
      if (!v) { setWindowLine(null); return; }
      setWindowLine(v.state.kind === "FASTING" ? `Eating window: fasting since ${clock24(v.state.since)}. Logging food doesn't end it; TODAY will offer that.`
        : v.state.kind === "OPEN" ? (v.fuel ? `Eating window open. ${windowFuelLine(v.fuel, v.state)}` : "Eating window open.")
        : null);
    }, () => { if (current) setWindowLine(null); });
    return () => { current = false; };
  }, [target, retry]);
  const appliedMeal = useRef<number | null>(null);
  useEffect(() => {
    // A request the sheet closed without applying (a read error, then CLOSE) never fires on a later open.
    if (!target) { if (mealRequest) appliedMeal.current = mealRequest.key; return; }
    if ((target !== "meal" && target !== "myMeals") || queuedDay || !mealRequest || readState !== "ready" || appliedMeal.current === mealRequest.key) return;
    // GRAYSON-SAVED-MEALS-001 L18a: FUEL opens MY MEALS on one meal's servings page; MY MEALS takes nothing else.
    if (target === "myMeals" && (!mealRequest.id || mealRequest.page || mealRequest.query || mealRequest.form)) return;
    appliedMeal.current = mealRequest.key;
    if (mealRequest.page === "scan") { setScanNote(null); setPage("scan"); return; }
    if (mealRequest.page === "mealTools") { setBodyFocus("meal"); setBodyRequest((key) => key + 1); setPage("mealTools"); return; }
    // FREE-HELPER-002: "find this food free" from Alfred's sheet runs the same SEARCH ALL FOODS.
    if (mealRequest.query) { setPage("list"); setQuery(mealRequest.query); void searchAllFoods(mealRequest.query); return; }
    // GRAYSON-MEAL-LOOKUP-001 default 4: a Delta card's EDIT opens NEW MEAL with the card's numbers.
    if (mealRequest.form) { const f = mealRequest.form; setForm({ name: f.name, calories: String(f.calories), proteinG: String(f.proteinG), carbsG: String(f.carbsG), fatG: String(f.fatG) }); setPage("new"); return; }
    if (mealRequest.id && meals.some((meal) => meal.id === mealRequest.id)) { setMealId(mealRequest.id); setServings(1); setPage("portion"); }
    else setError("That saved meal is unavailable. Choose another meal or retry.");
  }, [target, queuedDay, mealRequest, readState, meals]);
  async function commit(action: () => Promise<Receipt>) {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current) return;
    setBusy(true); setError(null);
    try {
      const saved = await action(); acknowledge("LIGHT"); addReceipt(saved); onSaved();
      setBusy(false); close();
    } catch (cause) {
      // #895 review note 6: a put-away saved meal won't log on a retry, so its line ends with the way back, not "Try again."
      const archived = cause instanceof Error && cause.message.startsWith("SAVED_MEAL_ARCHIVED");
      setError(`${target === "water" ? "Water" : target === "note" ? "Note" : target === "caffeine" ? "Caffeine" : "Meal"} didn't save. ${describeError(cause, "Nothing saved.")}${archived ? "" : " Try again."}`);
    }
    finally { setBusy(false); }
  }
  /** L18c: a saved meal's edit, put-away or bring-back; what it returns is the UNDO shown for FIX_UNDO_MS. */
  async function changeSavedMeal(change: () => Promise<{ message: string; undo: () => Promise<boolean>; done: string } | null>, failed: string, feel: "LIGHT" | "HEAVY") {
    const acknowledge = captureCommitFeedback();
    if (busyRef.current) return;
    setBusy(true); setError(null); setMealNote(null);
    // onSaved re-reads the screen under the sheet, so FUEL drops a put-away meal and shows an edit at once.
    try { const next = await change(); acknowledge(feel); setMealUndo(next); setRetry((key) => key + 1); onSaved(); }
    catch (cause) { setError(describeError(cause, failed)); }
    finally { setBusy(false); }
  }
  async function undoSavedMealChange() {
    const pending = mealUndo;
    if (!pending || busyRef.current) return;
    setBusy(true); setError(null);
    try {
      const undone = await pending.undo();
      setMealUndo(null); setMealNote(undone ? pending.done : "It changed again since, so nothing was undone."); setRetry((key) => key + 1); onSaved();
    } catch (cause) { setError(describeError(cause, "That didn't undo. Try again.")); }
    finally { setBusy(false); }
  }
  /** P-LOG-2 FP-M7: the receipt says when and which night, as water's does: "Chicken rice bowl logged 19:42, Sat, Dec 12." */
  async function mealReceipt(day: { id: string; at: string | undefined; startedAt: string }, eventId: string, name: string) {
    return { message: `${name} logged ${clock24(new Date(day.at ?? Date.now()))}, ${livedDayDate(day.startedAt)}.`, undo: () => voidMealLog(day.id, eventId) };
  }

  async function searchAllFoods(asked = query) {
    const q = asked.trim(); if (!q) return;
    setOnline({ query: q, state: "searching", results: [] });
    const results = await searchFoods(q);
    setOnline((now) => now?.query === q ? { query: q, state: "done", results } : now);
  }
  function chooseFood(found: FoundFood) { setFood(found); const grams = gramsOf(found.servingDescription); setAmount(String(grams ?? 1)); setPage("food"); }
  async function readBarcode(code: string) {
    const digits = code.replace(/\D/g, "");
    // Slice B default 6: his own saved meal first, offline, before Open Food Facts (his switch, on).
    if (readFoodLookupSettings().barcodeSavedFirst) {
      const mine = await findSavedMealByBarcode(digits).catch(() => null);
      if (mine) { setScanNote(null); setMissedCode(null); chooseMeal(mine); setMealNote(`Your saved meal for this barcode.`); return; }
    }
    setScanNote("Looking it up…");
    const found = await lookupBarcode(code);
    if (found) { setScanNote(null); setMissedCode(null); chooseFood({ ...found, source: "OFF", code: digits }); }
    else { setMissedCode(/^\d{6,14}$/.test(digits) ? digits : null); setScanNote("Not found in Open Food Facts. Search by name, or add it with NEW MEAL."); }
  }
  /** Servings of the food's own serving that this amount is: grams ÷ base grams, or the number itself. */
  const foodServings = food ? Number(amount) / (gramsOf(food.servingDescription) ?? 1) : 0;
  const foodAmountOk = Number.isFinite(foodServings) && foodServings > 0 && foodServings <= MAX_SERVINGS;
  async function logFood(found: FoundFood, servingsOfFood: number) {
    const day = await place();
    // Saved like MyFitnessPal's recent foods, so next time it's one tap in LIKELY NOW; an identical one is reused.
    const name = `${found.description}${found.brandOwner ? ` (${found.brandOwner})` : ""} · ${found.servingDescription}`;
    const input = { name, calories: round1(found.calories), proteinG: round1(found.proteinG), carbsG: round1(found.carbsG), fatG: round1(found.fatG),
      // NUTRIENTS-001: kept when the database gives them, so the log carries them, scaled by the amount.
      ...(found.fiberG !== undefined ? { fiberG: round1(found.fiberG) } : {}), ...(found.sodiumMg !== undefined ? { sodiumMg: Math.round(found.sodiumMg) } : {}),
      // GRAYSON-MEAL-LOOKUP-001 default 7: the kept food remembers where its numbers came from, so its logs say so.
      source: found.source === "USDA" ? "usda" as const : "off" as const, sourceId: found.source === "USDA" ? String(found.fdcId) : found.code ?? String(found.fdcId),
      // Slice B: a scanned Open Food Facts food keeps its barcode, so the next scan finds it offline.
      ...(found.source === "OFF" && found.code && /^\d{6,14}$/.test(found.code) && readFoodLookupSettings().barcodeKeep ? { barcode: found.code } : {}) };
    const existing = meals.find((m) => m.name === input.name && m.calories === input.calories && m.proteinG === input.proteinG);
    const meal = existing ?? await createSavedMeal(input);
    // Slice B review note 2: a kept food reused from before slice B learns its barcode now.
    // #1024 review note 3: only when that meal came from this same barcode, so a same-named product never takes it.
    if (existing && !existing.barcode && input.barcode && existing.source === "off" && existing.sourceId !== undefined && barcodeForms(input.barcode).includes(existing.sourceId)) await updateSavedMeal(existing.id, { barcode: input.barcode });
    const result = await logMeal(day.id, meal.id, servingsOfFood, day.at); resetWhen();
    return mealReceipt(day, result.eventId, found.description);
  }
  /**
   * GRAYSON-LABEL-SCAN-001 default 4: a label he checked logs like any food, marked "From the label" (L1's `label`).
   * Kept for next time as one serving, then logged at his servings; or, unkept, logged as typed once.
   */
  async function logLabelFood(entry: LabelFoodLog) {
    const day = await place();
    const per = { name: entry.name, ...entry.perServing, source: "label" as const };
    if (entry.saveNext) {
      // Slice B default 6: after a barcode miss, the saved meal keeps that barcode.
      const meal = await createSavedMeal({ ...per, ...keptBarcode() });
      const result = await logMeal(day.id, meal.id, entry.servings, day.at); resetWhen();
      return mealReceipt(day, result.eventId, result.name);
    }
    const k = entry.servings, p = entry.perServing;
    const once = { ...per, calories: round1(p.calories * k), proteinG: round1(p.proteinG * k), carbsG: round1(p.carbsG * k), fatG: round1(p.fatG * k),
      ...(p.fiberG !== undefined ? { fiberG: round1(p.fiberG * k) } : {}), ...(p.sodiumMg !== undefined ? { sodiumMg: Math.round(p.sodiumMg * k) } : {}) };
    const result = await logManualMeal(day.id, once, false, day.at); resetWhen();
    return mealReceipt(day, result.eventId, result.name);
  }
  function chooseMeal(meal: SavedMeal) { setMealId(meal.id); setServings(1); setPage("portion"); }
  const selected = meals.find((meal) => meal.id === mealId);
  const displayed = query.trim() ? meals.filter((meal) => meal.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())) : target === "myMeals" ? meals : likely;
  const formFields = (value: MealForm, update: (value: MealForm) => void, prefix: string, simple = false) => <>
    {!simple && <label className="field">Name<input className="input" aria-label={`${prefix} name`} value={value.name} onChange={(event) => update({ ...value, name: event.target.value })} /></label>}
    {(Object.entries(FIELDS) as [keyof typeof FIELDS, string][]).filter(([key]) => !simple || key === "calories" || key === "proteinG").map(([key, label]) => <label className="field" key={key}>{label}<DecimalBox aria-label={`${prefix} ${label}`} value={value[key]} onChange={(text) => update({ ...value, [key]: text })} /></label>)}
  </>;
  const bodyVisible = target === "protein" || target === "sleep" || target === "weight" || target === "urge" || (target === "water" && page === "waterDetails") || target === "foodLookup" && hiddenFeatures.foodLookup
    // Meal tools only inside a meal sheet: opening LOG renders once with the old page before it resets, and that stale
    // render woke the hidden meal tools' recovery read, whose "meal in flight" made App ignore the MEAL tap.
    || !queuedDay && (target === "meal" || target === "myMeals") && page === "mealTools" || target === "record" && !!correctionRequest;
  let title: string = target ? TITLE[target] : "LOG";
  if (target === "meal" || target === "myMeals") title = target === "myMeals" && page === "list" ? "MY MEALS" : { list: "MEAL", new: "NEW MEAL", quick: "QUICK ADD", portion: "SERVINGS", edit: "EDIT SAVED MEAL", waterDetails: "MEAL", mealTools: "MEAL TOOLS", food: "FOOD", scan: "SCAN BARCODE", label: "PHOTO OF LABEL" }[page];
  return <>
    <LogSheet open={target !== null} title={title} onClose={close} canClose={() => !busyRef.current}>
      {target === "foodLookup" && !hiddenFeatures.foodLookup && <p className="meta">Show online food lookup in YOU → Settings → Hidden features.</p>}
      {busy && <p role="status">Saving…</p>}
      {queuedDay && (handedDayUnavailable
        ? <p className="meta" role={dayRead.requested === queuedDay ? "alert" : "status"}>{dayRead.requested === queuedDay ? "This recorded day is unavailable. Reopen it from YOU → Health history." : "Reading the recorded day…"}</p>
        : <p className="meta">Adding a meal{chosenDay ? ` on ${dayWords(chosenDay)}` : " today"}.</p>)}
      {error && <p role="alert">{error}</p>}
      {target === "water" && page !== "waterDetails" && <>
        {waterTarget && <p className="meta log-water-target" data-water-target>{waterTarget}</p>}
        <WhenRow when={when} onChange={setWhen} disabled={busy} days={loggableDays} dayId={logDayId} onDay={(id) => { setLogDayId(id); setWhen({ kind: "NOW" }); }} shift={chosenDay ? chosenDay.shift : todayShift} />
        <div className="cc-amounts">{[8, 12, 16, 24].map((amount) => <button type="button" key={amount} className="today-sheet__option" disabled={busy} onClick={() => void commit(async () => { const day = await place(); const at = day.at; const id = await logWater(day.id, amount, at); resetWhen(); return { message: `${amount} oz recorded${day.on}${at ? ` at ${clockOf(at)}` : ""}.`, history: "water" as const, undo: () => voidWaterLog(day.id, id) }; })}>+{amount} oz</button>)}</div>
        <button type="button" className="today-sheet__option" disabled={busy || lastWater === null || readState !== "ready"} onClick={() => lastWater !== null && void commit(async () => { const day = await place(); const amount = lastWater; const at = day.at; const id = await logWater(day.id, amount, at); resetWhen(); return { message: `${amount} oz recorded${day.on}${at ? ` at ${clockOf(at)}` : ""}.`, history: "water" as const, undo: () => voidWaterLog(day.id, id) }; })}>Repeat last{lastWater === null ? "" : ` (${lastWater} oz)`}</button>
        <button type="button" className="btn-secondary" onClick={() => { setBodyFocus("water"); setBodyRequest((key) => key + 1); setPage("waterDetails"); }}>Custom amount & entries</button>
        <button type="button" className="btn-secondary" onClick={() => onHistory("water")}>WATER HISTORY</button>
      </>}
      {/* GRAYSON-CAFFEINE-LOG-001: one tap logs a drink, the way water logs; log only. */}
      {target === "caffeine" && <>
        <WhenRow when={when} onChange={setWhen} disabled={busy} days={loggableDays} dayId={logDayId} onDay={(id) => { setLogDayId(id); setWhen({ kind: "NOW" }); }} shift={chosenDay ? chosenDay.shift : todayShift} />
        <CaffeineChips disabled={busy} onPick={(drink) => void commit(async () => { const day = await place(); const at = day.at; const id = await logCaffeine(day.id, drink, at); resetWhen(); return { message: `${drink} recorded${day.on}${at ? ` at ${clockOf(at)}` : ""}.`, undo: () => removeCaffeine(day.id, id) }; })} />
        <p className="meta">Log only: BEYOND doesn't use it to set your cut-off or advise you.</p>
        <CaffeineDays />
        <CaffeineDrinksEditor />
      </>}
      {!handedDayUnavailable && (target === "meal" || target === "myMeals") && <>
        {target === "meal" && page === "list" && diary && !queuedDay && <FoodDiaryHeader diary={diary} onEdit={diaryDayId ? (rootEventId) => setEditTarget({ beyondDayId: diaryDayId, rootEventId }) : undefined} />}
        {target === "meal" && page === "list" && !queuedDay && windowLine && <p className="meta food-diary__window" data-eating-window-line>{windowLine}</p>}
        <LogEntrySheet target={editTarget} onClose={() => setEditTarget(null)} onChanged={async () => { if (diaryDayId) setDiary(await getFoodDiary(diaryDayId)); }} />
        {(page === "list" || page === "new" || page === "quick" || page === "portion" || page === "food") && <WhenRow compact={target === "meal"} when={when} onChange={(choice) => { setWhen(choice); setClockDate(null); }} disabled={busy} days={loggableDays} dayId={logDayId} onDay={(id) => { setLogDayId(id); setWhen({ kind: "NOW" }); setClockDate(null); }} shift={chosenDay ? chosenDay.shift : todayShift}
          clockDatePicker={pastClock?.first && pastClock.later && when.kind === "AT" && logDayId ? <LogClockDate first={pastClock.first} later={pastClock.later} useLater={pickLater} disabled={busy}
            onChange={(later) => setClockDate({ dayId: logDayId, hhmm: when.hhmm, later })} /> : undefined} />}
        {page !== "list" && <button type="button" className="btn-secondary" disabled={busy} onClick={() => setPage("list")}>BACK TO MY MEALS</button>}
        {mealUndo && <div className="saved-meal-undo" data-saved-meal-undo><p role="status" className="meta">{mealUndo.message}</p><button type="button" className="btn-secondary" disabled={busy} aria-label={`UNDO ${mealUndo.message}`} onClick={() => void undoSavedMealChange()}>UNDO</button></div>}
        {!mealUndo && mealNote && <p role="status" className="meta" data-saved-meal-note>{mealNote}</p>}
        {page === "list" && <>
          {/* NAV-001: starting a new meal comes first, not after the whole list. */}
          <div className="record-meal-start">
            <button type="button" className="btn-secondary" onClick={() => { if (!form.name) setForm({ ...form, name: query.trim() }); setPage("new"); }}>NEW MEAL{query.trim() ? ` ‘${query.trim()}’` : ""}</button>
            <button type="button" className="btn-secondary" onClick={() => setPage("quick")}>QUICK ADD</button>
            <button type="button" className="btn-secondary" onClick={() => { setScanNote(null); setPage("scan"); }}>SCAN BARCODE</button>
            {/* GRAYSON-LABEL-SCAN-001 default 1: beside SCAN BARCODE, not red. */}
            {readFoodLookupSettings().labelScan && <button type="button" className="btn-secondary" onClick={() => setPage("label")}>PHOTO OF LABEL</button>}
          </div>
          <div className="record-meal-search">
            <label className="field">Search your meals and foods<input className="input" type="search" aria-label="Search your meals and foods" value={query} onChange={(event) => { setQuery(event.target.value); setOnline(null); }} /></label>
            {target === "meal" && !queuedDay && !chosenDay && <TalkButton disabled={busy} label="TALK to log meals" onHeard={(words) => void heardMeal(words)} />}
          </div>
          {target === "meal" && mealHeard && <HeardPreview key={mealHeard.words} cards={mealHeard.cards} context={mealHeard.context} busy={busy} onBusy={setBusy} prepare={placeHeard}
            onSaved={(n) => { setMealHeard(null); resetWhen(); setMealTalkSaved(endSentence(`Saved ${n}`)); onSaved(); }}
            onChangeWords={() => { setQuery(mealHeard.words); setOnline(null); setMealHeard(null); }} />}
          {target === "meal" && mealTalkSaved && <p role="status" className="meta">{mealTalkSaved}</p>}
          {target === "meal" && mealMissed.length > 0 && <p className="meta" data-didnt-catch>Didn't catch: {mealMissed.join("; ")}</p>}
          {readState === "loading" ? <p role="status">Reading meals…</p> : readState === "error" ? <p role="alert">Could not read your meals.<button type="button" className="btn-secondary" onClick={() => setRetry((key) => key + 1)}>RETRY MEALS</button></p> : <>
            {/* GRAYSON-FITS-NOW-001: his own meals that fit what's left of today, above LIKELY NOW; LOG logs one serving now. */}
            {target === "meal" && !queuedDay && !query.trim() && !chosenDay && <FitsNowBlock busy={busy} refreshKey={retry} logsNow={when.kind === "NOW"} rowExtra={(mealId) => askLine(`fits:${mealId}`)} onLog={(mealId) => void guardMealLog(`fits:${mealId}`, mealId, () => commit(async () => {
              // FP-M5: FITS NOW logs at the WHEN chip above it, as the saved-meal rows do, not always at now.
              const day = await place();
              const result = await logMeal(day.id, mealId, 1, day.at); resetWhen();
              return mealReceipt(day, result.eventId, result.name);
            }))} />}
            <h3>{target === "myMeals" ? "MY MEALS" : query.trim() ? "MATCHES" : "LIKELY NOW"}</h3>
            {target === "meal" && needsTimeLine}
            {(target === "myMeals" && !query.trim() ? meals : displayed).map((meal) => <div className="record-meal-row" key={meal.id}>
              <button type="button" className="btn-secondary" disabled={busy} aria-label={`Servings for ${meal.name}`} onClick={() => chooseMeal(meal)}><strong>{meal.name}</strong><span className="meta">{meal.calories} kcal · {meal.proteinG} g protein · 1 serving</span></button>
              <button type="button" className="btn-secondary" aria-label={`Log ${meal.name}`} disabled={busy || needsTime} onClick={() => void guardMealLog(`row:${meal.id}`, meal.id, () => commit(async () => { const day = await place(); const result = await logMeal(day.id, meal.id, 1, day.at); resetWhen(); return mealReceipt(day, result.eventId, result.name); }))}>LOG</button>
              {askLine(`row:${meal.id}`)}
            </div>)}
            {!displayed.length && <p>No matching meals.</p>}
            {target === "myMeals" && !query.trim() && putAway.length > 0 && <div className="saved-meals-away">
              <button type="button" className="btn-secondary" aria-expanded={awayOpen} onClick={() => setAwayOpen(!awayOpen)}>Put away ({putAway.length})</button>
              {awayOpen && <ul aria-label="Put away meals" className="saved-meals-away__list">
                {putAway.map((meal) => <li key={meal.id}><span><strong>{meal.name}</strong><span className="meta"> {meal.calories} kcal · {meal.proteinG} g protein</span></span>
                  <button type="button" className="btn-secondary" disabled={busy} aria-label={`Bring back ${meal.name}`} onClick={() => void changeSavedMeal(async () => {
                    await bringBackSavedMeal(meal.id);
                    return { message: `${meal.name} is back.`, undo: () => archiveSavedMeal(meal.id), done: `${meal.name} put away again.` };
                  }, "Could not bring it back.", "LIGHT")}>BRING BACK</button>
                </li>)}
              </ul>}
            </div>}
            {/* FOOD-001: MyFitnessPal's "search all foods" — online only when asked, so nothing leaves the phone by typing. */}
            {query.trim() && target === "meal" && <>
              {online?.query !== query.trim() && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void searchAllFoods()}>SEARCH ALL FOODS FOR ‘{query.trim()}’</button>}
              {online?.query === query.trim() && <>
                <h3>ALL FOODS</h3>
                {online.state === "searching" ? <p role="status">Searching USDA FoodData Central…</p> : online.results.length === 0 ? <p>No foods found. Try other words, or add it with NEW MEAL.</p> : <>
                  {online.results.map((r) => <div className="record-meal-row" key={r.fdcId}>
                    <button type="button" className="btn-secondary" disabled={busy} aria-label={`Amount for ${r.description}`} onClick={() => chooseFood({ ...r, source: "USDA" })}><strong>{r.description}</strong><span className="meta">{r.brandOwner ? `${r.brandOwner} · ` : ""}{Math.round(r.calories)} kcal · {round1(r.proteinG)} g protein per {r.servingDescription}</span></button>
                  </div>)}
                  <p className="meta">{SOURCE_CREDIT.USDA}</p>
                </>}
              </>}
            </>}
          </>}
          {!queuedDay && <button type="button" className="btn-secondary" onClick={() => { setBodyFocus("meal"); setBodyRequest((key) => key + 1); setPage("mealTools"); }}>More meal tools & corrections</button>}
          {target === "meal" && !queuedDay && <MealPlanPanel />}
        </>}
        {(page === "new" || page === "quick") && <>
          <p className="meta">Carbs and fat default to 0 when not entered.</p>
          {formFields(page === "quick" ? quick : form, page === "quick" ? setQuick : setForm, page === "quick" ? "Quick add" : "New meal", page === "quick")}
          {page === "new" && <label className="save-meal-choice"><input type="checkbox" disabled={busy} checked={saveNext} onChange={(event) => setSaveNext(event.target.checked)} />Save for next time</label>}
          {needsTimeLine}
          {/* P-LOG-2 L2: the form's LOG stays pinned to the sheet's bottom as its red main action. */}
          <button type="button" className="btn-primary record-meal-log" disabled={busy || needsTime} onClick={() => void commit(async () => {
            const input = parse(page === "quick" ? quick : form); const day = await place();
            const result = await logManualMeal(day.id, { ...input, ...(page === "new" ? keptBarcode() : {}) }, page === "new" && saveNext, day.at); resetWhen();
            if (page === "quick") setQuick({ ...EMPTY, name: "Quick add" }); else { setForm(EMPTY); setSaveNext(true); }
            return mealReceipt(day, result.eventId, result.name);
          })}>LOG</button>
        </>}
        {page === "scan" && <>
          <BarcodeScanner disabled={busy} onCode={(code) => void readBarcode(code)} />
          {scanNote && <p role="status">{scanNote}</p>}
          {/* Default 1: after a barcode miss, the label is the next way in. */}
          {scanNote?.startsWith("Not found") && readFoodLookupSettings().labelScan && <button type="button" className="btn-secondary" disabled={busy} onClick={() => setPage("label")}>PHOTO OF LABEL</button>}
          {/* Slice B review B1: NEW MEAL right here, so the meal he types keeps this barcode. */}
          {scanNote?.startsWith("Not found") && <button type="button" className="btn-secondary" disabled={busy} onClick={() => { setForm(EMPTY); setSaveNext(true); setPage("new"); }}>NEW MEAL</button>}
          {scanNote?.startsWith("Not found") && missedCode && readFoodLookupSettings().barcodeKeep && <p className="meta" data-barcode-kept>The meal you save next keeps this barcode, so the next scan finds it.</p>}
          <p className="meta">{SOURCE_CREDIT.OFF}</p>
        </>}
        {page === "label" && <LabelPhotoPage busy={busy} needsTime={needsTime} timeLine={needsTimeLine} maxServings={MAX_SERVINGS}
          onNewMeal={() => setPage("new")} onLog={(entry) => void commit(() => logLabelFood(entry))} />}
        {page === "food" && food && <>
          <h3>{food.description}</h3>
          <p className="meta">{food.brandOwner ? `${food.brandOwner} · ` : ""}Per {food.servingDescription}: {Math.round(food.calories)} kcal · {round1(food.proteinG)} g protein</p>
          <label className="field">{gramsOf(food.servingDescription) !== null ? "Amount (g)" : "Servings"}<DecimalBox aria-label={gramsOf(food.servingDescription) !== null ? "Amount in grams" : "Number of servings"} value={amount} onChange={setAmount} /></label>
          {foodAmountOk ? <p>{Math.round(food.calories * foodServings)} kcal · {round1(food.proteinG * foodServings)} g protein</p> : <p role="alert">Enter an amount above 0.</p>}
          {needsTimeLine}
          <button type="button" className="btn-primary" disabled={busy || needsTime || !foodAmountOk} onClick={() => void commit(() => logFood(food, foodServings))}>LOG</button>
          {/* GRAYSON-MEAL-LOOKUP-001 default 11: Open Food Facts is community data. */}
          {food.source === "OFF" && <p className="meta" data-off-community>Open Food Facts · {OFF_COMMUNITY_LINE}</p>}
          <p className="meta">{SOURCE_CREDIT[food.source]}</p>
        </>}
        {page === "portion" && selected && <>
          <h3>{selected.name}</h3><div className="cc-amounts">{[.5, 1, 1.5, 2].map((amount) => <button type="button" className="chip" aria-pressed={servings === amount} disabled={busy} key={amount} onClick={() => setServings(amount)}>{amount} serving{amount === 1 ? "" : "s"}</button>)}</div>
          {/* FOOD-001: any number of servings, as MyFitnessPal allows. */}
          <label className="field">Servings<DecimalBox aria-label="Number of servings" value={servings} onChange={(text) => setServings(Number(text))} /></label>
          <p>{Math.round(selected.calories * servings)} kcal · {round1(selected.proteinG * servings)} g protein</p>
          {needsTimeLine}
          <button type="button" className="btn-primary" disabled={busy || needsTime || !(servings > 0 && servings <= MAX_SERVINGS)} onClick={() => void guardMealLog(`servings:${selected.id}`, selected.id, () => commit(async () => { const day = await place(); const result = await logMeal(day.id, selected.id, servings, day.at); resetWhen(); return mealReceipt(day, result.eventId, result.name); }))}>LOG</button>
          {askLine(`servings:${selected.id}`)}
          <button type="button" className="btn-secondary" onClick={() => { setEdit({ name: selected.name, calories: String(selected.calories), proteinG: String(selected.proteinG), carbsG: String(selected.carbsG), fatG: String(selected.fatG) }); setEditBarcode(selected.barcode ?? recordBarcode(selected) ?? ""); setPage("edit"); }}>EDIT SAVED MEAL</button>
        </>}
        {page === "edit" && selected && <>
          {formFields(edit, setEdit, "Saved meal")}
          {/* GRAYSON-LABEL-SCAN-001 slice B: his to add, change or remove; a scan of it finds this meal first. */}
          <label className="field">Barcode (optional)<input className="input" inputMode="numeric" autoComplete="off" aria-label="Saved meal barcode" value={editBarcode} maxLength={16}
            aria-invalid={!editBarcodeOk} onChange={(event) => setEditBarcode(event.target.value)} /></label>
          {!editBarcodeOk && <p role="alert">A barcode is 6 to 14 digits. Leave it empty for none.</p>}
          <button type="button" className="btn-primary" disabled={busy || !editBarcodeOk} onClick={() => { const before = selected; void changeSavedMeal(async () => {
            // #1024 review note 1: emptying the field removes the barcode, also one shown from an older meal's record id.
            const code = editBarcodeDigits === "" ? (before.barcode || recordBarcode(before) ? null : undefined) : editBarcodeDigits === before.barcode ? undefined : editBarcodeDigits;
            const after = await updateSavedMeal(before.id, { ...parse(edit), ...(code !== undefined ? { barcode: code } : {}) }); setPage("portion");
            return { message: endSentence(`Saved ${after.name}`), undo: () => undoSavedMealEdit(before, after), done: `${before.name} is back as it was.` };
          }, "Meal not updated.", "LIGHT"); }}>SAVE CHANGES</button>
          {/* L18c: Put away, the word L16a's habits use. Still a hold on the meal, not a delete; UNDO or BRING BACK returns it. */}
          {/* P-FUEL FP-M12: one way to put a saved meal away, here and in Meal tools: a hold, then UNDO or BRING BACK. */}
          <HoldButton className="btn-secondary" disabled={busy} hint="Hold to put it away." onConfirm={() => { const meal = selected; void changeSavedMeal(async () => {
            const away = await archiveSavedMeal(meal.id); setPage("list");
            // L18c review: a second PUT AWAY (another tab got there first) says so instead of nothing.
            if (!away) { setMealNote(`${meal.name} was already put away.`); return null; }
            return { message: `${meal.name} put away. Past logs stay.`, undo: () => bringBackSavedMeal(meal.id), done: `${meal.name} is back.` };
          }, "Could not put it away.", "HEAVY"); }}>PUT AWAY</HoldButton>
        </>}
      </>}
      {/* P-LOG, his Layout B: the night line, SAY IT TO DELTA, the grid and JUST LOGGED (LogHome). */}
      {target === "log" && <LogHome open={open} close={close} onAlfred={onAlfred} onWorkout={onWorkout} onChecks={onChecks} onSaved={onSaved} shotOn={!!shotLog.view?.plan.on} />}
      {/* GRAYSON-SHOT-LOG-001 L15a: SHOT, only while Shot log is on. */}
      {target === "shot" && shotLog.view && <ShotLogSheetBody key={shotRound} view={shotLog.view} onClose={close} />}
      <div hidden={target !== "note"}><FastCapture busy={busy} onBusy={setBusy} onSaved={onSaved} onOpenCapture={onNotes} active={target === "note"} /></div>
      <div hidden={!bodyVisible}>{bodyFocus && <BodyScreen foodLookupEnabled={hiddenFeatures.foodLookup} correctionRequest={target === "record" ? correctionRequest : null} sheetFocus={bodyFocus === "foodLookup" ? "meal" : bodyFocus} focus={bodyFocus === "protein" ? null : bodyFocus} focusRequest={bodyRequest} visible={bodyVisible && target !== null} onMealJourneyInFlightChange={(next) => { const wasBusy = busyRef.current; setBusy(next); if (wasBusy && !next) onSaved(); }} />}</div>
    </LogSheet>
    {receipts.length > 0 && <div className="redesign-toast" role="status">{receipts.map((receipt) => <ReceiptItem key={receipt.id} receipt={receipt} dismiss={() => dismissReceipt(receipt.id)} />)}
      {error && !target && <p role="alert">{error}</p>}
    </div>}
  </>;
}

/**
 * The floating LOG steps aside while you scroll down, so it never sits on the control you are reading
 * toward, and comes back when you scroll up, reach the end, or return to the top. Operator-initiated
 * motion only (SUIT-VOLUME-001); a keyboard focus always brings it back.
 */

/** NAV-001: WATER and MEAL stay as one-tap shortcuts on TODAY. OWNER-GO-001: LOG moved to the bottom bar. */
export function LogActions({ open, busy = false, isInFlight = () => busy }: { open: (target: RecordSheetTarget) => void; busy?: boolean; isInFlight?: () => boolean }) {
  return <div className="console-controls cc-actions cc-actions--two" role="group" aria-label="Log actions">{([['water', 'WATER'], ['meal', 'MEAL']] as const).map(([target, label]) => <button type="button" className="cc-act" aria-label={target === 'water' ? 'Log water' : 'Log a meal'} aria-haspopup="dialog" disabled={busy} key={target} onClick={() => { if (!isInFlight()) open(target); }}>{CcIcon[target === "meal" ? "meal" : "water"]()}{label}</button>)}</div>;
}

const clockOf = (iso: string) => clock24(iso);

/**
 * LOG-TIME-001: one extra tap to say when it happened. NOW is the default; a time ahead within the day
 * is a pre-log. The choice applies to the next log only, then returns to NOW.
 *
 * GRAYSON WHEN upgrade (Gavin, 2026-11-23: "Day picker plus shift-shaped times"): a DAY row puts the log on
 * today, yesterday or an earlier lived day from the last week, and the day's own shift offers START / MID / END /
 * AFTER as one tap. An earlier day has no "now", so it asks for one of those or a time.
 */
const dayWords = (day: LoggableDay) => day.label === "Yesterday" ? "yesterday" : day.label;
const SHIFT_POINTS: { point: ShiftPoint; label: string }[] = [
  { point: "START", label: "START" }, { point: "MID", label: "MID" }, { point: "END", label: "END" }, { point: "AFTER", label: "AFTER" },
];
function WhenRow({ when, onChange, disabled, days, dayId, onDay, shift, clockDatePicker, compact = false }: {
  clockDatePicker?: React.ReactNode;
  /** P-LOG-2 FP-M9: the MEAL sheet shows one NOW chip with EARLIER behind it, so LIKELY NOW sits higher. */
  compact?: boolean;
  when: WhenChoice; onChange: (w: WhenChoice) => void; disabled: boolean;
  days: readonly LoggableDay[]; dayId: string | null; onDay: (id: string | null) => void; shift: { start: Date; end: Date } | null;
}) {
  const ago = (minutes: number) => when.kind === "AGO" && when.minutes === minutes;
  const earlier = days.filter((d) => !d.isToday);
  const todayDay = days.find((d) => d.isToday) ?? null;
  const yesterday = earlier[0]?.label === "Yesterday" ? earlier[0] : null;
  const older = earlier.filter((d) => d !== yesterday);
  const chosen = dayId ? days.find((d) => d.id === dayId) ?? null : null;
  const past = chosen !== null;
  const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const [earlierOpen, setEarlierOpen] = useState(false);
  // An earlier day has no NOW, and a time already picked stays in view, so only today's plain NOW folds the rest away.
  const folded = compact && !past && !earlierOpen && when.kind === "NOW";
  return <div className="log-when-block">
    {earlier.length > 0 && <div className="log-when" role="group" aria-label="Day">
      <span className="log-when__key">DAY</span>
      {/* FP-M6: the night's date under the word, A3's label ("Sat, Dec 12"); the button's name stays the word. */}
      <button type="button" className="chip log-when__daychip" aria-pressed={!past} disabled={disabled} onClick={() => onDay(null)}>TODAY{todayDay && <span className="log-when__date" aria-hidden="true">{livedDayDate(todayDay.startedAt)}</span>}</button>
      {yesterday && <button type="button" className="chip log-when__daychip" aria-pressed={dayId === yesterday.id} disabled={disabled} onClick={() => onDay(yesterday.id)}>YESTERDAY<span className="log-when__date" aria-hidden="true">{livedDayDate(yesterday.startedAt)}</span></button>}
      {older.length > 0 && <select className="input log-when__day" aria-label="Earlier day" disabled={disabled}
        value={older.some((d) => d.id === dayId) ? dayId! : ""} onChange={(e) => onDay(e.target.value || null)}>
        <option value="">EARLIER…</option>
        {older.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
      </select>}
    </div>}
    <div className="log-when" role="group" aria-label="When">
      <span className="log-when__key">WHEN</span>
      {!past && <button type="button" className="chip" aria-pressed={when.kind === "NOW"} disabled={disabled} onClick={() => onChange({ kind: "NOW" })}>NOW</button>}
      {compact && !past && <button type="button" className="chip" aria-expanded={!folded} disabled={disabled}
        onClick={() => { if (folded) setEarlierOpen(true); else { setEarlierOpen(false); onChange({ kind: "NOW" }); } }}>EARLIER</button>}
      {!past && !folded && [30, 60, 120].map((m) => <button type="button" key={m} className="chip" aria-pressed={ago(m)} disabled={disabled} onClick={() => onChange({ kind: "AGO", minutes: m })}>{m < 60 ? `${m} MIN` : `${m / 60} H`} AGO</button>)}
      {!folded && <TimeBox className="input log-when__at" aria-label="Pick a time" disabled={disabled} value={when.kind === "AT" ? when.hhmm : ""} onChange={(hhmm) => onChange(hhmm ? { kind: "AT", hhmm } : { kind: "NOW" })} />}
      {clockDatePicker}
    </div>
    {shift && !folded && <div className="log-when" role="group" aria-label="Shift">
      <span className="log-when__key">SHIFT</span>
      {SHIFT_POINTS.map(({ point, label }) => <button type="button" key={point} className="chip" aria-pressed={when.kind === "SHIFT" && when.point === point} disabled={disabled}
        aria-label={`${label === "AFTER" ? "After shift" : `Shift ${label.toLowerCase()}`}, ${hhmm(shiftPointAt(point, shift))}`}
        onClick={() => onChange({ kind: "SHIFT", point })}>{label} <span className="log-when__clock">{hhmm(shiftPointAt(point, shift))}</span></button>)}
    </div>}
    {past && when.kind !== "AT" && when.kind !== "SHIFT" && <p className="meta log-when__hint">Pick when on {dayWords(chosen)}.</p>}
  </div>;
}

/**
 * FOOD-001: the top of MEAL — MyFitnessPal's "Goal − Food = Remaining" with protein as the headline
 * (owner ruling), and the day's food in the order it was eaten.
 */
function FoodDiaryHeader({ diary, onEdit }: { diary: FoodDiary; onEdit?: ((rootEventId: string) => void) | undefined }) {
  const protein = Math.round(diary.proteinG), target = diary.proteinTargetG;
  const left = target === undefined ? null : Math.max(0, Math.round(target - protein));
  return <section className="food-diary" aria-label="Today's food">
    <p className="food-diary__left">{left === null ? `${protein} g protein today` : left === 0 ? `Protein target met · ${protein} g` : `${left} g protein left`}</p>
    <p className="meta">{target !== undefined ? `${protein} of ${Math.round(target)} g protein · ` : ""}{Math.round(diary.calories).toLocaleString("en-US")} kcal eaten</p>
    {/* NUTRIENTS-001: only when a meal recorded them, with how many did; a target only if one is ever set (none yet). */}
    {(diary.fiberG || diary.sodiumMg) && <p className="meta" data-food-nutrients>{[
      diary.fiberG && `Fiber ${round1(diary.fiberG.total)} g`,
      diary.sodiumMg && `Sodium ${Math.round(diary.sodiumMg.total).toLocaleString("en-US")} mg`,
    ].filter(Boolean).join(" · ")} · from {Math.max(diary.fiberG?.meals ?? 0, diary.sodiumMg?.meals ?? 0)} of {(diary.fiberG ?? diary.sodiumMg)!.ofMeals} meals</p>}
    {diary.entries.length > 0 && <details className="food-diary__list">
      <summary>TODAY'S FOOD ({diary.entries.length})</summary>
      {/* TIMELINE-EDIT-001: a row opens its fixes (change time, amount, remove). */}
      <ol>{diary.entries.map((e, i) => {
        const from = [entrySourceLabel(e.source), e.edited ? "edited" : null].filter(Boolean).join(" · ");
        const text = <><span className="food-diary__time">{clockOf(e.at)}</span> {e.name} · {round1(e.proteinG)} g{e.calories !== null ? ` · ${Math.round(e.calories)} kcal` : ""}{from && <span className="meta food-diary__source"> · {from}</span>}</>;
        return <li key={`${e.at}-${i}`}>{onEdit ? <button type="button" className="food-diary__row" aria-label={`Edit ${e.name} at ${clockOf(e.at)}`} onClick={() => onEdit(e.rootEventId)}>{text}<span className="food-diary__edit" aria-hidden="true">EDIT ›</span></button> : text}</li>;
      })}</ol>
    </details>}
  </section>;
}
