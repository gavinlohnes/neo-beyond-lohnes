import { describe, expect, it } from "vitest";
import { glanceTitle, isPrivateHealthTitle, privateDueLine } from "../src/domain/intent/glanceTitle";
import { describeRecommendationTitle } from "../src/ui/screens/today/recommendationCopy";
import { deriveOrientation, type OrientationInput } from "../src/application/orientation";
import type { Obligation } from "../src/domain/intent/types";
import type { Recommendation } from "../src/domain/common/types";

/**
 * GRAYSON D2 (P0 privacy, Gavin 2026-12-27): a reminder whose title names a medication and its dose never shows that
 * title on TODAY's NEXT card or ORIENT's cards; they say "Shot due", and the task itself still holds the full title.
 * "Brandname" stands in for a real medication name (no medication names live in the repo).
 */
const PRIVATE = "Brandname 2.5 mg";
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);

describe("D2 · what counts as a private health title", () => {
  it("is a dose in the title, whatever its unit, case or spacing", () => {
    for (const t of [PRIVATE, "brandname 2.5mg", "Take 0.25 mL", "10 units at night", "5 IU", "1,5 mg", "250mcg", "Shot (7.5 mg)",
      "Brandname 2.5  mg", "Brandname 2.5-mg", "Brandname 5 mgs", "Brandname 2½ mg", "Brandname ½ mg", "Brandname 2.5 milligrams", "500 micrograms", "1 millilitre"]) expect(isPrivateHealthTitle(t)).toBe(true);
  });
  it("leaves ordinary tasks alone, numbers and all", () => {
    for (const t of ["Home: vet checkup", "Renew licence by 12", "Buy 2 bottles", "Email Mgr", "Book 3 pm call", "Room 5mgmt"]) expect(isPrivateHealthTitle(t)).toBe(false);
  });
  it("names it Shot, and says due or overdue", () => {
    expect(glanceTitle(PRIVATE)).toBe("Shot");
    expect(glanceTitle("Home: vet checkup")).toBe("Home: vet checkup");
    expect(privateDueLine(PRIVATE, false)).toBe("Shot due");
    expect(privateDueLine(PRIVATE, true)).toBe("Shot overdue");
    expect(privateDueLine("Home: vet checkup", false)).toBeNull();
  });
});

const task = (title: string, over: Partial<Obligation> = {}): Obligation =>
  ({ id: "t1", title, status: "OPEN", dueAt: "2026-11-21", source: "USER", createdAt: "", updatedAt: "", ...over }) as Obligation;
const rec = { kind: "OBLIGATION_DUE", title: "An obligation needs attention" } as Recommendation;

describe("D2 · TODAY's NEXT card", () => {
  it("says Shot due, never the name or the dose", () => {
    const title = describeRecommendationTitle(rec, { obligation: task(PRIVATE), tier: "DUE_TODAY" });
    expect(title).toBe("Shot due");
    expect(title).not.toMatch(/Brandname|2\.5|mg/);
    expect(describeRecommendationTitle(rec, { obligation: task(PRIVATE), tier: "OVERDUE" })).toBe("Shot overdue");
  });
  it("keeps every other task's title as it was", () => {
    expect(describeRecommendationTitle(rec, { obligation: task("Home: vet checkup"), tier: "DUE_TODAY" })).toBe("Home: vet checkup · Due today");
  });
});

const life = { now: { state: "FREE" as const, label: "FREE", line: "A day off.", why: [] }, next: null };
const free = (obligations: OrientationInput["obligations"]): OrientationInput => ({
  now: at(21, 9, 30), day: { id: "sat", startedAt: at(20, 16, 30).toISOString(), workContext: "OFF" }, contextBySchedule: true, scheduled: "OFF",
  picture: life, shift: null, run: null, plan: null,
  sleep: { minutes: 475, fromGarmin: true, band: { low: 450, high: 520, kind: "OFF" } },
  checkIn: null, recommendation: null, draft: null, prep: null, obligations,
  minimumDay: false, recoveryPlan: [], recentMoods: [], backOn: at(23, 18),
} as unknown as OrientationInput);

describe("D2 · ORIENT", () => {
  it("DUE TODAY says Shot due, with the details one tap away", () => {
    const o = deriveOrientation(free([task(PRIVATE)]));
    expect(o.actions).toEqual([{ kind: "COMMITMENT", obligationId: "t1", line: "Shot due", detail: "Open it for the details." }]);
    expect(JSON.stringify(o)).not.toMatch(/Brandname|2\.5 mg/);
  });
  it("an overdue one says Shot overdue", () => {
    const o = deriveOrientation(free([task(PRIVATE, { dueAt: "2026-11-19" })]));
    expect(o.actions[0]!.line).toBe("Shot overdue");
  });
  it("a timed reminder's runway row says Shot due too", () => {
    const o = deriveOrientation(free([task(PRIVATE, { remindAt: "11:00" })]));
    const due = o.runway.find((r) => r.kind === "DUE")!;
    expect(due.label).toBe("Shot due");
    expect(due.detail).toBe("due today · your reminder");
    expect(JSON.stringify(o)).not.toMatch(/Brandname|2\.5 mg/);
  });
  it("ordinary tasks still show their own titles", () => {
    const o = deriveOrientation(free([task("Home: vet checkup")]));
    expect(o.actions).toEqual([{ kind: "COMMITMENT", obligationId: "t1", line: "Home: vet checkup", detail: "Due today." }]);
  });
});

describe("D2 · TODAY's collapsed COMMITMENT row", () => {
  it("names it Shot until he opens it", async () => {
    const { describeCommitmentsSummary } = await import("../src/ui/screens/today/commitmentsCopy");
    const line = describeCommitmentsSummary("DUE_TODAY", task(PRIVATE), 0, "2026-11-21");
    expect(line.startsWith("Shot · ")).toBe(true);
    expect(line).not.toMatch(/Brandname|2\.5|mg/);
    expect(describeCommitmentsSummary("DUE_TODAY", task("Home: vet checkup"), 0, "2026-11-21").startsWith("Home: vet checkup · ")).toBe(true);
  });
});
