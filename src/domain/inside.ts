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
