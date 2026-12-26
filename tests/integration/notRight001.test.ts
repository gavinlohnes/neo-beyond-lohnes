import { afterEach, beforeEach, describe, expect, it } from "vitest";
import "dexie-export-import";
import { db } from "../../src/persistence/db";
import { getMemoryFacts, projectMemory, recordMemory } from "../../src/application/memory";
import { correctionStatement, getCorrectionFor, latestCorrectionFor, NOT_RIGHT_PREFS_KEY, readNotRightOn, saveCorrection, writeNotRightOn } from "../../src/application/corrections";
import { readOperatorContext, readPersonalSources } from "../../src/application/operatorContext";
import { endDay, startDay } from "../../src/application/commands";
import { exportNativeBackup } from "../../src/persistence/backup";
import { applyAnyRestore } from "../../src/persistence/restore";
import { TRAVELLING_SETTINGS } from "../../src/persistence/settingsTransfer";

/**
 * GRAYSON-NOT-RIGHT-001 (E8): THAT'S NOT RIGHT on every Why keeps his correction as a CORRECTION memory, shows it back
 * on the same Why, changes no advice, and reaches Delta only with the personal opt-in.
 */
const RULE = "Two short nights in a row, so Delta says so.";
beforeEach(async () => { localStorage.clear(); await db.open(); });
afterEach(async () => { await db.delete(); await db.open(); localStorage.clear(); });

describe("saving a correction", () => {
  it("keeps a CORRECTION memory on the active day, via WHY, with what it was about", async () => {
    const day = await startDay();
    const saved = await saveCorrection({ surface: "COACH", key: "deload-bench", rule: RULE, chip: "DOESNT_FIT" });
    expect(saved).toMatchObject({ kind: "CORRECTION", statement: "Doesn't fit me", status: "ACTIVE", via: "WHY", beyondDayId: day.id,
      about: { surface: "COACH", key: "deload-bench", rule: RULE, chip: "DOESNT_FIT" } });
    expect(saved.about?.fact).toBeUndefined();
  });

  it("keeps his own words, or the flagged fact with the chip's words", async () => {
    await startDay();
    expect((await saveCorrection({ surface: "DELTA_LINE", key: RULE, rule: RULE, chip: "FACT_WRONG", fact: "Sleep" })).statement).toBe("A fact is wrong: Sleep");
    const mine = await saveCorrection({ surface: "DELTA_LINE", key: RULE, rule: RULE, chip: "FACT_WRONG", fact: "Sleep", words: "  The watch missed half the night.  " });
    expect(mine.statement).toBe("The watch missed half the night.");
    expect(mine.about?.fact).toBe("Sleep");
    expect(correctionStatement({ chip: "HANDLED" })).toBe("Already handled");
    // A fact is kept only with A fact is wrong.
    expect((await saveCorrection({ surface: "COACH", key: "k", rule: RULE, chip: "OTHER", fact: "Sleep" })).about?.fact).toBeUndefined();
  });

  it("needs a day, and saves nothing without one", async () => {
    await expect(saveCorrection({ surface: "COACH", key: "k", rule: RULE, chip: "OTHER" })).rejects.toThrow(/Start your day/);
    expect(await db.events.where("type").equals("MEMORY_RECORDED").count()).toBe(0);
  });
});

describe("the schema", () => {
  it("parses memories saved before E8 unchanged, and only a correction carries what it was about", async () => {
    const day = await startDay();
    await recordMemory({ dayId: day.id, factId: "old", expectedPreviousId: null, action: "CREATED", kind: "RECOVERY", statement: "Quiet first after work." });
    const events = await db.events.where("type").equals("MEMORY_RECORDED").toArray();
    expect(JSON.stringify(events[0]!.payload)).not.toContain("about");
    expect(projectMemory(events)[0]).toMatchObject({ statement: "Quiet first after work.", kind: "RECOVERY" });
    expect(projectMemory(events)[0]!.about).toBeUndefined();
    await expect(recordMemory({ dayId: day.id, factId: "c1", expectedPreviousId: null, action: "CREATED", kind: "CORRECTION", statement: "No subject" })).rejects.toThrow();
    await expect(recordMemory({ dayId: day.id, factId: "r1", expectedPreviousId: null, action: "CREATED", kind: "RECOVERY", statement: "x",
      about: { surface: "COACH", key: "k", rule: RULE, chip: "OTHER" } })).rejects.toThrow();
  });

  it("keeps what it was about when he corrects the words, stops it or restores it", async () => {
    const day = await startDay();
    const saved = await saveCorrection({ surface: "ADVISORY", key: "sleepDebt", rule: RULE, chip: "HANDLED" });
    const corrected = await recordMemory({ dayId: day.id, factId: saved.factId, expectedPreviousId: saved.id, action: "CORRECTED", statement: "I napped." });
    expect(corrected).toMatchObject({ statement: "I napped.", about: saved.about, kind: "CORRECTION" });
    const stopped = await recordMemory({ dayId: day.id, factId: saved.factId, expectedPreviousId: corrected.id, action: "IRRELEVANT" });
    const restored = await recordMemory({ dayId: day.id, factId: saved.factId, expectedPreviousId: stopped.id, action: "RESTORED" });
    expect(restored.about).toEqual(saved.about);
    expect(restored.history.every((r) => JSON.stringify(r.about) === JSON.stringify(saved.about))).toBe(true);
  });
});

describe("the You said line", () => {
  it("matches the same panel and key only, takes the newest, and goes when he stops it", async () => {
    const day = await startDay();
    const first = await saveCorrection({ surface: "COACH", key: "deload-bench", rule: RULE, chip: "DOESNT_FIT" });
    await saveCorrection({ surface: "COACH", key: "other-card", rule: RULE, chip: "OTHER" });
    await saveCorrection({ surface: "ADVISORY", key: "deload-bench", rule: RULE, chip: "OTHER" });
    expect((await getCorrectionFor("COACH", "deload-bench"))?.factId).toBe(first.factId);
    expect(await getCorrectionFor("LEARNING", "deload-bench")).toBeNull();
    const facts = await getMemoryFacts();
    const later = { ...first, factId: "later", createdAt: "2999-01-01T00:00:00.000Z" };
    expect(latestCorrectionFor([...facts, later], "COACH", "deload-bench")?.factId).toBe("later");
    await recordMemory({ dayId: day.id, factId: first.factId, expectedPreviousId: first.id, action: "IRRELEVANT" });
    expect(await getCorrectionFor("COACH", "deload-bench")).toBeNull();
  });
});

describe("keys and days", () => {
  it("finds a correction again by a long key, as it was saved", async () => {
    await startDay();
    const long = JSON.stringify(["TRAIN", { sets: Array.from({ length: 16 }, (_, i) => ({ id: `set-${i}-0000-0000-0000`, weight: 135 })) }]);
    expect(long.length).toBeGreaterThan(200);
    const saved = await saveCorrection({ surface: "COACH", key: long, rule: RULE, chip: "DOESNT_FIT" });
    expect((await getCorrectionFor("COACH", long))?.factId).toBe(saved.factId);
  });

  it("shows a wrong fact on Delta's line only on the day he saved it; other answers stay", async () => {
    const day = await startDay();
    const fact = await saveCorrection({ surface: "DELTA_LINE", key: RULE, rule: RULE, chip: "FACT_WRONG", fact: "Sleep" });
    const facts = await getMemoryFacts();
    expect(latestCorrectionFor(facts, "DELTA_LINE", RULE, day.id)?.factId).toBe(fact.factId);
    expect(latestCorrectionFor(facts, "DELTA_LINE", RULE, "another-day")).toBeNull();
    const fits = await saveCorrection({ surface: "DELTA_LINE", key: RULE, rule: RULE, chip: "DOESNT_FIT" });
    expect(latestCorrectionFor(await getMemoryFacts(), "DELTA_LINE", RULE, "another-day")?.factId).toBe(fits.factId);
  });

  it("keeps a wrong fact on the day he saved it, even after he confirms it on a later day", async () => {
    const dayA = await startDay();
    const fact = await saveCorrection({ surface: "DELTA_LINE", key: RULE, rule: RULE, chip: "FACT_WRONG", fact: "Sleep" });
    await endDay(dayA.id);
    const dayB = await startDay();
    const confirmed = await recordMemory({ dayId: dayB.id, factId: fact.factId, expectedPreviousId: fact.id, action: "CONFIRMED" });
    expect(confirmed.beyondDayId).toBe(dayB.id);
    const facts = await getMemoryFacts();
    expect(latestCorrectionFor(facts, "DELTA_LINE", RULE, dayA.id)?.factId).toBe(fact.factId);
    expect(latestCorrectionFor(facts, "DELTA_LINE", RULE, dayB.id)).toBeNull();
  });

  it("refuses a Why with no key or rule, saving nothing", async () => {
    await startDay();
    await expect(saveCorrection({ surface: "COACH", key: " ", rule: RULE, chip: "OTHER" })).rejects.toThrow(/can't keep a correction/);
    expect(await db.events.where("type").equals("MEMORY_RECORDED").count()).toBe(0);
  });
});

describe("Delta", () => {
  it("reads a correction only with the personal opt-in, as his correction, never as a rule", async () => {
    await startDay();
    await saveCorrection({ surface: "DELTA_LINE", key: RULE, rule: RULE, chip: "FACT_WRONG", fact: "Sleep", words: "The watch missed half the night." });
    const sources = await readPersonalSources();
    const text = sources.map((s) => s.text).join("\n");
    expect(text).toContain(`HIS CORRECTION (on a Why, saved`);
    expect(text).toContain(`about "${RULE}", the fact "Sleep", he said: The watch missed half the night. His feedback`);
    expect(text).not.toContain("night..");
    expect(text).toContain("not a new rule");
    expect((await readOperatorContext({ purpose: "conversation", includePersonal: false })).text).not.toContain("The watch missed half the night.");
    expect((await readOperatorContext({ purpose: "automatic", includePersonal: false })).text).not.toContain("The watch missed half the night.");
  });

  it("keeps a question or exclamation he typed, and gives a plain statement exactly one full stop", async () => {
    await startDay();
    await saveCorrection({ surface: "ADVISORY", key: "a", rule: RULE, chip: "OTHER", words: "Is this counting naps?" });
    await saveCorrection({ surface: "ADVISORY", key: "b", rule: RULE, chip: "OTHER", words: "Placeholder plain words" });
    const text = (await readPersonalSources()).map((s) => s.text).join("\n");
    expect(text).toContain("he said: Is this counting naps? His feedback");
    expect(text).toContain("he said: Placeholder plain words. His feedback");
    expect(text).not.toContain("?.");
  });
});

describe("backup and the switch", () => {
  it("a native backup carries corrections back", async () => {
    await startDay();
    const saved = await saveCorrection({ surface: "LEARNING", key: "learn-1", rule: RULE, chip: "DOESNT_FIT" });
    const file = new File([await exportNativeBackup(false)], "b.json", { type: "application/json" });
    await db.delete(); await db.open();
    await applyAnyRestore(file);
    expect((await getMemoryFacts()).find((f) => f.factId === saved.factId)).toMatchObject({ kind: "CORRECTION", about: saved.about });
  });

  it("THAT'S NOT RIGHT is on by default, stores only off, and travels in the settings block", () => {
    expect(readNotRightOn()).toBe(true);
    writeNotRightOn(false);
    expect(readNotRightOn()).toBe(false);
    expect(localStorage.getItem(NOT_RIGHT_PREFS_KEY)).toBe(JSON.stringify({ on: false }));
    writeNotRightOn(true);
    expect(localStorage.getItem(NOT_RIGHT_PREFS_KEY)).toBeNull();
    localStorage.setItem(NOT_RIGHT_PREFS_KEY, "not json");
    expect(readNotRightOn()).toBe(true);
    expect(TRAVELLING_SETTINGS[NOT_RIGHT_PREFS_KEY]).toBe("That's not right");
  });
});
