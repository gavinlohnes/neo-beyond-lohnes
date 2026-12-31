/**
 * GRAYSON-STANDING-ORDERS-001 (DN-3; Gavin, 2026-12-28 "Queue the Delta builds"): his standing orders, read as time rules
 * for tonight's plan. Pure: no I/O, no clock. An order is a DIRECTION or CONSTRAINT memory in his words; when the words
 * name a kind of block and a clock time ("no lifting after 04:00", "no meals before 17:00", "nothing between 01:00 and
 * 02:00"), the night draft keeps that kind of block inside the rule on the nights the order covers. Words it can't read
 * stay Delta's context and are never dropped. Advisory, like the plan: never an Engine input.
 */
import type { MemoryFact, StandingOrderScope } from "../domain/memory";
import { isOrderKind } from "../domain/memory";
import { blockEndMs, blockStartMs, FLEXIBLE_BLOCK_KINDS, type NightBlock, type NightBlockKind } from "../domain/nightPlan";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** What a readable order says: these kinds stay outside [from, to) on the lived day (clock minutes after midnight). */
export interface OrderRule {
  kinds: readonly NightBlockKind[];
  /** "after": a block must end by `at`. "before": a block can't start before `at`. "between": no overlap with from–to. */
  type: "after" | "before" | "between";
  at: number;
  to?: number | undefined;
}

export interface StandingOrder {
  factId: string;
  words: string;
  scope: StandingOrderScope;
  until: string | null;
  /** Null when the draft can't read it as a time rule (it stays Delta's context). */
  rule: OrderRule | null;
}

const KIND_WORDS: readonly [RegExp, readonly NightBlockKind[]][] = [
  [/^(?:any\s?thing|nothing|blocks?|plans?)$/, FLEXIBLE_BLOCK_KINDS],
  [/^(?:lift(?:ing|s)?|workouts?|work(?:ing)? out|training|train|gym|exercis(?:e|ing)|weights?)$/, ["WORKOUT"]],
  [/^(?:eat(?:ing)?|meals?|food|dinner|lunch|breakfast|snacks?|snacking)$/, ["MEAL"]],
  [/^(?:naps?|napping)$/, ["NAP"]],
  [/^(?:tasks?|chores?|errands?)$/, ["TASK"]],
];

/** "04:00", "4:00", "4am", "4 am", "16:30", "4:30pm", "midnight", "noon" → minutes after midnight. */
export function readClock(text: string): number | null {
  const t = text.trim().toLowerCase();
  if (t === "midnight") return 0;
  if (t === "noon") return 12 * 60;
  const m = /^(\d{1,2})(?::?(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?$/.exec(t);
  if (!m) return null;
  let h = Number(m[1]); const min = m[2] ? Number(m[2]) : 0;
  if (min > 59) return null;
  const half = m[3]?.[0];
  if (!half && !m[2]) return null; // a bare "4" is too vague to plan by
  if (half) { if (h < 1 || h > 12) return null; h = (h % 12) + (half === "p" ? 12 : 0); }
  else if (h > 23) return null;
  return h * 60 + min;
}

const CLOCK = String.raw`(midnight|noon|\d{1,2}(?::?\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)?)`;
const THING = String.raw`(?:no|don'?t plan(?: any)?|never(?: plan)?)\s+([a-z' ]+?)`;
const PATTERNS: readonly [RegExp, OrderRule["type"]][] = [
  [new RegExp(String.raw`^(?:nothing|no\s+([a-z' ]+?))\s+(?:between|from)\s+${CLOCK}\s+(?:and|to|-|–)\s+${CLOCK}$`), "between"],
  [new RegExp(String.raw`^(?:nothing|${THING})\s+(?:after|past|later than)\s+${CLOCK}$`), "after"],
  [new RegExp(String.raw`^(?:nothing|${THING})\s+(?:before|earlier than)\s+${CLOCK}$`), "before"],
];

function kindsOf(thing: string | undefined): readonly NightBlockKind[] | null {
  if (thing === undefined) return FLEXIBLE_BLOCK_KINDS;
  const t = thing.trim().replace(/^(?:any|a)\s+/, "");
  return KIND_WORDS.find(([re]) => re.test(t))?.[1] ?? null;
}

/** His words as a time rule, or null when they aren't one the draft can apply. */
export function readOrderRule(words: string): OrderRule | null {
  const t = words.trim().toLowerCase().replace(/[.!]+$/, "").replace(/\s+/g, " ").replace(/^(?:please\s+)?/, "");
  for (const [re, type] of PATTERNS) {
    const m = re.exec(t);
    if (!m) continue;
    const kinds = kindsOf(m[1]);
    if (!kinds) return null;
    const at = readClock(m[2]!);
    if (at === null) return null;
    if (type !== "between") return { kinds, type, at };
    const to = readClock(m[3]!);
    return to === null || to === at ? null : { kinds, type, at, to };
  }
  return null;
}

/** "Jan 10" for a YYYY-MM-DD date. */
export function orderDateWords(ymd: string): string {
  return new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** The local calendar date (YYYY-MM-DD) a lived day is named by: the date its 16:30 start falls on. */
export function livedDayYmd(dayStartedAt: string | Date, boundary: (d: Date) => Date): string {
  const d = boundary(new Date(dayStartedAt));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** His standing orders on a lived day: active DIRECTION/CONSTRAINT memories, split into those in force and those ended. */
export function standingOrders(facts: readonly MemoryFact[], today: string): { inForce: StandingOrder[]; ended: StandingOrder[] } {
  const inForce: StandingOrder[] = [], ended: StandingOrder[] = [];
  for (const f of facts) {
    if (f.status !== "ACTIVE" || !isOrderKind(f.kind)) continue;
    const order: StandingOrder = { factId: f.factId, words: f.statement, scope: f.scope ?? "ALL", until: f.until ?? null, rule: readOrderRule(f.statement) };
    (order.until !== null && order.until < today ? ended : inForce).push(order);
  }
  return { inForce, ended };
}

export const coversNight = (scope: StandingOrderScope, work: boolean) => scope === "ALL" || (scope === "WORK_NIGHTS" ? work : !work);

/** His words, shortened to fit a block's source line ("per your order: …", at most 80 characters). */
export function orderMark(words: string): string {
  const head = "per your order: ";
  const room = 80 - head.length;
  const w = words.trim().replace(/\s+/g, " ");
  return head + (w.length <= room ? w : `${w.slice(0, room - 1).trimEnd()}…`);
}

export interface OrderContext {
  work: boolean;
  /** The lived day's 16:30 start (ms). */
  dayStartMs: number;
  /** Nothing is placed before this (ms). */
  earliestMs: number;
  /** A clock time (minutes after midnight) as an instant on this lived day. */
  clockMs: (minutes: number) => number;
}

function breaks(rule: OrderRule, start: number, end: number, ctx: OrderContext): boolean {
  const at = ctx.clockMs(rule.at);
  if (rule.type === "after") return end > at;
  if (rule.type === "before") return start < at;
  let to = ctx.clockMs(rule.to!);
  if (to <= at) to += DAY; // "between 23:00 and 01:00" crosses midnight on the lived day's clock
  // A window that crosses 16:30 starts on the previous clock lap.
  const laps = [[at, to], [at - DAY, to - DAY]] as const;
  return laps.some(([a, b]) => start < b && end > a);
}

const overlaps = (start: number, end: number, b: NightBlock) => start < blockEndMs(b) && end > blockStartMs(b);

export interface OrdersApplied {
  blocks: NightBlock[];
  /** One plain line per block an order kept off tonight. */
  leftOff: string[];
}

/**
 * Applies the orders in force on tonight's draft: each flexible block that isn't his own edit and breaks a rule that
 * covers tonight moves to the nearest 5-minute start that keeps every such rule and overlaps nothing else on the plan
 * (so never into his sleep or his shift), and is marked "per your order: <his words>". A block with nowhere to go is
 * left off with one line naming the order. Blocks he set by hand are never moved.
 */
export function applyStandingOrders(blocks: readonly NightBlock[], orders: readonly StandingOrder[], ctx: OrderContext): OrdersApplied {
  const rules = orders.filter((o) => o.rule && coversNight(o.scope, ctx.work));
  if (!rules.length) return { blocks: [...blocks], leftOff: [] };
  const placed: NightBlock[] = blocks.filter((b) => b.fixed || b.byHand || !rules.some((o) => o.rule!.kinds.includes(b.kind)));
  const leftOff: string[] = [];
  const dayEnd = ctx.dayStartMs + DAY;
  const brokenBy = (b: NightBlock) => rules.filter((o) => o.rule!.kinds.includes(b.kind) && breaks(o.rule!, blockStartMs(b), blockEndMs(b), ctx));
  // Every block that keeps its orders stays where it is first, so a block that has to move never lands on one of them.
  const covered = blocks.filter((b) => !placed.includes(b));
  placed.push(...covered.filter((b) => !brokenBy(b).length));
  const movable = covered.filter((b) => brokenBy(b).length).sort((a, b) => blockStartMs(a) - blockStartMs(b));
  for (const b of movable) {
    const mine = rules.filter((o) => o.rule!.kinds.includes(b.kind));
    const len = b.minutes * MINUTE;
    const fits = (start: number) => start >= ctx.earliestMs && start + len <= dayEnd
      && !mine.some((o) => breaks(o.rule!, start, start + len, ctx)) && !placed.some((p) => overlaps(start, start + len, p));
    const start = blockStartMs(b);
    const broken = brokenBy(b);
    let best: number | null = null;
    const first = Math.ceil(Math.max(ctx.earliestMs, ctx.dayStartMs) / (5 * MINUTE)) * 5 * MINUTE;
    for (let s = first; s + len <= dayEnd; s += 5 * MINUTE) if (fits(s) && (best === null || Math.abs(s - start) < Math.abs(best - start))) best = s;
    if (best === null) { leftOff.push(`${b.name} is off tonight's draft: it doesn't fit your order "${broken[0]!.words}".`); continue; }
    placed.push({ ...b, start: new Date(best).toISOString(), source: orderMark(broken[0]!.words) });
  }
  return { blocks: placed.sort((a, b) => blockStartMs(a) - blockStartMs(b)), leftOff };
}
