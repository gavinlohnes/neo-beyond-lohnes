import { auditPath, captureDesignSurface } from "./helpers/designAudit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import Dexie from "dexie";
import { setHiddenFeature } from "../../src/ui/hiddenFeatures";
import { App } from "../../src/app/App";
import { CAPABILITY_GROUPS, findCapabilities, SYSTEM_CAPABILITIES } from "../../src/ui/systemCatalog";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { createSavedMeal } from "../../src/application/nutritionCommands";
import { saveQuitHabit } from "../../src/application/quitCommands";
import { getTotalMealCalories } from "../../src/application/nutritionQueries";
import { startWorkout, logSet } from "../../src/application/trainCommands";
import { getActiveWorkoutSession } from "../../src/application/trainQueries";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { db } from "../../src/persistence/db";

/**
 * COMMAND-CENTER-001: the capability catalog moved from TODAY's SYSTEM dialog
 * into the COMMAND tab's search. Every entry is reached from COMMAND by search
 * and opens its real destination without logging or starting anything.
 */
type Screen = Awaited<ReturnType<typeof render>>;
let dayId: string;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 14, 17));
  for (const feature of ["minimumDay", "smallSteps", "foodLookup"] as const) setHiddenFeature(feature, true);
  await page.viewport(360, 800);
  const { id: _id, createdAt: _c, updatedAt: _u, ...fields } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(fields);
  dayId = (await startDay()).id;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); window.scrollTo(0, 0); });

// YOU Layout A (spec item 12): the header's search is the one search on YOU; screens show as "Go: LABEL description".
const searchbox = (screen: Screen) => screen.getByRole("textbox", { name: "Search everything", exact: true });
const youHome = (screen: Screen) => screen.getByRole("heading", { name: "YOU // SYSTEMS", exact: true });
async function openCommand(screen: Screen) {
  const tab = screen.getByRole("button", { name: "YOU", exact: true });
  await tab.click();
  if (youHome(screen).elements().length === 0) await tab.click();
  await expect.element(youHome(screen)).toBeVisible();
}
async function launch(screen: Screen, label: string) {
  const entry = SYSTEM_CAPABILITIES.find((capability) => capability.label === label)!;
  if (!searchbox(screen).elements().length) await screen.getByRole("button", { name: "Search everything", exact: true }).click();
  await searchbox(screen).fill(label.toLowerCase());
  await screen.getByRole("button", { name: `Go: ${entry.label} ${entry.description}`, exact: true }).click();
}
const commandHeadings = {
  YEAR_REVIEW: "Year review",
  SHOT_LOG: "Shot log",
  BATCOMPUTER: "Deep work has a bigger surface.",
  REPORT: "AFTER ACTION REPORT", MIRROR: "MIRROR",
  PLAN: "YOU // PLAN TODAY", SYSTEMS: "YOU // SYSTEMS",
  HISTORY: "YOU // RECORD HISTORY", WEEKLY: "YOU // WEEKLY CHECK-IN", REVIEW: "YOU // REVIEW",
  SEARCH: "YOU // SEARCH", JOURNAL: "YOU // DECISION JOURNAL", INTENT: "YOU // MISSIONS & OBLIGATIONS",
  WORK_SCHEDULE: "YOU // WORK SCHEDULE", WORK_RECORD: "YOU // WORK RECORD",
  MEMORY: "YOU // MEMORY", ROUTINES: "YOU // SHIFT ROUTINES", PEOPLE: "YOU // PEOPLE", HOME: "YOU // HOME", LIFE: "YOU // LIFE", SNIPPETS: "SNIPPETS",
  DAILY_NOTE: "YOU // DAILY NOTE",
  COLLECTIONS: "YOU // COLLECTIONS",
  HIGHLIGHTS: "YOU // HIGHLIGHTS",
  INSIDE: "YOU // INSIDE",
  FRICTION: "YOU // FRICTION",
  HEALTH_IMPORT: "IMPORT HEALTH DATA",
};
const sectionTargets = {
  SHOT_SETTINGS: "command-shot-log",
  HIDDEN_FEATURES: "command-hidden-features", BACKUP: "safety-heading", NUTRITION_TARGETS: "command-nutrition-targets", QUIT_TRACKER: "command-quit-tracker",
  TIME_CAPSULE: "command-time-capsule", REMINDERS: "reminders-heading", DIAGNOSTICS: "command-diagnostics", GUIDE: "command-guide",
  WELCOME: "command-how-it-works",
};

describe("COMMAND catalog", () => {
  for (const entry of SYSTEM_CAPABILITIES) {
    it(`opens the real ${entry.label} destination from COMMAND without logging or starting anything`, async () => {
      if (entry.label === "URGE") await saveQuitHabit({ name: "Drinking" });
      const screen = await render(<App />);
      // Baseline from TODAY: one tap on YOU and one on the result. Typing the query is separate.
      await screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "YOU", exact: true }).click();
      await expect.element(youHome(screen)).toBeVisible();
      const eventCount = await db.events.count();
      await launch(screen, entry.label);
      const destination = entry.destination;
      if (destination.kind === "more" && destination.view === "SEARCH") {
        // SEARCH RECORDS from the search: it is already open, so the cursor goes back to its box, words kept.
        await expect.element(screen.getByRole("heading", { name: "YOU // SEARCH", exact: true })).toBeVisible();
        await expect.element(searchbox(screen)).toHaveFocus();
        await expect.element(searchbox(screen)).toHaveValue(entry.label.toLowerCase());
        expect(await db.events.count()).toBe(eventCount);
        return;
      }
      const capture = (anchor?: Element) => captureDesignSurface(`Catalog · ${entry.label}`, anchor);
      let captured = false;
      const captureBeforeLeaving = async (anchor?: Element) => { await capture(anchor); captured = true; };
      if (destination.kind === "tools" || destination.kind === "daily") {
        if (destination.kind === "daily" && destination.tool === "CHECK_IN") {
          const checkIn = screen.getByRole("dialog", { name: "CHECK IN", exact: true });
          await captureBeforeLeaving();
          await checkIn.getByRole("button", { name: "CLOSE", exact: true }).click();
        }
        const headings: Partial<Record<string, string>> = { CAPTURE: "CAPTURE", SHIFT_HANDOFF: "SHIFT HANDOFF NOTES", SHIFT_CATCH_UP: "SHIFT CATCH-UP", SHIFT_CHANGE: "SHIFT CHANGE" };
        const heading = destination.kind === "daily" ? headings[destination.tool] ?? "DAILY CONTROLS" : "DAILY CONTROLS";
        await expect.element(screen.getByRole("heading", { name: heading, exact: true })).toBeVisible();
        await expect.element(screen.getByRole("button", { name: "BACK TO YOU", exact: true })).toBeVisible();
        if (auditPath && destination.kind === "daily" && (["ADVISORY", "END_DAY", "RESET", "SHIFT_DOWN", "WORK_CONTEXT"] as string[]).includes(destination.tool)) {
          await expect.poll(() => [...document.querySelectorAll(".command-daily button")].every((button) =>
            button.textContent?.trim() !== "START DAY",
          )).toBe(true);
          await captureBeforeLeaving(document.querySelector(".command-daily") ?? undefined);
        }
      } else if (destination.kind === "library") {
        await expect.element(screen.getByRole("button", { name: "TRAIN", exact: true })).toHaveAttribute("aria-current", "page");
        await expect.element(screen.getByRole("region", { name: "Exercise library" })).toBeVisible();
      } else if (destination.kind === "more") {
        await expect.element(screen.getByRole("heading", { name: commandHeadings[destination.view as keyof typeof commandHeadings], exact: true })).toBeVisible();
        // Inside COMMAND, a destination opens with focus on its way back, like every index row.
        if (entry.label === "CALENDAR EXPORT" || entry.label === "GOOGLE CALENDAR") {
          const calendar = screen.getByRole("region", { name: entry.label === "CALENDAR EXPORT" ? "Calendar export" : "Google Calendar sync", exact: true });
          await expect.element(calendar).toHaveFocus();
          await captureBeforeLeaving(calendar.element());
        } else if (entry.label === "MONTHLY REVIEW") {
          await expect.element(screen.getByText("Weekly, monthly & detailed reviews", { exact: true })).toBeVisible();
          const details = screen.getByText("Weekly, monthly & detailed reviews", { exact: true }).element().closest("details");
          expect(details?.open).toBe(true);
          await captureBeforeLeaving(details ?? undefined);
        } else if (entry.label === "PROJECTS" && auditPath) {
          const projects = screen.getByRole("region", { name: "Projects · finite efforts", exact: true });
          await expect.element(projects).toBeVisible();
          await captureBeforeLeaving(projects.element());
        } else if (entry.label !== "PROJECTS") await expect.poll(() => document.activeElement?.textContent).toBe("BACK TO YOU");
        if (!captured) await captureBeforeLeaving();
        await screen.getByRole("button", { name: "BACK TO YOU", exact: true }).click();
        // Back returns to the search and the result that was used, with the query kept.
        await expect.element(screen.getByRole("heading", { name: "YOU // SEARCH", exact: true })).toBeVisible();
        await expect.element(searchbox(screen)).toHaveValue(entry.label.toLowerCase());
        await expect.poll(() => document.activeElement?.textContent ?? "").toContain(entry.label);
      } else if (destination.kind === "section") {
        const target = sectionTargets[destination.section];
        // GRAYSON-TAP-FIXES-001: HOW THIS APP WORKS opens the welcome; Got it returns focus to its Settings row.
        if (destination.section === "WELCOME") {
          await expect.element(screen.getByRole("dialog", { name: "WELCOME", exact: true })).toBeVisible();
          await screen.getByRole("button", { name: "Got it", exact: true }).click();
        }
        await expect.poll(() => !!document.activeElement?.closest(`#${target}`) || document.activeElement?.id === target).toBe(true);
        const details = document.getElementById(target)?.closest("details") ?? document.getElementById(target)?.querySelector("details");
        if (destination.section === "TIME_CAPSULE" || destination.section === "DIAGNOSTICS" || destination.section === "GUIDE") expect(details?.open).toBe(true);
        const targetElement = document.getElementById(target);
        await captureBeforeLeaving(targetElement?.matches("h2") ? targetElement.parentElement ?? targetElement : targetElement ?? undefined);
      } else if (destination.kind === "body" || destination.kind === "record" || destination.kind === "capture") {
        const title = destination.kind === "capture" ? "NOTE" : destination.kind === "record" ? destination.target === "protein" ? "PROTEIN ONLY" : "MY MEALS" : { water: "WATER", meal: "MEAL", foodLookup: "FOOD LOOKUP", sleep: "SLEEP", weight: "BODYWEIGHT", urge: "URGE" }[destination.focus];
        await expect.element(screen.getByRole("dialog", { name: title, exact: true })).toBeVisible();
        const home = destination.kind === "record" || destination.kind === "body" && ["water", "meal", "foodLookup"].includes(destination.focus) ? "FUEL" : "YOU";
        await expect.element(screen.getByRole("button", { name: home, exact: true })).toHaveAttribute("aria-current", "page");
      } else if (destination.kind === "drive") {
        // DRIVE-HOME-001: the hands-free screen opens; DONE closes it and nothing was written.
        await expect.element(screen.getByRole("dialog", { name: "Drive home" })).toBeVisible();
        await captureBeforeLeaving();
        await screen.getByRole("button", { name: "DONE", exact: true }).click();
        await expect.poll(() => document.querySelector(".drive-home")).toBeNull();
      } else if (destination.kind === "stealth") {
        // SUIT-001: stealth covers the screen; Escape exits and nothing was written.
        await expect.element(screen.getByRole("dialog", { name: "Stealth" })).toBeVisible();
        await captureBeforeLeaving();
        await userEvent.keyboard("{Escape}");
        await expect.poll(() => document.querySelector(".stealth")).toBeNull();
      } else if (destination.kind === "routines") {
        // GRAYSON-TRAIN-HOME-001: ROUTINES · WORKOUTS opens TRAIN's one routines list, focused on its heading.
        await expect.element(screen.getByRole("button", { name: "TRAIN", exact: true })).toHaveAttribute("aria-current", "page");
        await expect.element(screen.getByRole("heading", { name: "Routines", exact: true })).toHaveFocus();
      } else {
        const tab = destination.kind === "workspace" ? destination.tab === "BODY" ? "YOU" : destination.tab : "TRAIN";
        await expect.element(screen.getByRole("button", { name: tab, exact: true })).toHaveAttribute("aria-current", "page");
        await expect.poll(() => document.activeElement?.tagName).toBe("H1");
      }
      if (!captured) await capture();
      expect(await db.events.count()).toBe(eventCount);
      expect(await db.workoutSessions.count()).toBe(0);
      expect(await db.savedMeals.count()).toBe(0);
      for (const tab of ["TODAY", "FUEL", "TRAIN", "YOU"]) await expect.element(screen.getByRole("button", { name: tab, exact: true })).toBeVisible();
    }, auditPath ? 90_000 : undefined);
  }

  it("every former MORE destination stays reachable: browsed once at its home, found by search", async () => {
    const screen = await render(<App />);
    await openCommand(screen);
    // The pre-redesign destination inventory is deliberately independent of the current catalog.
    const before = ["WATER", "MEAL", "FOOD LOOKUP", "SLEEP", "BODYWEIGHT", "NOTE", "URGE", "SYSTEMS", "STEALTH", "TODAY TOOLS", "PLAN TODAY", "TRAIN", "WORKOUT", "EXERCISE LIBRARY", "ROUTINES · WORKOUTS", "MISSIONS & OBLIGATIONS", "WORK SCHEDULE", "IMPORT HEALTH DATA", "YOU", "WEEKLY CHECK-IN", "REVIEW", "RECORD HISTORY", "DECISION JOURNAL", "SEARCH RECORDS", "BACKUP & RECOVERY", "TARGETS", "QUIT TRACKER SETTINGS", "TIME CAPSULE", "CHECK-IN REMINDER", "DIAGNOSTICS", "A PLACE TO START"];
    for (const name of before) expect(SYSTEM_CAPABILITIES.some((entry) => entry.label === name)).toBe(true);
    for (const summary of document.querySelectorAll<HTMLDetailsElement>(".command-group")) summary.open = true;
    // MORE-LIBRARY-001 deliberately makes the newly added outside-app jobs browsable. Keep the
    // complete library bounded overall and each job group short enough to scan; one-tap primary
    // actions remain search-only.
    const outsideYou = ["WORKOUT", "EXERCISE LIBRARY", "ROUTINES · WORKOUTS", "MY MEALS", "FUEL"];
    const browsed = SYSTEM_CAPABILITIES.filter((entry) => !("browse" in entry) && !("hiddenFeature" in entry) && !outsideYou.includes(entry.label));
    for (const label of outsideYou) {
      const entry = SYSTEM_CAPABILITIES.find((item) => item.label === label)!;
      expect(screen.getByRole("button", { name: `${entry.label} ${entry.description}`, exact: true }).elements()).toHaveLength(0);
      expect(findCapabilities(label)).toContain(entry);
    }
    expect(browsed.length).toBeLessThanOrEqual(40);
    for (const group of CAPABILITY_GROUPS) expect(browsed.filter((entry) => entry.group === group).length).toBeLessThanOrEqual(10);
    for (const entry of browsed) await expect.element(screen.getByRole("button", { name: `${entry.label} ${entry.description}`, exact: true })).toBeVisible();
    for (const entry of SYSTEM_CAPABILITIES.filter((e) => "browse" in e)) {
      expect(screen.getByRole("button", { name: `${entry.label} ${entry.description}`, exact: true }).elements()).toHaveLength(0);
      expect(findCapabilities(entry.label)).toContain(entry);
    }
    for (const name of ["EXPORT BACKUP", "SHARE BACKUP"]) await expect.element(screen.getByRole("button", { name, exact: true })).toBeVisible();
    await expect.element(screen.getByText("A place to start", { exact: true }).first()).toBeVisible();
    await expect.element(screen.getByText("Diagnostic detail", { exact: true })).toBeVisible();
  });

  it("finds named meals alongside capabilities and keeps full record search available", async () => {
    await createSavedMeal({ name: "Synthetic lunch", calories: 500, proteinG: 30, carbsG: 50, fatG: 15 });
    const screen = await render(<App />);
    await openCommand(screen);
    // YOU Layout A (spec item 12): one search finds the saved meal as a place to go and as a record.
    await screen.getByRole("button", { name: "Search everything", exact: true }).click();
    await searchbox(screen).fill("Synthetic lunch");
    await expect.element(screen.getByRole("button", { name: "Go: Synthetic lunch Saved meal · choose servings", exact: true })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: /^Open .*Synthetic lunch/ })).toBeVisible();
    await searchbox(screen).fill("HYDRATION");
    await expect.poll(() => [...document.querySelectorAll(".command-bar .command-result")].filter((row) => row.getAttribute("aria-label")?.startsWith("Go: ")).length).toBe(1);
    await screen.getByRole("button", { name: "TODAY", exact: true }).click();
    await screen.getByRole("button", { name: "Search everything", exact: true }).click();
    await expect.element(screen.getByRole("heading", { name: "YOU // SEARCH", exact: true })).toBeVisible();
  });

  it("keeps the Weekly Review reachable from COMMAND", async () => {
    const screen = await render(<App />);
    await openCommand(screen);
    await screen.getByRole("button", { name: "Search everything", exact: true }).click();
    await searchbox(screen).fill("weekly review");
    await screen.getByRole("button", { name: /^Go: REVIEW Weekly review/ }).click();
    await expect.element(screen.getByRole("heading", { name: "YOU // REVIEW", exact: true })).toBeVisible();
  });

  it("retains meal drafts through catalog departure and reopens the same input", async () => {
    const screen = await render(<App />);
    await openCommand(screen); await launch(screen, "MEAL");
    await screen.getByRole("button", { name: "NEW MEAL", exact: true }).click();
    await screen.getByRole("textbox", { name: "New meal name" }).fill("Unfinished dinner");
    await screen.getByRole("dialog").getByRole("button", { name: "CLOSE", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "YOU", exact: true })).toHaveAttribute("aria-current", "page");
    const confirm = vi.spyOn(window, "confirm");
    await launch(screen, "RECORD HISTORY");
    await expect.element(screen.getByRole("heading", { name: "YOU // RECORD HISTORY", exact: true })).toBeVisible();
    await screen.getByRole("button", { name: "BACK TO YOU", exact: true }).click();
    await launch(screen, "MEAL"); await screen.getByRole("button", { name: "NEW MEAL", exact: true }).click();
    await expect.element(screen.getByRole("textbox", { name: "New meal name" })).toHaveValue("Unfinished dinner");
    expect(confirm).not.toHaveBeenCalled();
    expect(await db.events.where("type").equals("MEAL_LOGGED").count()).toBe(0);
  });

  it("logs once from COMMAND through a gated sheet read, without stealing focus", async () => {
    await createSavedMeal({ name: "Synthetic dinner", calories: 600, proteinG: 35, carbsG: 70, fatG: 20 });
    const screen = await render(<App />); await openCommand(screen); await launch(screen, "MEAL");
    await screen.getByRole("button", { name: "Log Synthetic dinner", exact: true }).click();
    await expect.poll(() => db.events.where("type").equals("MEAL_LOGGED").count()).toBe(1);
    const restoredRead = db.savedMeals.toArray.bind(db.savedMeals); let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    await openCommand(screen);
    // Hold the read only once the search has shown its rows (it reads saved meals too), so it is the MEAL sheet's read that waits.
    const meal = SYSTEM_CAPABILITIES.find((capability) => capability.label === "MEAL")!;
    if (!searchbox(screen).elements().length) await screen.getByRole("button", { name: "Search everything", exact: true }).click();
    await searchbox(screen).fill("meal");
    const go = screen.getByRole("button", { name: `Go: ${meal.label} ${meal.description}`, exact: true });
    await expect.element(go).toBeVisible();
    vi.spyOn(db.savedMeals, "toArray").mockImplementation(() => Dexie.Promise.resolve(gate).then(restoredRead));
    await go.click();
    const close = screen.getByRole("dialog").getByRole("button", { name: "CLOSE", exact: true });
    try { await expect.element(close).toBeVisible(); close.element().focus(); }
    finally { release(); }
    await expect.element(screen.getByRole("button", { name: "Log Synthetic dinner", exact: true })).toBeVisible();
    await expect.element(close).toHaveFocus();
    await close.click(); expect(await db.events.where("type").equals("MEAL_LOGGED").count()).toBe(1);
    await expect.poll(() => getTotalMealCalories(dayId)).toBe(600);
  });

  it("resumes the existing active workout without adding or losing a session or set", async () => {
    const active = await startWorkout(dayId, "A", "STANDARD");
    await logSet(dayId, active.id, "machine-chest-press", 1, 110, 10);
    const screen = await render(<App />);
    // A workout in use takes the launch (REAL-DATA-001): wait for BEYOND to open on it and leave
    // the full-screen view, so the YOU tap below does not race that switch.
    await expect.element(screen.getByRole("dialog", { name: "Workout" })).toBeVisible();
    await screen.getByRole("button", { name: "HIDE", exact: true }).click();
    await openCommand(screen); await launch(screen, "WORKOUT");
    await expect.poll(() => getActiveWorkoutSession().then((session) => session?.id)).toBe(active.id);
    expect(await db.workoutSessions.count()).toBe(1);
    expect(await db.performedSets.where("sessionId").equals(active.id).count()).toBe(1);
    await expect.element(screen.getByRole("button", { name: "TRAIN", exact: true })).toHaveAttribute("aria-current", "page");
  });

  for (const width of [320, 360, 412]) {
    it(`supports touch, keyboard and readable layout at ${width}px`, async () => {
      await page.viewport(width, 800);
      const screen = await render(<App />);
      await openCommand(screen);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
      await screen.getByRole("button", { name: "Search everything", exact: true }).click();
      await searchbox(screen).fill("history");
      await expect.element(screen.getByRole("button", { name: /^Go: RECORD HISTORY / })).toBeVisible();
      for (const control of document.querySelectorAll<HTMLElement>("#workspace-COMMAND .command-bar .command-result")) {
        expect(Math.round(control.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
        expect(parseFloat(getComputedStyle(control).fontSize)).toBeGreaterThanOrEqual(16);
      }
      for (const animation of document.getAnimations()) animation.finish();
      expect((await axe.run(document.body)).violations).toEqual([]);
      // Keyboard: Tab from the search reaches the result; Enter in the search opens the first match.
      (searchbox(screen).element() as HTMLInputElement).focus();
      await userEvent.tab();
      await expect.poll(() => document.activeElement?.textContent).toContain("HISTORY");
      (searchbox(screen).element() as HTMLInputElement).focus();
      await page.viewport(width, 420); // constrained visual space with phone keyboard
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
      await userEvent.keyboard("{Enter}");
      await expect.element(screen.getByRole("heading", { name: "YOU // RECORD HISTORY", exact: true })).toBeVisible();
    });
  }
});
