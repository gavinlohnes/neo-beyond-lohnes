import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { getCaffeineDrinks, getCaffeineOnDay, logCaffeine } from "../../src/application/caffeine";
import { getCaffeineCutoffView } from "../../src/application/shiftSleepPlan";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { CaffeineCutoff } from "../../src/ui/screens/systems/CaffeineCutoff";

/**
 * GRAYSON-CAFFEINE-LOG-001: LOG › CAFFEINE logs a drink in one tap; ROUTE's caffeine card lists tonight's drinks, says
 * "after your 00:00 cut-off" as a plain fact, and removes with UNDO. Tue Oct 13 2026 is a work night (18:00–06:00), and
 * with no sleep history the cut-off is 6 h before 06:00. Invented data.
 */
let dayId: string;
beforeEach(async () => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 13, 16, 40));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  dayId = (await startDay()).id;
  vi.setSystemTime(new Date(2026, 9, 13, 22, 15));
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

const noSideways = (el: HTMLElement) => expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth + 1);

it("LOG › CAFFEINE › Coffee logs it now, in one tap, at 320 px with axe clean", async () => {
  await page.viewport(320, 800);
  const screen = await render(<App />);
  if (document.querySelector(".shift-change")) await screen.getByRole("button", { name: "CONTINUE", exact: true }).click();
  await screen.getByRole("button", { name: "Open LOG", exact: true }).click();
  await screen.getByRole("button", { name: "CAFFEINE ›", exact: true }).click();
  const sheet = screen.getByRole("dialog", { name: "CAFFEINE", exact: true });
  await expect.element(sheet).toBeVisible();
  for (const animation of document.getAnimations()) animation.finish();
  const chips = [...sheet.element().querySelectorAll(".caffeine-chip")].map((el) => el.textContent);
  expect(chips).toEqual(["Coffee", "Tea", "Energy drink", "Energy shot", "Soda"]);
  noSideways(sheet.element() as HTMLElement);
  const r = await axe.run(sheet.element(), { runOnly: ["wcag2a", "wcag2aa"], rules: { "color-contrast": { enabled: false } } });
  expect(r.violations.map((v) => v.id)).toEqual([]);
  await sheet.getByRole("button", { name: "Coffee", exact: true }).click();
  await expect.poll(async () => (await getCaffeineOnDay(dayId)).map((d) => d.drink)).toEqual(["Coffee"]);
  expect(getCaffeineDrinks().last).toBe("Coffee");
  // JUST LOGGED lists it, and its Fix opens the CAFFEINE sheet with the night's drinks.
  await screen.getByRole("button", { name: "Open LOG", exact: true }).click();
  const log = screen.getByRole("dialog", { name: "LOG", exact: true });
  await log.getByRole("button", { name: "Fix Coffee, caffeine, 22:15", exact: true }).click();
  await expect.element(screen.getByRole("dialog", { name: "CAFFEINE", exact: true }).getByText("Tonight: Coffee 22:15", { exact: true })).toBeVisible();
});

it("his list: add his own drink, rename one, and UNDO the rename", async () => {
  await page.viewport(320, 800);
  const screen = await render(<App />);
  if (document.querySelector(".shift-change")) await screen.getByRole("button", { name: "CONTINUE", exact: true }).click();
  await screen.getByRole("button", { name: "Open LOG", exact: true }).click();
  await screen.getByRole("button", { name: "CAFFEINE ›", exact: true }).click();
  const sheet = screen.getByRole("dialog", { name: "CAFFEINE", exact: true });
  await sheet.getByRole("textbox", { name: "New drink" }).fill("Cold brew");
  await sheet.getByRole("button", { name: "ADD A DRINK", exact: true }).click();
  await expect.poll(() => getCaffeineDrinks().drinks.at(-1)).toBe("Cold brew");
  await sheet.getByRole("button", { name: "Rename Soda", exact: true }).click();
  await sheet.getByRole("textbox", { name: "New name for Soda" }).fill("Cola");
  await sheet.getByRole("button", { name: "SAVE", exact: true }).click();
  await expect.poll(() => getCaffeineDrinks().drinks.includes("Cola")).toBe(true);
  await expect.element(sheet.getByRole("button", { name: "Cola", exact: true })).toBeVisible();
  await sheet.getByRole("button", { name: "UNDO", exact: true }).click();
  await expect.poll(() => getCaffeineDrinks().drinks.includes("Soda")).toBe(true);
});

it("ROUTE's card: tonight's drinks, the after-cut-off fact, REMOVE and UNDO; the cut-off never moves", async () => {
  await page.viewport(320, 900);
  const before = await getCaffeineCutoffView();
  await logCaffeine(dayId, "Coffee");
  await logCaffeine(dayId, "Energy shot", new Date(2026, 9, 14, 2, 10).toISOString());
  const screen = await render(<CaffeineCutoff />);
  const card = screen.container as HTMLElement;
  await expect.element(screen.getByText("Tonight: Coffee 22:15 · Energy shot 02:10", { exact: true })).toBeVisible();
  await expect.element(screen.getByText("· after your 00:00 cut-off")).toBeVisible();
  expect(card.textContent).toContain("BEYOND records only the drinks you log, and doesn't use them to set your cut-off.");
  expect(card.querySelectorAll("[data-caffeine-tonight] li")[0]!.textContent).not.toContain("cut-off");
  noSideways(card);
  const r = await axe.run(card, { runOnly: ["wcag2a", "wcag2aa"], rules: { "color-contrast": { enabled: false } } });
  expect(r.violations.map((v) => v.id)).toEqual([]);
  await screen.getByRole("button", { name: "Remove Energy shot at 02:10", exact: true }).click();
  await expect.element(screen.getByText("Tonight: Coffee 22:15", { exact: true })).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "UNDO", exact: true }));
  await expect.element(screen.getByText("Tonight: Coffee 22:15 · Energy shot 02:10", { exact: true })).toBeVisible();
  expect(await getCaffeineCutoffView()).toEqual(before);
});

it("TIME moves a drink across the night with the log-time editor, with UNDO", async () => {
  await page.viewport(320, 900);
  vi.setSystemTime(new Date(2026, 9, 13, 17, 30));
  await logCaffeine(dayId, "Coffee");
  vi.setSystemTime(new Date(2026, 9, 14, 9));
  const screen = await render(<CaffeineCutoff />);
  await screen.getByRole("button", { name: "Change the time of Coffee, now 17:30", exact: true }).click();
  await screen.getByLabelText("New time for Coffee").fill("08:00");
  await screen.getByRole("button", { name: "SAVE TIME", exact: true }).click();
  // 08:00 is the next morning, inside the same lived day (16:30 to 16:30).
  await expect.poll(async () => (await getCaffeineOnDay(dayId))[0]!.at).toBe(new Date(2026, 9, 14, 8).toISOString());
  await screen.getByRole("button", { name: "UNDO", exact: true }).click();
  await expect.poll(async () => (await getCaffeineOnDay(dayId))[0]!.at).toBe(new Date(2026, 9, 13, 17, 30).toISOString());
});

it("ROUTE's card holds his list and the LOG switch, so hiding CAFFEINE from LOG can be taken back", async () => {
  await page.viewport(320, 900);
  const screen = await render(<CaffeineCutoff />);
  await screen.getByText("YOUR DRINKS", { exact: true }).click();
  const box = screen.getByRole("checkbox", { name: "Show CAFFEINE in LOG" });
  await box.click();
  await expect.poll(() => getCaffeineDrinks().showInLog).toBe(false);
  await box.click();
  await expect.poll(() => getCaffeineDrinks().showInLog).toBe(true);
  await screen.getByRole("textbox", { name: "New drink" }).fill("Matcha");
  await screen.getByRole("button", { name: "ADD A DRINK", exact: true }).click();
  await expect.poll(() => getCaffeineDrinks().drinks.includes("Matcha")).toBe(true);
  noSideways(screen.container as HTMLElement);
});
