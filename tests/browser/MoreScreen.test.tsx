import { commandResult, openCommandPanel } from "./helpers/command";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render, cleanup } from "vitest-browser-react";
import axe from "axe-core";
import { updateNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { db } from "../../src/persistence/db";
import { saveQuitHabit } from "../../src/application/quitCommands";
import { MoreScreen } from "../../src/ui/screens/more/MoreScreen";
import { NutritionTargetsSettings } from "../../src/ui/screens/more/NutritionTargetsSettings";
import { APP_RELEASE, BUILD_COMMIT, BUILD_TIME } from "../../src/app/buildInfo";
import { ENGINE_VERSION } from "../../src/engine/evaluate";
import { archiveMission, createMission, createObligation } from "../../src/application/intentCommands";
import { captureItem, startDay, updateSchedulePattern } from "../../src/application/commands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
/** Its screenshots belong in their own folder, so a shots run aimed at another brief's folder doesn't add them there. */
const SHOTS = (import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined)?.replace(/\/+$/, "").endsWith("grayson-day-targets-001")
  ? import.meta.env.VITE_WALKTHROUGH_SHOTS as string : undefined;

/**
 * BEYOND FIELD ALPHA Phase 4 — first real-browser acceptance layer for
 * MORE. There was no browser-level UI coverage for the MENU/System
 * surface itself before this checkpoint (tests/browser/backupExport.test.tsx
 * renders MoreScreen but only ever checks the restore file input's
 * missing `accept` attribute; tests/browser/IntentScreen.test.tsx covers
 * the nested Intent screen directly, not reached through MORE). This
 * file covers the MENU surface's own composition, navigation into each
 * nested view and back, and that SYSTEM diagnostics reflect live truth
 * rather than any fabricated/hardcoded state.
 */

afterEach(() => {
  cleanup();
});

describe("MoreScreen (real browser) — MENU / SYSTEM surface", () => {
  it("GRAYSON-DAY-TARGETS-001: edits 50-kcal day adjustments at 320px without accessibility violations", async () => {
    await page.viewport(320, 800);
    await updateNutritionTargets({ calorieTargetKcal: 1950 });
    const screen = await render(<NutritionTargetsSettings />);
    const open = screen.getByRole("button", { name: "Open TARGETS", exact: true });
    await expect.element(open).toBeEnabled();
    await open.click();
    await screen.getByRole("checkbox", { name: "Use a different calorie target for each kind of day" }).click();
    await screen.getByRole("button", { name: "Increase Work night by 50 kcal" }).click();
    await screen.getByRole("button", { name: "Increase Work night by 50 kcal" }).click();
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();
    await expect.poll(async () => (await db.nutritionTargets.get("current"))?.dayTargets?.adjustKcal.WORK).toBe(100);
    await screen.getByRole("button", { name: "Open TARGETS", exact: true }).click();
    await expect.element(screen.getByText("Work night +100", { exact: true })).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/day-targets-320.png`, element: screen.container });
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
    expect((await axe.run(screen.container, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
  });
  it("#736 review B1: the two-week line follows the steppers; BALANCE shows UNDO in the open form; UNDO restores the stepper and the line", async () => {
    await page.viewport(360, 900);
    const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
    await updateSchedulePattern(schedule);
    await updateNutritionTargets({ calorieTargetKcal: 2000, dayTargets: { on: true, adjustKcal: { WORK: 0, RECOVERY: 0, OFF: 0, LIFT: 0 } } });
    const screen = await render(<NutritionTargetsSettings />);
    const open = screen.getByRole("button", { name: "Open TARGETS", exact: true });
    await expect.element(open).toBeEnabled();
    await open.click();
    await expect.element(screen.getByText(/^Over two weeks: 2000 a day, your target$/)).toBeVisible();
    // Unsaved steps move the line at once.
    await screen.getByRole("button", { name: "Increase Work night by 50 kcal" }).click();
    await screen.getByRole("button", { name: "Increase Work night by 50 kcal" }).click();
    await expect.element(screen.getByText(/ over your target$/)).toBeVisible();
    // BALANCE uses the steps on screen, saves them in this tap, and shows UNDO here.
    await screen.getByRole("button", { name: "BALANCE", exact: true }).click();
    await expect.element(screen.getByText(/^Day off set to -\d+, so two weeks average your target\.$/)).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "UNDO" })).toBeVisible();
    await expect.element(screen.getByText(/, your target$/)).toBeVisible();
    const balanced = (await db.nutritionTargets.get("current"))!.dayTargets!;
    expect(balanced.adjustKcal.WORK).toBe(100);
    expect(balanced.adjustKcal.OFF).toBeLessThan(0);
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.poll(async () => (await db.nutritionTargets.get("current"))!.dayTargets!.adjustKcal).toEqual({ WORK: 0, RECOVERY: 0, OFF: 0, LIFT: 0 });
    await expect.element(screen.getByText("Day off +0", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("Work night +0", { exact: true })).toBeVisible();
    await expect.element(screen.getByText(/^Over two weeks: 2000 a day, your target$/)).toBeVisible();
    expect((await axe.run(screen.container, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
  });

  it("REVIEW-001 C2: a pending initial read cannot turn untouched blanks into target clears", async () => {
    const saved = await updateNutritionTargets({
      weightChangeTargetPercentPerWeek: 0.75,
      muscleSetsTargetPerWeek: 12,
      strengthSessionsTargetPerWeek: 3,
    });
    let release!: (value: typeof saved) => void;
    const pending = new Promise<typeof saved>((resolve) => { release = resolve; });
    vi.spyOn(db.nutritionTargets, "get").mockImplementationOnce(
      () => pending as ReturnType<typeof db.nutritionTargets.get>,
    );

    const screen = await render(<NutritionTargetsSettings />);
    const open = screen.getByRole("button", { name: "Open TARGETS", exact: true });
    await expect.element(open).toBeDisabled();
    await expect.element(screen.getByText("Loading targets…", { exact: true })).toBeVisible();

    release(saved);
    await expect.element(open).toBeEnabled();
    await open.click();
    await expect.element(screen.getByRole("spinbutton", { name: "Weight change target (% bodyweight/week)" })).toHaveValue(0.75);
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();
    await expect.element(screen.getByText("No changes.", { exact: true })).toBeVisible();
    expect(await db.nutritionTargets.get("current")).toMatchObject(saved);
    await expect.element(screen.getByRole("link", { name: "Helms et al. (2014)" })).toHaveAttribute("href", "https://jissn.biomedcentral.com/articles/10.1186/1550-2783-11-20");
    await expect.element(screen.getByRole("link", { name: "ACSM 2026 position stand" })).toHaveAttribute("href", "https://pubmed.ncbi.nlm.nih.gov/41843416/");
  });

  it("renders grouped destinations with every capability and recovery reachable", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");

    await expect.element(screen.getByRole("button", { name: "Plan", exact: true })).toBeVisible();
    await expect.element(screen.getByText("Data safety", { exact: true })).toBeVisible();
    await expect.element(await commandResult(screen, "REVIEW")).toBeVisible();
    await expect.element(screen.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();

    await expect.element((await commandResult(screen, "MISSIONS & OBLIGATIONS"))).toBeVisible();
    await expect.element((await commandResult(screen, "WORK SCHEDULE"))).toBeVisible();
    await expect.element((await commandResult(screen, "RECORD HISTORY"))).toBeVisible();
    await expect.element((await commandResult(screen, "REVIEW"))).toBeVisible();
    await expect.element((await commandResult(screen, "SEARCH"))).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "EXPORT BACKUP" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "SHARE BACKUP" })).toBeVisible();
    await expect.element(screen.getByText("RESTORE — REPLACES ALL DATA", { exact: true })).toBeVisible();
  });

  it("the ampersand in MISSIONS & OBLIGATIONS renders as a real character, not an escaped entity", async () => {
    // Regression guard: a JS string prop ("MISSIONS &amp; OBLIGATIONS")
    // does not HTML-decode the way JSX children text does — this exact
    // mistake was made and caught while building this checkpoint.
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    expect(screen.getByText("MISSIONS &amp; OBLIGATIONS", { exact: true }).elements()).toHaveLength(0);
    await expect.element(await commandResult(screen, "MISSIONS & OBLIGATIONS")).toBeVisible();
  });

  it("REDESIGN-001: planning and record rows keep full readable labels and 44px targets", async () => {
    const screen = await render(<MoreScreen />);
    for (const label of ["MISSIONS & OBLIGATIONS", "WORK SCHEDULE", "RECORD HISTORY", "SEARCH"]) {
      const row = await commandResult(screen, label);
      expect(row.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      expect(row.element().textContent).toContain(label);
    }
    await openCommandPanel(screen, "backup");
    await expect.element(screen.getByRole("button", { name: "EXPORT BACKUP" })).toBeVisible();
  });

  it("REDESIGN-001: journal, exercises, workout routines and review remain distinct destinations", async () => {
    const screen = await render(<MoreScreen />);
    const before = await db.events.toArray();
    const rows = [];
    for (const label of ["DECISION JOURNAL", "EXERCISE LIBRARY", "ROUTINES · WORKOUTS", "REVIEW"]) {
      rows.push((await commandResult(screen, label)).element());
    }
    expect(new Set(rows).size).toBe(4);
    expect(await db.events.toArray()).toEqual(before);
  });

  it("no dominant .command-surface exists — MORE has no single primary decision, only system access", async () => {
    await render(<MoreScreen />);
    expect(document.querySelectorAll(".command-surface")).toHaveLength(0);
  });

  it("renders the Reminders section, off by default", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await expect.element(screen.getByText("Reminders", { exact: true })).toBeVisible();
    await expect.element(screen.getByRole("region", { name: "Reminders", exact: true }).getByText("Off.", { exact: true })).toBeVisible();
    await expect.element(screen.getByRole("region", { name: "Reminders", exact: true }).getByRole("button", { name: "TURN ON" })).toBeVisible();
  });

  it("uses semantic operational zones and keeps restore subordinate until explicitly opened", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");

    for (const name of ["Data safety", "Settings"]) {
      await expect.element(screen.getByRole("heading", { name, exact: true })).toBeVisible();
    }

    const restoreSummary = screen.getByText("RESTORE — REPLACES ALL DATA", { exact: true });
    await expect.element(restoreSummary).toBeVisible();
    const restoreDetails = restoreSummary.elements()[0]?.closest("details");
    expect(restoreDetails).not.toBeNull();
    expect(restoreDetails!.open).toBe(false);
    await expect.element(screen.getByLabelText("Choose a backup file to restore")).not.toBeVisible();

    await restoreSummary.click();
    expect(restoreDetails!.open).toBe(true);
    await expect.element(screen.getByLabelText("Choose a backup file to restore")).toBeVisible();
  });

  it("keeps routine backup neutral and reserves danger semantics for confirmed replacement", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    // LAUNCH POLISH (owner approval 2026-10-01): MORE has no single primary action, so backup is a neutral button.
    expect(screen.getByRole("button", { name: "EXPORT BACKUP" }).elements()[0]?.className).toBe("btn-secondary");
    const restoreLabel = screen.getByText("RESTORE — REPLACES ALL DATA", { exact: true }).elements()[0];
    expect(restoreLabel?.closest(".restore-disclosure")).not.toBeNull();
    expect(document.querySelectorAll(".btn-danger")).toHaveLength(0);
  });

  it("DECLUTTER Drop 3: Settings holds Nutrition Targets, and saving updates the one-line summary", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await expect.element(await commandResult(screen, "TARGETS")).toHaveTextContent("No calorie target · 1 g/lb protein");

    await (await commandResult(screen, "TARGETS")).click();
    await screen.getByRole("spinbutton", { name: "Calorie target (kcal/day)" }).fill("2200");
    await screen.getByRole("spinbutton", { name: "Protein multiplier (g per lb bodyweight)" }).fill("0.9");
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();

    await expect.element(screen.getByText("2200 kcal · 0.9 g/lb protein", { exact: true })).toBeVisible();
    const saved = await db.nutritionTargets.get("current");
    expect(saved?.calorieTargetKcal).toBe(2200);
    expect(saved?.proteinMultiplierGPerLb).toBe(0.9);
  });

  it("HOTFIX: the targets form opens filled with the saved values, not placeholders", async () => {
    await updateNutritionTargets({ calorieTargetKcal: 2200, proteinMultiplierGPerLb: 0.9, goalWeightLbs: 180 });
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await (await commandResult(screen, "TARGETS")).click();
    await expect.element(screen.getByRole("spinbutton", { name: "Calorie target (kcal/day)" })).toHaveValue(2200);
    await expect.element(screen.getByRole("spinbutton", { name: "Protein multiplier (g per lb bodyweight)" })).toHaveValue(0.9);
    await expect.element(screen.getByRole("spinbutton", { name: "Goal weight (lb)" })).toHaveValue(180);
  });

  it("HOTFIX: SAVE with nothing changed says 'No changes.' in plain words and writes nothing", async () => {
    await updateNutritionTargets({ calorieTargetKcal: 2200 });
    const before = await db.nutritionTargets.get("current");
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await (await commandResult(screen, "TARGETS")).click();
    await expect.element(screen.getByRole("spinbutton", { name: "Calorie target (kcal/day)" })).toHaveValue(2200);
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();

    await expect.element(screen.getByText("No changes.", { exact: true })).toBeVisible();
    expect(document.body.textContent).not.toMatch(/At least one field|"code"|\[\{/);
    expect(await db.nutritionTargets.get("current")).toEqual(before);
  });

  it("HOTFIX: a targets SAVE shows what was saved with UNDO, and UNDO puts the old targets back", async () => {
    await updateNutritionTargets({ calorieTargetKcal: 2200 });
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await (await commandResult(screen, "TARGETS")).click();
    await screen.getByRole("spinbutton", { name: "Calorie target (kcal/day)" }).fill("2000");
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();

    await expect.element(screen.getByText("Targets saved · 2000 kcal · 1 g/lb protein", { exact: true })).toBeVisible();
    await screen.getByRole("button", { name: "UNDO" }).click();

    await expect.element(screen.getByText("2200 kcal · 1 g/lb protein", { exact: true })).toBeVisible();
    expect((await db.nutritionTargets.get("current"))?.calorieTargetKcal).toBe(2200);
  });

  it("Drop 6: the quit tracker's habit, cost and plan save from Settings", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await expect.element(screen.getByText("Not set up", { exact: true })).toBeVisible();
    await (await commandResult(screen, "QUIT TRACKER")).click();
    await screen.getByRole("textbox", { name: "Habit to avoid" }).fill("Drinking");
    await screen.getByRole("spinbutton", { name: "Cost per day ($, optional)" }).fill("7");
    await screen.getByRole("textbox", { name: "Post-shift plan (optional, shown in SHIFT DOWN)" }).fill("Shower, eat, bed");
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();

    await expect.element(screen.getByText("Drinking · $7/day", { exact: true })).toBeVisible();
    expect(await db.quitHabits.get("current")).toMatchObject({ name: "Drinking", dailyCostUsd: 7, postShiftPlan: "Shower, eat, bed" });
  });

  it("Drop 4: if-then plans save per trigger from Settings; a blank one is left out", async () => {
    await saveQuitHabit({ name: "Drinking", ifThenPlans: { BORED: "Old plan" } });
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await (await commandResult(screen, "QUIT TRACKER")).click();
    await expect.element(screen.getByRole("textbox", { name: "If it's “Bored”, then I'll… (optional)" })).toHaveValue("Old plan");
    await screen.getByRole("textbox", { name: "If it's “After shift”, then I'll… (optional)" }).fill("Shower and eat first");
    await screen.getByRole("textbox", { name: "If it's “Bored”, then I'll… (optional)" }).fill("");
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();

    await expect.element(screen.getByText("Drinking", { exact: true })).toBeVisible();
    expect((await db.quitHabits.get("current"))?.ifThenPlans).toEqual({ AFTER_SHIFT: "Shower and eat first" });
  });

  it("Drop 5: a goal weight saves with the targets and shows in the summary", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await (await commandResult(screen, "TARGETS")).click();
    await screen.getByRole("spinbutton", { name: "Goal weight (lb)" }).fill("180");
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();

    await expect.element(screen.getByText("No calorie target · 1 g/lb protein · goal 180 lb", { exact: true })).toBeVisible();
    expect((await db.nutritionTargets.get("current"))?.goalWeightLbs).toBe(180);
  });

  it("GRAYSON-GOAL-RANGE-001: an optional low end makes the goal a range; blank clears it back to one number", async () => {
    await updateNutritionTargets({ goalWeightLbs: 170 });
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await (await commandResult(screen, "TARGETS")).click();
    await screen.getByRole("spinbutton", { name: "Goal range, low end (lb)" }).fill("165");
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();
    await expect.element(screen.getByText("No calorie target · 1 g/lb protein · goal 165–170 lb", { exact: true })).toBeVisible();
    expect((await db.nutritionTargets.get("current"))?.goalWeightLowLbs).toBe(165);
    await (await commandResult(screen, "TARGETS")).click();
    await expect.element(screen.getByRole("spinbutton", { name: "Goal range, low end (lb)" })).toHaveValue(165);
    await screen.getByRole("spinbutton", { name: "Goal range, low end (lb)" }).fill("");
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();
    await expect.element(screen.getByText("No calorie target · 1 g/lb protein · goal 170 lb", { exact: true })).toBeVisible();
    expect((await db.nutritionTargets.get("current"))?.goalWeightLowLbs).toBeUndefined();
  });

  it("REVIEW-001 C2: saves and clears the operator's optional Review targets", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await (await commandResult(screen, "TARGETS")).click();
    await screen.getByRole("spinbutton", { name: "Weight change target (% bodyweight/week)" }).fill("0.75");
    await screen.getByRole("spinbutton", { name: "Working sets target per muscle per week" }).fill("12");
    await screen.getByRole("spinbutton", { name: "Strength sessions target per week" }).fill("3");
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();
    await expect.element(screen.getByText(/3 review targets/)).toBeVisible();
    expect(await db.nutritionTargets.get("current")).toMatchObject({ weightChangeTargetPercentPerWeek: 0.75, muscleSetsTargetPerWeek: 12, strengthSessionsTargetPerWeek: 3 });

    await (await commandResult(screen, "TARGETS")).click();
    await screen.getByRole("spinbutton", { name: "Working sets target per muscle per week" }).fill("");
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();
    await expect.element(screen.getByText(/2 review targets/)).toBeVisible();
    expect((await db.nutritionTargets.get("current"))?.muscleSetsTargetPerWeek).toBeUndefined();
  });

  it("DECLUTTER Drop 3: backup status sits beside EXPORT BACKUP — none on record", async () => {
    localStorage.removeItem("beyond:lastBackupAt");
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await expect.element(screen.getByRole("region", { name: "Data safety" }).getByText("No backup on record yet.", { exact: true })).toBeVisible();
  });

  it("DECLUTTER Drop 3: backup status sits beside EXPORT BACKUP — days since the last one", async () => {
    localStorage.setItem("beyond:lastBackupAt", new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString());
    try {
      const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
      await expect.element(screen.getByRole("region", { name: "Data safety" }).getByText("Last backup: 3 days ago.", { exact: true })).toBeVisible();
    } finally {
      localStorage.removeItem("beyond:lastBackupAt");
    }
  });

  it("the SYSTEM instrument cluster reflects live truth, not a fabricated or duplicated reading", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    // DECLUTTER Drop 3: the SYSTEM readings live inside Diagnostic detail now.
    await expect.element(screen.getByText("SCHEMA", { exact: true })).not.toBeVisible();
    await screen.getByText("Diagnostic detail", { exact: true }).click();

    await expect.element(screen.getByText("SCHEMA", { exact: true })).toBeVisible();
    await expect.element(screen.getByText(String(db.verno), { exact: true })).toBeVisible();
    // The old screen showed the identical db.verno value twice under two
    // different labels ("Data schema" and "Dexie") — now just once.
    expect(screen.getByText("Dexie", { exact: true }).elements()).toHaveLength(0);
    expect(screen.getByText("Data schema", { exact: true }).elements()).toHaveLength(0);
  });

  it("Factory Drop 02: APP/BUILD/ENGINE come from the shared build-info/engine source, not a second hardcoded literal", async () => {
    // Regression guard for the exact bug this Drop fixed: MoreScreen used
    // to carry its own independent `const APP_VERSION = "0.1.0"` literal,
    // completely disconnected from package.json's `version`. Reads the
    // instrument-cluster's own label→value structure directly (rather
    // than a global text search) since APP_RELEASE and ENGINE_VERSION can
    // coincidentally share the same string value.
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");

    const cells = screen.container.querySelectorAll(".instrument-cluster > div");
    const readings = Array.from(cells).reduce<Record<string, string>>((acc, cell) => {
      const label = cell.querySelector(".meta")?.textContent ?? "";
      const value = cell.querySelector(".status-value")?.textContent ?? "";
      acc[label] = value;
      return acc;
    }, {});

    expect(readings["APP"]).toBe(APP_RELEASE);
    expect(readings["BUILD"]).toBe(BUILD_COMMIT);
    expect(readings["ENGINE"]).toBe(ENGINE_VERSION);

    // The exact build timestamp is technical detail behind the
    // disclosure, not permanently visible in the glance grid.
    await expect.element(screen.getByText(BUILD_TIME, { exact: true })).not.toBeVisible();
    await screen.getByText("Diagnostic detail", { exact: true }).click();
    await expect.element(screen.getByText(BUILD_TIME, { exact: true })).toBeVisible();
  });

  it("database contents (raw counts) are TECHNICAL DETAIL, tucked behind disclosure, not permanently visible", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");

    await expect.element(screen.getByText("Diagnostic detail", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("Days", { exact: true })).not.toBeVisible();

    await screen.getByText("Diagnostic detail", { exact: true }).click();
    await expect.element(screen.getByText("Days", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("Events", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("Recommendations", { exact: true })).toBeVisible();
  });

  // 2026-09-30, direct owner ruling: Diagnostic detail expands inline
  // only — no full-screen DEPTH-001 machinery reveal on SYSTEM.
  it("opening Diagnostic detail shows no full-screen reveal overlay", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await screen.getByText("Diagnostic detail", { exact: true }).click();
    await expect.element(screen.getByText("Days", { exact: true })).toBeVisible();
    expect(document.querySelector(".machinery-reveal-overlay")).toBeNull();
  });

  it("Intelligence Spine I2: no unresolved obligations -> Advisory notes reads 0, no note text rendered", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await screen.getByText("Diagnostic detail", { exact: true }).click();

    await expect.element(screen.getByText("Advisory notes", { exact: true })).toBeVisible();
    expect(screen.getByText(/—\sOVERDUE|—\sDUE_TODAY|—\sDUE_SOON|—\sPLANNED_TODAY/).elements()).toHaveLength(0);
  });

  it("Intelligence Spine I2: an overdue obligation surfaces a note that is plain text, not a button/command", async () => {
    await createObligation({ title: "Renew passport", dueAt: "2020-01-01" });
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await screen.getByText("Diagnostic detail", { exact: true }).click();

    await expect.element(screen.getByText("Advisory notes", { exact: true })).toBeVisible();
    const noteEl = screen.getByText("Renew passport — OVERDUE", { exact: true });
    await expect.element(noteEl).toBeVisible();
    // Non-commanding, non-interactive: the note itself is a <p>, not a
    // <button>/<a> — nothing to accept/decline/act on here (it must never
    // be reachable as a command surface, only ever informational text).
    expect(noteEl.elements()[0]?.tagName).toBe("P");
    expect(noteEl.elements()[0]?.closest("button")).toBeNull();
  });

  it("Intelligence Spine I2: advisory notes are TECHNICAL DETAIL — tucked behind disclosure, not permanently visible, never in .instrument-cluster or dominant", async () => {
    await createObligation({ title: "Renew passport", dueAt: "2020-01-01" });
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");

    // Collapsed by default, same as every other diagnostic-tier reading.
    await expect.element(screen.getByText("Renew passport — OVERDUE", { exact: true })).not.toBeVisible();
    // Never promoted into the always-visible glance-tier instrument cluster.
    expect(screen.container.querySelector(".instrument-cluster")?.textContent).not.toContain("Renew passport");
    // Never rendered as, or inside, a command surface.
    expect(document.querySelectorAll(".command-surface")).toHaveLength(0);
  });

  it("Intent Lifecycle Integrity: an OVERDUE obligation linked to an ARCHIVED Mission produces no advisory note", async () => {
    const mission = await createMission({ title: "Old direction" });
    await createObligation({ title: "Do it", missionId: mission.id, dueAt: "2020-01-01" });
    await archiveMission(mission.id);

    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await screen.getByText("Diagnostic detail", { exact: true }).click();

    await expect.element(screen.getByText("Advisory notes", { exact: true })).toBeVisible();
    expect(screen.getByText("Do it — OVERDUE", { exact: true }).elements()).toHaveLength(0);
  });

  /**
   * Intelligence Spine — I3 (second-producer generalization proof,
   * 2026-08-23). Reuses the existing controlled diagnostics surface
   * (no new card, no new screen) — proves a genuinely different domain
   * (TRAIN) reaches the same consumption path as Obligations, still
   * plain, non-interactive, informational-only text.
   */
  it("Intelligence Spine I3: a qualifying TRAIN progression suggestion surfaces in the same Advisory notes list, as plain text", async () => {
    const day = await startDay();
    const session = await startWorkout(day.id, "A", "STANDARD");
    await logSet(day.id, session.id, "machine-chest-press", 1, 135, 12);
    await logSet(day.id, session.id, "machine-chest-press", 2, 135, 12);
    await logSet(day.id, session.id, "machine-chest-press", 3, 135, 12);
    await completeWorkout(day.id, session.id, "STANDARD", "COMPLETED");

    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await screen.getByText("Diagnostic detail", { exact: true }).click();

    await expect.element(screen.getByText("Advisory notes", { exact: true })).toBeVisible();
    const noteEl = screen.getByText("Machine Chest Press — INCREASE", { exact: true });
    await expect.element(noteEl).toBeVisible();
    expect(noteEl.elements()[0]?.tagName).toBe("P");
    expect(noteEl.elements()[0]?.closest("button")).toBeNull();
    // Never rendered as, or inside, a command surface — same invariant as
    // every other advisory note, regardless of which producer supplied it.
    expect(document.querySelectorAll(".command-surface")).toHaveLength(0);
  });

  it("restore's file input still has no accept filter (Android SAF compatibility, unchanged)", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    const fileInput = screen.container.querySelector('input[type="file"][aria-label="Choose a backup file to restore"]');
    expect(fileInput).not.toBeNull();
    expect(fileInput!.hasAttribute("accept")).toBe(false);
  });
});

describe("MoreScreen (real browser) — nested navigation", () => {
  it("opens Missions & Obligations and returns to MENU", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await (await commandResult(screen, "MISSIONS & OBLIGATIONS")).click();

    await expect.element(screen.getByText("YOU // MISSIONS & OBLIGATIONS", { exact: true })).toBeVisible();
    await expect.element(screen.getByRole("heading", { name: "Missions · durable direction" })).toBeVisible();

    await screen.getByRole("button", { name: "BACK TO MORE" }).click();
    await expect.element(screen.getByRole("button", { name: "Plan", exact: true })).toBeVisible();
  });

  it("opens Work Schedule and returns to MENU", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await (await commandResult(screen, "WORK SCHEDULE")).click();

    await expect.element(screen.getByText("YOU // WORK SCHEDULE", { exact: true })).toBeVisible();
    await expect.element(screen.getByText(/working days/i).first()).toBeVisible();

    await screen.getByRole("button", { name: "BACK TO MORE" }).click();
    await expect.element(screen.getByRole("button", { name: "Plan", exact: true })).toBeVisible();
  });

  it("opens History and returns to MENU", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await (await commandResult(screen, "RECORD HISTORY")).click();

    await expect.element(screen.getByText("YOU // RECORD HISTORY", { exact: true })).toBeVisible();

    await screen.getByRole("button", { name: "BACK TO MORE" }).click();
    await expect.element(await commandResult(screen, "REVIEW")).toBeVisible();
  });

  it("opens Review and returns to MENU", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await (await commandResult(screen, "REVIEW")).click();

    await expect.element(screen.getByText("YOU // REVIEW", { exact: true })).toBeVisible();

    await screen.getByRole("button", { name: "BACK TO MORE" }).click();
    await expect.element(await commandResult(screen, "REVIEW")).toBeVisible();
  });

  it("opens Search and returns to MENU", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await (await commandResult(screen, "SEARCH")).click();

    await expect.element(screen.getByText("YOU // SEARCH", { exact: true })).toBeVisible();

    await screen.getByRole("button", { name: "BACK TO MORE" }).click();
    await expect.element(await commandResult(screen, "REVIEW")).toBeVisible();
  });
});

describe("MoreScreen (real browser) — search-to-navigate", () => {
  it("tapping a MISSION search result opens IntentScreen straight to that Mission's detail", async () => {
    await createMission({ title: "Rebuild the deck", description: "Replace the rotted boards" });

    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await (await commandResult(screen, "SEARCH")).click();
    await screen.getByRole("textbox", { name: "Search everything" }).fill("deck");
    await screen.getByRole("button", { name: "Open MISSION: Rebuild the deck" }).click();

    await expect.element(screen.getByText("YOU // MISSIONS & OBLIGATIONS", { exact: true })).toBeVisible();
    await expect.element(screen.getByRole("heading", { name: "Rebuild the deck", exact: true })).toBeVisible();
    // The LIST view's own section headings are gone — this is the detail view, not a scroll target.
    expect(screen.getByRole("heading", { name: "Missions · durable direction" }).elements()).toHaveLength(0);

    // IntentScreen's own BACK TO MISSIONS/OBLIGATIONS returns to the Mission/Obligation LIST, not back to Search.
    await screen.getByRole("button", { name: /^BACK TO (MISSIONS|OBLIGATIONS|DECISIONS)$/ }).click();
    await expect.element(screen.getByRole("heading", { name: "Missions · durable direction" })).toBeVisible();
    expect(screen.getByText("Rebuild the deck", { exact: true }).elements().length).toBeGreaterThan(0);
  });

  it("tapping an OBLIGATION search result opens IntentScreen straight to that Obligation's detail", async () => {
    await createObligation({ title: "Call the electrician" });

    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await (await commandResult(screen, "SEARCH")).click();
    await screen.getByRole("textbox", { name: "Search everything" }).fill("electrician");
    await screen.getByRole("button", { name: "Open OBLIGATION: Call the electrician" }).click();

    await expect.element(screen.getByText("YOU // MISSIONS & OBLIGATIONS", { exact: true })).toBeVisible();
    await expect.element(screen.getByRole("heading", { name: "Call the electrician", exact: true })).toBeVisible();
    await expect.element(screen.getByText("OBLIGATION", { exact: true })).toBeVisible();
  });

  it("tapping a CAPTURE search result hands off to onOpenCapture instead of opening a fake scroll target", async () => {
    await captureItem("Renew the car registration");
    const onOpenCapture = vi.fn();

    const screen = await render(<MoreScreen onOpenCapture={onOpenCapture} />);
    await (await commandResult(screen, "SEARCH")).click();
    await screen.getByRole("textbox", { name: "Search everything" }).fill("registration");
    await screen.getByRole("button", { name: "Open CAPTURE: Renew the car registration" }).click();

    expect(onOpenCapture).toHaveBeenCalledTimes(1);
    // MoreScreen itself has no TODAY surface to render — the tab switch is the caller's job (see App.tsx).
    await expect.element(screen.getByText("YOU // SEARCH", { exact: true })).toBeVisible();
  });

  it("a search-driven focus never silently reopens on an ordinary visit to MISSIONS & OBLIGATIONS from the menu", async () => {
    await createMission({ title: "Rebuild the deck" });

    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await (await commandResult(screen, "SEARCH")).click();
    await screen.getByRole("textbox", { name: "Search everything" }).fill("deck");
    await screen.getByRole("button", { name: "Open MISSION: Rebuild the deck" }).click();
    await expect.element(screen.getByRole("heading", { name: "Rebuild the deck", exact: true })).toBeVisible();

    await screen.getByRole("button", { name: "BACK TO MORE" }).click();
    await (await commandResult(screen, "MISSIONS & OBLIGATIONS")).click();

    await expect.element(screen.getByRole("heading", { name: "Missions · durable direction" })).toBeVisible();
    expect(screen.getByRole("button", { name: /^BACK TO (MISSIONS|OBLIGATIONS|DECISIONS)$/ }).elements()).toHaveLength(0);
  });
});

describe("MoreScreen (real browser) — Reminders (REMIND-001)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("turning on requests permission, then reflects on/off and the chosen hour", async () => {
    const NotificationMock = vi.fn();
    vi.stubGlobal(
      "Notification",
      Object.assign(NotificationMock, { permission: "granted", requestPermission: vi.fn().mockResolvedValue("granted") }),
    );

    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await screen.getByRole("region", { name: "Reminders", exact: true }).getByRole("button", { name: "TURN ON" }).click();
    await expect.element(screen.getByText("On, after 20:00.", { exact: true })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "TURN OFF" })).toBeVisible();

    await screen.getByRole("combobox", { name: "Reminder hour" }).selectOptions("9");
    await expect.element(screen.getByText("On, after 09:00.", { exact: true })).toBeVisible();

    await screen.getByRole("button", { name: "TURN OFF" }).click();
    await expect.element(screen.getByRole("region", { name: "Reminders", exact: true }).getByText("Off.", { exact: true })).toBeVisible();
  });

  it("denied permission keeps the preference off and surfaces a plain explanation", async () => {
    vi.stubGlobal("Notification", { permission: "denied", requestPermission: vi.fn().mockResolvedValue("denied") });

    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await screen.getByRole("region", { name: "Reminders", exact: true }).getByRole("button", { name: "TURN ON" }).click();

    await expect.element(screen.getByText("Notification permission was denied.", { exact: false })).toBeVisible();
    await expect.element(screen.getByRole("region", { name: "Reminders", exact: true }).getByText("Off.", { exact: true })).toBeVisible();
  });
});

describe("MoreScreen (real browser) — narrow phone widths", () => {
  it.each([320, 360, 375, 412])("has no horizontal overflow at %ipx", async (width) => {
    await page.viewport(width, 800);
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await expect.element((await commandResult(screen, "MISSIONS & OBLIGATIONS"))).toBeVisible();

    await expect.poll(() => document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  });
});

describe("MoreScreen (real browser) — accessibility", () => {
  it("passes real WCAG AA color-contrast beyond the known app-wide exception", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    const results = await axe.run(screen.container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });

  it("passes axe with restore and diagnostic native disclosures expanded", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await screen.getByText("RESTORE — REPLACES ALL DATA", { exact: true }).click();
    await screen.getByText("Diagnostic detail", { exact: true }).click();
    const results = await axe.run(screen.container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});
