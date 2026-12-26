import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { startDay } from "../../src/application/commands";
import { logBreathing, saveQuitHabit } from "../../src/application/quitCommands";
import { db } from "../../src/persistence/db";
import { QuitTracker } from "../../src/ui/screens/body/QuitTracker";
import { HistoryScreen } from "../../src/ui/screens/history/HistoryScreen";
import { BREATHING_KEY } from "../../src/ui/screens/body/breathingPace";
import "../../src/ui/screens/more/operator.css";

/**
 * GRAYSON-QUIT-BREATHE-001: the brief's phone checks. Log an urge: BREATHE shows first, the guide counts 5 in and 5 out,
 * STOP at about a minute keeps one note and the tracker says so. ADJUST to 4 in, 6 out, for 2 minutes: it ends with
 * "2 minutes done." Under 30 seconds keeps nothing. History removes a note with UNDO.
 */
const start = new Date(2026, 11, 9, 20);
let now = start.getTime();
const advance = (ms: number) => { now += ms; vi.setSystemTime(new Date(now)); };
beforeEach(async () => {
  localStorage.removeItem(BREATHING_KEY);
  now = start.getTime();
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(start);
  await page.viewport(360, 800);
  await saveQuitHabit({ name: "Smoking", ifThenPlans: { STRESS: "Walk outside" } });
  await startDay(new Date(2026, 11, 9, 17).toISOString());
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.removeItem(BREATHING_KEY); });

const notes = () => db.events.where("type").equals("URGE_BREATHING_DONE").toArray();

it("QUIT-BREATHE-001: after an urge BREATHE is first; the guide counts 5 in, 5 out; STOP at a minute keeps one note", async () => {
  const screen = await render(<QuitTracker initiallyOpen />);
  await screen.getByRole("button", { name: "Log urge: Stress" }).click();
  const breathe = screen.getByRole("button", { name: "BREATHE, a paced breathing guide" });
  await expect.element(breathe).toBeVisible();
  // First: above his plan.
  const plan = document.querySelector('[aria-label="Your plan"]')!;
  expect(breathe.element().compareDocumentPosition(plan) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(document.querySelectorAll('button[aria-label="BREATHE, a paced breathing guide"]')).toHaveLength(1);

  await breathe.click();
  const sheet = screen.getByRole("dialog", { name: "BREATHE" });
  await expect.element(sheet.getByText("Breathe in", { exact: true })).toBeVisible();
  await expect.element(sheet.getByText("In through your nose, out through your mouth.", { exact: true })).toBeVisible();
  await expect.element(sheet.getByText("5:00 left", { exact: true })).toBeVisible();
  advance(6_000);
  await expect.element(sheet.getByText("Breathe out", { exact: true })).toBeVisible();
  advance(55_000);
  await expect.element(sheet.getByText("3:59 left", { exact: true })).toBeVisible();
  await sheet.getByRole("button", { name: "STOP", exact: true }).click();

  await expect.element(screen.getByText("Breathing used 1 time this week.", { exact: true })).toBeVisible();
  const kept = await notes();
  expect(kept).toHaveLength(1);
  expect(kept[0]!.payload).toMatchObject({ seconds: 61 });
  expect((kept[0]!.payload as { urgeEventId?: string }).urgeEventId).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/streak|slip|relapse|missed/i);
});

it("QUIT-BREATHE-001: ADJUST to 4 in, 6 out, for 2 minutes; the guide follows and ends with 2 minutes done", async () => {
  const screen = await render(<QuitTracker initiallyOpen />);
  // Without an urge, BREATHE is still there under the urge chips.
  await screen.getByRole("button", { name: "BREATHE, a paced breathing guide" }).click();
  const sheet = screen.getByRole("dialog", { name: "BREATHE" });
  await sheet.getByRole("button", { name: "ADJUST", exact: true }).click();
  await sheet.getByRole("combobox", { name: "Breathe in (seconds)" }).selectOptions("4");
  await sheet.getByRole("combobox", { name: "Breathe out (seconds)" }).selectOptions("6");
  await sheet.getByRole("combobox", { name: "How long (minutes)" }).selectOptions("2");
  await expect.element(sheet.getByText("2:00 left", { exact: true })).toBeVisible();
  advance(4_500);
  await expect.element(sheet.getByText("Breathe out", { exact: true })).toBeVisible();
  advance(116_000);
  await expect.element(sheet.getByText("2 minutes done.", { exact: true })).toBeVisible();
  expect(JSON.parse(localStorage.getItem(BREATHING_KEY)!)).toMatchObject({ inSeconds: 4, outSeconds: 6, minutes: 2 });
  await sheet.getByRole("button", { name: "DONE", exact: true }).click();
  await expect.element(screen.getByText("Breathing used 1 time this week.", { exact: true })).toBeVisible();
  expect((await notes()).map((e) => (e.payload as { seconds: number }).seconds)).toEqual([120]);
});

it("QUIT-BREATHE-001: STOP under 30 seconds keeps nothing", async () => {
  const screen = await render(<QuitTracker initiallyOpen />);
  await screen.getByRole("button", { name: "BREATHE, a paced breathing guide" }).click();
  const sheet = screen.getByRole("dialog", { name: "BREATHE" });
  advance(20_000);
  await expect.element(sheet.getByText("4:40 left", { exact: true })).toBeVisible();
  await sheet.getByRole("button", { name: "STOP", exact: true }).click();
  await expect.element(screen.getByRole("button", { name: "BREATHE, a paced breathing guide" })).toBeVisible();
  expect(await notes()).toHaveLength(0);
  expect(document.body.textContent).not.toContain("Breathing used");
});

it("QUIT-BREATHE-001: the sheet with ADJUST open fits 320 px, keeps 44 px targets and passes axe", async () => {
  await page.viewport(320, 800);
  const screen = await render(<QuitTracker initiallyOpen />);
  await screen.getByRole("button", { name: "BREATHE, a paced breathing guide" }).click();
  const sheet = screen.getByRole("dialog", { name: "BREATHE" });
  await sheet.getByRole("button", { name: "ADJUST", exact: true }).click();
  await expect.element(sheet.getByRole("button", { name: "RESET TO THE NHS PACE" })).toBeVisible();
  await expect.element(sheet.getByRole("checkbox", { name: "Buzz when it switches" })).not.toBeChecked();
  await expect.element(sheet.getByRole("checkbox", { name: "Show BREATHE first after an urge" })).toBeChecked();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
  for (const control of sheet.element().querySelectorAll<HTMLElement>(".breathing-guide button, .breathing-guide select, .breathing-guide__switch")) {
    expect(control.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  }
  expect((await axe.run(sheet.element())).violations).toEqual([]);
});

it("QUIT-BREATHE-001: History removes a breathing note with UNDO, and the removal keeps PUT IT BACK", async () => {
  const day = (await db.beyondDays.toArray())[0]!;
  await logBreathing(day.id, 90);
  const screen = await render(<HistoryScreen />);
  await screen.getByRole("button", { name: "SHOW" }).first().click();
  await expect.element(screen.getByText("Breathing guide used (1 min 30 s).")).toBeVisible();
  await screen.getByRole("button", { name: /^Remove the breathing note at/ }).click();
  await expect.element(screen.getByText("Breathing note removed.", { exact: true }).first()).toBeVisible();
  await expect.element(screen.getByRole("button", { name: /^Put back the entry removed at/ })).toBeVisible();
  await screen.getByRole("button", { name: "UNDO", exact: true }).click();
  await expect.element(screen.getByRole("button", { name: /^Remove the breathing note at/ })).toBeVisible();
  expect(await db.events.where("type").equals("LOG_VOID_UNDONE").count()).toBe(1);
});
