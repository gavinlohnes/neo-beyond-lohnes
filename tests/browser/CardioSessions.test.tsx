/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { startDay } from "../../src/application/commands";
import { getRunningHome } from "../../src/application/runningQueries";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { openTrainRow } from "./helpers/trainLayout";

/**
 * TDP-3, the brief's phone check: Workouts, START on "Incline walk", each part by its own words, done, in History; and
 * editing with UNDO and RESET. Only Date is faked. VITE_WALKTHROUGH_SHOTS=<dir> saves the PR's 360 px screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const settle = (ms = 150) => new Promise<void>((r) => setTimeout(r, ms));
async function check(label: string, selector: string) {
  const root = document.querySelector(selector)!;
  for (const width of [320, 412, 360]) {
    await page.viewport(width, SHOTS ? 3000 : 740);
    await settle();
    expect(document.documentElement.scrollWidth, `${label} at ${width}`).toBeLessThanOrEqual(width);
    const small = [...root.querySelectorAll<HTMLElement>("button")].filter((b) => b.checkVisibility() && b.getBoundingClientRect().height < 44).map((b) => b.textContent);
    expect(small, `${label} small targets at ${width}`).toEqual([]);
  }
  const r = await axe.run(root, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), label).toEqual([]);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/360-${label}.png`, element: root as HTMLElement });
  await page.viewport(360, 740);
}
let clock = 0;
const advance = (seconds: number) => { clock += seconds * 1000; vi.setSystemTime(clock); };

beforeEach(async () => {
  await page.viewport(360, 740);
  localStorage.clear();
  clock = new Date(2026, 11, 2, 20).getTime();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(clock);
  await startDay(new Date(2026, 11, 2, 16, 30).toISOString());
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

describe("TDP-3 cardio", () => {
  it("starts from its card, names each part, finishes, and shows in History and the week's line", async () => {
    const screen = await render(<TrainScreen />);
    await openTrainRow(screen, "Workouts");
    const card = screen.getByRole("button", { name: "Start Incline walk" });
    await expect.element(card).toBeVisible();
    await expect.element(card).toHaveClass("btn-primary");
    await check("cards", "[data-workout-card='cardio:incline-walk']");
    if (SHOTS) {
      await page.viewport(360, 2600); await settle();
      await page.screenshot({ path: `${SHOTS}/360-workouts.png`, element: document.querySelector(".workout-cards") as HTMLElement });
      await page.viewport(360, 740);
    }
    await card.click();
    await expect.element(screen.getByRole("heading", { name: "FLAT WALK" })).toBeVisible();
    advance(301);
    await expect.element(screen.getByRole("heading", { name: "INCLINE WALK" })).toBeVisible();
    await expect.element(screen.getByText("Incline walk · 30 min", { exact: true })).toBeVisible();
    await check("live", "[data-running-live]");
    advance(1500);
    await expect.element(screen.getByRole("heading", { name: "Incline walk done." })).toBeVisible();
    await expect.element(screen.getByText("This week. Cardio: 1 session · 30 min.")).toBeVisible();
    await expect.element(screen.getByRole("button", { name: /MOVE ON/ })).not.toBeInTheDocument();
    await check("finish", "[data-running-finish]");
    await screen.getByRole("button", { name: "DONE", exact: true }).click();
    await expect.element(screen.getByText("This week. Cardio: 1 session · 30 min.")).toBeVisible();
    await openTrainRow(screen, "History");
    const row = screen.getByRole("button", { name: /^Incline walk, Wed, Dec 2\. Completed · 30 min/ });
    await expect.element(row).toBeVisible();
    await check("history", "[data-cardio-history]");
    await row.click();
    await expect.element(screen.getByRole("heading", { name: "Correct Incline walk" })).toBeVisible();
  });

  it("edits a session's name, words and times, with UNDO and RESET", async () => {
    const screen = await render(<TrainScreen />);
    await openTrainRow(screen, "Workouts");
    await screen.getByRole("button", { name: "Edit Incline walk" }).click();
    await expect.element(screen.getByRole("heading", { name: "Edit Incline walk · 30 min" })).toHaveFocus();
    await expect.element(screen.getByRole("button", { name: "RESET THIS SESSION" })).not.toBeInTheDocument();
    await check("edit", "[data-cardio-editor]");
    await screen.getByLabelText("Name", { exact: true }).fill("Hill walk");
    await screen.getByLabelText("Part 2", { exact: true }).fill("Steep walk");
    await screen.getByRole("button", { name: "Part 2: 1 minute longer" }).click();
    await screen.getByRole("button", { name: "ADD A PART" }).click();
    await screen.getByRole("button", { name: "SAVE MY VERSION" }).click();
    await expect.element(screen.getByRole("alert")).toHaveTextContent("Give each part its words.");
    await screen.getByRole("button", { name: "Remove part 3" }).click();
    await screen.getByRole("button", { name: "SAVE MY VERSION" }).click();
    await expect.element(screen.getByRole("button", { name: "Start Hill walk" })).toBeVisible();
    expect((await getRunningHome()).cardio.plans[0]!.segments[1]).toEqual({ kind: "WALK", seconds: 1260, words: "Steep walk" });
    await expect.element(screen.getByRole("status").filter({ hasText: "Hill walk is saved." })).toBeVisible();
    await screen.getByRole("button", { name: "UNDO", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "Start Incline walk" })).toBeVisible();

    await screen.getByRole("button", { name: "Edit Rower intervals" }).click();
    await screen.getByLabelText("Name", { exact: true }).fill("Row");
    await screen.getByRole("button", { name: "SAVE MY VERSION" }).click();
    await screen.getByRole("button", { name: "Edit Row", exact: true }).click();
    await screen.getByRole("button", { name: "RESET THIS SESSION" }).click();
    await expect.element(screen.getByRole("button", { name: "Start Rower intervals" })).toBeVisible();
  });
});
