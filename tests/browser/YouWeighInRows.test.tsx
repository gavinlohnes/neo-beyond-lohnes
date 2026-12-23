/**
 * Polish audit W6/W7 (YOU sprint, 2026-12-14): every weigh-in row carries its own DOESN'T COUNT and FIX, shows its
 * clock time, and the UNDO for a change sits by the row it changed.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { BodyScreen } from "../../src/ui/screens/body/BodyScreen";
import { db } from "../../src/persistence/db";
import { logBodyweight, startDay } from "../../src/application/commands";
import "../../src/ui/styles/global.css";
import { openWeightDetails } from "./helpers/dataReadings";

const clock = (day: number, hour = 19, minute = 0) => { const date = new Date(2026, 11, day, hour, minute); vi.setSystemTime(date); return date; };
const count = (type: string) => db.events.where("type").equals(type).count();

beforeEach(async () => { localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.clear(); });

it("W6: tonight's weigh-in row has DOESN'T COUNT without opening FIX, and UNDO shows under that row", async () => {
  clock(5, 19, 10);
  const day = await startDay();
  await logBodyweight(day.id, 182);
  const screen = await render(<BodyScreen />);
  await screen.getByRole("button", { name: "Open BODYWEIGHT", exact: true }).click();
  await screen.getByRole("button", { name: /SHOW TODAY'S ENTRIES \(1\)/ }).last().click();

  const skip = screen.getByRole("button", { name: "DOESN'T COUNT", exact: true }).last();
  await expect.element(skip).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "FIX", exact: true }).last()).toBeVisible();
  expect(screen.getByRole("spinbutton", { name: "Corrected weight (lbs)" }).elements()).toHaveLength(0);
  const row = skip.element().closest(".weight-weigh-in")!;

  await skip.click();
  await expect.element(screen.getByText("This weigh-in doesn't count.", { exact: true }).last()).toBeVisible();
  const undo = screen.getByRole("button", { name: "UNDO", exact: true }).last();
  expect(row.contains(undo.element())).toBe(true);
  await expect.element(screen.getByRole("button", { name: "COUNT IT", exact: true }).last()).toBeVisible();
  await expect.element(undo).toBeEnabled();
  await undo.click();
  await expect.element(screen.getByText("Undone.", { exact: true }).last()).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "DOESN'T COUNT", exact: true }).last()).toBeVisible();
});

it("W7: the Weigh-ins list shows each row's time, fixes an older weigh-in in place and keeps UNDO by the row", async () => {
  for (let n = 1; n <= 4; n++) {
    clock(n, 19, 5 * n);
    const day = await startDay();
    await logBodyweight(day.id, 200 + n);
  }
  clock(4, 21);
  const screen = await render(<App />);
  await screen.getByRole("button", { name: "YOU", exact: true }).click();
  await openWeightDetails();
  await screen.getByText("Weigh-ins", { exact: true }).click();

  const rows = () => [...document.querySelectorAll<HTMLLIElement>(".weight-weigh-ins li")];
  await expect.poll(() => rows().length).toBe(4);
  // Newest first, each with its own clock time.
  expect(rows()[0]!.querySelector("span")!.textContent).toMatch(/^204 lb · .+ · 19:20$/);
  expect(rows()[3]!.querySelector("span")!.textContent).toMatch(/^201 lb · .+ · 19:05$/);

  // FIX the oldest weigh-in (three nights ago).
  const oldest = rows()[3]!;
  (oldest.querySelector("button[aria-expanded]") as HTMLButtonElement).click();
  const field = screen.getByRole("spinbutton", { name: "Fixed weight (lbs)" });
  await expect.element(field).toHaveValue(201);
  await expect.element(field).toHaveAttribute("inputmode", "decimal");
  await field.fill("199.5");
  await screen.getByRole("button", { name: "SAVE", exact: true }).click();
  await expect.poll(() => count("BODYWEIGHT_LOG_CORRECTED")).toBe(1);
  await expect.poll(() => rows()[3]?.querySelector("span")?.textContent ?? "").toMatch(/^199\.5 lb · .+ · 19:05$/);
  expect(screen.getByRole("spinbutton", { name: "Fixed weight (lbs)" }).elements()).toHaveLength(0);

  // DOESN'T COUNT on a row puts UNDO inside that row.
  (rows()[1]!.querySelector("button") as HTMLButtonElement).click();
  await expect.poll(() => rows()[1]?.textContent ?? "").toContain("This weigh-in doesn't count.");
  const undoButton = () => rows()[1]?.querySelector<HTMLButtonElement>(".weight-weigh-in__notice button") ?? null;
  // UNDO is ready once the mark has saved.
  await expect.poll(() => undoButton()?.disabled).toBe(false);
  const undo = undoButton()!;
  expect(undo.textContent).toBe("UNDO");
  // Measure the settled button: getBoundingClientRect also counts a tap-scale transition that can still be finishing
  // here (it measured 43.99998 in CI), which isn't the target's size.
  for (const animation of document.getAnimations()) animation.finish();
  expect(undo.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  expect(document.querySelectorAll(".weight-weigh-in__notice")).toHaveLength(1);
  undo.click();
  await expect.poll(() => rows()[1]?.textContent ?? "").toContain("Undone.");

  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  // Rows fade in after UNDO; check contrast on the settled colors, not mid-fade.
  for (const animation of document.getAnimations()) animation.finish();
  expect((await axe.run(document.querySelector(".weight-weigh-ins")!, { runOnly: ["wcag2a", "wcag2aa"] })).violations).toEqual([]);
});
