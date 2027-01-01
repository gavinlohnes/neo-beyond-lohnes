/**
 * GRAYSON-DELTA-READS-001 slice A (+ sensitive-data addendum, owner approval 2026-12-22): one registry of every kind
 * of record Delta (Alfred in code) reads, and the rule that decides whether a read happens. Pure: no I/O.
 *
 * Defaults copy what master read before this registry existed, row by row, so with nothing saved Delta's context is
 * unchanged (tests/integration/deltaReads.test.ts holds that byte-for-byte).
 */
export type DeltaReadState = "ALWAYS" | "PERSONAL" | "NEVER";
export type DeltaReadPurpose = "conversation" | "automatic" | "local";

export type DeltaReadGroup =
  | "Today and plans" | "Shift and schedule" | "Food and body" | "Sleep and Garmin" | "Check-ins" | "Quit tracker"
  | "What you told Delta" | "Notes and calendar" | "What Delta has learned" | "Automatic runs";

export interface DeltaReadRow {
  id: string;
  label: string;
  /** One plain sentence: what this row sends. */
  sends: string;
  group: DeltaReadGroup;
  default: DeltaReadState;
  /** Addendum rule 1: a sensitive row defaults to Never, can't be Always, never reaches automatic runs or tools. */
  sensitive: boolean;
  /** States his page offers. A sensitive row never offers ALWAYS. */
  states: readonly DeltaReadState[];
  /** Never named to Delta when he keeps it out (its own brief says Delta sees nothing about it when off). */
  quietWhenOff?: true;
}

const ALL: readonly DeltaReadState[] = ["ALWAYS", "PERSONAL", "NEVER"];
const NO_ALWAYS: readonly DeltaReadState[] = ["PERSONAL", "NEVER"];
const row = (id: string, label: string, sends: string, group: DeltaReadGroup, def: DeltaReadState, states = ALL): DeltaReadRow =>
  ({ id, label, sends, group, default: def, sensitive: false, states });

export const DELTA_READS: readonly DeltaReadRow[] = [
  row("current_day", "Current day", "Whether today is a work day or a day off, and who set it.", "Today and plans", "ALWAYS"),
  row("today_picture", "What TODAY shows", "What TODAY's band shows now and next, and why.", "Today and plans", "ALWAYS"),
  row("work_marks", "Work marks", "When you marked work started and ended today.", "Today and plans", "ALWAYS"),
  row("recommendation", "Current recommendation", "BEYOND's current recommendation and your answer to it.", "Today and plans", "ALWAYS"),
  row("tasks", "Tasks and reminders", "Open tasks and reminders, with their dates.", "Today and plans", "ALWAYS"),
  row("routines", "Routines", "Your active routines and their steps.", "Today and plans", "ALWAYS"),
  row("projects", "Projects", "Open and paused projects, and your next step on each.", "Today and plans", "ALWAYS"),
  row("recent_days", "Recent lived days", "One line per day for the last 14 days: work, sleep, food, water, workouts.", "Today and plans", "ALWAYS"),
  row("open_notes", "Notes", "Your open notes, with when you wrote them.", "Today and plans", "ALWAYS"),
  row("rough_weeks", "Rough weeks", "The rough weeks you marked and what you said about them.", "Today and plans", "ALWAYS"),
  row("block_review", "Block review", "Your latest training block review and the decisions in it.", "Today and plans", "ALWAYS"),
  row("schedule", "Work schedule", "Your saved work rotation and shift hours.", "Shift and schedule", "ALWAYS"),
  row("shift_forecast", "Today's shift forecast", "When today's scheduled shift starts and ends.", "Shift and schedule", "ALWAYS"),
  // GRAYSON-SHIFT-PLAN-001 Part A: ROUTE's plan for the next shift, the same numbers ROUTE and TODAY show.
  row("shift_plan", "Tonight's shift plan", "The caffeine cutoff, nap, sleep, light and train times ROUTE works out for your next shift.", "Shift and schedule", "ALWAYS"),
  row("week_ahead", "Next seven days", "Work or off for each of the next seven days.", "Shift and schedule", "ALWAYS"),
  // EVOLUTION pick B3: his notes for the next shift, from work, reach Delta only when he includes personal.
  row("handoff_notes", "Shift handoff notes", "Your notes for the next shift, when Delta searches your records.", "Shift and schedule", "PERSONAL"),
  row("food", "Food", "What you logged today, and meals and water when Delta searches.", "Food and body", "ALWAYS"),
  // GRAYSON-CAFFEINE-LOG-001: the drinks he logged, so Delta can answer "when was my last coffee?". Never linked to
  // sleep, energy or anything else.
  row("caffeine", "Caffeine log", "The caffeine drinks you logged and when, when Delta searches.", "Food and body", "ALWAYS"),
  row("saved_meals", "Saved meals", "Your saved meals with calories and protein.", "Food and body", "ALWAYS"),
  row("targets_weight", "Targets and weight", "Your calorie and protein targets, goal weight and latest weight.", "Food and body", "ALWAYS"),
  row("garmin", "Garmin measurements", "Last night's Garmin sleep, steps today and resting heart rate.", "Sleep and Garmin", "ALWAYS"),
  row("sleep_comparison", "Sleep comparison", "Sleep owed against your own usual sleep.", "Sleep and Garmin", "ALWAYS"),
  // EVOLUTION pick B3 (Gavin, 2026-12-26: "all 5 yes"): his most sensitive numbers reach Delta only when he includes
  // personal, so never in automatic runs. He can set either back to Always on What Delta reads.
  row("check_in", "Check-ins", "Your check-in numbers: energy, stress, mood, soreness, alcohol urge.", "Check-ins", "PERSONAL"),
  row("quit", "Quit tracker", "Clean days and urges from your quit tracker.", "Quit tracker", "PERSONAL"),
  row("memories", "What you asked Delta to remember", "The facts you asked Delta to remember.", "What you told Delta", "ALWAYS"),
  row("statements", "Your statements", "Your missions and the memories you recorded in BEYOND.", "What you told Delta", "PERSONAL"),
  row("daily_notes", "Daily notes", "Your last seven daily notes.", "Notes and calendar", "PERSONAL"),
  row("calendar", "Google Calendar", "Events from your last Google Calendar sync.", "Notes and calendar", "PERSONAL"),
  // Addendum rule 6: journal entries reach Delta today through record search; this row names them. Its default keeps
  // today's behaviour; he can narrow it on the page.
  row("decision_journal", "Decision journal", "Decision journal entries, when Delta searches your records.", "Notes and calendar", "ALWAYS"),
  // GRAYSON-SHOT-LOG-001 L15b: also needs his own setup answer; never Always.
  { ...row("shot_log", "Shot log", "Your shot log summary, only if you also said yes in its own settings.", "Notes and calendar", "PERSONAL", NO_ALWAYS), quietWhenOff: true },
  row("learned_measured", "Measured learnings", "What Delta learned from measurements, like sleep timing.", "What Delta has learned", "ALWAYS"),
  row("learned_personal", "Learnings from notes", "What Delta learned from your notes, tags, journal and experiments.", "What Delta has learned", "PERSONAL"),
  row("prep_memory", "Preparation and recovery", "Your preparation and recovery memories, in Delta's automatic briefs.", "Automatic runs", "ALWAYS"),
];

export const DELTA_READ_GROUPS: readonly DeltaReadGroup[] = [
  "Today and plans", "Shift and schedule", "Food and body", "Sleep and Garmin", "Check-ins", "Quit tracker",
  "What you told Delta", "Notes and calendar", "What Delta has learned", "Automatic runs",
];

export const STATE_LABELS: Readonly<Record<DeltaReadState, string>> = {
  ALWAYS: "Always", PERSONAL: "When I include personal", NEVER: "Never",
};

export type StoredDeltaReads = Readonly<Record<string, DeltaReadState>>;

export function findRow(id: string, rows: readonly DeltaReadRow[] = DELTA_READS): DeltaReadRow | undefined {
  return rows.find((r) => r.id === id);
}

/** His state for a row: the saved one if the row offers it, else the row's default. A sensitive row is never Always. */
export function stateOf(r: DeltaReadRow, stored: StoredDeltaReads): DeltaReadState {
  const saved = stored[r.id];
  const state = saved && r.states.includes(saved) ? saved : r.default;
  return r.sensitive && state === "ALWAYS" ? "NEVER" : state;
}

export interface ReadGate { purpose: DeltaReadPurpose; includePersonal: boolean; stored: StoredDeltaReads }

/**
 * Whether a context read for this row happens. Local inspection (his own MORE · Memory list) reads everything that
 * isn't Never, as before. Automatic runs never read a sensitive row (addendum rule 3).
 */
export function mayRead(r: DeltaReadRow, gate: ReadGate): boolean {
  const state = stateOf(r, gate.stored);
  if (state === "NEVER") return false;
  if (r.sensitive && gate.purpose === "automatic") return false;
  if (state === "ALWAYS") return true;
  return gate.includePersonal || gate.purpose === "local";
}

/** Addendum rule 4: a Delta tool reads a row's records only as a conversation would, and a sensitive row only with personal on. */
export function mayToolRead(r: DeltaReadRow, includePersonal: boolean, stored: StoredDeltaReads): boolean {
  const state = stateOf(r, stored);
  if (state === "NEVER") return false;
  if (r.sensitive) return includePersonal && state === "PERSONAL";
  return state === "ALWAYS" || includePersonal;
}

/** Whether a Delta tool may read this row now (settings read by the caller). Throws on an unregistered id. */
export function toolMay(id: string, includePersonal: boolean, stored: StoredDeltaReads): boolean {
  const r = findRow(id);
  if (!r) throw new Error(`DELTA_READ_UNREGISTERED: ${id}`);
  return mayToolRead(r, includePersonal, stored);
}

/** Rows he set to Never, in registry order (Delta is told these by name). */
export function keptOut(stored: StoredDeltaReads, rows: readonly DeltaReadRow[] = DELTA_READS): DeltaReadRow[] {
  return rows.filter((r) => stateOf(r, stored) === "NEVER" && r.default !== "NEVER" && !r.quietWhenOff);
}

/**
 * Event types a row owns, for Delta's record search. Types not listed here stay searchable as before (workouts, sleep,
 * day marks). Shot-log, drink, memory, mission and routine-step events are already kept out of search elsewhere.
 */
export const EVENT_ROWS: Readonly<Record<string, string>> = {
  STATE_CHECKED_IN: "check_in", CHECK_IN_CORRECTED: "check_in", CHECK_IN_CORRECTION_UNDONE: "check_in",
  CLEAN_DAY_LOGGED: "quit", CLEAN_DAY_VOIDED: "quit", URGE_LOGGED: "quit", URGE_UNDONE: "quit", URGE_PLAN_RESPONDED: "quit",
  DECISION_JOURNAL_CREATED: "decision_journal", DECISION_JOURNAL_MODIFIED: "decision_journal", DECISION_JOURNAL_REVIEWED: "decision_journal",
  MEAL_LOGGED: "food", MEAL_LOG_CORRECTED: "food", MEAL_LOG_VOIDED: "food", PROTEIN_LOGGED: "food", PROTEIN_LOG_CORRECTED: "food",
  PROTEIN_LOG_VOIDED: "food", WATER_LOGGED: "food", WATER_LOG_CORRECTED: "food", WATER_LOG_VOIDED: "food",
  CAFFEINE_LOGGED: "caffeine", CAFFEINE_LOG_VOIDED: "caffeine", CAFFEINE_RETIMED: "caffeine", CAFFEINE_PUT_BACK: "caffeine",
  FOOD_DAY_PARTIAL_SET: "food", EATING_WINDOW_MARKED: "food", EATING_WINDOW_DAY_SKIPPED: "food", EATING_WINDOW_MARK_VOIDED: "food",
  EATING_WINDOW_DAY_ADJUSTED: "food", FOOD_NOISE_SET: "food",
  MEASUREMENT_LOGGED: "targets_weight", MEASUREMENT_LOG_CORRECTED: "targets_weight", MEASUREMENT_LOG_VOIDED: "targets_weight",
  PROGRESS_PHOTO_ADDED: "targets_weight", PROGRESS_PHOTO_CORRECTED: "targets_weight", PROGRESS_PHOTO_HIDDEN: "targets_weight", PROGRESS_PHOTO_DELETED: "targets_weight",
  SLEEP_LOGGED: "sleep_comparison", SLEEP_LOG_CORRECTED: "sleep_comparison", SLEEP_LOG_VOIDED: "sleep_comparison", GARMIN_SLEEP_OVERRIDE_SET: "garmin",
  ROUGH_WEEK_SET: "rough_weeks", ROUGH_WEEK_ENDED: "rough_weeks", BLOCK_REVIEW_SAVED: "block_review",
  BODYWEIGHT_LOGGED: "targets_weight", BODYWEIGHT_LOG_CORRECTED: "targets_weight", BODYWEIGHT_LOG_VOIDED: "targets_weight", BODYWEIGHT_EXCLUDED_SET: "targets_weight",
  OBLIGATION_CREATED: "tasks", OBLIGATION_MODIFIED: "tasks", OBLIGATION_MARKED_WAITING: "tasks", OBLIGATION_MARKED_OPEN: "tasks",
  OBLIGATION_SATISFIED: "tasks", OBLIGATION_RELEASED: "tasks", OBLIGATION_PROJECT_SET: "tasks", OBLIGATION_REOPENED: "tasks",
  PROJECT_CREATED: "projects", PROJECT_MODIFIED: "projects", PROJECT_STATUS_CHANGED: "projects", PROJECT_NEXT_SET: "projects",
  ROUTINE_CREATED: "routines", ROUTINE_MODIFIED: "routines", ROUTINE_ARCHIVED: "routines", ROUTINE_RESTORED: "routines",
  // RELIABILITY-001 (EVOLUTION-BACKLOG R2) and pick B3: his Shift handoff notes row decides whether search reads them.
  SHIFT_HANDOFF_NOTED: "handoff_notes", SHIFT_HANDOFF_READ: "handoff_notes",
};
