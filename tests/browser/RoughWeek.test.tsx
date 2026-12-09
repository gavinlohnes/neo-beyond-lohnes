/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { listRoughWeeks, offerRoughWeekDraft } from "../../src/application/roughWeekQueries";
import { saveRoughWeek } from "../../src/application/roughWeekCommands";
import { defaultRoughWeek, lastCoveredDay } from "../../src/domain/workout/roughWeek";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { TrainingHistory } from "../../src/ui/screens/train/TrainingHistory";
import { WorkoutCall, useWorkoutCallQuestion } from "../../src/ui/screens/today/WorkoutCall";
import type { TonightState } from "../../src/application/tonightQueries";
import { act } from "react";

/**
 * GRAYSON-COMEBACK-001 Part B (L12): the brief's phone check in a real browser. TRAIN · Options · ROUGH WEEK; SLAMMED,
 * A WEEK, SHORT, PICK UP WHERE I WAS, SAVE. The start screen says "Rough week (slammed) until ..." and the next
 * workout is the short form; END IT NOW, then UNDO. 320 px and axe on the sheet and on the start screen with the line.
 * VITE_WALKTHROUGH_SHOTS=<dir> saves screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const GREEN = { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 } as const;
const settle = (ms = 120) => new Promise<void>((r) => setTimeout(r, ms));
// Wednesday 9 Dec 2026, 20:00: lived day Dec 9.
const at = (d: number, h = 20) => new Date(2026, 11, d, h, 0);
async function shot(name: string, el: Element | null) { if (SHOTS && el) await page.screenshot({ path: `${SHOTS}/${name}.png`, element: el as HTMLElement }); }
async function axeClean(label: string, root: Element) {
  const r = await axe.run(root, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), label).toEqual([]);
}
async function noOverflow(label: string, root: Element, name: string) {
  for (const width of [320, 360, 412]) {
    await page.viewport(width, SHOTS ? 1800 : 900); await settle();
    expect(document.documentElement.scrollWidth, `${label} at ${width}`).toBeLessThanOrEqual(width);
    await shot(`${width}-${name}`, root);
  }
  await page.viewport(360, 900);
}

beforeEach(async () => { await page.viewport(360, 900); localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(at(9)); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

describe("GRAYSON-COMEBACK-001 Part B a rough week on TRAIN", () => {
  it("Options · ROUGH WEEK: SLAMMED, A WEEK, SHORT, PICK UP, SAVE; the line and the short form; END IT NOW; UNDO", { timeout: 30_000 }, async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "OPTIONS" }).click();
    await screen.getByRole("button", { name: /^Rough week/ }).click();
    await expect.element(screen.getByRole("heading", { name: "Rough week" })).toHaveFocus();
    const sheet = () => document.querySelector("[data-rough-week-sheet]")!;
    await screen.getByRole("button", { name: "SLAMMED", exact: true }).click();
    // The reason's picks are already set: A WEEK, SHORT, PICK UP WHERE I WAS.
    await expect.element(screen.getByRole("button", { name: "A WEEK" })).toHaveAttribute("aria-pressed", "true");
    await expect.element(screen.getByRole("button", { name: "SHORT", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect.element(screen.getByRole("button", { name: "PICK UP WHERE I WAS" })).toHaveAttribute("aria-pressed", "true");
    await axeClean("sheet", sheet());
    await noOverflow("sheet", sheet(), "sheet");
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();

    await expect.element(screen.getByText("Rough week (slammed) until Tue. Short forms, then pick up where you were.")).toBeVisible();
    await expect.element(screen.getByText("Short form: two main lifts, same weight. That's enough to keep strength for a week.")).toBeVisible();
    await expect.element(screen.getByRole("button", { name: /2 exercises .* REDUCED/ })).toBeVisible();
    const line = () => document.querySelector("[data-rough-week-line]")!;
    const card = line().closest(".command-surface") ?? line().parentElement!;
    await axeClean("start screen with the line", card);
    await noOverflow("start screen", card, "start");
    expect(document.body.textContent).not.toMatch(/missed|behind|streak|back on track/i);

    await screen.getByRole("button", { name: "END IT NOW" }).click();
    await expect.element(screen.getByText("Rough week ended today.")).toBeVisible();
    expect(lastCoveredDay((await listRoughWeeks())[0]!.roughWeek)).toBeNull();
    await screen.getByRole("button", { name: "UNDO", exact: true }).click();
    await expect.element(screen.getByText(/^Rough week \(slammed\) until Tue/)).toBeVisible();
    expect(lastCoveredDay((await listRoughWeeks())[0]!.roughWeek)).toBe("2026-12-15");
  });

  it("SAVE then UNDO; SORE OR HURT asks where; TRAIN history changes and removes one, with UNDO", { timeout: 30_000 }, async () => {
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "OPTIONS" }).click();
    await screen.getByRole("button", { name: /^Rough week/ }).click();
    await screen.getByRole("button", { name: "SORE OR HURT" }).click();
    await expect.element(screen.getByRole("button", { name: "AROUND IT" })).toHaveAttribute("aria-pressed", "true");
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();
    await expect.element(screen.getByRole("alert")).toHaveTextContent("Pick the sore area on the body map.");
    expect(await listRoughWeeks()).toEqual([]);
    await screen.getByRole("button", { name: "CHEST" }).click();
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();
    await expect.element(screen.getByText("Rough week saved.")).toBeVisible();
    expect(await listRoughWeeks()).toHaveLength(1);
    await screen.getByRole("button", { name: "UNDO", exact: true }).click();
    await expect.poll(async () => (await listRoughWeeks()).length).toBe(0);
    await cleanup();

    await saveRoughWeek({ ...defaultRoughWeek("past", "SICK", "2026-12-09") });
    const history = await render(<TrainingHistory active customTemplates={[]} onClose={() => undefined} />);
    const section = history.getByRole("region", { name: "Rough weeks" });
    await expect.element(section.getByText(/^SICK · /)).toBeVisible();
    await axeClean("history", section.element());
    await section.getByRole("button", { name: "REMOVE" }).click();
    await expect.element(history.getByText("Rough week removed.")).toBeVisible();
    expect(await listRoughWeeks()).toEqual([]);
    await history.getByRole("button", { name: "UNDO", exact: true }).click();
    await expect.poll(async () => (await listRoughWeeks()).length).toBe(1);
  });

  it("Delta's card opens the sheet while TRAIN is already open, filled in; nothing saves until SAVE", { timeout: 30_000 }, async () => {
    const screen = await render(<TrainScreen active />);
    await expect.element(screen.getByRole("button", { name: "OPTIONS" })).toBeVisible();
    await act(async () => { offerRoughWeekDraft({ reason: "SICK", days: 3 }); });
    await expect.element(screen.getByRole("heading", { name: "Rough week" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "SICK", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect.element(screen.getByRole("button", { name: "3 DAYS" })).toHaveAttribute("aria-pressed", "true");
    expect(await listRoughWeeks()).toEqual([]);
  });

  it("TODAY's day-off row on a rough week's rest day (Gavin, 2026-12-09): no question, rest said plainly, START EMPTY kept", { timeout: 30_000 }, async () => {
    const day = await startDay();
    const open = vi.fn();
    const tonight: TonightState = { planned: undefined, trained: null, mealsLogged: 0, lastMealAt: null };
    function Card({ roughRest }: { roughRest: boolean }) {
      const question = useWorkoutCallQuestion(day.id, tonight);
      return <WorkoutCall phase="OFF" day={day} tonight={tonight} question={question} workoutLabel="A" minutes={{}} suggestedVariant="STANDARD"
        roughRest={roughRest} lastMainSleepMinutes={null} checkInLevel="GREEN" busy={false} onCheckIn={() => {}} onOpenTrain={open as never} onAnswered={() => {}} />;
    }
    const screen = await render(<Card roughRest />);
    await expect.element(screen.getByText("Rough week: rest today. A stays next.")).toBeVisible();
    expect(screen.getByRole("button", { name: /^START · A/ }).elements()).toHaveLength(0);
    await axeClean("TODAY rest row", document.querySelector(".workout-call")!);
    await screen.getByRole("button", { name: "START EMPTY" }).click();
    expect(open).toHaveBeenCalledWith("START_EMPTY");
    await screen.rerender(<Card roughRest={false} />);
    await expect.element(screen.getByText("A today?")).toBeVisible();
  });
});
