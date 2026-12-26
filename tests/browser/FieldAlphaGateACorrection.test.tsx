import { beforeEach as optionalToolFixture } from "vitest";
import { setHiddenFeature } from "../../src/ui/hiddenFeatures";
optionalToolFixture(() => { for (const feature of ["minimumDay", "smallSteps", "foodLookup"] as const) setHiddenFeature(feature, true); });
import { afterEach, describe, expect, it } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import axe from "axe-core";
import { startDay, submitCheckIn, enableMinimumDay, markMedsCompleted, markHygieneCompleted } from "../../src/application/commands";
import { createObligation } from "../../src/application/intentCommands";
import { formatLocalDate } from "../../src/engine/scheduledContext";
import { DailyControls as TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import type { CheckInValues } from "../../src/ui/screens/today/checkInFields";
import { openTodayTools } from "./helpers/todayTools";

/**
 * BEYOND FIELD ALPHA — Experience Gate A correction checkpoint
 * (2026-08-22). Real-device evidence on the deployed build showed that
 * removing card containers (Suit Implementation 01A/01B) reduced the
 * "wall of cards" feeling but exposed a second problem: reducing card
 * density is not the same as reducing information density. This file
 * covers the three corrections that followed: Minimum Day's GLANCE-
 * depth compaction, State Input's red-authority reduction, and the
 * commitment row's label clarity (no longer duplicating TODAY's own
 * "DAY CONTEXT" section label). Behavioral coverage for the underlying
 * capabilities (Minimum Day semantics, check-in semantics, Obligation
 * relevance/ranking) is unchanged and already exists elsewhere
 * (tests/integration/minimumDay.test.ts, tests/ui/checkInFields.test.ts,
 * tests/engine/obligationRelevance.test.ts, etc.) — this is presentation
 * coverage only.
 */

const GREEN: CheckInValues = { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 };

afterEach(() => {
  cleanup();
});

describe("Gate A correction — Minimum Day GLANCE-depth compaction", () => {
  it("presents a compact row, not the full six-item enable offer, when it isn't the operator's primary concern", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    // TONIGHT-001: Minimum Day is reached through MORE → Today tools, which opens TOOLS like this.
    const screen = await render(<TodayScreen openToolsOnMount />);

    await expect.element(screen.getByRole("button", { name: "Open MINIMUM DAY" })).toBeVisible();
    expect(screen.getByRole("button", { name: "ENABLE MINIMUM DAY" }).elements()).toHaveLength(0);
    expect(screen.getByText("Hydrate ≥40oz", { exact: true }).elements()).toHaveLength(0);
  });

  it("expanding it reveals the existing enable offer when not yet enabled", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    // TONIGHT-001: Minimum Day is reached through MORE → Today tools, which opens TOOLS like this.
    const screen = await render(<TodayScreen openToolsOnMount />);

    await screen.getByRole("button", { name: "Open MINIMUM DAY" }).click();
    await expect.element(screen.getByRole("button", { name: "ENABLE MINIMUM DAY" })).toBeVisible();
  });

  it("summarizes real completion progress at GLANCE depth once enabled — 2 of 6 done, truthfully", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    await enableMinimumDay(day.id);
    await markMedsCompleted(day.id);
    await markHygieneCompleted(day.id);

    const screen = await render(<TodayScreen />);
    await openTodayTools(screen);

    await expect.element(screen.getByRole("button", { name: "Open MINIMUM DAY" })).toBeVisible();
    await expect.element(screen.getByText("Today · 2 / 6", { exact: true })).toBeVisible();
  });

  it("expanding an enabled, in-progress Minimum Day reveals all six canonical requirements", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    await enableMinimumDay(day.id);
    await markMedsCompleted(day.id);

    const screen = await render(<TodayScreen />);
    await openTodayTools(screen);
    await expect.element(screen.getByText("Today · 1 / 6", { exact: true })).toBeVisible();
    await screen.getByRole("button", { name: "Open MINIMUM DAY" }).click();

    // Hydrate/Protein always append a live "— Noz logged" suffix
    // (unrelated to this checkpoint), so match those two by prefix;
    // the rest have no such suffix and match exactly.
    // Scoped to the Minimum Day block: TOOLS also holds the FUEL line, which starts with "Protein".
    const minimumDayBlock = screen.getByText("MINIMUM DAY", { exact: true }).element().closest(".equipment-row, .card") as HTMLElement;
    for (const label of [/^Hydrate/, /^Protein/, "Meds", "Hygiene", "Move ≥5min", "Recover or Connect ≥10min"]) {
      const matches = [...minimumDayBlock.querySelectorAll("*")].filter((el) =>
        [...el.childNodes].some(
          (n) => n.nodeType === Node.TEXT_NODE && (typeof label === "string" ? n.textContent?.trim() === label : label.test(n.textContent?.trim() ?? "")),
        ),
      );
      expect(matches.length).toBeGreaterThan(0);
    }
    // The already-completed item's own MARK DONE control is gone (it's
    // done), proving this is the real, live six-item list, not a static
    // mock — existing completion semantics are what's rendering here.
    expect(screen.getByRole("button", { name: "MARK DONE" }).elements().length).toBeLessThan(6);
  });
});

describe("Gate A correction — State Input red-authority reduction", () => {
  it("ALL GOOD remains reachable and functional but is no longer styled as the primary red action at rest", async () => {
    await startDay();
    const screen = await render(<TodayScreen />);

    // Shift Clock (Drop 2): an unanswered day asks for its check-in in its own row.
    await expect.element(screen.getByRole("button", { name: "ALL GOOD" })).toBeVisible();
    const button = screen.getByRole("button", { name: "ALL GOOD" }).element();
    expect(button.className).toContain("btn-secondary");
    expect(button.className).not.toContain("btn-primary");
  });

  it("manual check-in remains reachable", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TodayScreen />);

    // DECLUTTER-001: the finished check-in is one line; UPDATE reopens the
    // full form (ALL GOOD + the manual fields).
    await screen.getByRole("button", { name: "Update check-in" }).click();
    // REDESIGN-001: previous answers are optional reference, never filled input.
    const sheet = screen.getByRole("dialog", { name: "CHECK IN", exact: true });
    expect(sheet.element().querySelectorAll('[aria-pressed="true"]')).toHaveLength(0);
    await expect.element(sheet.getByRole("button", { name: "SUBMIT CHECK-IN" })).toBeDisabled();
    await expect.element(screen.getByRole("button", { name: "SUBMIT CHECK-IN" })).toBeVisible();
  });
});

describe("Gate A correction — commitment label clarity", () => {
  it("the collapsed ATTENTION-tier commitment row no longer duplicates TODAY's own Now section label", async () => {
    await createObligation({ title: "Renew passport", dueAt: formatLocalDate(new Date()) });
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TodayScreen />);

    await expect.element(screen.getByText("DAY CONTEXT", { exact: true })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Open COMMITMENT" })).toBeVisible();
    // Exactly one "DAY CONTEXT" on the whole screen — the section header, not
    // also the commitment row underneath it.
    expect(screen.getByText("DAY CONTEXT", { exact: true }).elements()).toHaveLength(1);
  });

  it("the obligation's own title still appears, in the row's summary line, once role-labeled as COMMITMENT", async () => {
    await createObligation({ title: "Renew passport", dueAt: formatLocalDate(new Date()) });
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TodayScreen />);

    // ADVISORY-002: the OBLIGATION_DUE recommendation is titled with it too.
    await expect.element(screen.getByRole("button", { name: "Open COMMITMENT" }).getByText(/Renew passport/)).toBeVisible();
  });
});

describe("Gate A correction — accessibility", () => {
  it("the ALL GOOD control passes real WCAG AA color-contrast after its visual-weight reduction", async () => {
    await startDay();
    const screen = await render(<TodayScreen />);

    await expect.element(screen.getByRole("button", { name: "ALL GOOD" })).toBeVisible();
    // An entrance animation's `finished` promise can stay pending in headless Chromium after it
    // has visibly finished (seen on CI shard 2); wait on the play state instead, so axe reads final colours.
    await expect.poll(() => document.getAnimations().every((a) => a.playState === "finished"), { timeout: 5000 }).toBe(true);
    const el = screen.getByRole("button", { name: "ALL GOOD" }).element();
    const results = await axe.run(el, { runOnly: ["color-contrast"] });
    expect(results.violations).toEqual([]);
  });

  it("the collapsed MINIMUM DAY row passes real WCAG AA color-contrast", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    // TONIGHT-001: Minimum Day is reached through MORE → Today tools, which opens TOOLS like this.
    const screen = await render(<TodayScreen openToolsOnMount />);

    // minimumDay loads asynchronously after mount — wait for the row to
    // actually exist before grabbing its element synchronously.
    await expect.element(screen.getByRole("button", { name: "Open MINIMUM DAY" })).toBeVisible();
    const el = screen.getByRole("button", { name: "Open MINIMUM DAY" }).element();
    // The screen fades in on mount (.fade-in); measuring mid-fade reads a
    // blended, partly transparent grey. Let every running animation finish first.
    // An entrance animation's `finished` promise can stay pending in headless Chromium after it
    // has visibly finished (seen on CI shard 2); wait on the play state instead, so axe reads final colours.
    await expect.poll(() => document.getAnimations().every((a) => a.playState === "finished"), { timeout: 5000 }).toBe(true);
    const results = await axe.run(el, { runOnly: ["color-contrast"] });
    expect(results.violations).toEqual([]);
  });
});
