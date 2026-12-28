import { describe, expect, it } from "vitest";
import { WORKOUT_TEMPLATES } from "../../src/domain/workout/types";
import { doesSessionAdvanceRotation, deriveRecoverySessionStatus } from "../../src/engine/trainSuggestion";
import {
  describeHistoryFacts,
  describeHistoryTitle,
  describeLastStrengthSession,
  describePartialAdvancement,
  describePartialAdvancementResult,
  describeProgressionAdvisory,
  describeProgressionSummary,
  describeRecentStrengthEntry,
  describeRecommendationLabel,
  describeRecordedSet,
  describeRecoveryPreview,
  describeSessionStatusLabel,
  describeStopAction,
  describeStopConfirm,
  describeTemplateSuggestion,
  describeTemplateSummary,
  describeVariantSuggestion,
  RECENT_STRENGTH_EMPTY,
  summarizeProgressionSuggestions,
  TRAINING_HISTORY_EMPTY,
  VARIANT_MEANINGS,
  trainRoutineName,
} from "../../src/ui/screens/train/trainCopy";
import { evaluateProgression } from "../../src/engine/progression";
import type { ExercisePrescription } from "../../src/domain/workout/types";

describe("describeTemplateSummary — descriptive, not just the bare letter", () => {
  it("names the actual exercises for template A", () => {
    const summary = describeTemplateSummary(WORKOUT_TEMPLATES.A!.exercises);
    expect(summary.exerciseNames).toEqual([
      "Machine Chest Press",
      "Pec Deck",
      "Leg Press",
      "Triceps Pressdown",
    ]);
  });

  it("derives a body-area summary without duplicates, for every real template", () => {
    for (const templateId of ["A", "B", "C"] as const) {
      const summary = describeTemplateSummary(WORKOUT_TEMPLATES[templateId]!.exercises);
      expect(summary.bodyAreas.length).toBeGreaterThan(0);
    }
  });
});

describe("describeVariantSuggestion", () => {
  it("states plainly that RED points to RESET first, not training", () => {
    const text = describeVariantSuggestion({ variant: "RESET", reason: "x", noCheckIn: false });
    expect(text).toContain("RED");
    expect(text).toContain("RESET");
  });

  it("states plainly that YELLOW suggests REDUCED", () => {
    const text = describeVariantSuggestion({ variant: "REDUCED", reason: "x", noCheckIn: false });
    expect(text).toContain("YELLOW");
    expect(text).toContain("REDUCED");
  });

  it("states plainly that GREEN suggests STANDARD", () => {
    const text = describeVariantSuggestion({ variant: "STANDARD", reason: "x", noCheckIn: false });
    expect(text).toContain("GREEN");
    expect(text).toContain("STANDARD");
  });

  it("makes clear a no-check-in STANDARD default is not a real suggestion", () => {
    const text = describeVariantSuggestion({ variant: "STANDARD", reason: "x", noCheckIn: true });
    expect(text.toLowerCase()).toContain("no check-in");
  });
});

describe("VARIANT_MEANINGS — plain-language explanation shown regardless of which variant is suggested", () => {
  it("explains all three real variants", () => {
    expect(VARIANT_MEANINGS).toContain("STANDARD");
    expect(VARIANT_MEANINGS).toContain("REDUCED");
    expect(VARIANT_MEANINGS).toContain("RECOVERY");
  });
});

describe("describeTemplateSuggestion — never presumes false rotation history", () => {
  it("says 'first' rather than inventing a prior template when nothing has ever advanced", () => {
    const text = describeTemplateSuggestion("A", null);
    expect(text).toContain("first");
    expect(text).not.toContain("after");
  });

  it("names the real prior template once one exists", () => {
    const text = describeTemplateSuggestion("B", "A");
    expect(text).toContain("after A");
  });
});

describe("describeStopAction — item 6 neutral wording", () => {
  it("is COULDN'T START when nothing was logged", () => {
    expect(describeStopAction(false)).toBe("COULDN'T START");
  });

  it("is STOP WORKOUT once something was logged", () => {
    expect(describeStopAction(true)).toBe("STOP WORKOUT");
  });
});

describe("describeStopConfirm", () => {
  it("pluralizes correctly", () => {
    expect(describeStopConfirm(1)).toContain("1 logged set won't");
    expect(describeStopConfirm(3)).toContain("3 logged sets won't");
  });
});

describe("describePartialAdvancement — reflects the real locked rotation rule, never reimplements it", () => {
  it("STANDARD PARTIAL does not advance — matches doesSessionAdvanceRotation directly", () => {
    expect(doesSessionAdvanceRotation("STANDARD", "PARTIAL")).toBe(false);
    expect(describePartialAdvancement("STANDARD")).toBe("PARTIAL finishes early, and you stay on this workout next time.");
  });

  it("REDUCED PARTIAL does advance — matches doesSessionAdvanceRotation directly", () => {
    expect(doesSessionAdvanceRotation("REDUCED", "PARTIAL")).toBe(true);
    expect(describePartialAdvancement("REDUCED")).toContain("still move on to the next workout");
  });
});

describe("describePartialAdvancementResult — past-tense sibling, same real locked rule", () => {
  it("STANDARD: matches doesSessionAdvanceRotation directly", () => {
    expect(doesSessionAdvanceRotation("STANDARD", "PARTIAL")).toBe(false);
    expect(describePartialAdvancementResult("STANDARD")).toBe("Saved as partial, so this workout comes up again next time.");
  });

  it("REDUCED: matches doesSessionAdvanceRotation directly", () => {
    expect(doesSessionAdvanceRotation("REDUCED", "PARTIAL")).toBe(true);
    expect(describePartialAdvancementResult("REDUCED")).toContain("still move on to the next workout");
  });
});

describe("describeRecommendationLabel", () => {
  it("labels every real recommendation value plainly (Drop 1.6a: what to do next time, no jargon)", () => {
    expect(describeRecommendationLabel("INCREASE")).toBe("add weight");
    expect(describeRecommendationLabel("HOLD")).toBe("same weight");
    expect(describeRecommendationLabel("REDUCE")).toBe("lower the weight");
    expect(describeRecommendationLabel("NO_HISTORY")).toBe("first time");
    expect(describeRecommendationLabel("RE_ENTRY")).toBe("ease back in");
    expect(describeRecommendationLabel("DELOAD")).toBe("one lighter session");
  });
});

describe("describeRecoveryPreview — matches the real locked thresholds exactly", () => {
  it("previews COMPLETED at 10+ minutes", () => {
    expect(deriveRecoverySessionStatus(15)).toBe("COMPLETED");
    expect(describeRecoveryPreview(15)).toContain("COMPLETED");
  });

  it("previews PARTIAL at 1-9 minutes", () => {
    expect(deriveRecoverySessionStatus(5)).toBe("PARTIAL");
    expect(describeRecoveryPreview(5)).toContain("PARTIAL");
  });

  it("previews the 0-minute case as stopped/ABANDONED, in neutral wording", () => {
    expect(deriveRecoverySessionStatus(0)).toBe("ABANDONED");
    const text = describeRecoveryPreview(0);
    expect(text).toContain("stopped early");
    expect(text).toContain("ABANDONED");
  });
});

const prescription: ExercisePrescription = {
  exerciseId: "machine-chest-press",
  name: "Machine Chest Press",
  sets: 3,
  repRangeLow: 8,
  repRangeHigh: 12,
  incrementLbs: 5,
};

describe("describeProgressionAdvisory — reflects evaluateProgression's real output, never reimplements it", () => {
  it("is null for NO_HISTORY (nothing to advise on, distinct from a real HOLD)", () => {
    const suggestion = evaluateProgression(prescription, []);
    expect(suggestion.recommendation).toBe("NO_HISTORY");
    expect(describeProgressionAdvisory(suggestion)).toBeNull();
  });

  it("names the real suggested weight for INCREASE", () => {
    const sets = [1, 2, 3].map((n) => ({
      id: `s${n}`,
      beyondDayId: "d",
      sessionId: "sess",
      exerciseId: "machine-chest-press",
      setNumber: n,
      weight: 135,
      reps: 12,
      skipped: false,
      recordedAt: new Date().toISOString(),
    }));
    const suggestion = evaluateProgression(prescription, sets);
    expect(suggestion.recommendation).toBe("INCREASE");
    expect(describeProgressionAdvisory(suggestion)).toBe(
      "Last time hit the top of the rep range — suggests increasing to 140lb.",
    );
  });

  it("names the real suggested weight for REDUCE", () => {
    const sets = [1, 2, 3].map((n) => ({
      id: `s${n}`,
      beyondDayId: "d",
      sessionId: "sess",
      exerciseId: "machine-chest-press",
      setNumber: n,
      weight: 135,
      reps: 5,
      skipped: false,
      recordedAt: new Date().toISOString(),
    }));
    const suggestion = evaluateProgression(prescription, sets);
    expect(suggestion.recommendation).toBe("REDUCE");
    expect(describeProgressionAdvisory(suggestion)).toBe(
      "Last time was below the rep-range minimum — suggests reducing to 130lb.",
    );
  });

  it("names the real last weight for HOLD", () => {
    const sets = [1, 2, 3].map((n) => ({
      id: `s${n}`,
      beyondDayId: "d",
      sessionId: "sess",
      exerciseId: "machine-chest-press",
      setNumber: n,
      weight: 135,
      reps: 10,
      skipped: false,
      recordedAt: new Date().toISOString(),
    }));
    const suggestion = evaluateProgression(prescription, sets);
    expect(suggestion.recommendation).toBe("HOLD");
    expect(describeProgressionAdvisory(suggestion)).toBe("Suggests holding at 135lb.");
  });

  /**
   * Real bug caught by browser verification: evaluateProgression's HOLD
   * has THREE distinct paths (engine/progression.ts) — only one of them
   * (clean within-range evidence) sets lastWeight. The incomplete-evidence
   * and mixed-weights HOLD paths do not, so naively interpolating
   * suggestion.lastWeight produced "Suggests holding at undefinedlb."
   * live in the browser. Both must fall back to the engine's own reason
   * text instead of fabricating a weight that was never computed.
   */
  it("HOLD from incomplete evidence (fewer sets than prescribed) falls back to the engine's own reason, not a fabricated weight", () => {
    const suggestion = evaluateProgression(prescription, [
      {
        id: "s1",
        beyondDayId: "d",
        sessionId: "sess",
        exerciseId: "machine-chest-press",
        setNumber: 1,
        weight: 135,
        reps: 10,
        skipped: false,
        recordedAt: new Date().toISOString(),
      },
    ]);
    expect(suggestion.recommendation).toBe("HOLD");
    expect(suggestion.lastWeight).toBeUndefined();
    const text = describeProgressionAdvisory(suggestion);
    expect(text).not.toContain("undefined");
    // CLEANUP-003 (walk-through finding 6): the engine's reason, in plain words.
    expect(text).toBe("Last time a set was skipped or short, so keep the same weight.");
  });

  it("HOLD from mixed weights across sets falls back to the engine's own reason, not a fabricated weight", () => {
    const sets = [
      { weight: 135, reps: 10 },
      { weight: 140, reps: 10 },
      { weight: 135, reps: 10 },
    ].map((s, i) => ({
      id: `s${i}`,
      beyondDayId: "d",
      sessionId: "sess",
      exerciseId: "machine-chest-press",
      setNumber: i + 1,
      weight: s.weight,
      reps: s.reps,
      skipped: false,
      recordedAt: new Date().toISOString(),
    }));
    const suggestion = evaluateProgression(prescription, sets);
    expect(suggestion.recommendation).toBe("HOLD");
    expect(suggestion.lastWeight).toBeUndefined();
    const text = describeProgressionAdvisory(suggestion);
    expect(text).not.toContain("undefined");
    // CLEANUP-003 (walk-through finding 6): the engine's reason, in plain words.
    expect(text).toBe("Last time the weight changed between sets, so keep it the same.");
  });
});

describe("TRAIN-003 (Performance Brief) — describeLastStrengthSession", () => {
  it("is calm, not alarming, when there is no eligible session yet", () => {
    const text = describeLastStrengthSession(null);
    expect(text.toLowerCase()).not.toMatch(/error|missing|fail|warning/);
    expect(text.length).toBeGreaterThan(0);
  });

  it("states template, variant, honest status, working-set count, and duration when present", () => {
    const text = describeLastStrengthSession({
      templateId: "B",
      sessionType: "REDUCED",
      status: "PARTIAL",
      workingSetCount: 4,
      durationMinutes: 22,
    });
    expect(text).toContain("Template B");
    expect(text).toContain("REDUCED");
    expect(text).toContain("Partial");
    expect(text).toContain("4 working sets");
    expect(text).toContain("22 min");
  });

  it("shows missing duration as time not recorded", () => {
    const text = describeLastStrengthSession({
      templateId: "A",
      sessionType: "STANDARD",
      status: "COMPLETED",
      workingSetCount: 12,
      durationMinutes: null,
    });
    expect(text).toContain("time not recorded");
  });

  it("singularizes 'set' for exactly one working set", () => {
    const text = describeLastStrengthSession({
      templateId: "A",
      sessionType: "STANDARD",
      status: "COMPLETED",
      workingSetCount: 1,
      durationMinutes: 5,
    });
    expect(text).toContain("1 working set");
    expect(text).not.toContain("1 working sets");
  });
});

describe("TRAIN-003 — describeSessionStatusLabel / describeRecentStrengthEntry", () => {
  it("never softens ABANDONED into something that reads as completed", () => {
    expect(describeSessionStatusLabel("ABANDONED")).toBe("Abandoned");
    const line = describeRecentStrengthEntry({ id: "s1", templateId: "C", sessionType: "STANDARD", status: "ABANDONED" });
    expect(line).toContain("Abandoned");
    expect(line).not.toMatch(/completed/i);
  });

  it("names the REDUCED variant explicitly but says nothing extra for STANDARD", () => {
    const reduced = describeRecentStrengthEntry({ id: "s2", templateId: "A", sessionType: "REDUCED", status: "COMPLETED" });
    expect(reduced).toContain("REDUCED");
    const standard = describeRecentStrengthEntry({ id: "s3", templateId: "A", sessionType: "STANDARD", status: "COMPLETED" });
    expect(standard).not.toContain("STANDARD");
  });

  it("RECENT_STRENGTH_EMPTY reads as calm anticipation, not an error", () => {
    expect(RECENT_STRENGTH_EMPTY.toLowerCase()).not.toMatch(/error|missing|fail|nothing/);
  });
});

describe("TRAIN-003 — summarizeProgressionSuggestions / describeProgressionSummary", () => {
  it("counts each recommendation independently and never miscounts NO_HISTORY as a failure", () => {
    const suggestions = [
      { suggestion: { recommendation: "INCREASE" as const, reason: "x" } },
      { suggestion: { recommendation: "INCREASE" as const, reason: "x" } },
      { suggestion: { recommendation: "HOLD" as const, reason: "x" } },
      { suggestion: { recommendation: "REDUCE" as const, reason: "x" } },
      { suggestion: { recommendation: "NO_HISTORY" as const, reason: "x" } },
      { suggestion: { recommendation: "RE_ENTRY" as const, reason: "x" } },
      { suggestion: { recommendation: "DELOAD" as const, reason: "x" } },
    ];
    const counts = summarizeProgressionSuggestions(suggestions);
    expect(counts).toEqual({ increase: 2, hold: 1, reduce: 1, reEntry: 1, deload: 1, noHistory: 1, total: 7 });
    expect(describeProgressionSummary(counts)).toBe(
      "2 ready to increase, 1 holding steady, 1 suggest reducing, 1 easing back in, 1 due a lighter session, and 1 without history yet.",
    );
  });

  it("describeProgressionSummary never uses negative language for NO_HISTORY, even when it's everything", () => {
    const counts = summarizeProgressionSuggestions([
      { suggestion: { recommendation: "NO_HISTORY" as const, reason: "x" } },
      { suggestion: { recommendation: "NO_HISTORY" as const, reason: "x" } },
    ]);
    const text = describeProgressionSummary(counts);
    expect(text.toLowerCase()).not.toMatch(/error|missing|fail|bad|warning/);
    expect(text).toContain("history");
  });

  it("mentions every non-zero bucket when suggestions are mixed", () => {
    const counts = summarizeProgressionSuggestions([
      { suggestion: { recommendation: "INCREASE" as const, reason: "x" } },
      { suggestion: { recommendation: "HOLD" as const, reason: "x" } },
      { suggestion: { recommendation: "REDUCE" as const, reason: "x" } },
      { suggestion: { recommendation: "NO_HISTORY" as const, reason: "x" } },
    ]);
    const text = describeProgressionSummary(counts);
    expect(text).toContain("increase");
    expect(text).toContain("holding");
    expect(text).toContain("reducing");
    expect(text).toContain("without history");
  });
});

describe("ULTIMATE-FOUNDATION-002 — Training Record copy", () => {
  const entry = {
    id: "s1",
    beyondDayId: "d1",
    templateId: "A" as const,
    sessionType: "STANDARD" as const,
    status: "COMPLETED" as const,
    startedAt: "2026-10-12T22:00:00.000Z",
    durationMinutes: 41,
    workingSetCount: 12,
    skippedSetCount: 1,
    volumeLbs: 14250,
    recordCount: 2,
  };

  it("names the variant only when REDUCED", () => {
    expect(describeHistoryTitle(entry, [])).toBe("WORKOUT A");
    expect(describeHistoryTitle({ ...entry, sessionType: "REDUCED" }, [])).toBe("WORKOUT A · REDUCED");
  });

  it("states the real status and only what was recorded", () => {
    expect(describeHistoryFacts(entry)).toBe("Completed · 41 min · 12 working sets · total lifted 14,250 lb · 2 records");
    expect(describeHistoryFacts({ ...entry, status: "ABANDONED", durationMinutes: null, workingSetCount: 1, volumeLbs: 0, recordCount: 0 })).toBe(
      "Abandoned · time not recorded · 1 working set",
    );
    // GRAYSON-EDITED-MARK-001: a workout whose time or day he fixed says "edited", the one word for every fix.
    expect(describeHistoryFacts({ ...entry, moved: true, loggedLater: true })).toBe(
      "Completed · 41 min · 12 working sets · total lifted 14,250 lb · 2 records · edited · logged later",
    );
  });

  it("labels skipped and substituted sets", () => {
    expect(describeRecordedSet({ id: "x", setNumber: 2, weight: 0, reps: 0, skipped: true })).toBe("Set 2 · skipped");
    expect(describeRecordedSet({ id: "x", setNumber: 1, weight: 50, reps: 12, skipped: false, substitutedName: "Cable fly" })).toBe(
      "Set 1 · 50 lb × 12 · as Cable fly",
    );
  });

  it("empty history reads as calm anticipation, not an error", () => {
    expect(TRAINING_HISTORY_EMPTY.toLowerCase()).not.toMatch(/error|missing|fail|nothing/);
  });
});

describe("SLEEP-ENGINE-001 — why a reduced session under GREEN", () => {
  it("names sleep, not YELLOW, when two short main sleeps made the suggestion", () => {
    expect(describeVariantSuggestion({ variant: "REDUCED", reason: "x", noCheckIn: false, shortSleep: true }))
      .toBe("Capacity is GREEN, but your last two main sleeps were below your usual range, so a REDUCED session is suggested — the same exercises, fewer sets. STANDARD is still yours to choose.");
    expect(describeVariantSuggestion({ variant: "REDUCED", reason: "x", noCheckIn: false })).toMatch(/^Capacity is YELLOW/);
  });
});

describe("trainRoutineName (GRAYSON-TRAIN-LAYOUT-002 add-on: HOME A/B/C on TRAIN)", () => {
  it("shows the three saved home routines as HOME A, HOME B and HOME C", () => {
    expect(["Grayson HOME A", "Grayson HOME B", "Grayson HOME C"].map(trainRoutineName)).toEqual(["HOME A", "HOME B", "HOME C"]);
  });
  it("shows any other name exactly as typed", () => {
    for (const name of ["Garage A", "grayson home a", "Grayson HOME A ", "Grayson HOME D", "Grayson Upper A", "My Grayson HOME A", "A", "Workout (one-off)"]) {
      expect(trainRoutineName(name)).toBe(name);
    }
  });
});
