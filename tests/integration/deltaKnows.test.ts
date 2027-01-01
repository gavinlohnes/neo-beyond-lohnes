import { setDeltaRead } from "../../src/application/deltaReadsSettings";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { recordMemory } from "../../src/application/memory";
import { saveCorrection } from "../../src/application/corrections";
import { respondToLearning } from "../../src/application/learningCommands";
import { getWhatDeltaKnows, groupOf, splitLearnings, usedLine } from "../../src/application/deltaKnowsQueries";
import type { LifecycleItem } from "../../src/application/learningLifecycle";
import type { ContextSource } from "../../src/domain/operatorContext";

/**
 * GRAYSON-DELTA-KNOWS-001 (DN-2): what Delta knows, on one page, with made-up records. Every memory shows once in its
 * group, what he dropped moves apart and comes back through the existing commands, and an answer's Used line names
 * only the memories, orders and learnings it cited.
 */
beforeEach(async () => { await db.open(); localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 9, 27, 17)); });
afterEach(async () => { vi.useRealTimers(); await db.delete(); });

const create = (dayId: string | undefined, kind: NonNullable<Parameters<typeof recordMemory>[0]["kind"]>, statement: string, extra: Record<string, unknown> = {}) =>
  recordMemory({ ...(dayId ? { dayId } : {}), factId: crypto.randomUUID(), expectedPreviousId: null, action: "CREATED", kind, statement, ...(kind === "PERSONAL_FACT" ? { topic: "OTHER" } : {}), ...extra });
const evidence = { kind: "TAG" as const, days: 5, measure: "NEXT_SLEEP", direction: "LESS" as const };

describe("the page's groups", () => {
  it("every active memory shows once: orders, memories, corrections; stopped ones are only under Dropped", async () => {
    const day = await startDay(new Date(2026, 9, 27, 16, 30).toISOString());
    const order = await create(day.id, "CONSTRAINT", "No lifting after 04:00");
    const scoped = await create(day.id, "DIRECTION", "Keep first nights light", { scope: "WORK_NIGHTS" });
    const plain = await create(day.id, "DIRECTION", "I want more energy for life outside work.");
    const fact = await create(undefined, "PERSONAL_FACT", "Placeholder personal fact");
    const prep = await create(day.id, "PREP_FOOD", "Frozen meals are a good backup for me.");
    const correction = await saveCorrection({ surface: "COACH", key: "k", rule: "Placeholder rule", chip: "DOESNT_FIT" });
    const stopped = await create(day.id, "RECOVERY", "Placeholder stopped memory");
    await recordMemory({ dayId: day.id, factId: stopped.factId, expectedPreviousId: stopped.id, action: "IRRELEVANT" });

    const k = await getWhatDeltaKnows();
    const active = k.facts.filter((f) => f.status === "ACTIVE");
    const by = (g: string) => active.filter((f) => groupOf(f) === g).map((f) => f.factId).sort();
    expect(by("ORDERS")).toEqual([order.factId, scoped.factId].sort());
    expect(by("MEMORIES")).toEqual([plain.factId, fact.factId, prep.factId].sort());
    expect(by("CORRECTIONS")).toEqual([correction.factId]);
    expect(active.some((f) => f.factId === stopped.factId)).toBe(false);
    expect(k.facts.find((f) => f.factId === stopped.factId)?.status).toBe("IRRELEVANT");
    // Delta reads the personal fact now; the rest only with personal on in its sheet (the context's own rule).
    expect(k.reach[fact.factId]).toBe("READS");
    expect(k.reach[order.factId]).toBe("WITH_PERSONAL");
    expect(k.reach[stopped.factId]).toBe("STOPPED");
    // Review of #1118: prep and recovery memories also reach Delta's automatic briefs (prep_memory defaults to Always).
    expect(k.reach[prep.factId]).toBe("BRIEFS_AND_PERSONAL");
    expect(k.count).toEqual({ now: 1, withPersonal: 5 });
  });

  it("review of #1118: each memory's line follows its row's own state on What Delta reads", async () => {
    const day = await startDay(new Date(2026, 9, 27, 16, 30).toISOString());
    const order = await create(day.id, "CONSTRAINT", "No lifting after 04:00");
    const fact = await create(undefined, "PERSONAL_FACT", "Placeholder personal fact");
    const prep = await create(day.id, "PREP_FOOD", "Frozen meals are a good backup for me.");
    const reach = async () => (await getWhatDeltaKnows()).reach;
    setDeltaRead("statements", "ALWAYS");
    expect((await reach())[order.factId]).toBe("READS");
    expect((await reach())[prep.factId]).toBe("READS");
    setDeltaRead("statements", "NEVER");
    expect((await reach())[order.factId]).toBe("KEPT_OUT");
    expect((await reach())[prep.factId]).toBe("BRIEFS_ONLY");
    setDeltaRead("prep_memory", "NEVER");
    expect((await reach())[prep.factId]).toBe("KEPT_OUT");
    setDeltaRead("memories", "PERSONAL");
    expect((await reach())[fact.factId]).toBe("WITH_PERSONAL");
    setDeltaRead("memories", "NEVER");
    expect((await reach())[fact.factId]).toBe("KEPT_OUT");
    setDeltaRead("memories", "ALWAYS");
    expect((await reach())[fact.factId]).toBe("READS");
  });

  it("a correction and RESTORE & CONFIRM round-trip through the existing memory commands", async () => {
    const day = await startDay(new Date(2026, 9, 27, 16, 30).toISOString());
    const m = await create(day.id, "CONSTRAINT", "No lifting after 04:00");
    const fixed = await recordMemory({ dayId: day.id, factId: m.factId, expectedPreviousId: m.id, action: "CORRECTED", statement: "No lifting after 03:00" });
    const gone = await recordMemory({ dayId: day.id, factId: m.factId, expectedPreviousId: fixed.id, action: "IRRELEVANT" });
    expect((await getWhatDeltaKnows()).facts.find((f) => f.factId === m.factId)?.status).toBe("IRRELEVANT");
    await recordMemory({ dayId: day.id, factId: m.factId, expectedPreviousId: gone.id, action: "RESTORED" });
    const back = (await getWhatDeltaKnows()).facts.find((f) => f.factId === m.factId)!;
    expect([back.status, back.statement, groupOf(back)]).toEqual(["ACTIVE", "No lifting after 03:00", "ORDERS"]);
  });

  it("a dropped learning moves to Dropped and its UNDO brings it back", async () => {
    const base = { learningId: "tag-placeholder", statement: "Learned what #placeholder lines up with.", evidence };
    const drop = await respondToLearning({ ...base, action: "DROP", expectedHeadId: null });
    expect((await getWhatDeltaKnows()).dropped.map((i) => i.learningId)).toEqual(["tag-placeholder"]);
    await respondToLearning({ ...base, action: "UNDO", expectedHeadId: drop.id });
    expect((await getWhatDeltaKnows()).dropped).toEqual([]);
  });

  it("kept and narrowed learnings that still stand show; hypotheses, contested and outdated ones don't", () => {
    const item = (learningId: string, state: LifecycleItem["state"], by: LifecycleItem["by"], learning = true): LifecycleItem =>
      ({ learningId, learning: learning ? ({ id: learningId } as LifecycleItem["learning"]) : null, statement: null, state, by, verdict: null, headId: null, lastEvidenceAt: null, askedWeeklyAt: null });
    const s = splitLearnings([item("a", "CONFIRMED", "YOU"), item("b", "CONTEXT_SPECIFIC", "YOU"), item("c", "HYPOTHESIZED", "RECORDS"),
      item("d", "CONTESTED", "EVIDENCE"), item("e", "OUTDATED", "EVIDENCE"), item("f", "RETIRED", "YOU"), item("g", "CONFIRMED", "YOU", false)]);
    expect(s.kept.map((i) => i.learningId)).toEqual(["a", "b"]);
    expect(s.dropped.map((i) => i.learningId)).toEqual(["f"]);
  });
});

describe("the Used line", () => {
  const src = (kind: ContextSource["kind"], id: string, title: string): ContextSource =>
    ({ key: `${kind}:${id}`, kind, id, revision: "r", title, text: title, classification: "Operator statement", lifecycle: "", freshness: "" });
  const sources = [src("MEMORY", "o1", "No lifting after 04:00"), src("MEMORY", "m1", "Frozen meals are a good backup"), src("PERSONAL_FACT", "p1", "Placeholder"), src("DELTA", "tag-x", "What DELTA has learned"), src("DAY", "d1", "Recorded day")];
  it("names the order, counts memories and learnings it cited, and nothing it didn't", () => {
    const used = usedLine("Skip the late lift [[MEMORY:o1]]; you slept less after #x [[DELTA:tag-x]] and [[MEMORY:m1]] [[PERSONAL_FACT:p1]] [[DAY:d1]].", sources, new Set(["o1"]))!;
    expect(used.words).toBe('Used: your order "No lifting after 04:00", 2 memories, 1 learning.');
    expect(used.parts.map((p) => p.source.key)).toEqual(["MEMORY:o1", "MEMORY:m1", "DELTA:tag-x"]);
  });
  it("an answer citing no memory, order or learning shows nothing", () => {
    expect(usedLine("Your last day [[DAY:d1]].", sources, new Set())).toBeNull();
    expect(usedLine("No sources at all.", sources, new Set())).toBeNull();
  });
});
