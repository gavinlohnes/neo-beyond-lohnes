/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { App } from "../../src/app/App";
import { commandResult } from "./helpers/command";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { db } from "../../src/persistence/db";

/**
 * PR #228 exact-head review (34a17e4):
 *   R1 — a retained TRAIN must not keep a suggested default after a check-in
 *        elsewhere changes capacity; only an explicit operator choice survives.
 *   R2 — a Capture return origin belongs to that Capture visit only.
 */

const YELLOW = { energy: 2, stress: 2, mood: 3, soreness: 1, alcoholUrge: 0 } as const;
const GREEN = { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 } as const;

type Screen = Awaited<ReturnType<typeof render>>;
const tab = async (screen: Screen, name: "TODAY" | "TRAIN" | "DATA" | "MORE") => {
  const close = screen.getByRole("dialog").getByRole("button", { name: "CLOSE", exact: true });
  if (close.elements().length) await close.click();
  await screen.getByRole("button", { name, exact: true }).click();
};
/**
 * GRAYSON-TRAIN-LAYOUT-001: the choice reads from A · B · C (the pressed routine) and the Variant row's detail, worded as
 * the old summary line ("WORKOUT A · REDUCED").
 */
const shownChoice = () => {
  const picked = document.querySelector('.train-pick__opt[aria-pressed="true"]')?.textContent ?? "";
  const variant = [...document.querySelectorAll(".train-list__row")].find((r) => r.querySelector(".train-list__name")?.textContent === "Variant and why")
    ?.querySelector(".train-list__detail")?.textContent ?? "";
  return `WORKOUT ${picked}${variant && variant !== "STANDARD" ? ` · ${variant}` : ""}`;
};
const expectChoice = (text: string) => expect.poll(shownChoice).toBe(text);

beforeEach(async () => {
  await page.viewport(360, 800);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 13, 22));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  window.scrollTo(0, 0);
});

describe("R1 — retained TRAIN follows the current suggestion", () => {
  it("no check-in → TRAIN shows the default; a YELLOW check-in elsewhere → TRAIN suggests REDUCED", async () => {
    const day = await startDay();
    const screen = await render(<App />);
    await tab(screen, "TRAIN");
    await expect.element(screen.getByText("Check in for a suggested session.", { exact: true })).toBeVisible();
    await expectChoice("WORKOUT A");

    await tab(screen, "TODAY");
    await submitCheckIn(day.id, YELLOW);
    await tab(screen, "TRAIN");
    await expect.poll(() => screen.getByText("Check in for a suggested session.", { exact: true }).elements().length).toBe(0);
    await expectChoice("WORKOUT A · REDUCED");
    expect(await db.workoutSessions.count()).toBe(0);
  });

  it("the reverse: REDUCED at YELLOW becomes STANDARD after a GREEN check-in", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, YELLOW);
    const screen = await render(<App />);
    await tab(screen, "TRAIN");
    await expectChoice("WORKOUT A · REDUCED");
    await tab(screen, "DATA");
    await submitCheckIn(day.id, GREEN);
    await tab(screen, "TRAIN");
    await expectChoice("WORKOUT A");
  });

  it("an explicit variant and template choice survives a tab round trip and a new check-in", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, YELLOW);
    const screen = await render(<App />);
    await tab(screen, "TRAIN");
    await expectChoice("WORKOUT A · REDUCED");
    await screen.getByRole("group", { name: "Routine" }).getByRole("button", { name: "Workout B" }).click();
    await screen.getByRole("navigation", { name: "Training" }).getByRole("button", { name: /^Variant and why/ }).click();
    await screen.getByRole("button", { name: "STANDARD", exact: true }).click();
    await screen.getByRole("button", { name: "Back to TRAIN" }).click();
    await expectChoice("WORKOUT B");

    await tab(screen, "TODAY");
    await submitCheckIn(day.id, GREEN);
    await submitCheckIn(day.id, YELLOW);
    await tab(screen, "TRAIN");
    await expectChoice("WORKOUT B");
  });
});

describe("R2 — a Capture return does not outlive its visit", () => {
  it("MORE → CAPTURE, then leaving by primary nav: closing a new note on TODAY stays on TODAY", async () => {
    const screen = await render(<App />);
    await tab(screen, "MORE");
    await (await commandResult(screen, "NOTE")).click(); // FIELD-AUTHORITY-001: the old CAPTURE shortcut is the NOTE row.
    await expect.element(screen.getByRole("textbox", { name: "Capture a thought", exact: true })).toBeVisible();

    await tab(screen, "DATA");
    await tab(screen, "TODAY");
    await screen.getByRole("button", { name: "Open LOG", exact: true }).click();
    await screen.getByRole("dialog").getByRole("button", { name: "NOTE", exact: true }).click();
    await screen.getByRole("dialog").getByRole("button", { name: "CLOSE", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "Open LOG", exact: true })).toBeVisible();
    expect(document.getElementById("workspace-TODAY")?.hidden).toBe(false);
    expect(document.getElementById("workspace-COMMAND")?.hidden ?? true).toBe(true);
  });

  it("MORE → CAPTURE → CLOSE returns to COMMAND", async () => {
    const screen = await render(<App />);
    await tab(screen, "MORE");
    await (await commandResult(screen, "NOTE")).click(); // FIELD-AUTHORITY-001: the old CAPTURE shortcut is the NOTE row.
    await expect.element(screen.getByRole("textbox", { name: "Capture a thought", exact: true })).toBeVisible();
    await screen.getByRole("dialog").getByRole("button", { name: "CLOSE", exact: true }).click();
    await expect.poll(() => document.getElementById("workspace-COMMAND")?.hidden).toBe(false);
  });
});
