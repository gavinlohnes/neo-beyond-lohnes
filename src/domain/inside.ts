/**
 * INSIDE-001 (owner approval 2026-12-22, built from 2026-12-23): optional self-report rows kept in their own record,
 * apart from the check-in. Each row is one dimension on its own five-step scale, or "not sure". There is no total,
 * average, score or trend anywhere, and nothing here feeds the Engine, capacity, recommendations, the check-in draft or
 * Delta (tests/integration/inside.test.ts holds that).
 */
export type InsideMoment = "START" | "CLOSE" | "ANYTIME";
export type InsideRowId = "anxiety" | "selfTalk" | "enjoyment" | "grip" | "functioning";
/** 0 to 4, left to right on the row's own anchors, or UNSURE. Never a score: each row is read only on its own. */
export type InsideAnswer = 0 | 1 | 2 | 3 | 4 | "UNSURE";

export interface InsideRowSpec {
  id: InsideRowId;
  label: string;
  question: string;
  /** Five words, left to right. Every chip shows its word. */
  anchors: readonly [string, string, string, string, string];
  moment: Exclude<InsideMoment, "ANYTIME">;
  /** On unless he turns it off; the optional ones are off until he turns them on. */
  defaultOn: boolean;
}

export const INSIDE_ROWS: readonly InsideRowSpec[] = [
  { id: "anxiety", label: "Anxiety", question: "Anxiety right now", anchors: ["None", "Light", "Moderate", "Strong", "Overwhelming"], moment: "START", defaultOn: true },
  { id: "selfTalk", label: "Self-talk", question: "How did you talk to yourself?", anchors: ["Harsh", "Critical", "Mixed", "Fair", "Kind"], moment: "CLOSE", defaultOn: true },
  { id: "enjoyment", label: "Enjoyment", question: "Could you enjoy anything?", anchors: ["None", "A little", "Some", "A fair amount", "A lot"], moment: "CLOSE", defaultOn: true },
  { id: "grip", label: "Grip", question: "How hard was it to set thoughts down?", anchors: ["Easy", "Mostly easy", "Sometimes stuck", "Often stuck", "Couldn't"], moment: "CLOSE", defaultOn: false },
  { id: "functioning", label: "Functioning", question: "How hard were ordinary things?", anchors: ["Normal", "A bit harder", "Harder", "Much harder", "Couldn't manage much"], moment: "CLOSE", defaultOn: false },
];

export type InsideRatings = Partial<Record<InsideRowId, InsideAnswer>>;

export interface InsideEntry {
  id: string;
  beyondDayId: string;
  recordedAt: string;
  moment: InsideMoment;
  schemaVersion: 1;
  ratings: InsideRatings;
  /** Set when he takes an entry out. The row stays (append-only); readers skip it. */
  voidedAt?: string;
}

export const INSIDE_UNSURE_LABEL = "Not sure";

export function rowSpec(id: InsideRowId): InsideRowSpec {
  return INSIDE_ROWS.find((r) => r.id === id)!;
}

/** One answer in words, the way every screen shows it. */
export function answerWords(id: InsideRowId, answer: InsideAnswer): string {
  return answer === "UNSURE" ? INSIDE_UNSURE_LABEL : rowSpec(id).anchors[answer];
}

const IDS = new Set<string>(INSIDE_ROWS.map((r) => r.id));
/** Only known rows with a valid answer survive; anything else is dropped, never guessed. */
export function cleanRatings(input: unknown): InsideRatings {
  const out: InsideRatings = {};
  if (!input || typeof input !== "object") return out;
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (!IDS.has(key)) continue;
    if (value === "UNSURE" || (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 4)) out[key as InsideRowId] = value as InsideAnswer;
  }
  return out;
}

/**
 * INSIDE-002: his own tool cards. BEYOND ships the three kinds empty and never writes, scores or interprets what's on
 * them; every word is his. Delta never reads them.
 */
export type ToolCardKind = "STEPS" | "PROMPTS" | "LIST";
export const TOOL_CARD_KINDS: Readonly<Record<ToolCardKind, { label: string; hint: string }>> = {
  STEPS: { label: "Steps", hint: "Numbered steps in order. A branch can be written as \"If ..., go to step 4\"." },
  PROMPTS: { label: "Questions", hint: "Two to four questions to ask yourself." },
  LIST: { label: "List", hint: "A short list to read at a glance." },
};
export const TOOL_NAME_MAX = 60;
export const TOOL_LINE_MAX = 280;
export const TOOL_ITEMS_MAX = 12;

export interface ToolCard {
  id: string;
  kind: ToolCardKind;
  name: string;
  /** Optional "when I use this" line. */
  when?: string;
  items: string[];
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string;
  /** Last time he tapped USED; nothing else is counted. */
  lastUsedAt?: string;
}

export interface ToolCardInput { kind: ToolCardKind; name: string; when?: string | undefined; items: string[] }

/** Trims and bounds what he typed. Returns a reason in plain words when it can't be saved. */
export function cleanToolCard(input: ToolCardInput): { ok: true; value: ToolCardInput } | { ok: false; reason: string } {
  if (!Object.hasOwn(TOOL_CARD_KINDS, input.kind)) return { ok: false, reason: "Pick a kind of card." };
  const name = input.name.trim().slice(0, TOOL_NAME_MAX);
  if (!name) return { ok: false, reason: "Give the card a name." };
  const items = input.items.map((i) => i.trim().slice(0, TOOL_LINE_MAX)).filter(Boolean).slice(0, TOOL_ITEMS_MAX);
  if (!items.length) return { ok: false, reason: "Write at least one line." };
  const when = input.when?.trim().slice(0, TOOL_LINE_MAX);
  return { ok: true, value: { kind: input.kind, name, ...(when ? { when } : {}), items } };
}
