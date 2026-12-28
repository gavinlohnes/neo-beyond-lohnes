import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { FRICTION_KEY, getFrictionNotes } from "../../src/application/friction";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { LOG_HOLD_MS } from "../../src/ui/components/QuickLogRow";
import { readTravellingSettings } from "../../src/persistence/settingsTransfer";

/**
 * GRAYSON-FRICTION-001: hold +LOG on any tab, Friction, a few words, SAVE: it is on his list with the screen and time, with
 * a 5 s UNDO. YOU › Friction lists it, COPY ALL copies plain lines, REMOVE has an UNDO, and the list rides in the backup's
 * settings block. Nothing is sent anywhere. VITE_FRICTION_SHOTS=<dir> saves screenshots (inside the repo).
 */
const SHOTS = import.meta.env.VITE_FRICTION_SHOTS as string | undefined;
beforeEach(async () => {
  localStorage.removeItem(FRICTION_KEY);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 13, 16, 40));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  await startDay();
  vi.setSystemTime(new Date(2026, 9, 14, 4, 22));
  await page.viewport(360, 800);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.removeItem(FRICTION_KEY); });

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const logButton = () => document.querySelector<HTMLButtonElement>('.shell-nav [aria-label="Open LOG"]')!;
function pointer(type: string) {
  logButton().dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerType: "touch", isPrimary: true, relatedTarget: document.body }));
}
async function hold() { pointer("pointerdown"); await wait(LOG_HOLD_MS + 150); pointer("pointerup"); logButton().click(); }

it("hold +LOG, Friction, a few words: saved with the screen, UNDO removes it; YOU › Friction copies and removes with UNDO", async () => {
  const screen = await render(<App />);
  if (document.querySelector(".shift-change")) await screen.getByRole("button", { name: "CONTINUE", exact: true }).click();
  await expect.poll(() => logButton()).toBeTruthy();

  for (const width of [412, 360, 320]) {
    await page.viewport(width, 800);
    await hold();
    const row = screen.getByRole("group", { name: "Quick log", exact: true });
    await expect.element(row.getByRole("button", { name: "Friction", exact: true })).toBeVisible();
    for (const b of row.element().querySelectorAll<HTMLElement>("button")) expect(b.scrollWidth, `${width}px: ${b.textContent}`).toBeLessThanOrEqual(b.clientWidth + 1);
    if (SHOTS && width === 360) await page.screenshot({ path: `${SHOTS}/friction-hold-row-360.png` });
    await userEvent.keyboard("{Escape}");
    await expect.poll(() => screen.getByRole("group", { name: "Quick log" }).elements().length).toBe(0);
  }
  await page.viewport(360, 800);

  await hold();
  await screen.getByRole("button", { name: "Friction", exact: true }).click();
  const sheet = screen.getByRole("dialog", { name: "FRICTION" });
  await expect.element(sheet).toBeVisible();
  await expect.element(sheet.getByRole("button", { name: "SAVE" })).toBeDisabled();
  await expect.element(sheet.getByText(/On TODAY/)).toBeVisible();
  await sheet.getByLabelText("What got in your way?").fill("Two taps to log water after a call");
  expect((await axe.run(sheet.element(), { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/friction-sheet-360.png` });
  await sheet.getByRole("button", { name: "SAVE" }).click();
  await expect.element(screen.getByText("Friction noted · TODAY")).toBeVisible();
  expect(getFrictionNotes().map((n) => [n.screen, n.words])).toEqual([["TODAY", "Two taps to log water after a call"]]);
  // It travels in the backup's settings block, like his other lists.
  expect(readTravellingSettings().values[FRICTION_KEY]).toContain("Two taps to log water");
  await screen.getByRole("button", { name: "UNDO", exact: true }).click();
  await expect.element(screen.getByText("Friction note removed.")).toBeVisible();
  expect(getFrictionNotes()).toEqual([]);

  // Two more, then YOU › Friction.
  for (const words of ["Meal search forgets my brand", "Timer hides behind the keyboard"]) {
    await hold();
    await screen.getByRole("button", { name: "Friction", exact: true }).click();
    await screen.getByRole("dialog", { name: "FRICTION" }).getByLabelText("What got in your way?").fill(words);
    await screen.getByRole("dialog", { name: "FRICTION" }).getByRole("button", { name: "SAVE" }).click();
  }
  await screen.getByRole("button", { name: "YOU", exact: true }).click();
  const search = () => screen.getByRole("textbox", { name: "Search everything", exact: true });
  if (!search().elements().length) await screen.getByRole("button", { name: "Search everything", exact: true }).click();
  await search().fill("friction");
  await screen.getByRole("button", { name: "Go: FRICTION What got in your way, in your words, to copy for the builders", exact: true }).click();
  await expect.element(screen.getByRole("heading", { name: "YOU // FRICTION", exact: true })).toBeVisible();
  const list = screen.getByRole("list", { name: "Friction notes" });
  await expect.element(list).toBeVisible();
  expect([...list.element().querySelectorAll(".friction-list__words")].map((p) => p.textContent)).toEqual(["Timer hides behind the keyboard", "Meal search forgets my brand"]);
  const writes: string[] = [];
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => { writes.push(text); });
  await screen.getByRole("button", { name: "COPY ALL" }).click();
  await expect.element(screen.getByText("Copied 2 notes. Paste them where you like.")).toBeVisible();
  expect(writes[0]).toBe("- Oct 14 04:22 · TODAY: Meal search forgets my brand\n- Oct 14 04:22 · TODAY: Timer hides behind the keyboard");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/friction-list-360.png` });
  expect((await axe.run(document.querySelector("[data-friction-screen]")!, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
  await screen.getByRole("button", { name: "Remove: Meal search forgets my brand" }).click();
  expect(getFrictionNotes()).toHaveLength(1);
  await screen.getByText(/^Removed “Meal search/).element().parentElement!.querySelector<HTMLButtonElement>("button")!.click();
  await expect.poll(() => getFrictionNotes().length).toBe(2);
}, 90_000);
