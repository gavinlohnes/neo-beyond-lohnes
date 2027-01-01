import axe from "axe-core";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import "../../src/ui/styles/global.css";
import { HomePanel } from "../../src/ui/components/HomePanel";
import { addHomeItem } from "../../src/application/homeCommands";
import { db } from "../../src/persistence/db";

/** GRAYSON-HOME-STEPS-001: steps on a home job. Invented house details only. */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
beforeEach(async () => {
  await page.viewport(360, 800);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 31, 18));
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); await page.viewport(1280, 800); });
const add = (more: Partial<Parameters<typeof addHomeItem>[0]> = {}) => addHomeItem({ item: "Furnace filter", repeat: { every: 3, unit: "MONTHS", firstDue: "2027-01-04" }, steps: ["Switch it off", "Check the arrow", "Write the date on the frame"], ...more });
const open = async () => (await db.obligations.toArray()).find((o) => o.status === "OPEN")!;

it("he ticks as he goes, a second tap unticks, DONE ignores what's left, and the next one is unticked", async () => {
  await add();
  const screen = await render(<HomePanel active />);
  const step = (name: string) => screen.getByRole("checkbox", { name });
  await step("Switch it off").click();
  await expect.element(step("Switch it off")).toBeChecked();
  await expect.element(step("Switch it off")).toBeEnabled();
  await step("Check the arrow").click();
  await expect.poll(async () => (await open()).steps!.map((s) => !!s.done)).toEqual([true, true, false]);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/ticked-360.png` });
  await expect.element(step("Check the arrow")).toBeEnabled();
  await step("Check the arrow").click();
  await expect.element(step("Check the arrow")).not.toBeChecked();
  await expect.element(step("Check the arrow")).toBeEnabled();
  await screen.getByRole("button", { name: /^Mark done: Furnace filter|^Done: Furnace filter|^DONE/i }).first().click();
  expect(document.body.textContent).not.toMatch(/unticked step|unfinished|\d of \d/i);
  await screen.getByRole("button", { name: /^CONFIRM|^YES|^MARK DONE|^DONE/i }).first().click();
  await expect.poll(async () => (await open()).dueAt).toBe("2027-04-04");
  await expect.element(step("Switch it off")).not.toBeChecked();
});

it("steps typed on a new job save with it, and the box clears", async () => {
  const screen = await render(<HomePanel active />);
  await screen.getByLabelText("What").fill("CO detectors");
  await expect.element(screen.getByLabelText("Steps (optional), one per line")).not.toBeInTheDocument();
  await screen.getByLabelText("Repeat every (optional)").fill("1");
  await screen.getByLabelText("Next due").fill("2027-01-04");
  await screen.getByLabelText("Steps (optional), one per line").fill("Test each one\n\n  Swap the hall batteries ");
  await screen.getByRole("button", { name: "SAVE", exact: true }).click();
  await expect.element(screen.getByRole("checkbox", { name: "Swap the hall batteries" })).toBeVisible();
  expect((await open()).steps!.map((s) => s.text)).toEqual(["Test each one", "Swap the hall batteries"]);
});

it("MAKE THESE STEPS fills the box and saves nothing until SAVE CHANGES; UNDO takes the steps off", async () => {
  await add({ details: "Switch it off; check the arrow. Write the date.", steps: [] });
  const screen = await render(<HomePanel active />);
  await screen.getByRole("button", { name: "Edit Furnace filter" }).click();
  const box = screen.getByRole("group", { name: "Edit Furnace filter" }).getByRole("textbox", { name: /^Steps/ });
  await screen.getByRole("button", { name: "MAKE THESE STEPS" }).click();
  await expect.element(box).toHaveValue("Switch it off\nCheck the arrow\nWrite the date");
  await expect.element(screen.getByRole("button", { name: "MAKE THESE STEPS" })).not.toBeInTheDocument();
  expect(await open()).not.toHaveProperty("steps");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/edit-360.png` });
  await screen.getByRole("button", { name: "SAVE CHANGES" }).click();
  await expect.element(screen.getByRole("checkbox", { name: "Check the arrow" })).toBeVisible();
  expect((await open()).description).toBe("Switch it off; check the arrow. Write the date.");
  await screen.getByRole("button", { name: "UNDO" }).click();
  await expect.element(screen.getByText("Undone.")).toBeVisible();
  expect(await open()).not.toHaveProperty("steps");
});

it("ticking with EDIT open keeps what he typed, and SAVE CHANGES keeps the tick", async () => {
  await add();
  const screen = await render(<HomePanel active />);
  await screen.getByRole("button", { name: "Edit Furnace filter" }).click();
  const form = screen.getByRole("group", { name: "Edit Furnace filter" });
  await form.getByLabelText("What").fill("Filter");
  // The clock moves on, so the tick changes the job's updatedAt as it does on his phone.
  const before = (await open()).updatedAt;
  vi.setSystemTime(new Date(2026, 11, 31, 18, 5));
  await screen.getByRole("checkbox", { name: "Switch it off" }).click();
  await expect.poll(async () => (await open()).steps![0]!.done).toBe(true);
  expect((await open()).updatedAt).not.toBe(before);
  await expect.element(screen.getByRole("checkbox", { name: "Switch it off" })).toBeEnabled();
  await expect.element(form.getByLabelText("What")).toHaveValue("Filter");
  await screen.getByRole("button", { name: "SAVE CHANGES" }).click();
  await expect.poll(async () => (await open()).title).toBe("Home: Filter");
  expect((await open()).steps!.map((s) => !!s.done)).toEqual([true, false, false]);
});

it("UNDO of a steps-only change closes an EDIT form opened since, so the undone steps can't be saved back", async () => {
  await add();
  const screen = await render(<HomePanel active />);
  const edit = screen.getByRole("button", { name: "Edit Furnace filter" }), group = screen.getByRole("group", { name: "Edit Furnace filter" });
  await edit.click();
  await group.getByRole("textbox", { name: /^Steps/ }).fill("Something else");
  vi.setSystemTime(new Date(2026, 11, 31, 18, 5));
  await screen.getByRole("button", { name: "SAVE CHANGES" }).click();
  await expect.element(screen.getByRole("checkbox", { name: "Something else" })).toBeVisible();
  await edit.click();
  await expect.element(group).toBeVisible();
  vi.setSystemTime(new Date(2026, 11, 31, 18, 6));
  await screen.getByRole("button", { name: "UNDO" }).click();
  await expect.element(screen.getByRole("checkbox", { name: "Switch it off" })).toBeVisible();
  await expect.element(group).not.toBeInTheDocument();
  await edit.click();
  await expect.element(group.getByRole("textbox", { name: /^Steps/ })).toHaveValue("Switch it off\nCheck the arrow\nWrite the date on the frame");
});

it("a tick keeps the keyboard's place, and two fast taps end where he left it", async () => {
  await add();
  const screen = await render(<HomePanel active />);
  const box = screen.getByRole("checkbox", { name: "Switch it off" });
  await expect.element(box).toBeVisible();
  const input = box.element() as HTMLInputElement;
  input.focus(); input.click(); input.click(); input.click();
  await expect.poll(async () => (await open()).steps![0]!.done).toBe(true);
  await new Promise((resolve) => setTimeout(resolve, 200));
  await expect.element(box).toBeChecked();
  expect((await open()).steps![0]!.done).toBe(true);
  expect(document.activeElement).toBe(box.element());
});

it("12 long steps fit at 320, 360 and 412 px, 44 px each, with a clean axe; a 13th is refused in plain words", async () => {
  await add({ steps: Array.from({ length: 12 }, (_, i) => (i % 2 ? `Step ${i} ` : `${i}`).padEnd(80, i % 2 ? "two words " : "x").trim()) });
  const screen = await render(<HomePanel active />);
  await expect.poll(() => document.querySelectorAll(".home-step").length).toBe(12);
  await screen.getByRole("button", { name: "Edit Furnace filter" }).click();
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 800);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    for (const row of document.querySelectorAll(".home-step")) expect(row.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  }
  expect((await axe.run(document.body)).violations).toEqual([]);
  const form = screen.getByRole("group", { name: "Edit Furnace filter" });
  await form.getByRole("textbox", { name: /^Steps/ }).fill(Array.from({ length: 13 }, (_, i) => `Step ${i}`).join("\n"));
  await screen.getByRole("button", { name: "SAVE CHANGES" }).click();
  await expect.element(form.getByRole("alert")).toHaveTextContent("A job takes 12 steps at most. Nothing was saved.");
});
