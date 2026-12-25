import { captureDesignSurface } from "./helpers/designAudit";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { App } from "../../src/app/App";
import { startDay, logBodyweight } from "../../src/application/commands";
import { getActiveWorkoutSession } from "../../src/application/trainQueries";
import { logShot, saveShotPlan } from "../../src/application/shotLogCommands";
import { defaultShotPlan } from "../../src/domain/body/shotLog";
import { settleVisuals } from "./helpers/settleVisuals";
import { openTrainRow } from "./helpers/trainLayout";

const shots = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const now = new Date(2026, 11, 5, 12);
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  window.history.replaceState(null, "", window.location.pathname);
  await page.viewport(360, 800);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

type Screen = Awaited<ReturnType<typeof render>>;
const tab = (screen: Screen, name: string) => screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name, exact: true }).click();
const shortcut = (screen: Screen, name: string) => screen.getByRole("navigation", { name: "YOU shortcuts" }).getByRole("button", { name, exact: true }).click();
async function screenshot(label: string, content: Element) {
  await captureDesignSurface(`YOU · ${label}`);
  if (!shots) return;
  await settleVisuals(content);
  await page.screenshot({ path: `${shots}/360-${label}.png` });
}

it("finds Shot log when off and opens the existing opt-in settings in two taps", async () => {
  const screen = await render(<App />);
  await tab(screen, "YOU");
  await shortcut(screen, "Shot log");
  await expect.element(screen.getByText("Shot log is off.", { exact: true })).toBeVisible();
  await screen.getByRole("button", { name: "Shot log settings", exact: true }).click();
  await expect.element(screen.getByRole("checkbox", { name: "Shot log on" })).not.toBeChecked();
});

it("opens shot history, its doctor page, and the original +LOG shot form when enabled", async () => {
  await saveShotPlan({ ...defaultShotPlan(), on: true });
  await logShot({ takenAt: new Date(2026, 11, 3, 17).toISOString(), dose: 5, unit: "mg", siteId: "belly-left" });
  const screen = await render(<App />);
  await tab(screen, "YOU");
  await shortcut(screen, "Shot log");
  const history = screen.getByRole("region", { name: "SHOT LOG", exact: true });
  await expect.element(history.getByRole("button", { name: /^Fix shot/ })).toBeVisible();
  await screenshot("shot-log", history.element());
  await history.getByRole("button", { name: "DOCTOR PAGE" }).click();
  await expect.element(screen.getByRole("dialog", { name: "DOCTOR PAGE" })).toBeVisible();
  await captureDesignSurface("Shot log · doctor page");
  await screen.getByRole("dialog").getByRole("button", { name: "CLOSE", exact: true }).click();
  await history.getByRole("button", { name: "MOVE THIS WEEK'S SHOT" }).click();
  const mover = screen.getByRole("dialog", { name: "MOVE THIS WEEK'S SHOT" });
  await expect.element(mover).toBeVisible();
  await captureDesignSurface("Shot log · move this week");
  await mover.getByRole("button", { name: "CLOSE", exact: true }).click();
  await tab(screen, "Open LOG");
  await screen.getByRole("dialog", { name: "LOG", exact: true }).getByRole("button", { name: "SHOT", exact: true }).click();
  await expect.element(screen.getByRole("dialog", { name: "SHOT", exact: true })).toBeVisible();
});

it("opens Weekly check-in and its calendar panel directly", async () => {
  await startDay();
  const screen = await render(<App />);
  await tab(screen, "YOU");
  await shortcut(screen, "Weekly check-in");
  const weekly = screen.getByRole("heading", { name: /WEEKLY CHECK-IN/ });
  await expect.element(weekly).toBeVisible();
  await screenshot("weekly-check-in", weekly.element());
  await screen.getByRole("button", { name: "Calendar export", exact: true }).click();
  const calendar = screen.getByRole("region", { name: "Calendar export", exact: true });
  await expect.element(calendar.getByRole("combobox", { name: "Calendar contents" })).toBeVisible();
  await expect.element(calendar).toHaveFocus();
  await captureDesignSurface("Weekly check-in · calendar export", calendar.element());
  await screen.getByRole("button", { name: "BACK TO YOU", exact: true }).click();
  await shortcut(screen, "Weekly check-in");
  await expect.element(weekly).toBeVisible();
  await expect.element(screen.getByText("SHOW WEEK AHEAD", { exact: true })).toBeVisible();
});

for (const eligible of [false, true]) {
  it(`shows the named weight window only with eligible records (${eligible})`, async () => {
    for (const offset of [110, eligible ? 100 : 10]) {
      vi.setSystemTime(new Date(now.getTime() - offset * 86_400_000));
      const day = await startDay();
      await logBodyweight(day.id, 180 + offset / 10);
    }
    vi.setSystemTime(now);
    await startDay();
    const screen = await render(<App />);
    await tab(screen, "YOU");
    await shortcut(screen, "Weight");
    await expect.element(screen.getByRole("region", { name: "Weight progress", exact: true })).toBeVisible();
    const weight = screen.getByText("Last recorded weight window", { exact: true });
    if (!eligible) { await expect.element(weight).not.toBeInTheDocument(); return; }
    await weight.click();
    const details = weight.element().closest("details")!;
    expect(details.open).toBe(true);
    await screenshot("last-weight-window", details);
    await screen.getByText("Weigh-ins", { exact: true }).click();
    await screen.getByRole("button", { name: "DOESN'T COUNT", exact: true }).first().click();
    await expect.element(screen.getByRole("button", { name: "COUNT IT", exact: true })).toBeVisible();
    await screen.getByRole("button", { name: "UNDO", exact: true }).click();
    await expect.element(screen.getByText("Undone.", { exact: true })).toBeVisible();
  });
}

it.each([
  ["Review", "DELTA", "Personal understanding views"],
  ["Review", "PATTERNS", "Personal understanding views"],
  ["Review", "WEEKLY INTERVIEW", "Weekly interview"],
  ["Review", "YEAR REVIEW", "Your year in BEYOND"],
  ["Plan", "PROJECTS", "Projects · finite efforts"],
] as const)("opens %s / %s in two taps", async (group, label, target) => {
  await startDay();
  const screen = await render(<App />);
  await tab(screen, "YOU");
  await screen.getByRole("navigation", { name: "YOU areas" }).getByRole("button", { name: group, exact: true }).click();
  await screen.getByRole("button", { name: label, exact: true }).click();
  if (label === "DELTA" || label === "PATTERNS") {
    const views = screen.getByRole("group", { name: target });
    await expect.element(views.getByRole("button", { name: label, exact: false })).toHaveAttribute("aria-pressed", "true");
  } else if (label === "WEEKLY INTERVIEW") {
    await expect.element(screen.getByText("WHAT THIS WEEK SHOWED", { exact: true })).toBeVisible();
  } else if (label === "YEAR REVIEW") {
    await expect.element(screen.getByRole("region", { name: /^Your year in BEYOND/ })).toBeVisible();
  } else {
    await expect.element(screen.getByRole("region", { name: target, exact: true })).toBeVisible();
  }
});

it.each([
  ["Scan barcode", "SCAN BARCODE"],
  ["Meal tools", "MEAL TOOLS"],
] as const)("opens the existing FUEL %s panel in one tap", async (label, dialog) => {
  await startDay();
  const screen = await render(<App />);
  await tab(screen, "FUEL");
  // L18d: Scan barcode is in FUEL's four-button row; Meal tools is a row under it. Both stay one tap.
  await screen.getByRole("button", { name: new RegExp(`^${label}`) }).click();
  await expect.element(screen.getByRole("dialog", { name: dialog, exact: true })).toBeVisible();
  await captureDesignSurface(`FUEL · ${label}`);
});

it("adds water from FUEL's own water section in one tap (L18d: no Water button in the row)", async () => {
  await startDay();
  const screen = await render(<App />);
  await tab(screen, "FUEL");
  await expect.element(screen.getByRole("group", { name: "Food tools" }).getByRole("button", { name: "Water", exact: true })).not.toBeInTheDocument();
  await expect.element(screen.getByRole("group", { name: "Add water" }).getByRole("button", { name: "+8 oz", exact: true })).toBeVisible();
  await captureDesignSurface("FUEL · Water");
});

it.each([
  ["Home workouts", { role: "heading", name: "Home workouts" }],
  ["Library", { role: "region", name: "Exercise library" }],
  ["History", { role: "heading", name: "History" }],
] as const)("opens TRAIN / %s without starting a workout", async (label, target) => {
  await startDay();
  const screen = await render(<App />);
  await tab(screen, "TRAIN");
  // GRAYSON-POLISH-001 R1: Home workouts left the shortcuts (START's row starts it) and opens from OPTIONS' list.
  if (label === "Home workouts") await openTrainRow(screen, label);
  else await screen.getByRole("group", { name: "Training shortcuts" }).getByRole("button", { name: label, exact: true }).click();
  await expect.element(screen.getByRole(target.role, { name: target.name, exact: false })).toBeVisible();
  expect(await getActiveWorkoutSession()).toBeUndefined();
});

it("opens a named health metric from Health progress's own picker", async () => {
  // YOU Layout A (Gavin, 2026-12-13, spec item 7): the Health metrics disclosure folds into Health progress, whose
  // picker already lists every measure.
  await startDay();
  const screen = await render(<App />);
  await tab(screen, "YOU");
  await shortcut(screen, "Health progress");
  const measure = screen.getByRole("combobox", { name: /Explore a measure/i });
  await measure.selectOptions("water");
  await expect.element(measure).toHaveValue("water");
});

it("opens Life and its Habits tab without passing through Plan", async () => {
  await startDay();
  const screen = await render(<App />);
  await tab(screen, "YOU");
  await shortcut(screen, "Life");
  await screen.getByRole("navigation", { name: "Life shortcuts" }).getByRole("button", { name: "Habits" }).click();
  await expect.element(screen.getByRole("tab", { name: "Habits" })).toHaveAttribute("aria-selected", "true");
});

it("opens alert settings in two taps", async () => {
  const screen = await render(<App />);
  await tab(screen, "YOU");
  await screen.getByRole("group", { name: "Quick links" }).getByRole("button", { name: "Settings", exact: true }).click();
  await screen.getByRole("button", { name: "Alerts", exact: true }).click();
  await expect.element(screen.getByRole("region", { name: "Key-moment alerts" })).toBeVisible();
});

it("opens today's named check-in tool without entering the full list", async () => {
  await startDay();
  const screen = await render(<App />);
  await tab(screen, "YOU");
  await screen.getByRole("navigation", { name: "YOU areas" }).getByRole("button", { name: "On shift", exact: true }).click();
  await screen.getByRole("button", { name: "CHECK IN", exact: true }).click();
  const checkIn = screen.getByRole("dialog", { name: "CHECK IN", exact: true });
  await expect.element(checkIn.getByRole("button", { name: "SUBMIT CHECK-IN" })).toBeDisabled();
  await checkIn.getByRole("button", { name: "CLOSE", exact: true }).click();
  await expect.element(screen.getByRole("button", { name: "CHECK IN", exact: true })).toBeVisible();
});


it("opens Shift catch-up in two taps without offering it before shift down", async () => {
  await startDay();
  const screen = await render(<App />);
  await tab(screen, "YOU");
  await screen.getByRole("navigation", { name: "YOU areas" }).getByRole("button", { name: "On shift", exact: true }).click();
  await screen.getByRole("button", { name: "SHIFT CATCH-UP", exact: true }).click();
  await expect.element(screen.getByRole("heading", { name: "SHIFT CATCH-UP" })).toBeVisible();
  await expect.element(screen.getByText("No shift catch-up is due.")).toBeVisible();
});


it.each([
  ["Google Calendar", "Google Calendar sync"],
  ["Family calendar", "SHARE WITH FAMILY"],
] as const)("opens Weekly check-in / %s in two taps and focuses its panel", async (label, panel) => {
  await startDay();
  const screen = await render(<App />);
  await tab(screen, "YOU");
  await shortcut(screen, "Weekly check-in");
  await screen.getByRole("group", { name: "Week ahead tools" }).getByRole("button", { name: label, exact: true }).click();
  await expect.element(screen.getByRole("region", { name: panel, exact: true })).toHaveFocus();
});

it.each([["NEXT 7", "Next 7"], ["NO DATE", "No date"]])("opens Plan / %s directly at the selected smart list", async (label, selected) => {
  await startDay();
  const screen = await render(<App />);
  await tab(screen, "YOU");
  await screen.getByRole("navigation", { name: "YOU areas" }).getByRole("button", { name: "Plan", exact: true }).click();
  await screen.getByRole("button", { name: label, exact: true }).click();
  await expect.element(screen.getByRole("group", { name: "Task views" }).getByRole("button", { name: selected, exact: true })).toHaveAttribute("aria-pressed", "true");
});

it("opens the named Shift change path even when no shift moment is due", async () => {
  const screen = await render(<App />);
  await tab(screen, "YOU");
  await screen.getByRole("navigation", { name: "YOU areas" }).getByRole("button", { name: "On shift", exact: true }).click();
  await screen.getByRole("button", { name: "SHIFT CHANGE", exact: true }).click();
  await expect.element(screen.getByRole("heading", { name: "SHIFT CHANGE" })).toBeVisible();
  await expect.element(screen.getByText("No shift change is due.")).toBeVisible();
});


// GRAYSON-TAP-FIXES-001 (row D1b): FUEL's Food history now opens FUEL's own food history; FUEL stays active.
it("opens food history inside FUEL after browsing Garmin in YOU", async () => {
  await startDay();
  const screen = await render(<App />);
  await tab(screen, "YOU");
  await shortcut(screen, "Health history");
  const views = screen.getByRole("group", { name: "Health history view" });
  await views.getByRole("button", { name: "GARMIN" }).click();
  await expect.element(views.getByRole("button", { name: "GARMIN" })).toHaveAttribute("aria-pressed", "true");
  await captureDesignSurface("Health history · Garmin", views.element().closest(".health-history")!);
  await tab(screen, "FUEL");
  await screen.getByRole("group", { name: "Food tools" }).getByRole("button", { name: "Food history" }).click();
  const history = screen.getByRole("heading", { name: "Food history", exact: true });
  await expect.element(history).toHaveFocus();
  await expect.element(screen.getByRole("button", { name: "FUEL", exact: true })).toHaveAttribute("aria-current", "page");
  await expect.element(screen.getByRole("group", { name: "Seven lived days" }).first()).toBeVisible();
  await captureDesignSurface("FUEL · Food history", history.element().closest(".food-history")!);
});

it("opens Garmin management in TRAIN without starting a workout", async () => {
  await startDay();
  const screen = await render(<App />);
  await tab(screen, "TRAIN");
  await screen.getByRole("group", { name: "Training shortcuts" }).getByRole("button", { name: "Garmin", exact: true }).click();
  const garmin = screen.getByRole("region", { name: "Garmin history and settings" });
  await expect.element(garmin).toHaveFocus();
  await expect.element(garmin.getByRole("checkbox", { name: "Include workouts in SYNC GARMIN" })).toBeVisible();
  await expect.element(garmin.getByRole("heading", { name: "Runs", exact: true })).toBeVisible();
  expect(await getActiveWorkoutSession()).toBeUndefined();
});

it("groups the existing rest buzz and drop-set controls under Train settings", async () => {
  await startDay();
  const screen = await render(<App />);
  await tab(screen, "YOU");
  await screen.getByRole("group", { name: "Quick links" }).getByRole("button", { name: "Settings", exact: true }).click();
  await screen.getByText("Train", { exact: true }).click();
  await expect.element(screen.getByRole("button", { name: /^Buzz when rest ends:/ })).toBeVisible();
  await expect.element(screen.getByRole("combobox", { name: "Drop set step" })).toBeVisible();
});

it.each([
  ["SHOW THE DAYS", "No short logged days to mark here. Days with no food recorded do not count."],
  ["SHOW 12 WEEKS", "Training, last 12 weeks"],
  ["Week planner", "Week planner"],
] as const)("opens the Weekly check-in / %s panel in two taps", async (label, target) => {
  await startDay();
  const screen = await render(<App />);
  await tab(screen, "YOU");
  await shortcut(screen, "Weekly check-in");
  await screen.getByRole("button", { name: label, exact: true }).click();
  if (label === "SHOW THE DAYS") await expect.element(screen.getByText(target, { exact: true })).toBeVisible();
  else if (label === "SHOW 12 WEEKS") await expect.element(screen.getByRole("list", { name: target })).toBeVisible();
  else await expect.element(screen.getByRole("group", { name: "Task views" }).getByRole("button", { name: target })).toHaveAttribute("aria-pressed", "true");
});

it("opens a saved History pin as Record history and returns to YOU", async () => {
  localStorage.setItem("beyond.more.favorites.v1", JSON.stringify(["HISTORY"]));
  try {
    const screen = await render(<App />);
    await tab(screen, "YOU");
    await shortcut(screen, "Health history");
    await expect.element(screen.getByRole("group", { name: "Health history view" })).toBeVisible();
    await screen.getByRole("button", { name: "Open favorite RECORD HISTORY" }).click();
    await expect.element(screen.getByRole("heading", { name: "YOU // RECORD HISTORY" })).toBeVisible();
    await screen.getByRole("button", { name: "BACK TO YOU", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "Open favorite RECORD HISTORY" })).toBeVisible();
  } finally {
    localStorage.removeItem("beyond.more.favorites.v1");
  }
});
