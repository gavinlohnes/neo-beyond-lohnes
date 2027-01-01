import { isOrderKind, type MemoryFact } from "../domain/memory";
import type { ContextSource } from "../domain/operatorContext";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";
import { getLearningLifecycle } from "./learningQueries";
import type { LifecycleItem } from "./learningLifecycle";
import { getMemoryFacts } from "./memory";
import { memoryReach, type MemoryReach } from "./operatorContext";
import { livedDayYmd, readOrderRule } from "./standingOrders";

/**
 * GRAYSON-DELTA-KNOWS-001 (DN-2): what Delta knows, on one page. Reads only: his standing orders, memories, the
 * learnings he kept or narrowed, and his corrections, each once, with what he dropped kept apart. No new store.
 */
export type KnowsGroup = "ORDERS" | "MEMORIES" | "CORRECTIONS";

/** A direction or constraint is a standing order when it has a time rule, chosen nights or a last day. */
export const isStandingOrder = (f: Pick<MemoryFact, "kind" | "statement" | "scope" | "until">) =>
  isOrderKind(f.kind) && Boolean(readOrderRule(f.statement) || (f.scope && f.scope !== "ALL") || f.until);

/** Pure. Which group an active memory shows in. */
export function groupOf(f: MemoryFact): KnowsGroup {
  if (f.kind === "CORRECTION") return "CORRECTIONS";
  return isStandingOrder(f) ? "ORDERS" : "MEMORIES";
}

/** Pure. Learnings he kept (or narrowed) that still stand, and the ones he dropped. */
export function splitLearnings(items: readonly LifecycleItem[]): { kept: LifecycleItem[]; dropped: LifecycleItem[] } {
  return {
    kept: items.filter((i) => i.by === "YOU" && (i.state === "CONFIRMED" || i.state === "CONTEXT_SPECIFIC") && i.learning),
    dropped: items.filter((i) => i.state === "RETIRED"),
  };
}

export interface WhatDeltaKnows {
  facts: MemoryFact[];
  reach: Record<string, MemoryReach>;
  kept: LifecycleItem[];
  dropped: LifecycleItem[];
  /** What Delta can read now, and what it reads only with personal on in its sheet. */
  count: { now: number; withPersonal: number };
}

export async function getWhatDeltaKnows(now = new Date()): Promise<WhatDeltaKnows> {
  const [facts, items] = await Promise.all([getMemoryFacts(), getLearningLifecycle(now)]);
  const today = livedDayYmd(now, mostRecentBoundaryAtOrBefore);
  const reach = Object.fromEntries(facts.map((f) => [f.factId, memoryReach(f, today)]));
  const { kept, dropped } = splitLearnings(items);
  const values = Object.values(reach);
  return { facts, reach, kept, dropped, count: { now: values.filter((r) => r === "READS").length + kept.length, withPersonal: values.filter((r) => r === "WITH_PERSONAL" || r === "BRIEFS_AND_PERSONAL").length } };
}

/**
 * Pure. The Used line under a Delta answer: the memories, orders and learnings it cited with [[key]], in his words:
 * "Used: your order "No lifting after 04:00", 1 memory." Null when it cited none.
 */
export function usedLine(text: string, sources: readonly ContextSource[], orderIds: ReadonlySet<string>): { words: string; parts: { label: string; source: ContextSource }[] } | null {
  const cited = new Set([...text.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]!));
  const used = sources.filter((s) => cited.has(s.key) && (s.kind === "MEMORY" || s.kind === "PERSONAL_FACT" || s.kind === "DELTA"));
  if (!used.length) return null;
  const orders = used.filter((s) => s.kind === "MEMORY" && orderIds.has(s.id));
  const memories = used.filter((s) => (s.kind === "MEMORY" || s.kind === "PERSONAL_FACT") && !orders.includes(s));
  const learnings = used.filter((s) => s.kind === "DELTA");
  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
  const short = (t: string) => t.length > 40 ? `${t.slice(0, 39).trimEnd()}…` : t;
  const parts = [
    ...orders.map((s) => ({ label: `your order "${short(s.title)}"`, source: s })),
    ...(memories.length ? [{ label: memories.length === 1 ? "1 memory" : `${memories.length} memories`, source: memories[0]! }] : []),
    ...(learnings.length ? [{ label: count(learnings.length, "learning"), source: learnings[0]! }] : []),
  ];
  return { words: `Used: ${parts.map((p) => p.label).join(", ")}.`, parts };
}

/** The memories that are standing orders (for the Used line). */
export async function getStandingOrderIds(): Promise<Set<string>> {
  return new Set((await getMemoryFacts()).filter(isStandingOrder).map((f) => f.factId));
}
