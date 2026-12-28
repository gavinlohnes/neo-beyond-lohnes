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
  /** INSIDE-003: up to three feeling words he picked, in his list's own spelling. */
  words?: string[];
  /** INSIDE-003: one optional line in his own words. */
  note?: string;
  /** INSIDE-004: one good moment from the day, at the Close. Never counted, never required, never asked for twice. */
  goodMoment?: string;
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

/**
 * INSIDE-003: feeling words. A two-step picker (a family, then a word in it), up to three words. The starter list is a
 * plain set of everyday words written for BEYOND, not a copy of any published chart, and every list is his to change.
 * Words never feed any score, the Engine or Delta.
 */
export const MAX_FEELING_WORDS = 3;
export const NOTE_MAX = 280;
export const WORD_MAX = 30;
export const FAMILY_MAX = 12;
export const WORDS_PER_FAMILY_MAX = 16;
export interface WordFamily { name: string; words: string[] }
export const STARTER_WORDS: readonly WordFamily[] = [
  { name: "Calm", words: ["settled", "relaxed", "content", "peaceful", "safe"] },
  { name: "Glad", words: ["happy", "grateful", "proud", "hopeful", "relieved", "connected"] },
  { name: "Sad", words: ["down", "lonely", "disappointed", "discouraged", "grieving"] },
  { name: "Anxious", words: ["worried", "tense", "nervous", "overwhelmed", "uneasy", "scared"] },
  { name: "Angry", words: ["frustrated", "irritated", "resentful", "annoyed", "on edge"] },
  { name: "Hurt", words: ["rejected", "embarrassed", "ashamed", "guilty", "let down"] },
  { name: "Tired", words: ["drained", "worn out", "foggy", "flat", "restless"] },
  { name: "Numb", words: ["empty", "detached", "blank", "distant", "shut down"] },
];

/** Bounds a word list he edited: trimmed, no empty or repeated words, sizes capped. Null when nothing usable is left. */
export function cleanWordFamilies(input: unknown): WordFamily[] | null {
  if (!Array.isArray(input)) return null;
  const out: WordFamily[] = [];
  for (const f of input.slice(0, FAMILY_MAX)) {
    if (!f || typeof f !== "object") continue;
    const name = typeof (f as WordFamily).name === "string" ? (f as WordFamily).name.trim().slice(0, WORD_MAX) : "";
    const raw = Array.isArray((f as WordFamily).words) ? (f as WordFamily).words : [];
    const seen = new Set<string>(); const words: string[] = [];
    for (const w of raw) {
      if (typeof w !== "string") continue;
      const word = w.trim().slice(0, WORD_MAX);
      if (!word || seen.has(word.toLowerCase())) continue;
      seen.add(word.toLowerCase()); words.push(word);
      if (words.length >= WORDS_PER_FAMILY_MAX) break;
    }
    if (name && words.length) out.push({ name, words });
  }
  return out.length ? out : null;
}

/** Up to three distinct words, trimmed and bounded. */
export function cleanWords(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>(); const out: string[] = [];
  for (const w of input) {
    if (typeof w !== "string") continue;
    const word = w.trim().slice(0, WORD_MAX);
    if (!word || seen.has(word.toLowerCase())) continue;
    seen.add(word.toLowerCase()); out.push(word);
    if (out.length >= MAX_FEELING_WORDS) break;
  }
  return out;
}

/**
 * INSIDE-005 (same approval): private notes between sessions. His own free text, dated by the session it belongs to,
 * with optional photos (re-encoded, so no file metadata is kept). No prompts and no templates: the page is empty
 * until he writes. Delta never reads them, and nothing in BEYOND counts, summarises or reacts to them.
 */
export const SESSION_NOTE_MAX = 4000;
export const SESSION_PHOTOS_MAX = 4;
export interface SessionNotePhoto { id: string; image: Blob; width: number; height: number }
export interface SessionNote {
  id: string;
  /** The session this note belongs to, as a calendar date (YYYY-MM-DD). */
  sessionOn: string;
  text: string;
  photos: SessionNotePhoto[];
  createdAt: string;
  updatedAt: string;
  schemaVersion: 1;
  /** Set when he takes a note out. The row stays; readers skip it, and UNDO brings it back. */
  voidedAt?: string;
  /** INSIDE-011: optional marks he sets, each off until set. Labels only: BEYOND never infers or counts them. */
  marks?: NoteMarks;
  /** INSIDE-011: up to three feeling words from his own list, so a word search finds the note. */
  words?: string[];
}

/**
 * INSIDE-011: a note's marks. FROM FIELD NOTES points to a page of his paper journal; BRING TO SESSION puts it on the
 * list INSIDE-012 builds; ABOUT US is his own label; TO TALK ABOUT is a topic, folded away once TALKED (doneAt).
 */
export interface NoteMarks {
  fieldNotes?: { book: string; pages: string };
  /** INSIDE-012: clearedAt is set by SESSION DONE (the session's createdAt); its UNDO clears it again. */
  bringUp?: { at: string; clearedAt?: string };
  aboutUs?: { at: string };
  talk?: { at: string; doneAt?: string };
}
export const FIELD_NOTES_REF_MAX = 20;

/** Marks as he set them, with anything unusable dropped. An empty Field Notes reference is no mark. */
export function cleanNoteMarks(input: unknown): NoteMarks {
  if (!input || typeof input !== "object") return {};
  const m = input as Record<string, unknown>;
  const at = (v: unknown) => (v && typeof v === "object" && typeof (v as { at?: unknown }).at === "string" ? (v as { at: string }).at : null);
  const out: NoteMarks = {};
  const fn = m.fieldNotes as { book?: unknown; pages?: unknown } | undefined;
  if (fn && typeof fn === "object") {
    const book = typeof fn.book === "string" ? fn.book.trim().slice(0, FIELD_NOTES_REF_MAX) : "";
    const pages = typeof fn.pages === "string" ? fn.pages.trim().slice(0, FIELD_NOTES_REF_MAX) : "";
    if (book || pages) out.fieldNotes = { book, pages };
  }
  const bring = at(m.bringUp);
  if (bring) {
    const clearedAt = (m.bringUp as { clearedAt?: unknown }).clearedAt;
    out.bringUp = typeof clearedAt === "string" ? { at: bring, clearedAt } : { at: bring };
  }
  const us = at(m.aboutUs); if (us) out.aboutUs = { at: us };
  const talk = at(m.talk);
  if (talk) {
    const doneAt = (m.talk as { doneAt?: unknown }).doneAt;
    out.talk = typeof doneAt === "string" ? { at: talk, doneAt } : { at: talk };
  }
  return out;
}

/** INSIDE-012: a note still on his BRING TO SESSION list. */
export const isBringOpen = (n: SessionNote) => !n.voidedAt && !!n.marks?.bringUp && !n.marks.bringUp.clearedAt;

/**
 * INSIDE-012: a session he says happened, by its date. Append-only: TAKE OUT sets voidedAt and UNDO clears it.
 * clearedNoteIds are the BRING TO SESSION marks it cleared, so its UNDO can put them back. Nothing counts sessions.
 */
export interface InsideSession { id: string; on: string; createdAt: string; clearedNoteIds: string[]; voidedAt?: string }

/** "Field Notes, book 1, p. 14-15", or only the parts he gave. */
export function fieldNotesLine(ref: { book: string; pages: string }): string {
  return ["Field Notes", ref.book ? `book ${ref.book}` : "", ref.pages ? `p. ${ref.pages}` : ""].filter(Boolean).join(", ");
}

/** A real calendar date as YYYY-MM-DD, or null. */
export function cleanSessionDate(input: unknown): string | null {
  if (typeof input !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input)) return null;
  const [y, m, d] = input.split("-").map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? input : null;
}
