import { offerRoughWeekDraft } from "../roughWeekQueries";
import { offerNightPlan, proposeNightPlan, type NightBlockAsk } from "../nightPlan";
import { BLOCK_MAX_MINUTES, BLOCK_MIN_MINUTES, FLEXIBLE_BLOCK_KINDS, sortBlocks } from "../../domain/nightPlan";
import { resolveDeltaDate } from "../../domain/deltaDates";
import { readDeltaDateContext } from "./deltaDateContext";
import type Anthropic from "@anthropic-ai/sdk";
import { retimeWorkMark, voidWorkMark, captureItem, ensureActiveDay, logBodyweight, logProtein, logSleep, logWater, markWorkEnded, markWorkStarted, noteShiftHandoff, setWorkContext, submitCheckIn, correctWater, correctSleep, correctBodyweight, voidSleepLog, voidBodyweightLog } from "../commands";
import { getActiveDay, getMostRecentBodyweight, getBodyweightEntries, getHydrationEntries, getSleepEntries, getWorkMarks, getWorkPeriodEnded } from "../queries";
import { readAutomationConfig } from "../iftttAutomations";
import { createSavedMeal, logManualMeal, logMeal } from "../nutritionCommands";
import { getActiveWorkoutSession, getPerformedSets } from "../trainQueries";
import { logSet } from "../trainCommands";
import { createObligation, markObligationWaiting, modifyObligation, releaseObligation, satisfyObligation } from "../intentCommands";
import { getObligation } from "../intentQueries";
import { createProject } from "../projectCommands";
import { getProject } from "../projectQueries";
import { createRoutine, getRoutines, matchSteps, modifyRoutine, setRoutineStep } from "../routineCommands";
import { ROUTINE_MOMENTS, ROUTINE_MOMENT_LABELS } from "../../domain/routines";
import { logCleanDay, logUrge } from "../quitCommands";
import { recordMemory } from "../memory";
import { newId } from "../commands";
import { livedDayYmd, readOrderRule } from "../standingOrders";
import { mostRecentBoundaryAtOrBefore } from "../../engine/dayRollover";
import { declineLegacyMemory, getMemories, rememberFact, stopUsingMemory, restoreMemory } from "./alfredMemory";
import { addPersonDate, anchorRule, describeMonthDay } from "../peopleCommands";
import { addHomeItem, describeRepeat, isRealDate, REPEAT_UNITS } from "../homeCommands";
import { formatLocalDate } from "../../engine/scheduledContext";
import { MEMORY_TOPICS } from "../../domain/alfred/types";
import { SHIFT_HANDOFF_MAX_LENGTH, URGE_TRIGGERS } from "../../domain/common/types";
import { getHabitAnswer, setHabitDone } from "../habitCommands";
import { getSavedMeals } from "../nutritionQueries";
import { getActiveHabits } from "../habitQueries";
import { addCollectionItem } from "../collectionCommands";
import { getCollection, getCollections } from "../collectionQueries";
import { confirmScheduleException, confirmShiftSwap } from "../scheduleExceptions";
import { confirmFix, describeFix, resolveFix, hhmm, placeTime } from "./fixEntries";
import { confirmFixCheckIn, describeFixCheckIn, resolveFixCheckIn } from "./fixCheckIn";
import { confirmFixSet, describeFixSet, resolveFixSet } from "./fixSet";
import { matchOne } from "../helper/freeHelper";
import { CLOCK_HHMM } from "../../persistence/intentValidation";
import { db } from "../../persistence/db";
import type { AlfredProposal, ConfirmResult, MealLine } from "./alfredActions";
import { fillMealFromRecord, perOf, sumLines, totalsAt } from "./mealLookupCards";
import { amountText, findMatch, readFoodLookupSettings } from "../foodLookup";
import { describeSourceLine } from "../mealSourceCopy";
import type { ProposalContext } from "./contextActions";

/**
 * ALFRED-TOOLS-001 (Gavin, 2026-11-15: "Start with missions 1 and 2 (tool registry + shift correction)"): the ONE
 * place that says what Alfred and the free helper may propose. Each kind has, side by side: the tool Claude sees (if
 * Alfred may call it), how its raw input is checked into a proposal, how BEYOND fills it from the records before a
 * card shows, the card's one line, the guard re-checked inside the confirm transaction, and the existing BEYOND
 * command the confirm runs (with its undo, where one exists). Every entry states its `autonomy`: a card the operator
 * confirms (ALFRED-001, DOCTRINE-ALFRED-001), or, for the few low-risk logs ALFRED-ACT-001 names, a clear command that
 * runs at once with a 10-second UNDO. The mapped type below makes a kind without an entry a type error.
 */
export type Kind = AlfredProposal["kind"];
export type ProposalOf<K extends Kind> = Extract<AlfredProposal, { kind: K }>;
type Input = Record<string, unknown>;
export interface ActionSpec<K extends Kind> {
  /** What Claude sees. Absent: the free helper makes this card, Alfred cannot. */
  tool?: { description: string; input_schema: Anthropic.Beta.BetaTool["input_schema"] };
  /** Raw tool input to a proposal, or null when it's unusable. Pure. Required with `tool`. */
  parse?: (i: Input) => ProposalOf<K> | null;
  /** Fill the card from the records before it shows. A string goes back to Alfred instead of a card. */
  resolve?: (p: ProposalOf<K>, now: Date) => Promise<ProposalOf<K> | string>;
  /** The card's one line. */
  describe: (p: ProposalOf<K>) => string;
  /** Re-checked inside the confirm's transaction; throws CONTEXT_CHANGED when the record moved since the card. */
  guard?: (p: ProposalOf<K>, expected: ProposalContext) => Promise<void>;
  /** The confirm: runs the matching BEYOND command. */
  confirm: (p: ProposalOf<K>) => Promise<ConfirmResult>;
  /** SHIFT-CORRECT-001: a second line shown on the card before SAVE (what it can't take back), if any. */
  note?: (p: ProposalOf<K>) => string | undefined;
  /** OPEN for a card that only opens a screen; SAVE otherwise. */
  label?: "OPEN" | "SAVE" | "LOG";
  /**
   * ALFRED-ACT-001 (Gavin, 2026-11-15, 04:26 CT: "Yes, low-risk logging runs immediately with undo"): whether a clear
   * command runs at once with a 10-second UNDO, or waits for SAVE on a card. Every kind states it; only the low-risk
   * logs below are "immediate-undo", and even they run at once only when `clear` says so.
   */
  autonomy: Autonomy;
  /**
   * ALFRED-ACT-001: for an "immediate-undo" kind, undefined when this card is clear enough to run at once; otherwise the
   * reason it keeps its card (a missing or unusual amount, a time, an estimate). Reads the records; never writes.
   */
  clear?: (p: ProposalOf<K>, source: ProposalSource) => Promise<string | undefined>;
}
/** ALFRED-ACT-001: immediate with UNDO, or a card he confirms. */
export type Autonomy = "immediate-undo" | "confirm";
/** ALFRED-ACT-001: who read his words into the card: Alfred (Claude) or BEYOND's free helper. */
export type ProposalSource = "alfred" | "helper";
export type Registry = { [K in Kind]: ActionSpec<K> };

const n = (description: string) => ({ type: "number" as const, description });
const s = (description: string) => ({ type: "string" as const, description });
const scale = (description: string, minimum: number) => ({ type: "integer" as const, minimum, maximum: 5, description });
const none = { type: "object" as const, additionalProperties: false, properties: {} };
const obj = (required: string[], properties: Record<string, unknown>) => ({ type: "object" as const, additionalProperties: false, required, properties });
const TIME = s("only if he named when: HH:MM, 24-hour (\"03:10\"), inside the current lived day; omit for now");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined);
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
type Scale = 1 | 2 | 3 | 4 | 5;
type Zero = 0 | Scale;

/** LIFE-HUB-001: a card's date as he'd say it ("Sun, Nov 15"), not YYYY-MM-DD. Review of #362: the year when it isn't this year. */
export const humanDate = (iso: string, now = new Date()) => {
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" as const } : {}) });
};
const hm = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
const at = (p: { at?: string | undefined }) => (p.at ? ` · at ${hhmm(p.at)}` : "");
/** ALFRED-ACT-001: a log he gave a time for keeps its card (BEYOND placed the time in the lived day; he checks it). */
const timed = (p: { at?: string | undefined; time?: string | undefined }) => (p.at || p.time ? "a time was given" : undefined);
const round1 = (v: number) => Math.round(v * 10) / 10;
const within = (v: number, lo: number, hi: number) => (Number.isFinite(v) && v >= lo && v <= hi ? undefined : "an unusual amount");

/** RELATIONSHIPS-001 fix: anchor Alfred's bare RRULE on its due date (or today) so repeats don't drift. */
function anchoredRepeat(rule: string, due: string | undefined): string {
  try { return anchorRule(rule, due ?? formatLocalDate(new Date())); } catch { throw new Error("INVALID_REPEAT: rrule could not be read."); }
}

/** ALFRED-TOOLS-001: a time he named, placed in the active lived day (LOG-TIME-001's rule), before the card shows. */
async function placeAt<P extends { at?: string | undefined; time?: string | undefined }>(p: P, now: Date): Promise<P | string> {
  if (!p.time) return p;
  const day = await getActiveDay();
  const placed = day ? placeTime(p.time, day.startedAt, now, day.createdAt) : null;
  if (!placed) return "That time can't be placed in the current lived day. Give a real time as HH:MM, 24-hour, or leave it out for now.";
  const { time: _time, ...rest } = p;
  return { ...rest, at: placed } as P;
}

/** CONTEXT-ACTIONS guard (review of #357/#366): a task card applies only to the task as it was read. */
async function taskGuard(p: { task_id: string; title: string }, expected: ProposalContext) {
  const current = await getObligation(p.task_id);
  if (!current || current.title !== p.title || expected.taskVersions[p.task_id] !== JSON.stringify(current)) throw new Error("CONTEXT_CHANGED");
}
const taskInput = (i: Input) => { const id = str(i.task_id), t = str(i.title); return id && t ? { task_id: id, title: t } : null; };
const TASK = (what: string) => ({ description: what, input_schema: obj(["task_id", "title"], { task_id: s("id from OPEN TASKS"), title: s("the task's title") }) });

/** Today's latest sleep or weight log (and water, for a plain correction), as the free helper reads it. */
async function latestLog(metric: "water" | "sleep" | "weight") {
  const day = await getActiveDay();
  if (!day) return null;
  if (metric === "water") { const e = (await getHydrationEntries(day.id)).at(-1); return e ? { day: day.id, root: e.rootEventId, head: e.headEventId, value: e.effectiveAmountOz } : null; }
  if (metric === "sleep") { const e = (await getSleepEntries(day.id)).at(-1); return e ? { day: day.id, root: e.rootEventId, head: e.headEventId, value: e.effectiveDurationMinutes } : null; }
  const e = (await getBodyweightEntries(day.id)).at(-1);
  return e ? { day: day.id, root: e.rootEventId, head: e.headEventId, value: e.effectiveWeightLbs } : null;
}
const metricOf = (v: unknown) => (v === "water" || v === "sleep" || v === "weight" ? v : undefined);
const describeMetric = (metric: "water" | "sleep" | "weight", v: number) => (metric === "water" ? `${v} oz` : metric === "sleep" ? hm(v) : `${v} lbs`);

export const REGISTRY: Registry = {
  log_meal: {
    autonomy: "immediate-undo",
    // GRAYSON-MEAL-LOOKUP-001 (L1): food that isn't a saved meal is looked up first (food_lookup) and logged by its
    // source and id; BEYOND fills the numbers from the record (default 2). Delta's own estimate only when nothing
    // matches, with one line per food and the amount it assumed (default 10).
    tool: { description: "Propose logging food the operator says he ate. Use saved_meal_id when it matches one of his SAVED MEALS. For any other food, call food_lookup first and pass the chosen match's source and source_id with servings (how many of its serving he ate; set amount_guessed when he didn't say an amount); BEYOND fills the numbers from the record, so give none. Only when food_lookup finds nothing, give your own estimate with source \"estimate\" and items: one line per food with the amount you assumed, and when a food is usually cooked in fat and he didn't say how, a separate cooking-fat line (\"Cooking oil · 1 tbsp\", cooking_fat true) he can remove. Give time only when he said when he ate it.",
      input_schema: obj(["name"], {
        saved_meal_id: s("id from SAVED MEALS when it matches"), name: s("what he ate, in his words"),
        source: { type: "string", enum: ["usda", "off", "saved", "estimate"], description: "where the numbers come from: a food_lookup match's source, or estimate" },
        source_id: s("the food_lookup match's source_id"), servings: n("servings of the saved meal or of the match's serving, default 1"),
        amount_guessed: { type: "boolean", description: "true when he didn't say how much and you chose the amount" },
        calories: n("kcal for the amount eaten (estimate only)"), protein_g: n("grams of protein (estimate only)"), carbs_g: n("grams of carbs (estimate only)"), fat_g: n("grams of fat (estimate only)"),
        items: { type: "array", description: "estimate only: one line per food you counted", items: { type: "object", additionalProperties: false, required: ["name", "amount", "calories", "protein_g", "carbs_g", "fat_g"], properties: {
          name: s("the food"), amount: s("the amount you assumed, e.g. \"6 oz\""), calories: n("kcal"), protein_g: n("g protein"), carbs_g: n("g carbs"), fat_g: n("g fat"),
          assumed: { type: "boolean", description: "true when you assumed the amount" }, cooking_fat: { type: "boolean", description: "true for a cooking-fat line you added" } } } },
        time: TIME }) },
    parse: (i) => {
      const nm = str(i.name);
      if (!nm) return null;
      const source = i.source === "usda" || i.source === "off" || i.source === "saved" || i.source === "estimate" ? i.source : undefined;
      const items = Array.isArray(i.items) ? i.items.flatMap((raw): MealLine[] => {
        const l = (raw && typeof raw === "object" ? raw : {}) as Input;
        const name = str(l.name), amount = str(l.amount) ?? "", kcal = num(l.calories);
        return name && kcal !== undefined ? [{ name, amount, calories: kcal, protein_g: num(l.protein_g) ?? 0, carbs_g: num(l.carbs_g) ?? 0, fat_g: num(l.fat_g) ?? 0,
          ...(l.assumed === true ? { assumed: true } : {}), ...(l.cooking_fat === true ? { cooking_fat: true } : {}) }] : [];
      }).slice(0, 12) : [];
      const lookedUp = (source === "usda" || source === "off") && !!str(i.source_id);
      const kcal = num(i.calories), p = num(i.protein_g);
      if (!lookedUp && !str(i.saved_meal_id) && !items.length && (kcal === undefined || p === undefined)) return null;
      return { kind: "log_meal", name: nm, calories: kcal ?? 0, protein_g: p ?? 0, carbs_g: num(i.carbs_g), fat_g: num(i.fat_g), saved_meal_id: str(i.saved_meal_id), servings: num(i.servings), time: str(i.time),
        ...(source ? { source } : {}), ...(str(i.source_id) ? { source_id: str(i.source_id) } : {}), ...(i.amount_guessed === true ? { amount_guessed: true } : {}), ...(items.length ? { items } : {}) };
    },
    resolve: async (p, now) => {
      const placed = await placeAt(p, now);
      return typeof placed === "string" ? placed : fillMealFromRecord(placed);
    },
    // ALFRED-ACT-001: at once only for one of his saved meals (its numbers are his own; 0.25 to 3 servings). Alfred's
    // estimate keeps its card, so he sees the guess before it counts; so does a new food with typed numbers, which keeps
    // SAVE + REMEMBER MEAL on offer. GRAYSON-MEAL-LOOKUP-001 default 5: a looked-up food stays a card until LOG,
    // unless FOOD LOOKUP's "log looked-up foods at once" is on.
    clear: async (p, source) => {
      if (timed(p)) return timed(p);
      if (p.remember) return "it also keeps a saved meal";
      if (p.source === "usda" || p.source === "off") return readFoodLookupSettings().logAtOnce ? within(p.servings ?? 1, 0.25, 3) : "a looked-up food (LOG to count it)";
      if (!p.saved_meal_id) return source === "alfred" ? "the macros are Delta's estimate" : "a new food (SAVE + REMEMBER MEAL is offered)";
      const meal = (await getSavedMeals()).find((m) => m.id === p.saved_meal_id);
      if (!meal) return "no saved meal matches";
      return within(p.servings ?? 1, 0.25, 3);
    },
    describe: (p) => `Log ${p.name}${p.servings && p.servings !== 1 && !p.source_id ? ` × ${p.servings}` : ""} · ${Math.round(p.calories)} kcal · ${Math.round(p.protein_g)} g protein${at(p)}`,
    // Default 3: the source line under the meal.
    note: (p) => p.source ? describeSourceLine(p.source, { recordName: p.source_name, amount: p.serving ? amountText(p.serving, p.servings ?? 1) : undefined, amountGuessed: p.amount_guessed, usual: p.usual }) : undefined,
    confirm: async (p) => {
      const day = await ensureActiveDay();
      if (p.saved_meal_id) {
        try { return { undo: { kind: "meal", dayId: day.id, eventId: (await logMeal(day.id, p.saved_meal_id, p.servings ?? 1, p.at)).eventId } }; } catch { /* unknown id: log as given */ }
      }
      // Default 2: a looked-up food's numbers are refilled from its record at confirm, at the card's amount.
      const record = (p.source === "usda" || p.source === "off") && p.source_id ? await findMatch(p.source, p.source_id) : null;
      if ((p.source === "usda" || p.source === "off") && !record) throw new Error("CHANGED_SINCE_CARD: that food's record isn't available any more. Look it up again");
      const fromRecord = record ? totalsAt(perOf(record), p.servings ?? 1) : null;
      const totals = fromRecord ?? (p.items?.length ? sumLines(p.items) : null);
      const numbers = { calories: Math.round(totals?.calories ?? p.calories), proteinG: round1(totals?.protein_g ?? p.protein_g), carbsG: round1(totals?.carbs_g ?? p.carbs_g ?? 0), fatG: round1(totals?.fat_g ?? p.fat_g ?? 0),
        ...(fromRecord?.fiber_g !== undefined ? { fiberG: fromRecord.fiber_g } : {}), ...(fromRecord?.sodium_mg !== undefined ? { sodiumMg: fromRecord.sodium_mg } : {}) };
      if (p.remember) {
        // Default 11: kept as his own meal, these are his numbers from now on ("saved").
        const kept = await createSavedMeal({ name: p.name.slice(0, 80), ...numbers });
        return { undo: { kind: "meal", dayId: day.id, eventId: (await logMeal(day.id, kept.id, 1, p.at)).eventId } };
      }
      // Provenance comes only from the proposal: Delta's path always sets it in resolve (a record's source, or
      // "estimate"). A card built from numbers he typed (the free helper) has none and reads "not recorded", like the
      // meal sheet's NEW MEAL (#828 review B1): it is never called Delta's estimate.
      const source = p.source;
      return { undo: { kind: "meal", dayId: day.id, eventId: (await logManualMeal(day.id, { name: p.name, ...numbers, ...(source ? { source } : {}), ...(record ? { sourceId: record.sourceId } : {}) }, false, p.at)).eventId } };
    },
  },
  log_water: {
    autonomy: "immediate-undo",
    tool: { description: "Propose logging water or another plain drink, in fluid ounces. Give time only when he said when.", input_schema: obj(["oz"], { oz: n("fluid ounces"), time: TIME }) },
    parse: (i) => { const oz = num(i.oz); return oz ? { kind: "log_water", oz, time: str(i.time) } : null; },
    resolve: placeAt,
    clear: async (p) => timed(p) ?? within(p.oz, 1, 64),
    describe: (p) => `Log ${Math.round(p.oz)} oz water${at(p)}`,
    confirm: async (p) => { const day = await ensureActiveDay(); return { undo: { kind: "water", dayId: day.id, eventId: await logWater(day.id, Math.round(p.oz), p.at) } }; },
  },
  // ALFRED-TOOLS-001: protein on its own (a shake, a bar's grams), the LOG sheet's PROTEIN.
  log_protein: {
    autonomy: "immediate-undo",
    tool: { description: "Propose logging protein on its own (a shake, a scoop) in grams, when he gives grams rather than a meal. Give time only when he said when.", input_schema: obj(["grams"], { grams: n("grams of protein"), time: TIME }) },
    parse: (i) => { const g = num(i.grams); return g && g <= 1000 ? { kind: "log_protein", grams: g, time: str(i.time) } : null; },
    resolve: placeAt,
    clear: async (p) => timed(p) ?? within(p.grams, 1, 100),
    describe: (p) => `Log ${Math.round(p.grams)} g protein${at(p)}`,
    confirm: async (p) => { const day = await ensureActiveDay(); return { undo: { kind: "protein", dayId: day.id, eventId: await logProtein(day.id, Math.round(p.grams), p.at) } }; },
  },
  log_sleep: {
    autonomy: "confirm",
    tool: { description: "Propose logging sleep he describes, as a duration. Main sleep unless he says nap.", input_schema: obj(["minutes"], { minutes: n("minutes slept"), nap: { type: "boolean", description: "true for a nap" } }) },
    parse: (i) => { const m = num(i.minutes); return m ? { kind: "log_sleep", minutes: Math.round(m), nap: i.nap === true } : null; },
    describe: (p) => `Log ${p.nap ? "nap" : "main sleep"} ${hm(p.minutes)}`,
    confirm: async (p) => { const day = await ensureActiveDay(); return { undo: { kind: "sleep", dayId: day.id, eventId: await logSleep(day.id, p.minutes, p.nap ? "SUPPLEMENTAL" : "PRIMARY") } }; },
  },
  log_weight: {
    autonomy: "immediate-undo",
    tool: { description: "Propose logging a bodyweight he reports, in pounds.", input_schema: obj(["lbs"], { lbs: n("pounds") }) },
    parse: (i) => { const lbs = num(i.lbs); return lbs ? { kind: "log_weight", lbs } : null; },
    // ALFRED-ACT-001: at once only within 10 lb of his last weigh-in; a first weigh-in or a big jump (a typo?) keeps its card.
    clear: async (p) => {
      const last = await getMostRecentBodyweight();
      if (last === undefined) return "no earlier weigh-in to compare";
      return Math.abs(p.lbs - last) <= 10 ? undefined : "far from his last weigh-in";
    },
    describe: (p) => `Log weight ${p.lbs} lb`,
    confirm: async (p) => { const day = await ensureActiveDay(); return { undo: { kind: "weight", dayId: day.id, eventId: await logBodyweight(day.id, p.lbs) } }; },
  },
  // CORRECTIONS-001, opened to Alfred by ALFRED-TOOLS-001: today's latest water, sleep or weight, through its correction chain.
  correct_log: {
    autonomy: "confirm",
    tool: { description: "Propose correcting today's latest water, sleep or weight log to the right amount (water oz, sleep minutes, weight lbs). BEYOND fills in which log and its current value. For meals, protein, older water, or an older sleep or weight use fix_entry.",
      input_schema: obj(["metric", "to"], { metric: { type: "string", enum: ["water", "sleep", "weight"] }, to: n("the right amount: oz, minutes or lbs") }) },
    parse: (i) => { const metric = metricOf(i.metric), to = num(i.to); return metric && to ? { kind: "correct_log", metric, target_id: "", from: 0, to: metric === "weight" ? to : Math.round(to) } : null; },
    resolve: async (p) => {
      const last = await latestLog(p.metric);
      if (!last) return `No ${p.metric} logged today to correct. Say so, or propose logging it.`;
      if (last.value === p.to) return `Today's latest ${p.metric} is already ${describeMetric(p.metric, p.to)}.`;
      return { ...p, target_id: last.head, from: last.value };
    },
    describe: (p) => p.metric === "water" ? `Change last water: ${p.from} → ${p.to} oz` : p.metric === "sleep" ? `Change last sleep: ${hm(p.from)} → ${hm(p.to)}` : `Change last weight: ${p.from} → ${p.to} lbs`,
    confirm: async (p) => {
      if (!p.target_id) throw new Error("CHANGED_SINCE_CARD: this card has no record behind it.");
      const day = await ensureActiveDay();
      if (p.metric === "water") await correctWater(day.id, p.target_id, p.to);
      else if (p.metric === "sleep") await correctSleep(day.id, p.target_id, p.to);
      else await correctBodyweight(day.id, p.target_id, p.to);
      return {};
    },
  },
  // ALFRED-TOOLS-001: take out today's latest sleep or weight log (the LOG sheet's own void; HISTORY keeps it).
  remove_log: {
    autonomy: "confirm",
    tool: { description: "Propose removing today's latest sleep or weight log when he says it was wrong and shouldn't count. BEYOND fills in which log. HISTORY keeps the original. For meals, water or protein, or an older sleep or weight, use fix_entry.",
      input_schema: obj(["metric"], { metric: { type: "string", enum: ["sleep", "weight"] } }) },
    parse: (i) => (i.metric === "sleep" || i.metric === "weight" ? { kind: "remove_log", metric: i.metric, target_id: "", from: 0 } : null),
    resolve: async (p) => {
      const last = await latestLog(p.metric);
      return last ? { ...p, target_id: last.root, from: last.value } : `No ${p.metric} logged today to remove.`;
    },
    describe: (p) => `Remove today's last ${p.metric === "sleep" ? "sleep" : "weight"} (${describeMetric(p.metric, p.from)})`,
    guard: async (p) => {
      const last = await latestLog(p.metric);
      if (!last || last.root !== p.target_id || last.value !== p.from) throw new Error("CONTEXT_CHANGED");
    },
    confirm: async (p) => {
      const day = await ensureActiveDay();
      const done = p.metric === "sleep" ? await voidSleepLog(day.id, p.target_id) : await voidBodyweightLog(day.id, p.target_id);
      if (!done) throw new Error("LOG_NOT_FOUND: that log was already removed.");
      return {};
    },
  },
  add_reminder: {
    autonomy: "confirm",
    tool: { description: "Propose a reminder or task. due_date is the local calendar date it is due (YYYY-MM-DD). For repeats give an iCalendar RRULE (e.g. FREQ=MONTHLY;BYMONTHDAY=15). Put the time or moment he named (\"after I wake\", \"09:30\") in when_note; a clock time as HH:MM, 24-hour (\"17:30\"), with a due_date becomes the reminder's alert time on that day (same 3-a-day cap and quiet hours).",
      input_schema: obj(["title"], { title: s("short reminder text in his words"), note: s("optional place or other details he gave"), due_date: s("YYYY-MM-DD"), repeat_rrule: s("RRULE, only if it repeats"), when_note: s("time or moment of day he named"), project_id: s("id from OPEN PROJECTS, only when this is a step of that project"), project_title: s("that project's exact title, required with project_id") }) },
    parse: (i) => { const t = str(i.title); const due = str(i.due_date); const note = str(i.note); return t ? { kind: "add_reminder", title: t, ...(note ? { note } : {}), due_date: due && isRealDate(due) ? due : undefined, repeat_rrule: str(i.repeat_rrule), when_note: str(i.when_note), project_id: str(i.project_id), project_title: str(i.project_title) } : null; },
    describe: (p) => `${p.project_id ? `Add step to ${p.project_title ?? "a project"}` : "Remind"}: ${p.title}${p.due_date ? ` · ${humanDate(p.due_date)}` : ""}${p.when_note ? ` · ${p.when_note}` : ""}${p.note ? ` · ${p.note}` : ""}${p.repeat_rrule ? " · repeats" : ""}`,
    resolve: async (p, now) => {
      if (p.due_date && p.due_date < resolveDeltaDate("today", await readDeltaDateContext(now))!) return "That date has passed; check the day with him.";
      return p;
    },
    confirm: async (p) => {
      // PROJECTS-001 review: the card names the project; the save checks it's the same one.
      if (p.project_id) {
        const project = await getProject(p.project_id);
        if (!project || project.title !== p.project_title) throw new Error("PROJECT_MISMATCH: the card's project doesn't match BEYOND's.");
      }
      await createObligation({
        title: p.title,
        // REMIND-AT-001: a clock time on a due date is the reminder's alert time; anything else stays a note.
        ...((p.note || (p.when_note && !(p.due_date && CLOCK_HHMM.test(p.when_note)))) ? {
          description: [p.note, p.when_note && !(p.due_date && CLOCK_HHMM.test(p.when_note)) ? p.when_note : undefined].filter(Boolean).join(" · "),
        } : {}),
        ...(p.due_date ? { dueAt: p.due_date } : {}),
        ...(p.due_date && p.when_note && CLOCK_HHMM.test(p.when_note) ? { remindAt: p.when_note } : {}),
        ...(p.repeat_rrule ? { recurrence: { rrule: anchoredRepeat(p.repeat_rrule, p.due_date) } } : {}),
        ...(p.project_id ? { projectId: p.project_id } : {}),
      });
      return {};
    },
  },
  routine_new: {
    autonomy: "confirm",
    tool: { description: "Propose a ROUTINE he describes for one moment of his rotation: BEFORE_SHIFT, ON_SHIFT, AFTER_SHIFT or DAY_OFF. Steps are his own, short, in order (1 to 15). Use what he says he does; don't add steps he didn't mention without asking.",
      input_schema: obj(["title", "moment", "steps"], { title: s("short name, e.g. Pre-shift"), moment: { type: "string", enum: [...ROUTINE_MOMENTS], description: "when it applies" }, steps: { type: "array", minItems: 1, maxItems: 15, items: s("one step") } }) },
    parse: (i) => {
      const t = str(i.title), moment = ROUTINE_MOMENTS.find((m) => m === i.moment);
      const steps = Array.isArray(i.steps) ? i.steps.flatMap((x) => (str(x) ? [str(x)!] : [])).slice(0, 15) : undefined;
      return t && moment && steps?.length ? { kind: "routine_new", title: t, moment, steps } : null;
    },
    describe: (p) => `New routine · ${ROUTINE_MOMENT_LABELS[p.moment]}: ${p.title} · ${p.steps.map((st, k) => `${k + 1}. ${st}`).join("; ")}`,
    confirm: async (p) => { await createRoutine({ title: p.title, moment: p.moment, steps: p.steps }); return {}; },
  },
  routine_edit: {
    autonomy: "confirm",
    tool: { description: "Propose a change he asked for to one of his ROUTINES (by id): a new name, moment, or the full new list of steps in order. Only when he asks; never change a routine on your own.",
      input_schema: obj(["routine_id", "title"], { routine_id: s("id from ROUTINES"), title: s("the routine's name (new name if renaming)"), moment: { type: "string", enum: [...ROUTINE_MOMENTS], description: "new moment, if changing" }, steps: { type: "array", minItems: 1, maxItems: 15, items: s("one step"), description: "the full new list, if changing steps" } }) },
    parse: (i) => {
      const t = str(i.title), moment = ROUTINE_MOMENTS.find((m) => m === i.moment), id = str(i.routine_id);
      const steps = Array.isArray(i.steps) ? i.steps.flatMap((x) => (str(x) ? [str(x)!] : [])).slice(0, 15) : undefined;
      return id && t ? { kind: "routine_edit", routine_id: id, title: t, moment, steps: steps?.length ? steps : undefined } : null;
    },
    describe: (p) => `Change routine ${p.title}${p.moment ? ` · now ${ROUTINE_MOMENT_LABELS[p.moment].toLowerCase()}` : ""}${p.steps ? ` · steps: ${p.steps.map((st, k) => `${k + 1}. ${st}`).join("; ")}` : ""}`,
    // ROUTINES-001 (review of #357, L3): an edit card applies only to the routine it was proposed for.
    guard: async (p, expected) => { const current = await db.routines.get(p.routine_id); if (!current || expected.routineVersions?.[p.routine_id] !== current.updatedAt) throw new Error("CONTEXT_CHANGED"); },
    confirm: async (p) => {
      const routine = (await getRoutines()).find((r) => r.id === p.routine_id);
      if (!routine || routine.status !== "ACTIVE") throw new Error("ROUTINE_NOT_FOUND: no routine in use with that id.");
      await modifyRoutine(routine.id, { title: p.title, ...(p.moment ? { moment: p.moment } : {}), ...(p.steps ? { steps: matchSteps(routine, p.steps) } : {}) }, routine.updatedAt);
      return {};
    },
  },
  project_new: {
    autonomy: "confirm",
    tool: { description: "Propose a new PROJECT: something finite he wants to get done (renew a passport, clear the garage), with its first steps. Use it when he asks for help getting something done. Steps are concrete actions in his words, 1 to 8, in a sensible order. Give a due_date only for a date he named or one that is a fact (an appointment). Not for ongoing direction: that is a Mission.",
      input_schema: obj(["title", "steps"], { title: s("short project name"), finish: s("what finished looks like, in his words, if he said"), steps: { type: "array", minItems: 1, maxItems: 8, items: obj(["title"], { title: s("one concrete step"), due_date: s("YYYY-MM-DD, only if known") }) } }) },
    parse: (i) => {
      const t = str(i.title);
      const steps = (Array.isArray(i.steps) ? i.steps : []).slice(0, 8).flatMap((raw) => {
        const r = (raw && typeof raw === "object" ? raw : {}) as Input;
        const st = str(r.title), due = str(r.due_date);
        return st ? [{ title: st, due_date: due && isRealDate(due) ? due : undefined }] : [];
      });
      return t && steps.length ? { kind: "project_new", title: t, finish: str(i.finish), steps } : null;
    },
    describe: (p) => `New project: ${p.title}${p.finish ? ` (finished when ${p.finish})` : ""} · ${p.steps.length} ${p.steps.length === 1 ? "step" : "steps"}: ${p.steps.map((st, k) => `${k + 1}. ${st.title}${st.due_date ? ` (${humanDate(st.due_date)})` : ""}`).join("; ")}`,
    confirm: async (p) => { await createProject({ title: p.title, ...(p.finish ? { finish: p.finish } : {}) }, p.steps.map((st) => ({ title: st.title, ...(st.due_date ? { dueAt: st.due_date } : {}) }))); return {}; },
  },
  capture_note: {
    autonomy: "confirm",
    tool: { description: "Propose saving a note or thought he wants kept, with no due date.", input_schema: obj(["text"], { text: s("the note") }) },
    parse: (i) => { const t = str(i.text); return t ? { kind: "capture_note", text: t } : null; },
    describe: (p) => `Note: ${p.text}`,
    confirm: async (p) => { await captureItem(p.text); return {}; },
  },
  check_in: {
    autonomy: "confirm",
    tool: { description: "Propose BEYOND's check-in from how he says he feels. Use the scales from his words; if he hasn't said enough to place energy, stress, soreness or alcohol urge, ask instead of guessing. Mood is optional: leave it out unless he gives one, and never ask him to rate it. BEYOND's Engine reads the check-in and makes its own recommendation.",
      input_schema: obj(["energy", "stress", "soreness", "alcohol_urge"], { energy: scale("1 drained … 5 sharp", 1), stress: scale("1 calm … 5 maxed", 1), mood: scale("1 low … 5 good", 1), soreness: scale("0 none … 5 very sore", 0), alcohol_urge: scale("0 none … 5 strong", 0) }) },
    parse: (i) => {
      const v = (x: unknown, min: number) => (typeof x === "number" && Number.isInteger(x) && x >= min && x <= 5 ? x : undefined);
      const energy = v(i.energy, 1), stress = v(i.stress, 1), mood = v(i.mood, 1), soreness = v(i.soreness, 0), urge = v(i.alcohol_urge, 0);
      // INSIDE-015: a missing mood is fine; a mood that is given must still be 1–5.
      const moodOk = i.mood === undefined || i.mood === null || mood !== undefined;
      return energy && stress && moodOk && soreness !== undefined && urge !== undefined
        ? { kind: "check_in", energy: energy as Scale, stress: stress as Scale, ...(mood !== undefined ? { mood: mood as Scale } : {}), soreness: soreness as Zero, alcohol_urge: urge as Zero } : null;
    },
    describe: (p) => `Check in · energy ${p.energy} · stress ${p.stress}${p.mood !== undefined ? ` · mood ${p.mood}` : ""} · soreness ${p.soreness} · urge ${p.alcohol_urge}`,
    confirm: async (p) => { const day = await ensureActiveDay(); await submitCheckIn(day.id, { energy: p.energy, stress: p.stress, ...(p.mood !== undefined ? { mood: p.mood } : {}), soreness: p.soreness, alcoholUrge: p.alcohol_urge }); return {}; },
  },
  work_started: {
    autonomy: "confirm",
    tool: { description: "Propose recording that his shift has actually started, now (he says he's at work, clocked in, started).", input_schema: none },
    parse: () => ({ kind: "work_started" }),
    describe: () => "Started work",
    confirm: async () => { const day = await ensureActiveDay(); await markWorkStarted(day.id); return {}; },
  },
  work_ended: {
    autonomy: "confirm",
    tool: { description: "Propose recording that his shift is over, now (he says he's off, done, leaving work). Never for a shift that is still going.", input_schema: none },
    parse: () => ({ kind: "work_ended" }),
    describe: () => "Work ended",
    confirm: async () => { const day = await ensureActiveDay(); await markWorkEnded(day.id); return {}; },
  },
  // ALFRED-TOOLS-001: today is a work day or a day off (TODAY's own WORK/OFF switch, always his MANUAL declaration).
  set_work_context: {
    autonomy: "confirm",
    tool: { description: "Propose setting TODAY (the current lived day) as a work day or a day off, when he says today is different from what BEYOND shows (\"I'm off today\", \"got called in\"). Not for future days: use schedule_change.",
      input_schema: obj(["context"], { context: { type: "string", enum: ["WORK", "OFF"] } }) },
    parse: (i) => (i.context === "WORK" || i.context === "OFF" ? { kind: "set_work_context", context: i.context } : null),
    resolve: async (p) => {
      const day = await getActiveDay();
      if (!day) return "There's no lived day open yet; BEYOND starts one when he logs something.";
      if (day.workContext === p.context) return `Today is already ${p.context === "WORK" ? "a work day" : "a day off"} in BEYOND.`;
      return { ...p, day_id: day.id };
    },
    describe: (p) => (p.context === "WORK" ? "Today is a work day" : "Today is a day off"),
    confirm: async (p) => {
      const day = await ensureActiveDay();
      if (p.day_id && day.id !== p.day_id) throw new Error("CONTEXT_CHANGED");
      await setWorkContext(day.id, p.context, "MANUAL");
      return {};
    },
  },
  // SCHEDULE-EXCEPTIONS-001, opened to Alfred by ALFRED-TOOLS-001: overtime or time off on one future day.
  schedule_change: {
    autonomy: "confirm",
    tool: { description: "Propose a confirmed change to his schedule on ONE future day: an extra shift (WORK on a scheduled day off) or time off (OFF on a scheduled work day). Use the date the shift starts. Not for today: use set_work_context.",
      input_schema: obj(["date", "kind"], { date: s("YYYY-MM-DD, a future day"), kind: { type: "string", enum: ["WORK", "OFF"] }, note: s("why, in his words, if he said") }) },
    parse: (i) => { const d = str(i.date); return d && isRealDate(d) && (i.kind === "WORK" || i.kind === "OFF") ? { kind: "schedule_change", date: d, work: i.kind, note: str(i.note) } : null; },
    describe: (p) => `${p.work === "WORK" ? "Extra shift" : "Day off"} · ${humanDate(p.date)}${p.note ? ` · ${p.note}` : ""}`,
    confirm: async (p) => { await confirmScheduleException({ date: p.date, kind: p.work, ...(p.note ? { note: p.note } : {}) }); return {}; },
  },
  schedule_swap: {
    autonomy: "confirm",
    tool: { description: "Propose a shift swap: he works work_date (a scheduled day off) instead of off_date (a scheduled work day). Both future days.",
      input_schema: obj(["work_date", "off_date"], { work_date: s("YYYY-MM-DD he will now work"), off_date: s("YYYY-MM-DD he will now have off"), note: s("why, if he said") }) },
    parse: (i) => { const w = str(i.work_date), o = str(i.off_date); return w && o && isRealDate(w) && isRealDate(o) ? { kind: "schedule_swap", work_date: w, off_date: o, note: str(i.note) } : null; },
    describe: (p) => `Swap shifts · work ${humanDate(p.work_date)} · off ${humanDate(p.off_date)}${p.note ? ` · ${p.note}` : ""}`,
    confirm: async (p) => { await confirmShiftSwap({ workDate: p.work_date, offDate: p.off_date, ...(p.note ? { note: p.note } : {}) }); return {}; },
  },
  // SHIFT-CORRECT-001 (Gavin, 2026-11-15: "Yes, amend WORK TRANSITION to allow explicit shift start/end corrections"):
  // his screenshot's "Im still working till 0600. Fix my log" is a reopen; "I got off at 06:00" later is move_end.
  shift_fix: {
    autonomy: "confirm",
    tool: { description: "Propose correcting TODAY's recorded shift marks: move_end (the shift really ended at an earlier time than recorded, or a later one that has already passed), move_start (it really started at another time), reopen (it was marked ended but he is still working: the end is taken back and he marks WORK ENDED when he's off; put the time he says he works till in until), remove_start (a start marked by mistake, only while no end is recorded). Times are HH:MM, 24-hour, never later than now. BEYOND fills the card from the records.",
      input_schema: obj(["action"], { action: { type: "string", enum: ["move_start", "move_end", "reopen", "remove_start"] }, time: s("move_start/move_end: the real time, HH:MM 24-hour"), until: s("reopen only: when he says he works till, HH:MM") }) },
    parse: (i) => {
      const action = i.action === "move_start" || i.action === "move_end" || i.action === "reopen" || i.action === "remove_start" ? i.action : undefined;
      if (!action) return null;
      const time = str(i.time), until = str(i.until);
      if ((action === "move_start" || action === "move_end") && !time) return null;
      return { kind: "shift_fix", action, ...(time && action.startsWith("move") ? { time } : {}), ...(until && action === "reopen" && /^\d{2}:\d{2}$/.test(until) ? { until } : {}) };
    },
    resolve: async (p, now) => {
      const day = await getActiveDay();
      if (!day) return "There's no lived day open, so there's no shift to correct.";
      const marks = await getWorkMarks(day.id);
      const base = { ...p, day_id: day.id };
      if (p.action === "reopen") {
        if (!marks.ended) return "His shift isn't marked ended, so there is nothing to reopen; it is still running in BEYOND.";
        if (day.workContext !== "WORK") return "Today isn't set as a work day, so there's no shift to reopen.";
        return { ...base, mark_event_id: marks.ended.eventId, from_at: marks.ended.occurredAt };
      }
      if (p.action === "remove_start") {
        if (!marks.started) return "No shift start is recorded today.";
        if (marks.ended) return "The shift is marked ended; reopen it first, or move the start instead.";
        return { ...base, mark_event_id: marks.started.eventId, from_at: marks.started.occurredAt };
      }
      const target = p.action === "move_end" ? marks.ended : marks.started;
      if (!target) return p.action === "move_end" ? "No shift end is recorded today. If he's off now, propose work_ended; it records now." : "No shift start is recorded today. If he's at work, propose work_started; it records now.";
      const to = p.time ? placeTime(p.time, day.startedAt, now, day.createdAt) : null;
      if (!to) return "That time can't be placed in today's lived day. Give a real time as HH:MM, 24-hour.";
      if (Date.parse(to) > now.getTime()) return p.action === "move_end" ? "That end time hasn't happened yet. If he's still working, propose reopen (with until), and he marks WORK ENDED when he's off." : "A shift start can't be later than now.";
      if (Date.parse(to) === Date.parse(target.occurredAt)) return `The shift ${p.action === "move_end" ? "end" : "start"} is already ${hhmm(to)}.`;
      if (p.action === "move_end" && marks.started && Date.parse(to) <= Date.parse(marks.started.occurredAt)) return `A shift end must be after its start (${hhmm(marks.started.occurredAt)}).`;
      if (p.action === "move_start" && marks.ended && Date.parse(to) >= Date.parse(marks.ended.occurredAt)) return `A shift start must be before its end (${hhmm(marks.ended.occurredAt)}).`;
      const { time: _time, ...rest } = base;
      return { ...rest, mark_event_id: target.eventId, from_at: target.occurredAt, to_at: to };
    },
    describe: (p) => {
      const from = p.from_at ? hhmm(p.from_at) : "?";
      if (p.action === "reopen") return `Reopen shift (marked ended ${from})${p.until ? ` · working till ${p.until}` : ""}`;
      if (p.action === "remove_start") return `Remove shift start (${from})`;
      return `Shift ${p.action === "move_end" ? "end" : "start"} ${from} → ${p.to_at ? hhmm(p.to_at) : "?"}`;
    },
    note: (p) => {
      const ifttt = readAutomationConfig();
      const ran = (p.action === "reopen" || p.action === "move_end") && ifttt.enabled && ifttt.events.includes("work_ended")
        ? " Your “work ended” phone automation already ran when it was marked; this can't take that back." : "";
      if (p.action === "reopen") return `TODAY offers WORK ENDED again; tap it when you're off. HISTORY keeps the ${p.from_at ? hhmm(p.from_at) : "original"} mark.${ran}`;
      return `HISTORY keeps the original mark.${ran}`;
    },
    guard: async (p) => {
      if (!p.day_id || !p.mark_event_id) throw new Error("CONTEXT_CHANGED");
      const marks = await getWorkMarks(p.day_id);
      const current = p.action === "move_end" || p.action === "reopen" ? marks.ended : marks.started;
      if (!current || current.eventId !== p.mark_event_id || current.occurredAt !== p.from_at) throw new Error("CONTEXT_CHANGED");
    },
    confirm: async (p) => {
      if (!p.day_id) throw new Error("CHANGED_SINCE_CARD: this card has no record behind it.");
      if (p.action === "reopen") { if (!(await voidWorkMark(p.day_id, "ENDED"))) throw new Error("WORK_MARK_NOT_FOUND: the shift isn't marked ended any more."); return {}; }
      if (p.action === "remove_start") { if (!(await voidWorkMark(p.day_id, "STARTED"))) throw new Error("WORK_MARK_NOT_FOUND: no shift start is recorded any more."); return {}; }
      await retimeWorkMark(p.day_id, p.action === "move_end" ? "ENDED" : "STARTED", p.to_at!);
      return {};
    },
  },
  // NOTES-HANDOFF-001, opened to Alfred: a note for his next shift, on a day whose shift is marked ended.
  handoff_note: {
    autonomy: "confirm",
    tool: { description: `Propose a handoff note for his NEXT shift (what to pick up, who to call), only after today's shift is marked ended. At most ${SHIFT_HANDOFF_MAX_LENGTH} characters, in his words.`,
      input_schema: obj(["note"], { note: s("the note") }) },
    parse: (i) => { const t = str(i.note); return t ? { kind: "handoff_note", note: t } : null; },
    resolve: async (p) => {
      if (p.note.length > SHIFT_HANDOFF_MAX_LENGTH) return `A handoff note is at most ${SHIFT_HANDOFF_MAX_LENGTH} characters; shorten it.`;
      const day = await getActiveDay();
      if (!day || !(await getWorkPeriodEnded(day.id))) return "A handoff note goes on a day whose shift is marked ended. Propose work_ended first if he is off, or capture_note instead.";
      return { ...p, day_id: day.id };
    },
    describe: (p) => `Note for next shift: ${p.note}`,
    confirm: async (p) => {
      const day = await ensureActiveDay();
      if (p.day_id && day.id !== p.day_id) throw new Error("CONTEXT_CHANGED");
      await noteShiftHandoff(day.id, p.note);
      return {};
    },
  },
  task_done: {
    autonomy: "confirm",
    tool: TASK("Propose marking one of his OPEN TASKS done. Use the task's id from the records."),
    parse: (i) => { const t = taskInput(i); return t ? { kind: "task_done", ...t } : null; },
    describe: (p) => `Done: ${p.title}`,
    guard: taskGuard,
    confirm: async (p) => { await satisfyObligation(p.task_id); return {}; },
  },
  // ALFRED-TOOLS-001: "no longer needed" (RELEASED, distinct from done) and "waiting on someone".
  task_release: {
    autonomy: "confirm",
    tool: TASK("Propose dropping one of his OPEN TASKS because it's no longer needed (not done). Only when he says so."),
    parse: (i) => { const t = taskInput(i); return t ? { kind: "task_release", ...t } : null; },
    describe: (p) => `No longer needed: ${p.title}`,
    guard: taskGuard,
    confirm: async (p) => { await releaseObligation(p.task_id); return {}; },
  },
  task_waiting: {
    autonomy: "confirm",
    tool: TASK("Propose marking one of his OPEN TASKS as waiting on someone or something else."),
    parse: (i) => { const t = taskInput(i); return t ? { kind: "task_waiting", ...t } : null; },
    describe: (p) => `Waiting: ${p.title}`,
    guard: taskGuard,
    confirm: async (p) => { await markObligationWaiting(p.task_id); return {}; },
  },
  task_new_date: {
    autonomy: "confirm",
    tool: { description: "Propose moving one of his OPEN TASKS to a new due date (YYYY-MM-DD). Use the task's id from the records.",
      input_schema: obj(["task_id", "title", "due_date"], { task_id: s("id from OPEN TASKS"), title: s("the task's title"), due_date: s("YYYY-MM-DD") }) },
    parse: (i) => { const t = taskInput(i), due = str(i.due_date); return t && due && isRealDate(due) ? { kind: "task_new_date", ...t, due_date: due } : null; },
    describe: (p) => `New date: ${p.title} · ${humanDate(p.due_date)}`,
    guard: taskGuard,
    confirm: async (p) => { await modifyObligation(p.task_id, { dueAt: p.due_date }); return {}; },
  },
  // WEEK-PLAN-001: the day he means to work on an open task (its planned date), not its due date.
  task_plan: {
    autonomy: "confirm",
    tool: { description: "Propose the day he'll work on one of his OPEN TASKS (its planned date, YYYY-MM-DD), for planning his week. Not its due date. One card per task; fit his shifts and sleep, keep work nights light, and never treat unknown time as free.",
      input_schema: obj(["task_id", "title", "planned_date"], { task_id: s("id from OPEN TASKS"), title: s("the task's title"), planned_date: s("YYYY-MM-DD") }) },
    parse: (i) => { const t = taskInput(i), day = str(i.planned_date); return t && day && isRealDate(day) ? { kind: "task_plan", ...t, planned_date: day } : null; },
    describe: (p) => `Plan: ${p.title} · ${humanDate(p.planned_date)}`,
    guard: taskGuard,
    confirm: async (p) => { await modifyObligation(p.task_id, { plannedAt: p.planned_date }); return {}; },
  },
  // HABITS-001 (free helper), opened to Alfred by name: BEYOND finds the habit, never Alfred's guess.
  habit_done: {
    autonomy: "immediate-undo",
    tool: { description: "Propose ticking one of his habits done for today, by the habit's name as he says it. BEYOND finds the habit; if it can't, you'll be told.", input_schema: obj(["habit"], { habit: s("the habit's name") }) },
    parse: (i) => { const h = str(i.habit); return h ? { kind: "habit_done", habit_id: "", name: h } : null; },
    resolve: async (p) => {
      if (p.habit_id) return p;
      const habit = matchOne(await getActiveHabits(), p.name);
      return habit ? { ...p, habit_id: habit.id, name: habit.name } : `No single habit matches "${p.name}". Ask him which habit he means.`;
    },
    // ALFRED-ACT-001: at once only for one active habit BEYOND found that isn't already done today.
    clear: async (p) => {
      if (!p.habit_id || !(await getActiveHabits()).some((h) => h.id === p.habit_id)) return "no single habit matched";
      const day = await getActiveDay();
      return day && (await getHabitAnswer(p.habit_id, day.id)) === "DONE" ? "already done today" : undefined;
    },
    describe: (p) => `Done today: ${p.name}`,
    // ALFRED-ACT-001: the answer it had before, so UNDO puts exactly that back.
    confirm: async (p) => {
      const day = await ensureActiveDay();
      const prior = await getHabitAnswer(p.habit_id, day.id);
      const changed = await setHabitDone(p.habit_id, true, day.id);
      return changed ? { undo: { kind: "habit", dayId: day.id, habitId: p.habit_id, prior } } : {};
    },
  },
  routine_tick: {
    autonomy: "confirm",
    describe: (p) => `Tick: ${p.text} (${p.routine_title})`,
    // FREE-HELPER-001 (review of #366): a tick applies only to the active routine it was read from.
    guard: async (p, expected) => {
      const current = await db.routines.get(p.routine_id);
      if (!current || expected.routineVersions?.[p.routine_id] !== current.updatedAt) throw new Error("CONTEXT_CHANGED");
      if (current.status !== "ACTIVE" || !current.steps.some((st) => st.id === p.step_id)) throw new Error("CONTEXT_CHANGED");
    },
    confirm: async (p) => { const day = await ensureActiveDay(); await setRoutineStep(day.id, p.routine_id, p.step_id, true); return {}; },
  },
  // COLLECTIONS-001 (free helper), opened to Alfred by name.
  collection_add: {
    autonomy: "confirm",
    tool: { description: "Propose adding one item to one of his COLLECTIONS (a list he keeps, e.g. Books, Gift ideas), by the collection's name. BEYOND finds the list; if it can't, you'll be told.", input_schema: obj(["collection", "value"], { collection: s("the list's name"), value: s("the item, in his words") }) },
    parse: (i) => { const c = str(i.collection), v = str(i.value); return c && v ? { kind: "collection_add", collection_id: "", collection_name: c, field_id: "", field_label: "", value: v.slice(0, 200) } : null; },
    resolve: async (p) => {
      if (p.collection_id) return p;
      const found = matchOne(await getCollections(), p.collection_name);
      const field = found?.fields[0];
      return found && field ? { ...p, collection_id: found.id, collection_name: found.name, field_id: field.id, field_label: field.label } : `No single collection matches "${p.collection_name}". Ask him which list.`;
    },
    describe: (p) => `Add to ${p.collection_name} · ${p.field_label}: ${p.value}`,
    confirm: async (p) => {
      const collection = await getCollection(p.collection_id);
      if (!collection || collection.name !== p.collection_name || collection.fields[0]?.id !== p.field_id) throw new Error("COLLECTION_MISMATCH");
      await addCollectionItem(collection.id, { [p.field_id]: p.value });
      return {};
    },
  },
  fix_entry: {
    autonomy: "confirm",
    tool: { description: "Propose fixing one meal, water, protein, sleep or weight entry from the last 7 lived days, only when he says it's wrong: move a meal, water or protein to the time he really had it, correct its amount (rename a meal; sleep in whole minutes; weight in lbs), or remove it. A sleep or weigh-in is corrected or removed, never moved. Call day_entries first for the entry's id. BEYOND checks the id and fills the card from the record; he confirms. One card per entry. Never use this to log something new, and never offer a fix he didn't ask for.",
      input_schema: obj(["entry_id", "action"], {
        entry_id: s("the id from day_entries"), action: { type: "string", enum: ["move", "correct", "remove"] },
        time: s("move only: the new time as HH:MM, 24-hour (\"23:00\")"),
        calories: { type: "number", description: "correct, meal only" }, protein_g: { type: "number", description: "correct, meal only" },
        carbs_g: { type: "number", description: "correct, meal only" }, fat_g: { type: "number", description: "correct, meal only" },
        oz: { type: "number", description: "correct, water only" }, grams: { type: "number", description: "correct, protein only" },
        minutes: { type: "number", description: "correct, sleep only: the right length in whole minutes (6 h 30 min is 390)" },
        lbs: { type: "number", description: "correct, weight only: the right weight in pounds" },
        name: s("correct, meal only: the meal's new name (renaming never renames the saved meal it came from)") }) },
    parse: (i) => {
      const id = str(i.entry_id), action = i.action === "move" || i.action === "correct" || i.action === "remove" ? i.action : undefined;
      if (!id || !action) return null;
      const values = { calories: num(i.calories), protein_g: num(i.protein_g), carbs_g: num(i.carbs_g), fat_g: num(i.fat_g), oz: num(i.oz), grams: num(i.grams), minutes: num(i.minutes), lbs: num(i.lbs), name: str(i.name) };
      return { kind: "fix_entry", action, entry_id: id, time: str(i.time), values: Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined)) };
    },
    // ALFRED-FIX-001: a fix is filled from the record before it can be a card; a wrong id or time goes back to Alfred.
    resolve: (p, now) => resolveFix(p, now),
    describe: describeFix,
    // GRAYSON-TELL-DELTA-FIX-001: UNDO puts the entry back as the card showed it.
    confirm: async (p) => ({ undo: await confirmFix(p) }),
  },
  // GRAYSON-TELL-DELTA-FIX-001 part 2: one check-in from the last 7 lived days, only the answers he names.
  fix_check_in: {
    autonomy: "confirm",
    tool: { description: "Propose fixing one check-in from the last 7 lived days, only when he says an answer was wrong (\"my stress was a 2 this morning, not a 4\"). Give only the answers that change; the rest stay as recorded. Energy, stress and mood are 1 to 5; soreness and urge 0 to 5. Call day_entries first for the check-in's id. BEYOND fills the card from the record; he confirms. One card per check-in. Never use this to check in, and never offer a fix he didn't ask for.",
      input_schema: obj(["check_in_id"], {
        check_in_id: s("the check-in's id from day_entries"),
        energy: { type: "integer", description: "1 to 5" }, stress: { type: "integer", description: "1 to 5" }, mood: { type: "integer", description: "1 to 5" },
        soreness: { type: "integer", description: "0 to 5" }, alcohol_urge: { type: "integer", description: "0 to 5" } }) },
    parse: (i) => {
      const id = str(i.check_in_id);
      if (!id) return null;
      const values = { energy: num(i.energy), stress: num(i.stress), mood: num(i.mood), soreness: num(i.soreness), alcoholUrge: num(i.alcohol_urge) };
      const named = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined));
      return Object.keys(named).length ? { kind: "fix_check_in", check_in_id: id, values: named } : null;
    },
    resolve: (p, now) => resolveFixCheckIn(p, now),
    describe: describeFixCheckIn,
    // UNDO: the answers before this fix count again (undoCheckInCorrection).
    confirm: async (p) => ({ undo: await confirmFixCheckIn(p) }),
  },
  // GRAYSON-TELL-DELTA-FIX-001 part 3: one logged set from the last 7 lived days, through TRAIN's own set fixes.
  fix_set: {
    autonomy: "confirm",
    tool: { description: "Propose fixing one logged workout set from the last 7 lived days, only when he says it was wrong (\"my last bench set was 6 reps, not 5\"), should come out, or that he forgot one in a finished workout. action correct: give the weight and/or reps that change. remove: nothing else. add: weight and reps, and set_id of any set of that exercise in that workout. Call day_entries first for the set's id. BEYOND fills the card from the record; he confirms. One card per set. Never use this to log a set in a workout in progress, and never offer a fix he didn't ask for.",
      input_schema: obj(["set_id", "action"], {
        set_id: s("the set's id from day_entries"),
        action: { type: "string", enum: ["correct", "remove", "add"], description: "correct, remove, or add a forgotten set" },
        weight: { type: "number", description: "pounds" }, reps: { type: "integer", description: "1 to 100" } }) },
    parse: (i) => {
      const id = str(i.set_id);
      const action = i.action === "correct" || i.action === "remove" || i.action === "add" ? i.action : null;
      if (!id || !action) return null;
      const weight = num(i.weight), reps = num(i.reps);
      if (action === "correct" && weight === undefined && reps === undefined) return null;
      return { kind: "fix_set", set_id: id, action, ...(weight !== undefined ? { weight } : {}), ...(reps !== undefined ? { reps } : {}) };
    },
    resolve: (p, now) => resolveFixSet(p, now),
    describe: describeFixSet,
    // UNDO: TRAIN's own undoSetFix; refused when the set changed since.
    confirm: async (p) => ({ undo: await confirmFixSet(p) }),
  },
  // GYM-SETS-001: one set into the workout in progress. Free helper only.
  log_set: {
    autonomy: "immediate-undo",
    clear: async (p) => ((await getActiveWorkoutSession())?.id === p.session_id ? undefined : "no workout in progress"),
    describe: (p) => `Log set: ${p.exercise_name} ${p.weight} × ${p.reps}`,
    confirm: async (p) => {
      const session = await getActiveWorkoutSession();
      if (!session || session.id !== p.session_id) throw new Error("WORKOUT_NOT_ACTIVE: that workout is no longer in progress.");
      // The next number after any logged or skipped set of this exercise, as TRAIN numbers them (review of #386).
      const last = Math.max(0, ...(await getPerformedSets(session.id)).filter((st) => st.exerciseId === p.exercise_id && st.setKind !== "WARMUP" && st.setKind !== "DROP").map((st) => st.setNumber));
      await logSet(session.beyondDayId, session.id, p.exercise_id, last + 1, p.weight, p.reps);
      // ALFRED-ACT-001: the set just written, so UNDO takes back exactly this one (TRAIN's own SET_UNDONE).
      const performed = (await getPerformedSets(session.id)).find((st) => st.exerciseId === p.exercise_id && st.setNumber === last + 1 && st.setKind !== "WARMUP" && st.setKind !== "DROP");
      return performed ? { undo: { kind: "set", dayId: session.beyondDayId, sessionId: session.id, performedSetId: performed.id } } : {};
    },
  },
  clean_day: {
    autonomy: "confirm",
    tool: { description: "Propose logging today as a clean day in his QUIT TRACKER, only when he says today was clean.", input_schema: none },
    parse: () => ({ kind: "clean_day" }),
    describe: () => "Log today clean",
    confirm: async () => { const day = await ensureActiveDay(); await logCleanDay(day.id); return {}; },
  },
  open_training: {
    autonomy: "confirm",
    tool: { description: "Offer to open TRAIN so he can start or resume today's workout. BEYOND picks the session there.", input_schema: none },
    parse: () => ({ kind: "open_training" }),
    describe: () => "Open TRAIN for today's workout",
    confirm: async () => ({ open: "TRAIN" }),
    label: "OPEN",
  },
  night_plan: {
    autonomy: "confirm",
    tool: {
      description: "When he talks through tonight (\"lift at 3:30, eat at 4, a call at 5\"): offer TONIGHT'S PLAN filled in. List only what he said he wants to do; BEYOND adds his shift, travel, get ready and sleep itself, so never list those. Nothing can go inside his sleep. It opens the plan for him to change; nothing is saved until he taps ADD TO MY NIGHT. For a correction (\"make the lift 45 minutes\"), offer the whole card again.",
      input_schema: obj(["blocks"], {
        blocks: { type: "array", minItems: 1, maxItems: 8, items: { type: "object", additionalProperties: false, required: ["kind", "name", "time", "minutes"], properties: {
          kind: { type: "string", enum: [...FLEXIBLE_BLOCK_KINDS], description: "what it is" },
          name: s("short, in his words, e.g. \"Lift\", \"Dinner\", \"Call mom\""),
          time: s("when it starts: HH:MM, 24-hour, inside tonight's lived day"),
          minutes: { type: "integer", minimum: BLOCK_MIN_MINUTES, maximum: BLOCK_MAX_MINUTES, description: "how long; his length if he said one" },
        } } },
      }),
    },
    parse: (i) => {
      const blocks: NightBlockAsk[] = (Array.isArray(i.blocks) ? i.blocks : []).flatMap((b: unknown) => {
        const r = (b && typeof b === "object" ? b : {}) as Input;
        const kind = FLEXIBLE_BLOCK_KINDS.find((k) => k === r.kind), name = str(r.name), time = str(r.time), minutes = num(r.minutes);
        return kind && name && time && minutes !== undefined && Number.isInteger(minutes) && minutes >= BLOCK_MIN_MINUTES && minutes <= BLOCK_MAX_MINUTES ? [{ kind, name, time, minutes }] : [];
      }).slice(0, 8);
      return blocks.length ? { kind: "night_plan", blocks } : null;
    },
    resolve: async (p, now) => { const plan = await proposeNightPlan(p.blocks, now); return typeof plan === "string" ? plan : { ...p, plan }; },
    describe: (p) => `Tonight's plan: ${sortBlocks(p.plan?.blocks ?? []).filter((b) => !b.fixed).map((b) => `${b.name} ${hhmm(b.start)}`).join(" · ") || p.blocks.map((b) => `${b.name} ${b.time}`).join(" · ")}`,
    note: () => "Opens tonight's plan with your shift and sleep around it. Nothing is saved until you tap ADD TO MY NIGHT.",
    confirm: async (p) => { if (p.plan) offerNightPlan(p.plan); return { open: "TONIGHT" }; },
    label: "OPEN",
  },
  rough_week: {
    autonomy: "confirm",
    tool: {
      description: "Only when he says he's sick, sore or hurt, slammed with work, away, or having a rough week: offer TRAIN's ROUGH WEEK sheet already filled in. It opens the sheet; nothing is saved until he taps SAVE there. Never offer it unprompted, and never advise on training while sick.",
      input_schema: obj(["reason"], {
        reason: { type: "string", enum: ["SICK", "SORE", "SLAMMED", "AWAY", "ROUGH"], description: "his reason, from his words" },
        days: { type: "integer", minimum: 1, maximum: 14, description: "only if he said how long" },
        areas: { type: "array", items: { type: "string", enum: ["Chest", "Back", "Shoulders", "Arms", "Core", "Legs", "Glutes"] }, description: "SORE only: the area he named" },
      }),
    },
    parse: (i) => {
      const reason = (["SICK", "SORE", "SLAMMED", "AWAY", "ROUGH"] as const).find((r) => r === i.reason);
      const days = num(i.days);
      const areas = Array.isArray(i.areas) ? i.areas.filter((a): a is string => typeof a === "string" && ["Chest", "Back", "Shoulders", "Arms", "Core", "Legs", "Glutes"].includes(a)) : [];
      return reason ? { kind: "rough_week", reason, ...(days && Number.isInteger(days) && days <= 14 ? { days } : {}), ...(reason === "SORE" && areas.length ? { areas } : {}) } : null;
    },
    describe: (p) => `Plan a rough week in TRAIN (${({ SICK: "sick", SORE: "sore or hurt", SLAMMED: "slammed", AWAY: "away", ROUGH: "just rough" } as const)[p.reason]})`,
    note: () => "Opens the sheet filled in. Nothing is saved until you tap SAVE.",
    confirm: async (p) => { offerRoughWeekDraft({ reason: p.reason, days: p.days, areas: p.areas }); return { open: "TRAIN" }; },
    label: "OPEN",
  },
  person_date: {
    autonomy: "confirm",
    tool: { description: "Propose keeping a person's yearly date (birthday, anniversary) as one card: it saves the fact and a reminder that repeats every year. Use it instead of remember plus add_reminder whenever he gives a person and a month and day. Only dates he stated; never guess a year or a date.",
      input_schema: obj(["person", "occasion", "month", "day"], { person: s("the person, as he names them"), occasion: s("Birthday, Anniversary, or a short name for the date"),
        month: { type: "integer", minimum: 1, maximum: 12, description: "month number" }, day: { type: "integer", minimum: 1, maximum: 31, description: "day of the month" }, note: s("anything he added about them, e.g. a gift idea") }) },
    parse: (i) => {
      const person = str(i.person), occasion = str(i.occasion);
      const month = typeof i.month === "number" && Number.isInteger(i.month) ? i.month : undefined;
      const day = typeof i.day === "number" && Number.isInteger(i.day) ? i.day : undefined;
      // Review of #355: don't offer a card for a date that doesn't exist (Feb 30).
      const fits = month && day && month <= 12 && day <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]!;
      return person && occasion && fits ? { kind: "person_date", person, occasion, month, day, note: str(i.note) } : null;
    },
    describe: (p) => `Remember ${p.person}'s ${p.occasion.toLowerCase()} · ${describeMonthDay(p.month, p.day)} · reminder every year${p.note ? ` · ${p.note}` : ""}`,
    confirm: async (p) => { await addPersonDate({ person: p.person, occasion: p.occasion, month: p.month, day: p.day, note: p.note }); return {}; },
  },
  home_item: {
    autonomy: "confirm",
    tool: { description: "Propose keeping a HOME item as one card: what to know about it (size, model, who to call, warranty) and, if it recurs, how often and the next due date. Use it for house upkeep (furnace filter every 3 months, smoke alarm batteries every year). Only facts and intervals he stated; ask for the next due date rather than guessing it.",
      input_schema: obj(["item"], { item: s("short name, e.g. Furnace filter"), details: s("what to know, in his words, e.g. 16x25x1, Home Depot"),
        every: { type: "integer", minimum: 1, maximum: 60, description: "repeat every N units, only if it recurs" }, unit: { type: "string", enum: [...REPEAT_UNITS], description: "WEEKS, MONTHS or YEARS" }, first_due: s("YYYY-MM-DD, next due date, required with every") }) },
    parse: (i) => {
      const item = str(i.item), details = str(i.details), due = str(i.first_due);
      const every = typeof i.every === "number" && Number.isInteger(i.every) && i.every >= 1 && i.every <= 60 ? i.every : undefined;
      const unit = REPEAT_UNITS.find((u) => u === i.unit);
      const repeats = every && unit && due && isRealDate(due);
      if (!item || (!details && !repeats)) return null;
      return { kind: "home_item", item, details, ...(repeats ? { every, unit, first_due: due } : {}) };
    },
    describe: (p) => `Home: ${p.item}${p.details ? ` · ${p.details}` : ""}${p.every && p.unit && p.first_due ? ` · ${describeRepeat(p.every, p.unit)} from ${humanDate(p.first_due)}` : ""}`,
    confirm: async (p) => { await addHomeItem({ item: p.item, details: p.details, ...(p.every && p.unit && p.first_due ? { repeat: { every: p.every, unit: p.unit, firstDue: p.first_due } } : {}) }); return {}; },
  },
  remember: {
    autonomy: "confirm",
    tool: { description: "Propose keeping a fact he wants remembered: people (birthdays, sizes, gift ideas), money (a bill's amount and due day), health, home, work. One fact per call, in his words.",
      input_schema: obj(["text", "topic"], { text: s("the fact"), topic: { type: "string", enum: [...MEMORY_TOPICS], description: "what it's about" } }) },
    parse: (i) => { const t = str(i.text); const topic = MEMORY_TOPICS.find((m) => m === i.topic) ?? "OTHER"; return t ? { kind: "remember", text: t, topic } : null; },
    describe: (p) => `Remember (${p.topic.toLowerCase()}): ${p.text}`,
    confirm: async (p) => { const m = await rememberFact(p.text, p.topic, "DELTA"); return { memoryFactId: m.id }; },
  },
  standing_order: {
    autonomy: "confirm",
    tool: { description: "Only when he states a lasting rule for his nights (\"no lifting after 04:00 on work nights\", \"nothing between 01:00 and 02:00 until Jan 10\"): propose keeping it as a standing order. His words, one rule per call; scope only if he named which nights; until only if he gave a last day. Tonight's plan draft applies an order that names a kind of block and a clock time; any other you keep in mind. Nothing is saved until he taps SAVE. Never write an order he didn't say.",
      input_schema: obj(["text"], { text: s("the rule, in his words, e.g. \"No lifting after 04:00\""), scope: { type: "string", enum: ["WORK_NIGHTS", "NIGHTS_OFF"], description: "only if he named which nights" }, until: s("YYYY-MM-DD, the last day it applies; only if he gave one") }) },
    parse: (i) => {
      const t = str(i.text)?.slice(0, 280), until = str(i.until);
      const scope = i.scope === "WORK_NIGHTS" || i.scope === "NIGHTS_OFF" ? i.scope : undefined;
      return t ? { kind: "standing_order", text: t, ...(scope ? { scope } : {}), ...(until && /^\d{4}-\d{2}-\d{2}$/.test(until) && isRealDate(until) && until >= livedDayYmd(new Date(), mostRecentBoundaryAtOrBefore) ? { until } : {}) } : null;
    },
    describe: (p) => `Standing order: ${p.text}${p.scope === "WORK_NIGHTS" ? " · work nights" : p.scope === "NIGHTS_OFF" ? " · nights off" : ""}${p.until ? ` · until ${humanDate(p.until)}` : ""}`,
    note: (p) => readOrderRule(p.text) ? "Tonight's plan drafts follow it from the next draft. Change or stop it in YOU › Life › Memory." : "Delta keeps it in mind; tonight's plan draft can't apply these words. Change or stop it in YOU › Life › Memory.",
    confirm: async (p) => {
      const day = await getActiveDay();
      if (!day) throw new Error("Start your day first; a standing order is saved on it.");
      const m = await recordMemory({ dayId: day.id, factId: newId(), expectedPreviousId: null, action: "CREATED", kind: "CONSTRAINT", statement: p.text, via: "DELTA", ...(p.scope ? { scope: p.scope } : {}), ...(p.until ? { until: p.until } : {}) });
      return { memoryFactId: m.id };
    },
    label: "SAVE",
  },
  forget: {
    autonomy: "confirm",
    tool: { description: "Propose no longer keeping an unconverted ALFRED_MEMORY legacy entry (it is stopped, restorable, never deleted). For PERSONAL_FACT use memory_retire, which retains history.",
      input_schema: obj(["memory_id", "text", "source"], { source: { type: "string", enum: ["ALFRED_MEMORY"] }, memory_id: s("id from WHAT HE ASKED YOU TO REMEMBER"), text: s("the fact") }) },
    parse: (i) => { const id = str(i.memory_id), t = str(i.text); return id && t && (i.source === undefined || i.source === "ALFRED_MEMORY") ? { kind: "forget", source: "ALFRED_MEMORY", memory_id: id, text: t } : null; },
    describe: (p) => `Don't keep: ${p.text} · Restorable from Stopped in YOU → Life → Memory.`,
    // C6.7: nothing old is deleted any more; "forget" stops the entry (convert + stop), undoable.
    confirm: async (p) => {
      const source = (await getMemories()).find((m) => m.reference?.source === "ALFRED_MEMORY" && m.id === p.memory_id);
      if (!source) throw new Error(`MEMORY_NOT_FOUND: ${p.memory_id}`);
      if (source.text !== p.text) throw new Error("Memory changed. Reopen it before forgetting.");
      await declineLegacyMemory(source); return {};
    },
  },
  memory_retire: {
    autonomy: "confirm",
    tool: { description: "Propose STOP USING an active PERSONAL_FACT. Keeps correction history; does not erase it.", input_schema: memoryRef() },
    parse: (i) => { const r = memoryInput(i); return r ? { kind: "memory_retire", ...r } : null; },
    describe: (p) => `Stop using: ${p.text} · Correction history retained.`,
    confirm: async (p) => { await stopUsingMemory({ source: p.source, id: p.memory_id, revision: p.revision }, p.text); return {}; },
  },
  memory_restore: {
    autonomy: "confirm",
    tool: { description: "Propose RESTORE of a PERSONAL_FACT only from an operator-provided exact reference. Never invent a missing revision.", input_schema: memoryRef() },
    parse: (i) => { const r = memoryInput(i); return r ? { kind: "memory_restore", ...r } : null; },
    describe: (p) => `Restore: ${p.text} · Available to Delta again.`,
    confirm: async (p) => { await restoreMemory({ source: p.source, id: p.memory_id, revision: p.revision }, p.text); return {}; },
  },
  log_urge: {
    autonomy: "confirm",
    tool: { description: "Propose logging an urge (his quit tracker) he says he had, with what set it off.", input_schema: obj(["trigger"], { trigger: { type: "string", enum: [...URGE_TRIGGERS], description: "what set it off" } }) },
    parse: (i) => { const trigger = URGE_TRIGGERS.find((u) => u === i.trigger); return trigger ? { kind: "log_urge", trigger } : null; },
    describe: (p) => `Log an urge · ${p.trigger.toLowerCase().replace("_", " ")}`,
    confirm: async (p) => { const day = await ensureActiveDay(); await logUrge(day.id, p.trigger); return {}; },
  },
};

function memoryRef() {
  return obj(["memory_id", "revision", "source", "text"], { memory_id: s("exact PERSONAL_FACT id"), revision: s("exact revision from its source"), source: { type: "string", enum: ["PERSONAL_FACT"] }, text: s("exact current fact") });
}
function memoryInput(i: Input) {
  const id = str(i.memory_id), revision = str(i.revision), text = str(i.text);
  return id && revision && text && i.source === "PERSONAL_FACT" ? { memory_id: id, revision, source: "PERSONAL_FACT" as const, text } : null;
}

const spec = <K extends Kind>(kind: K) => REGISTRY[kind] as unknown as ActionSpec<K>;
const anySpec = (kind: Kind) => REGISTRY[kind] as unknown as ActionSpec<Kind>;

/** The tools Claude sees, in registry order: every kind with a `tool`. */
export const REGISTRY_TOOLS: Anthropic.Beta.BetaTool[] = (Object.keys(REGISTRY) as Kind[]).flatMap((kind) => {
  const t = anySpec(kind).tool;
  return t ? [{ name: kind, description: t.description, input_schema: t.input_schema }] : [];
});

/** A tool call to a proposal (unresolved). Only kinds Alfred may call; a helper-only kind's name gives null. */
export function parseTool(name: string, input: unknown): AlfredProposal | null {
  if (!input || typeof input !== "object" || !(name in REGISTRY)) return null;
  const entry = anySpec(name as Kind);
  return entry.tool && entry.parse ? entry.parse(input as Input) : null;
}

/** Fill a proposal from the records before it shows; a string is what to tell Alfred instead. */
export async function resolveProposal(p: AlfredProposal, now = new Date()): Promise<AlfredProposal | string> {
  const entry = anySpec(p.kind);
  return entry.resolve ? entry.resolve(p, now) : p;
}

export const describeKind = (p: AlfredProposal) => anySpec(p.kind).describe(p);
export const confirmKind = (p: AlfredProposal) => anySpec(p.kind).confirm(p);
export const guardKind = async (p: AlfredProposal, expected: ProposalContext) => { await anySpec(p.kind).guard?.(p, expected); };
export const labelKind = (p: AlfredProposal): "OPEN" | "SAVE" | "LOG" =>
  // GRAYSON-MEAL-LOOKUP-001 default 5: a looked-up food or an estimate stays a card until he taps LOG.
  p.kind === "log_meal" && (p.source === "usda" || p.source === "off" || p.source === "estimate") ? "LOG" : anySpec(p.kind).label ?? "SAVE";
export const noteKind = (p: AlfredProposal) => anySpec(p.kind).note?.(p);
export const autonomyOf = (kind: Kind): Autonomy => anySpec(kind).autonomy;
/** ALFRED-ACT-001: undefined when this card may run at once; otherwise why it keeps its card. */
export async function whyConfirm(p: AlfredProposal, source: ProposalSource): Promise<string | undefined> {
  const entry = anySpec(p.kind);
  if (entry.autonomy !== "immediate-undo") return "this kind is always confirmed";
  if (!entry.clear) return "no clarity rule";
  return entry.clear(p, source);
}
export { spec as registryEntry };
