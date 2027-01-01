/**
 * GRAYSON-NIGHT-HISTORY-001 (DN-1; Gavin, 2026-12-28 "Queue the Delta builds"): tonight's draft from his own nights like
 * tonight. Pure: no I/O, no clock. A like night is the same kind (work or off) at the same place in its run (first,
 * second, third or later, ROTATION-002's `runPositions`), newest first, at most the last 8. With 3 or more of them saved,
 * each flexible kind he planned on at least half of them is drafted at the median offset (from the shift's start on a
 * work night, from tonight's sleep on a night off) and the median length, with the name he used most; travel and get
 * ready take their median lengths. Where the 06:00 debrief's records exist, a logged meal or workout near a planned one
 * beats the planned time. Fewer than 3: the defaults, unchanged. Advisory, like the plan: never an Engine input.
 */
import { blockEndMs, blockStartMs, NEAR_MEAL_MINUTES, NEAR_WORKOUT_MINUTES, type NightBlock, type NightBlockKind, type NightPlan } from "../domain/nightPlan";

const MINUTE = 60_000;
export const HISTORY_MIN_NIGHTS = 3;
export const HISTORY_MAX_NIGHTS = 8;
/** The flexible kinds a history draft can carry. */
const HISTORY_KINDS: readonly NightBlockKind[] = ["MEAL", "WORKOUT", "NAP", "TASK"];

export interface PastNight {
  dayId: string;
  /** The lived day's start (ISO). */
  start: string;
  work: boolean;
  /** Place in its run: 1, 2, 3… (ROTATION-002). */
  position: number;
  /** The plan he added that night, if any. */
  plan: NightPlan | null;
  /** What he recorded that night (the debrief's records). */
  meals: readonly { at: string }[];
  workouts: readonly { startedAt: string; endedAt?: string | null | undefined }[];
}

export interface HistoryBlock { kind: NightBlockKind; name: string; offsetMinutes: number; minutes: number }
export interface NightHistory {
  /** The like nights read (newest first), saved or not; the source line lists the saved ones. */
  like: { start: string; position: number; saved: boolean }[];
  /** True when 3 or more like nights were saved and the draft follows them. */
  used: boolean;
  saved: number;
  blocks: HistoryBlock[];
  travelMinutes?: number | undefined;
  getReadyMinutes?: number | undefined;
}

/** "first", "second", "third or later". */
export const placeWords = (position: number) => position === 1 ? "first" : position === 2 ? "second" : "third or later";
const place = (position: number) => Math.min(position, 3);
const round5 = (n: number) => Math.round(n / 5) * 5;
export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b), mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

const near = (at: number, b: NightBlock, minutes: number) => at >= blockStartMs(b) - minutes * MINUTE && at <= blockEndMs(b) + minutes * MINUTE;

/** A night's flexible blocks as lived: a logged meal or workout near a planned one moves it there (actual beats planned). */
export function livedBlocks(night: PastNight): NightBlock[] {
  if (!night.plan) return [];
  const meals = [...night.meals].sort((a, b) => a.at.localeCompare(b.at)), lifts = [...night.workouts].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  return [...night.plan.blocks].sort((a, b) => blockStartMs(a) - blockStartMs(b)).map((b) => {
    if (b.kind === "MEAL") {
      const i = meals.findIndex((m) => near(Date.parse(m.at), b, NEAR_MEAL_MINUTES));
      if (i >= 0) { const [m] = meals.splice(i, 1); return { ...b, start: m!.at }; }
    }
    if (b.kind === "WORKOUT") {
      const i = lifts.findIndex((w) => near(Date.parse(w.startedAt), b, NEAR_WORKOUT_MINUTES));
      if (i >= 0) {
        const [w] = lifts.splice(i, 1);
        const minutes = w!.endedAt ? Math.round((Date.parse(w!.endedAt) - Date.parse(w!.startedAt)) / MINUTE) : b.minutes;
        return { ...b, start: w!.startedAt, minutes: minutes >= 5 ? minutes : b.minutes };
      }
    }
    return b;
  });
}

/** Where a night's offsets are counted from: the shift's start on a work night, the sleep's start on a night off. */
function anchorMs(blocks: readonly NightBlock[], work: boolean): number | null {
  const anchor = blocks.find((b) => b.kind === (work ? "SHIFT" : "SLEEP"));
  return anchor ? blockStartMs(anchor) : null;
}

function mostUsed(names: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  // Most used; a tie goes to the newest night's name (names arrive newest first).
  return [...counts.entries()].reduce((best, next) => (next[1] > best[1] ? next : best))[0];
}

/** Tonight's history, from past nights (any order) and tonight's kind and place. */
export function nightHistory(nights: readonly PastNight[], tonight: { work: boolean; position: number }): NightHistory {
  const like = nights.filter((n) => n.work === tonight.work && place(n.position) === place(tonight.position))
    .sort((a, b) => b.start.localeCompare(a.start)).slice(0, HISTORY_MAX_NIGHTS);
  const saved = like.filter((n) => n.plan && anchorMs(n.plan.blocks, tonight.work) !== null);
  const out: NightHistory = { like: like.map((n) => ({ start: n.start, position: n.position, saved: saved.includes(n) })), used: false, saved: saved.length, blocks: [] };
  if (saved.length < HISTORY_MIN_NIGHTS) return out;
  out.used = true;
  const lived = saved.map((n) => ({ blocks: livedBlocks(n), anchor: anchorMs(n.plan!.blocks, tonight.work)! }));
  for (const kind of HISTORY_KINDS) {
    const firsts = lived.flatMap((n) => { const b = n.blocks.find((x) => x.kind === kind); return b ? [{ b, anchor: n.anchor }] : []; });
    if (firsts.length * 2 < saved.length) continue;
    out.blocks.push({
      kind, name: mostUsed(firsts.map((f) => f.b.name)),
      offsetMinutes: round5(median(firsts.map((f) => (blockStartMs(f.b) - f.anchor) / MINUTE))),
      minutes: Math.max(5, round5(median(firsts.map((f) => f.b.minutes)))),
    });
  }
  if (tonight.work) {
    const lengths = (kind: NightBlockKind) => saved.flatMap((n) => n.plan!.blocks.filter((b) => b.kind === kind).map((b) => b.minutes));
    const travel = lengths("TRAVEL"), ready = lengths("GET_READY");
    if (travel.length * 2 >= saved.length) out.travelMinutes = Math.max(5, round5(median(travel)));
    if (ready.length * 2 >= saved.length) out.getReadyMinutes = Math.max(5, round5(median(ready)));
  }
  return out;
}

/** The kind of night in his words: "second nights", "first nights off". */
export const nightsWords = (work: boolean, position: number) => `${placeWords(position)} nights${work ? "" : " off"}`;

/** The draft's one quiet source line. */
export function historyLine(h: NightHistory, tonight: { work: boolean; position: number }): string {
  return h.used
    ? `Drafted from your last ${h.saved} ${nightsWords(tonight.work, tonight.position)}.`
    : `Defaults: ${h.saved} of ${HISTORY_MIN_NIGHTS} ${nightsWords(tonight.work, tonight.position)} saved so far.`;
}

/** The source a drafted block carries ("your last 4 second nights"); `fixedBlocks` keeps a fixed block with it on save. */
export const historySource = (h: NightHistory, tonight: { work: boolean; position: number }) => `your last ${h.saved} ${nightsWords(tonight.work, tonight.position)}`;
export const isHistorySource = (source: string) => source.startsWith("your last ");
