import { settleVisuals } from "./helpers/settleVisuals";
import { captureDesignSurface } from "./helpers/designAudit";
import { openTrainRow } from "./helpers/trainLayout";
/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { endDay, startDay, submitCheckIn } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { createCustomTemplateSet } from "../../src/application/customTemplateCommands";
import { saveTrainingProgramme } from "../../src/application/trainingProgramme";
import { buildSequenceProgramme, getProgrammeView } from "../../src/application/trainingProgrammeQueries";
import { getRemovedWorkouts, getTrainingHistory } from "../../src/application/trainHistoryQueries";
import { getPerformedSets } from "../../src/application/trainQueries";
import { WORKOUT_TEMPLATES } from "../../src/domain/workout/types";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { PAST_WORKOUT_DRAFT_KEY } from "../../src/ui/screens/train/PastWorkoutSheet";

/**
 * GRAYSON-OLD-RECORDS-001 L9c: LOG A PAST WORKOUT from History, and ADD EXERCISE on a past workout's record.
 * VITE_WALKTHROUGH_SHOTS=<dir> saves the PR screenshots. November 2026: the 16th is a Monday, the 17th a Tuesday.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const CHEST = "machine-chest-press";
const at = (day: number, hour: number, minute = 0) => new Date(2026, 10, day, hour, minute);

async function settle(ms = 120) { await new Promise<void>((r) => setTimeout(r, ms)); }
/** Tall enough for the whole sheet: an element capture is cut at the frame's height. */
async function shot(name: string, el: Element | null) {
  if (!SHOTS || !el) return;
  const width = Number(name.split("-")[0]) || 360;
  await page.viewport(width, 5000);
  await settle(250);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, element: el as HTMLElement });
  await page.viewport(width, 900);
}
async function axeClean(label: string, root: Element | null) {
  expect(root, label).not.toBeNull();
  await settleVisuals(root!);
  const r = await axe.run(root!, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), label).toEqual([]);
}
async function noOverflow(label: string, root: () => Element | null, name?: string) {
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 900);
    await settle();
    expect(document.documentElement.scrollWidth, `${label} at ${width}`).toBeLessThanOrEqual(width);
    for (const el of root()?.querySelectorAll("button, select, input") ?? []) {
      const box = el.getBoundingClientRect();
      if (box.width > 0) expect(box.right, `${label}: ${el.textContent || el.getAttribute("aria-label")} at ${width}`).toBeLessThanOrEqual(width);
    }
    if (name) await shot(`${width}-${name}`, root());
  }
  await page.viewport(360, 900);
}
const sheet = () => document.querySelector("[data-past-workout-sheet]");
/** Every blank weight in the sheet gets one (a blank weight is refused, as in the set fix). */
function fillWeights(weight = "100") {
  for (const input of sheet()?.querySelectorAll<HTMLInputElement>('input[aria-label$="weight in pounds"]') ?? []) {
    if (input.value !== "") continue;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, weight);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
}
const record = () => document.querySelector('[aria-labelledby="session-record-heading"]');

/** Monday's lived day ended; Tuesday's open; now Tuesday 22:00. With `workout`, a finished A on Monday 18:00–18:30. */
async function days(workout = false) {
  vi.setSystemTime(at(16, 16, 30));
  const mon = await startDay(at(16, 16, 30).toISOString());
  await submitCheckIn(mon.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  if (workout) {
    vi.setSystemTime(at(16, 18));
    const s = await startWorkout(mon.id, "A", "STANDARD", { overrideConfirmed: true });
    vi.setSystemTime(at(16, 18, 1)); await logSet(mon.id, s.id, CHEST, 1, 135, 10);
    vi.setSystemTime(at(16, 18, 30));
    await completeWorkout(mon.id, s.id, "STANDARD", "COMPLETED");
  }
  vi.setSystemTime(at(17, 16, 29));
  await endDay(mon.id);
  vi.setSystemTime(at(17, 16, 30));
  await startDay(at(17, 16, 30).toISOString());
  vi.setSystemTime(at(17, 22));
}
async function openHistory() {
  const screen = await render(<TrainScreen />);
  await openTrainRow(screen, "History");
  await expect.element(screen.getByRole("button", { name: "LOG A PAST WORKOUT" })).toBeVisible();
  return screen;
}

beforeEach(async () => {
  await page.viewport(360, 900);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(17, 22));
  localStorage.clear();
});
afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
});

describe("GRAYSON-OLD-RECORDS-001 L9c log a past workout", () => {
  it("logs a past A on Monday from History, shows it logged later, and UNDO takes it back", async () => {
    await days();
    const screen = await openHistory();
    await screen.getByRole("button", { name: "LOG A PAST WORKOUT" }).click();
    await expect.element(screen.getByRole("heading", { name: "Log a past workout" })).toBeVisible();
    await expect.poll(() => (document.activeElement as HTMLElement).textContent).toBe("Log a past workout");
    // A, prefilled: one group per exercise of A.
    await expect.poll(() => sheet()?.querySelectorAll(".past-workout__exercise").length).toBe(WORKOUT_TEMPLATES.A!.exercises.length);
    await captureDesignSurface("TRAIN · log a past workout");
    await axeClean("past workout sheet", sheet());
    await noOverflow("past workout sheet", sheet, "past-workout");

    await screen.getByRole("combobox", { name: "Day" }).selectOptions("Mon, Nov 16");
    // P-TIME FP-T1 in TRAIN: Start and End are the typed 24-hour box, not the phone's AM/PM wheel.
    expect(sheet()!.querySelector('input[type="time"]')).toBeNull();
    expect((screen.getByLabelText("Start").element() as HTMLInputElement).inputMode).toBe("numeric");
    await screen.getByLabelText("Start").fill("19:00");
    await screen.getByLabelText("End").fill("19:50");
    await screen.getByRole("spinbutton", { name: "Machine Chest Press, set 1, weight in pounds" }).fill("140");
    // Trim to one exercise: remove all but the chest press.
    for (const ex of WORKOUT_TEMPLATES.A!.exercises.filter((e) => e.exerciseId !== CHEST)) {
      await screen.getByRole("button", { name: `Remove ${ex.name}` }).click();
    }
    // A blank weight is refused, never saved as 0.
    await screen.getByRole("button", { name: "SAVE" }).click();
    await expect.element(screen.getByRole("alert")).toHaveTextContent("Machine Chest Press, set 2: enter the weight (0 for bodyweight).");
    fillWeights();
    // Set 1 was a warm-up.
    await screen.getByRole("group", { name: "Machine Chest Press, set 1: set type" }).getByRole("radio", { name: "Warm-up" }).click();
    await shot("360-past-workout-filled", sheet());
    await screen.getByRole("button", { name: "SAVE" }).click();
    await expect.element(screen.getByText("Workout logged for Mon, Nov 16.")).toBeVisible();
    const sets = (await getPerformedSets((await getTrainingHistory())[0]!.id)).sort((a, b) => a.setNumber - b.setNumber);
    expect(sets.length).toBeGreaterThan(1);
    expect(sets.map((x) => [x.weight, x.setKind ?? "WORKING"])).toEqual([[140, "WARMUP"], ...sets.slice(1).map(() => [100, "WORKING"])]);
    await expect.element(screen.getByText(/· logged later$/)).toBeVisible();
    expect((await getTrainingHistory())[0]).toMatchObject({ loggedLater: true, startedAt: at(16, 19).toISOString() });
    await shot("360-past-workout-logged", document.querySelector('[aria-labelledby="training-history-heading"]'));

    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.poll(async () => (await getTrainingHistory()).length).toBe(0);
    // FP-T6: UNDO takes it back cleanly: it isn't kept under Removed workouts with PUT IT BACK.
    expect(await getRemovedWorkouts()).toEqual([]);
    await expect.poll(() => document.querySelector(".workout-fix-removed")).toBeNull();
  });

  it("refuses a workout that overlaps another, in one sentence, and writes nothing", async () => {
    await days(true);
    const screen = await openHistory();
    await screen.getByRole("button", { name: "LOG A PAST WORKOUT" }).click();
    await expect.poll(() => sheet()?.querySelectorAll(".past-workout__exercise").length).toBeGreaterThan(0);
    await screen.getByRole("combobox", { name: "Day" }).selectOptions("Mon, Nov 16");
    await screen.getByLabelText("Start").fill("18:15");
    await screen.getByLabelText("End").fill("19:00");
    fillWeights();
    await screen.getByRole("button", { name: "SAVE" }).click();
    await expect.element(screen.getByRole("alert")).toHaveTextContent("It overlaps your workout from 18:00 to 18:30. Choose other times.");
    expect((await getTrainingHistory()).length).toBe(1);
  });

  it("ADD EXERCISE on a past workout: picks from the library, adds its set, and UNDO takes it out", async () => {
    await days(true);
    const screen = await openHistory();
    await screen.getByRole("list").getByRole("button").first().click();
    await expect.element(screen.getByRole("button", { name: "ADD EXERCISE" })).toBeVisible();
    await screen.getByRole("button", { name: "ADD EXERCISE" }).click();
    await screen.getByRole("searchbox", { name: "Search" }).fill("chest dip");
    await screen.getByRole("button", { name: /^Chest Dip/ }).first().click();
    await expect.element(screen.getByRole("heading", { name: "Add a set to Chest Dip" })).toBeVisible();
    // A bodyweight exercise starts at 0 lb (0 means bodyweight), so it saves without typing a weight (phone check,
    // 2026-12-13). A cleared weight is still refused, never saved as 0.
    await expect.element(screen.getByRole("spinbutton", { name: "Weight (lb)" })).toHaveValue(0);
    await screen.getByRole("spinbutton", { name: "Reps" }).fill("12");
    await screen.getByRole("spinbutton", { name: "Weight (lb)" }).fill("");
    await screen.getByRole("button", { name: "SAVE" }).click();
    await expect.element(screen.getByRole("alert")).toHaveTextContent("Weight must be 0 or more.");
    await screen.getByRole("spinbutton", { name: "Weight (lb)" }).fill("0");
    await screen.getByRole("button", { name: "SAVE" }).click();
    await expect.element(screen.getByText("Added: 0 lb × 12.")).toBeVisible();
    await expect.poll(() => (document.activeElement as HTMLElement).textContent).toBe("ADD EXERCISE");
    await expect.element(screen.getByRole("heading", { name: "Chest Dip" })).toBeVisible();
    await shot("360-added-exercise", record());
    await axeClean("record with added exercise", record());
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.poll(() => record()?.textContent?.includes("Chest Dip")).toBe(false);
  });

  it("LOG A PAST WORKOUT: a bodyweight exercise added to an empty workout starts at 0 lb and saves without a weight typed", async () => {
    await days();
    const screen = await openHistory();
    await screen.getByRole("button", { name: "LOG A PAST WORKOUT" }).click();
    await screen.getByRole("combobox", { name: "Routine" }).selectOptions("Empty");
    await screen.getByRole("combobox", { name: "Day" }).selectOptions("Mon, Nov 16");
    await screen.getByLabelText("Start").fill("19:00");
    await screen.getByLabelText("End").fill("19:30");
    await screen.getByRole("button", { name: "ADD EXERCISE" }).click();
    await screen.getByRole("searchbox", { name: "Search" }).fill("chest dip");
    await screen.getByRole("button", { name: /^Chest Dip/ }).first().click();
    await expect.element(screen.getByRole("spinbutton", { name: "Chest Dip, set 1, weight in pounds" })).toHaveValue(0);
    await screen.getByRole("button", { name: "SAVE" }).click();
    await expect.element(screen.getByText("Workout logged for Mon, Nov 16.")).toBeVisible();
    const sets = await getPerformedSets((await getTrainingHistory())[0]!.id);
    expect(sets.map((x) => [x.exerciseId, x.weight])).toEqual([["lib-dip", 0]]);
  });

  it("A, B, C: logging a past A offers KEEP A NEXT by default and keeps it", async () => {
    vi.setSystemTime(at(16, 12));
    const templates = await createCustomTemplateSet(["A", "B", "C"].map((key) => ({ name: `Synthetic ${key}`, exercises: WORKOUT_TEMPLATES[key]!.exercises })));
    await saveTrainingProgramme(buildSequenceProgramme([templates[0]!.id, templates[1]!.id, templates[2]!.id], templates), null);
    await days();
    const screen = await openHistory();
    await screen.getByRole("button", { name: "LOG A PAST WORKOUT" }).click();
    await screen.getByRole("combobox", { name: "Routine" }).selectOptions(templates[0]!.id);
    await expect.element(screen.getByText("Next is A. Logging this would make it B.")).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "KEEP A NEXT" })).toHaveAttribute("aria-pressed", "true");
    await axeClean("next-workout choice", sheet());
    await shot("360-past-workout-keep-next", document.querySelector(".workout-fix__next"));
    await screen.getByRole("combobox", { name: "Day" }).selectOptions("Mon, Nov 16");
    await screen.getByLabelText("Start").fill("19:00");
    await screen.getByLabelText("End").fill("19:50");
    fillWeights();
    await screen.getByRole("button", { name: "SAVE" }).click();
    await expect.element(screen.getByText("Workout logged for Mon, Nov 16. A is still next.")).toBeVisible();
    expect((await getProgrammeView()).sequence?.nextMember?.key).toBe("A");
  });
});

describe("GRAYSON-POLISH-001 FP-T2 to FP-T5: the past-workout form", () => {
  const weightBox = (screen: Awaited<ReturnType<typeof render>>, n: number) => screen.getByRole("spinbutton", { name: `Machine Chest Press, set ${n}, weight in pounds` });
  const repsBox = (screen: Awaited<ReturnType<typeof render>>, n: number) => screen.getByRole("spinbutton", { name: `Machine Chest Press, set ${n}, reps` });
  async function trimToChest(screen: Awaited<ReturnType<typeof render>>) {
    for (const ex of WORKOUT_TEMPLATES.A!.exercises.filter((e) => e.exerciseId !== CHEST)) await screen.getByRole("button", { name: `Remove ${ex.name}` }).click();
  }

  it("starts on his next routine at his usual hour, shows last time as grey hints, and a blank box saves its hint", async () => {
    await days(true); // A on Monday 18:00 to 18:30, chest press 135 × 10
    const screen = await openHistory();
    await screen.getByRole("button", { name: "LOG A PAST WORKOUT" }).click();
    await expect.element(screen.getByRole("combobox", { name: "Routine" })).toHaveValue("B");
    await expect.element(screen.getByLabelText("Start")).toHaveValue("18:00");
    await expect.element(screen.getByLabelText("End")).toHaveValue("18:30");
    await expect.element(screen.getByText("Length: 30 min", { exact: true })).toBeVisible();

    await screen.getByRole("combobox", { name: "Routine" }).selectOptions("A");
    await expect.element(weightBox(screen, 1)).toHaveValue(null);
    await expect.element(weightBox(screen, 1)).toHaveAttribute("placeholder", "135");
    await expect.element(repsBox(screen, 1)).toHaveAttribute("placeholder", "10");
    // SAVE stays in reach while he scrolls the sets.
    expect(getComputedStyle(document.querySelector(".past-workout__foot")!).position).toBe("sticky");
    await axeClean("past workout with hints", sheet());

    await trimToChest(screen);
    await repsBox(screen, 2).fill("8");
    await screen.getByRole("combobox", { name: "Day" }).selectOptions("Mon, Nov 16");
    await screen.getByLabelText("Start").fill("19:00");
    await screen.getByLabelText("End").fill("19:30");
    await shot("360-past-workout-hints", sheet());
    await screen.getByRole("button", { name: "SAVE" }).click();
    await expect.element(screen.getByText("Workout logged for Mon, Nov 16.")).toBeVisible();
    const logged = (await getTrainingHistory()).find((x) => x.startedAt === at(16, 19).toISOString())!;
    const sets = (await getPerformedSets(logged.id)).sort((a, b) => a.setNumber - b.setNumber);
    expect(sets.map((x) => [x.weight, x.reps])).toEqual(sets.map((x) => [135, x.setNumber === 2 ? 8 : 10]));
    expect(localStorage.getItem(PAST_WORKOUT_DRAFT_KEY)).toBeNull();
  });

  it("an end before the start shows the length and asks before saving past 4 hours", async () => {
    await days();
    const screen = await openHistory();
    await screen.getByRole("button", { name: "LOG A PAST WORKOUT" }).click();
    await expect.poll(() => sheet()?.querySelectorAll(".past-workout__exercise").length).toBeGreaterThan(0);
    await screen.getByRole("combobox", { name: "Day" }).selectOptions("Mon, Nov 16");
    await screen.getByLabelText("Start").fill("19:00");
    await screen.getByLabelText("End").fill("17:00");
    await expect.element(screen.getByText("Length: 22 h. The end is before the start, so it runs past midnight.")).toBeVisible();
    fillWeights();
    await screen.getByRole("button", { name: "SAVE" }).click();
    await expect.element(screen.getByText("That's 22 h. Save it anyway?")).toBeVisible();
    await axeClean("long workout ask", sheet());
    await shot("360-past-workout-long", document.querySelector(".past-workout__foot"));
    expect(await getTrainingHistory()).toEqual([]);
    await screen.getByRole("button", { name: "CHANGE TIMES" }).click();
    // A long day that doesn't cross midnight still asks, without the midnight sentence.
    await screen.getByLabelText("Start").fill("08:00");
    await screen.getByLabelText("End").fill("13:00");
    await expect.element(screen.getByText("Length: 5 h", { exact: true })).toBeVisible();
    expect(sheet()?.textContent).not.toContain("past midnight");
    await screen.getByRole("button", { name: "SAVE" }).click();
    await expect.element(screen.getByText("That's 5 h. Save it anyway?")).toBeVisible();
    await screen.getByRole("button", { name: "CHANGE TIMES" }).click();
    await screen.getByLabelText("Start").fill("19:00");
    await screen.getByLabelText("End").fill("20:10");
    await expect.element(screen.getByText("Length: 1 h 10 min", { exact: true })).toBeVisible();
    await screen.getByRole("button", { name: "SAVE" }).click();
    await expect.element(screen.getByText("Workout logged for Mon, Nov 16.")).toBeVisible();
  });

  it("the draft survives a reload, and CANCEL asks before throwing it away", async () => {
    await days();
    let screen = await openHistory();
    await screen.getByRole("button", { name: "LOG A PAST WORKOUT" }).click();
    await expect.poll(() => sheet()?.querySelectorAll(".past-workout__exercise").length).toBeGreaterThan(0);
    // Untouched, CANCEL just closes.
    await screen.getByRole("button", { name: "CANCEL" }).click();
    await expect.element(screen.getByRole("button", { name: "LOG A PAST WORKOUT" })).toBeVisible();
    expect(localStorage.getItem(PAST_WORKOUT_DRAFT_KEY)).toBeNull();

    await screen.getByRole("button", { name: "LOG A PAST WORKOUT" }).click();
    await expect.poll(() => sheet()?.querySelectorAll(".past-workout__exercise").length).toBeGreaterThan(0);
    await trimToChest(screen);
    await weightBox(screen, 1).fill("140");
    await screen.getByLabelText("Start").fill("19:15");
    await cleanup();

    screen = await openHistory();
    await screen.getByRole("button", { name: "LOG A PAST WORKOUT" }).click();
    await expect.element(weightBox(screen, 1)).toHaveValue(140);
    await expect.element(screen.getByLabelText("Start")).toHaveValue("19:15");
    expect(sheet()?.querySelectorAll(".past-workout__exercise").length).toBe(1);

    await screen.getByRole("button", { name: "CANCEL" }).click();
    await expect.element(screen.getByText("Throw away this workout? Nothing is saved.")).toBeVisible();
    await axeClean("throw away ask", sheet());
    await screen.getByRole("button", { name: "KEEP EDITING" }).click();
    await expect.element(weightBox(screen, 1)).toHaveValue(140);
    await screen.getByRole("button", { name: "CANCEL" }).click();
    await screen.getByRole("button", { name: "THROW AWAY" }).click();
    await expect.element(screen.getByRole("button", { name: "LOG A PAST WORKOUT" })).toBeVisible();
    expect(localStorage.getItem(PAST_WORKOUT_DRAFT_KEY)).toBeNull();
    await screen.getByRole("button", { name: "LOG A PAST WORKOUT" }).click();
    await expect.element(screen.getByLabelText("Start")).toHaveValue("18:00");
    await expect.poll(() => sheet()?.querySelectorAll(".past-workout__exercise").length).toBe(WORKOUT_TEMPLATES.A!.exercises.length);
  });
});
