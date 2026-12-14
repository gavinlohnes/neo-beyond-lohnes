/// <reference types="@vitest/browser-playwright" />
import { captureDesignSurface } from "./helpers/designAudit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { BootSequence, resetBootSequenceForTests } from "../../src/ui/components/BootSequence";
import { WELCOME_TAB_LINES } from "../../src/ui/components/WelcomeSheet";
import { skipWelcomeOnNextLoad } from "../../src/ui/welcome";
import { logBodyweight, logProtein, logWater, startDay } from "../../src/application/commands";
import { logManualMeal } from "../../src/application/nutritionCommands";
import { logSet, startWorkout } from "../../src/application/trainCommands";
import { getFoodDiary } from "../../src/application/foodDiaryQueries";
import { getDayLogEntry } from "../../src/application/logEntries";
import { holdToConfirm } from "./helpers/hold";
import { settleVisuals } from "./helpers/settleVisuals";

/**
 * GRAYSON-TAP-FIXES-001 (row D1b): a welcome on first open, past meals fixed inside FUEL, Settings and Backup one
 * tap from the top of YOU. Taps follow AUDIT-1's rule: opening a sheet counts, typing and scrolling don't.
 */
const shots = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
type Screen = Awaited<ReturnType<typeof render>>;
const welcomeOn = (on: boolean) => { (globalThis as { __beyondWelcome?: boolean }).__beyondWelcome = on; };
const welcome = (screen: Screen) => screen.getByRole("dialog", { name: "WELCOME", exact: true });
const navTab = (screen: Screen, name: string) => screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name, exact: true });
async function shot(name: string, element: Element, only = false) {
  if (!shots) return;
  await settleVisuals(element);
  // `only`: the element where the app left it (no extra scroll), e.g. a section the tap scrolled to.
  await page.screenshot({ path: `${shots}/360-${name}.png`, ...(only ? { element } : {}) });
}
/** The app has finished its launch read (TODAY or TRAIN is up) and had time to open a welcome if it was going to. */
async function settled(_screen: Screen) {
  await expect.poll(() => document.querySelector("#workspace-TODAY:not([hidden]), #workspace-TRAIN:not([hidden]), #workspace-COMMAND:not([hidden]), #workspace-BODY:not([hidden])")).not.toBeNull();
  await new Promise((resolve) => setTimeout(resolve, 400));
}
async function noWelcome(screen: Screen) {
  await settled(screen);
  expect(document.querySelector("dialog.log-sheet[open][aria-label='WELCOME']")).toBeNull();
}
async function axeClean(element: Element) {
  for (const animation of document.getAnimations()) animation.finish();
  const violations = (await axe.run(element)).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(violations).toEqual([]);
}

afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
  welcomeOn(false);
  resetBootSequenceForTests();
  window.history.replaceState(null, "", window.location.pathname);
});

describe("welcome", () => {
  beforeEach(async () => {
    welcomeOn(true);
    window.history.replaceState(null, "", window.location.pathname);
    await page.viewport(360, 640);
  });

  it("shows once on a fresh device with the five approved tab lines, fits 360 × 640, and Got it closes it", async () => {
    const screen = await render(<App />);
    const sheet = welcome(screen);
    await expect.element(sheet).toBeVisible();
    const tabs = sheet.getByRole("list", { name: "The five tabs" });
    expect([...tabs.element().querySelectorAll("li")].map((li) => li.textContent)).toEqual(WELCOME_TAB_LINES.map(([tab, line]) => `${tab} ${line}`));
    await expect.element(sheet.getByText(/Ask Alfred/)).toBeVisible();
    await expect.element(sheet.getByText("Everything can be edited, and changes show Undo.", { exact: true })).toBeVisible();
    // It names no app.
    expect(sheet.element().textContent).not.toMatch(/BEYOND|GRAYSON/);
    // One screen at 360 × 640, no scrolling.
    const dialog = sheet.element() as HTMLDialogElement;
    await settleVisuals(dialog);
    expect(dialog.scrollHeight).toBeLessThanOrEqual(dialog.clientHeight);
    const box = dialog.getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.bottom).toBeLessThanOrEqual(640);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
    await axeClean(dialog);
    await captureDesignSurface("Welcome · first open", dialog);
    await shot("welcome", dialog);
    await sheet.getByRole("button", { name: "Got it", exact: true }).click();
    await expect.poll(() => dialog.open).toBe(false);
    // The second open on this device: no welcome.
    await cleanup();
    const again = await render(<App />);
    await noWelcome(again);
  });

  it("waits for the boot sequence to end", async () => {
    resetBootSequenceForTests();
    const screen = await render(<><App /><BootSequence /></>);
    await expect.poll(() => document.querySelector(".boot")).not.toBeNull();
    expect(document.querySelector("dialog.log-sheet[open][aria-label='WELCOME']")).toBeNull();
    await expect.element(welcome(screen), { timeout: 6000 }).toBeVisible();
    expect(document.querySelector(".boot")).toBeNull();
  });

  it("A place to start opens the existing guide in YOU", async () => {
    const screen = await render(<App />);
    await welcome(screen).getByRole("button", { name: "A place to start", exact: true }).click();
    await expect.element(navTab(screen, "YOU")).toHaveAttribute("aria-current", "page");
    await expect.poll(() => (document.getElementById("command-guide") as HTMLDetailsElement | null)?.open).toBe(true);
    await expect.poll(() => document.activeElement?.textContent).toBe("A place to start");
  });

  it("never shows over a resumed workout, and stays unseen", async () => {
    const day = await startDay();
    const workout = await startWorkout(day.id, "A", "STANDARD");
    await logSet(day.id, workout.id, "machine-chest-press", 1, 135, 10);
    const resumed = await render(<App />);
    await expect.element(resumed.getByText(/Set 2 of 3/)).toBeVisible();
    await noWelcome(resumed);
    expect(localStorage.getItem("beyond.welcomeSeen")).toBeNull();
  });

  it("waits for the next plain open after a share entry, a ?go= shortcut, a Delta link or a restore", async () => {
    for (const search of ["?share=inbox", "?go=water", "?alfred=meal"]) {
      window.history.replaceState(null, "", `${window.location.pathname}${search}`);
      const special = await render(<App />);
      await noWelcome(special);
      await cleanup();
      window.history.replaceState(null, "", window.location.pathname);
    }
    skipWelcomeOnNextLoad();
    const restored = await render(<App />);
    await noWelcome(restored);
    await cleanup();
    const plain = await render(<App />);
    await expect.element(welcome(plain)).toBeVisible();
  });

  it("reopens from YOU → Settings → How this app works in 2 taps, and search finds it", async () => {
    welcomeOn(false);
    await page.viewport(360, 800);
    const screen = await render(<App />);
    await navTab(screen, "YOU").click();
    let taps = 0;
    await screen.getByRole("group", { name: "Quick links" }).getByRole("button", { name: "Settings", exact: true }).click(); taps++;
    await screen.getByRole("button", { name: "How this app works", exact: true }).click(); taps++;
    await expect.element(welcome(screen)).toBeVisible();
    expect(taps).toBe(2);
    await welcome(screen).getByRole("button", { name: "Got it", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "How this app works", exact: true })).toHaveFocus();
    // YOU Layout A (spec item 12): the header's search is the one search on YOU.
    await screen.getByRole("button", { name: "Search everything", exact: true }).click();
    for (const query of ["welcome", "help", "how it works", "tabs"]) {
      const search = screen.getByRole("textbox", { name: "Search everything", exact: true });
      await search.fill(query);
      await expect.element(screen.getByRole("button", { name: /^Go: HOW THIS APP WORKS/ }).first()).toBeVisible();
    }
  });
});

describe("FUEL food history", () => {
  // Dec 1 to 7 are past lived days; Dec 2, 4 and 6 have food, Dec 7 only a weigh-in. It is Dec 8, 19:00.
  const clock = (day: number, hour = 19) => vi.setSystemTime(new Date(2026, 11, day, hour, 0, 37));
  let last: string, older: string, water: string, protein: string;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await page.viewport(360, 800);
    for (let n = 1; n <= 8; n++) {
      clock(n);
      const day = await startDay();
      await logBodyweight(day.id, 200 - n * 0.1);
      if (n === 2 || n === 4) await logManualMeal(day.id, { name: n === 4 ? "Rice bowl" : "Dinner", calories: 1800, proteinG: 140, carbsG: 160, fatG: 60 });
      if (n === 4) older = day.id;
      if (n === 6) {
        last = day.id;
        await logManualMeal(day.id, { name: "Oat bowl", calories: 2000, proteinG: 150, carbsG: 180, fatG: 65 });
        water = await logWater(day.id, 20);
        protein = await logProtein(day.id, 25);
      }
    }
  });

  async function openFuel() {
    const screen = await render(<App />);
    await navTab(screen, "FUEL").click();
    return screen;
  }
  const stillFuel = (screen: Screen) => expect.element(navTab(screen, "FUEL")).toHaveAttribute("aria-current", "page");
  const history = (screen: Screen) => screen.getByRole("region", { name: "Selected food day" });

  it("fixes a meal from the last day with food in 2 taps (3 with the save), staying in FUEL", async () => {
    const screen = await openFuel();
    let taps = 0;
    await screen.getByRole("group", { name: "Food and water tools" }).getByRole("button", { name: "Food history", exact: true }).click(); taps++;
    await expect.element(screen.getByRole("heading", { name: "Food history", exact: true })).toHaveFocus();
    // Its title and day controls land below the sticky header, not under it.
    const title = document.getElementById("food-history-heading")!;
    await expect.poll(() => {
      const header = [...document.querySelectorAll("#workspace-FUEL .field-header")].find((el) => el.getClientRects().length)!.getBoundingClientRect();
      const top = title.getBoundingClientRect().top;
      return top >= header.bottom && top < header.bottom + 120;
    }).toBe(true);
    // The default day is the most recent past day with food (Dec 6), not yesterday (Dec 7, a weigh-in only).
    await expect.element(history(screen).getByText(/^Sunday, Dec 6/)).toBeVisible();
    await stillFuel(screen);
    const section = document.querySelector(".food-history")!;
    await axeClean(section);
    await captureDesignSurface("FUEL · Food history · last day with food", section);
    await shot("fuel-food-history", section, true);
    await history(screen).getByRole("button", { name: /^Fix Oat bowl/ }).click(); taps++;
    const sheet = screen.getByRole("dialog", { name: "OAT BOWL" });
    await sheet.getByRole("button", { name: "EDIT AMOUNT" }).click();
    await sheet.getByRole("spinbutton", { name: "Calories (kcal)", exact: true }).fill("2340");
    await sheet.getByRole("button", { name: "SAVE AMOUNT" }).click(); taps++;
    await expect.element(sheet.getByText(/2,340 kcal/)).toBeVisible();
    expect(taps).toBe(3);
    expect((await getFoodDiary(last)).calories).toBe(2340);
    await stillFuel(screen);
    await sheet.getByRole("button", { name: "Undo the amount fix" }).click();
    await expect.element(sheet.getByText(/Back to the amount/)).toBeVisible();
    expect((await getFoodDiary(last)).calories).toBe(2000);
    // Hold to remove, then Undo.
    await holdToConfirm(sheet.getByRole("button", { name: "REMOVE", exact: true }));
    await expect.element(sheet.getByText(/Removed. It stays/)).toBeVisible();
    expect((await getFoodDiary(last)).calories).toBe(0);
    await sheet.getByRole("button", { name: "Undo the removal" }).click();
    await expect.element(sheet.getByText(/Put back/)).toBeVisible();
    expect((await getFoodDiary(last)).calories).toBe(2000);
    await sheet.getByRole("button", { name: "CLOSE" }).click();
    await expect.poll(() => document.activeElement?.getAttribute("aria-label") ?? "").toMatch(/^Fix Oat bowl/);
    await stillFuel(screen);
  });

  it("lands the title below a tall header (a Next: line and a shift line in the presence row)", async () => {
    const screen = await openFuel();
    await expect.poll(() => document.querySelector("#workspace-FUEL .field-header")).not.toBeNull();
    // The presence row grows with a Next: recommendation and a shift line; stand in for both at their real size.
    const header = document.querySelector<HTMLElement>("#workspace-FUEL .field-header")!;
    const extra = document.createElement("p");
    extra.className = "cc-presence";
    extra.style.minHeight = "110px";
    extra.textContent = "Next: a long recommendation that wraps onto its own row";
    header.append(extra);
    await screen.getByRole("group", { name: "Food and water tools" }).getByRole("button", { name: "Food history", exact: true }).click();
    const title = screen.getByRole("heading", { name: "Food history", exact: true });
    await expect.element(title).toHaveFocus();
    await expect.poll(() => {
      const bottom = header.getBoundingClientRect().bottom;
      const top = title.element().getBoundingClientRect().top;
      return bottom > 190 && top >= bottom && top < bottom + 40;
    }).toBe(true);
    extra.remove();
  });

  it("moves a water entry's time and fixes protein, with Undo, from FUEL", async () => {
    const screen = await openFuel();
    await screen.getByRole("group", { name: "Food and water tools" }).getByRole("button", { name: "Food history", exact: true }).click();
    await history(screen).getByRole("button", { name: /^Fix Water · 20 oz/ }).click();
    const waterSheet = screen.getByRole("dialog", { name: "WATER", exact: true });
    const original = (await getDayLogEntry(last, water))!.at;
    await waterSheet.getByRole("button", { name: /Change the time of Water/ }).click();
    await waterSheet.getByLabelText("New time for Water").fill("02:05");
    await waterSheet.getByRole("button", { name: "SAVE TIME" }).click();
    await expect.element(waterSheet.getByText(/Time changed/)).toBeVisible();
    expect((await getDayLogEntry(last, water))?.at).toBe(new Date(2026, 11, 7, 2, 5).toISOString());
    await waterSheet.getByRole("button", { name: "Undo the time change" }).click();
    await expect.element(waterSheet.getByText(/Back to the time/)).toBeVisible();
    expect((await getDayLogEntry(last, water))?.at).toBe(original);
    await waterSheet.getByRole("button", { name: "CLOSE" }).click();
    await stillFuel(screen);
    await history(screen).getByRole("button", { name: /^Fix Protein · 25 g/ }).click();
    const proteinSheet = screen.getByRole("dialog", { name: "PROTEIN", exact: true });
    await proteinSheet.getByRole("button", { name: "EDIT AMOUNT" }).click();
    await proteinSheet.getByRole("spinbutton", { name: "Protein (g)" }).fill("31");
    await proteinSheet.getByRole("button", { name: "SAVE AMOUNT" }).click();
    await expect.element(proteinSheet.getByText(/31 g protein/)).toBeVisible();
    expect((await getDayLogEntry(last, protein))?.grams).toBe(31);
    await proteinSheet.getByRole("button", { name: "Undo the amount fix" }).click();
    await expect.element(proteinSheet.getByText(/Back to the amount/)).toBeVisible();
    expect((await getDayLogEntry(last, protein))?.grams).toBe(25);
    await proteinSheet.getByRole("button", { name: "CLOSE" }).click();
    await stillFuel(screen);
  });

  it("fixes a meal from any of the last 7 days in 3 taps (4 with the save); ADD A MEAL attaches that day", async () => {
    const screen = await openFuel();
    let taps = 0;
    await screen.getByRole("group", { name: "Food and water tools" }).getByRole("button", { name: "Food history", exact: true }).click(); taps++;
    await expect.element(history(screen).getByText(/^Sunday, Dec 6/)).toBeVisible();
    await page.elementLocator(document.querySelector(".food-history")!).getByRole("button", { name: /Open Fri, Dec 4/ }).click(); taps++;
    await expect.element(history(screen).getByRole("button", { name: /^Fix Rice bowl/ })).toBeVisible();
    await history(screen).getByRole("button", { name: /^Fix Rice bowl/ }).click(); taps++;
    const sheet = screen.getByRole("dialog", { name: "RICE BOWL" });
    await sheet.getByRole("button", { name: "EDIT AMOUNT" }).click();
    await sheet.getByRole("spinbutton", { name: "Calories (kcal)", exact: true }).fill("1900");
    await sheet.getByRole("button", { name: "SAVE AMOUNT" }).click(); taps++;
    await expect.element(sheet.getByText(/1,900 kcal/)).toBeVisible();
    expect(taps).toBe(4);
    expect((await getFoodDiary(older)).calories).toBe(1900);
    await sheet.getByRole("button", { name: "CLOSE" }).click();
    await stillFuel(screen);
    // Not fully logged sits under the day; ADD A MEAL TO THIS DAY opens the existing sheet on that day, in FUEL.
    await expect.element(history(screen).getByText(/Not fully logged/).first()).toBeVisible();
    await history(screen).getByRole("button", { name: "ADD A MEAL TO THIS DAY", exact: true }).click();
    const meal = screen.getByRole("dialog", { name: "MEAL", exact: true });
    await expect.element(meal.getByRole("combobox", { name: "Earlier day" })).toHaveValue(older);
    await stillFuel(screen);
  });
});

describe("YOU top shortcuts", () => {
  for (const width of [320, 360, 412]) it(`shows Settings and Backup in the first viewport at ${width}px and opens each in 1 tap`, async () => {
    await page.viewport(width, 640);
    const screen = await render(<App />);
    await navTab(screen, "YOU").click();
    const group = screen.getByRole("group", { name: "Quick links" });
    await expect.element(group).toBeVisible();
    window.scrollTo({ top: 0, behavior: "instant" });
    for (const name of ["Settings", "Backup"]) {
      const box = group.getByRole("button", { name, exact: true }).element().getBoundingClientRect();
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.bottom).toBeLessThanOrEqual(640);
    }
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    if (width === 360) {
      await captureDesignSurface("YOU · top shortcuts", document.querySelector("#workspace-BODY .body-home")!);
      await shot("you-top", document.querySelector("#workspace-BODY .body-home")!);
    }
    // Settings: 1 tap opens it, scrolled to and focused; it still starts with Back up my data, then How this app works.
    await group.getByRole("button", { name: "Settings", exact: true }).click();
    const settings = document.getElementById("command-settings-panel") as HTMLDetailsElement;
    await expect.poll(() => settings.open).toBe(true);
    await expect.poll(() => document.activeElement === settings.querySelector("summary")).toBe(true);
    const firstRows = [...settings.children].filter((child) => child.tagName !== "SUMMARY").slice(0, 2);
    expect(firstRows[0]?.getAttribute("aria-label")).toBe("Back up my data");
    expect(firstRows[1]?.textContent).toBe("How this app works");
    // Back up my data is the second tap.
    await expect.element(screen.getByRole("button", { name: /^Back up (my data|to Drive)$/ })).toBeVisible();
    // Backup & recovery: 1 tap.
    window.scrollTo({ top: 0, behavior: "instant" });
    await group.getByRole("button", { name: "Backup", exact: true }).click();
    const backup = document.getElementById("command-backup-panel") as HTMLDetailsElement;
    await expect.poll(() => backup.open).toBe(true);
    await expect.poll(() => document.activeElement === backup.querySelector("summary")).toBe(true);
    // Both stay the last two areas of YOU.
    const areas = [...document.querySelectorAll("#workspace-COMMAND details.command-group[data-area]")].map((panel) => panel.getAttribute("data-area"));
    expect(areas.slice(-2)).toEqual(["Settings", "Backup & recovery"]);
  });
});
