import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { PresenceContext } from "../../src/ui/presence";
import { App } from "../../src/app/App";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { createCustomTemplateSet } from "../../src/application/customTemplateCommands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { getPerformedSets } from "../../src/application/trainQueries";
import { getTrainingHistory } from "../../src/application/trainHistoryQueries";
import { saveTrainingProgramme } from "../../src/application/trainingProgramme";
import { buildSequenceProgramme } from "../../src/application/trainingProgrammeQueries";
import { saveRoutineEdit } from "../../src/application/routineEditCommands";
import { WORKOUT_TEMPLATES } from "../../src/domain/workout/types";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { openTrainRow } from "./helpers/trainLayout";

const shots = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const checkIn = { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 } as const;
const date = (day: number, minute = 0) => new Date(2026, 8, day, 17, minute);
const exercises = WORKOUT_TEMPLATES.A!.exercises.slice(0, 4).map((exercise) => ({ ...exercise, sets: 5, restSeconds: 90 }));
const seedRoutines = () => createCustomTemplateSet(["Upper A", "Upper B", "Upper C"].map((name) => ({ name, exercises })));

beforeEach(async () => {
  localStorage.clear();
  await page.viewport(360, 740);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(date(20));
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

async function shot(name: string) {
  if (!shots) return;
  await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
  await page.screenshot({ path: `${shots}/360-${name}.png` });
}

it("fits a real sequence and the check-in and Options above the fold, estimates time and re-reads routine rest edits", async () => {
  const routines = await seedRoutines();
  const ids = routines.map((routine) => routine.id) as [string, string, string];
  await saveTrainingProgramme(buildSequenceProgramme(ids, routines, ids[1]), null);
  const day = await startDay();
  const screen = await render(<App />);
  await screen.getByRole("button", { name: "TRAIN", exact: true }).click();
  await expect.element(screen.getByRole("heading", { name: "Workout B", exact: true })).toBeVisible();
  await expect.element(screen.getByRole("button", { name: /4 exercises · about 45 min/ })).toBeVisible();
  await expect.element(screen.getByText("Check in for a suggested session.")).toBeVisible();
  const options = screen.getByRole("button", { name: "OPTIONS", exact: true });
  await expect.element(options).toHaveAttribute("aria-expanded", "false");
  await expect.poll(() => options.element().getBoundingClientRect().bottom)
    .toBeLessThanOrEqual(document.querySelector(".shell-nav")!.getBoundingClientRect().top);
  await shot("no-check-in");

  for (const width of [320, 360, 412]) {
    await page.viewport(width, 740);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    expect((await axe.run(document.getElementById("workspace-TRAIN")!, { runOnly: ["wcag2a", "wcag2aa", "wcag21a"] })).violations).toEqual([]);
  }
  await page.viewport(360, 740);
  await openTrainRow(screen, "Routines");
  const programme = screen.getByRole("region", { name: "My programme" });
  await expect.element(programme.getByText(/Check in for a suggested session.*Start form: STANDARD/)).toBeVisible();
  await cleanup();
  await submitCheckIn(day.id, checkIn);
  const checked = await render(<TrainScreen />);
  await expect.element(checked.getByRole("button", { name: "START NEXT · B" })).toBeVisible();
  await shot("start");
  await checked.getByRole("button", { name: "OPTIONS", exact: true }).click();
  await shot("options");
  await openTrainRow(checked, "Routines");
  await saveRoutineEdit(ids[1], { exercises: exercises.map((exercise) => ({ ...exercise, restSeconds: 180 })) });
  await cleanup();
  const edited = await render(<TrainScreen />);
  await expect.element(edited.getByRole("button", { name: /4 exercises · about 65 min/ })).toBeVisible();
  await edited.getByRole("button", { name: "START NEXT · B" }).click();
  await edited.getByRole("button", { name: "EXIT", exact: true }).click();
  await expect.element(edited.getByRole("button", { name: "RESUME WORKOUT", exact: true })).toHaveClass("btn-primary");
  await shot("resume");
}, 30_000);

it("states the RESET suggestion when a checked-in day recommends against training", async () => {
  const routines = await seedRoutines();
  const ids = routines.map((routine) => routine.id) as [string, string, string];
  await saveTrainingProgramme(buildSequenceProgramme(ids, routines, ids[1]), null);
  const day = await startDay();
  await submitCheckIn(day.id, { ...checkIn, energy: 1 });
  const screen = await render(<TrainScreen />);
  await openTrainRow(screen, "Routines");
  await expect.element(screen.getByText(/Today's suggestion is RESET\. Start form: STANDARD\./)).toBeVisible();
});

it("keeps activation neutral before a programme exists", async () => {
  await seedRoutines();
  const screen = await render(<TrainScreen />);
  await openTrainRow(screen, "Routines");
  const activate = screen.getByRole("button", { name: "ACTIVATE A → B → C", exact: true });
  await expect.element(activate).toHaveClass("btn-secondary");
  if (shots) await page.screenshot({ path: `${shots}/360-programme.png`, element: screen.getByRole("region", { name: "My programme" }) });
});

it("shows the date and keeps eleven sets in a one-minute session with unrecorded time", async () => {
  vi.setSystemTime(date(1));
  const day = await startDay();
  await submitCheckIn(day.id, checkIn);
  const session = await startWorkout(day.id, "A", "STANDARD");
  let logged = 0;
  for (const exercise of WORKOUT_TEMPLATES.A!.exercises) {
    for (let set = 1; set <= exercise.sets && logged < 11; set++, logged++) {
      await logSet(day.id, session.id, exercise.exerciseId, set, 65, 10);
    }
  }
  vi.setSystemTime(date(1, 1));
  await completeWorkout(day.id, session.id, "STANDARD", "COMPLETED");
  vi.setSystemTime(date(20));
  const screen = await render(<TrainScreen />);
  await screen.getByRole("button", { name: "OPTIONS", exact: true }).click();
  await expect.element(screen.getByRole("button", { name: /History A · Sep 1/ })).toBeVisible();
  await openTrainRow(screen, "History");
  await expect.element(screen.getByText(/time not recorded · 11 working sets/)).toBeVisible();
  expect(await getPerformedSets(session.id)).toHaveLength(11);
  expect((await getTrainingHistory()).find((entry) => entry.id === session.id)?.durationMinutes).toBe(1);
  await shot("history");
});

it("shows only the picked routine's saved lift and presents one shift line", async () => {
  const routines = await seedRoutines();
  const ids = routines.map((routine) => routine.id) as [string, string, string];
  vi.setSystemTime(date(17));
  const day = await startDay();
  await submitCheckIn(day.id, checkIn);
  const session = await startWorkout(day.id, ids[1], "STANDARD");
  await logSet(day.id, session.id, exercises[0]!.exerciseId, 1, 120, 10);
  await logSet(day.id, session.id, exercises[0]!.exerciseId, 2, 135, 8);
  await completeWorkout(day.id, session.id, "STANDARD", "PARTIAL");
  await saveTrainingProgramme(buildSequenceProgramme(ids, routines, ids[1]), null);
  vi.setSystemTime(date(20));
  const screen = await render(
    <PresenceContext.Provider value={{
      presence: { mode: "ON SHIFT", when: "scheduled to 06:00", run: "scheduled: night 3 of 3 · next day off Mon", next: null },
      openToday: () => {},
    }}>
      <TrainScreen />
    </PresenceContext.Provider>,
  );
  await expect.element(screen.getByRole("heading", { name: "Workout B, after shift" })).toBeVisible();
  await expect.element(screen.getByText("Last B: 3 days ago, Machine Chest Press")).toBeVisible();
  await expect.element(screen.getByText("135 x 8", { exact: true })).toBeVisible();
  await expect.element(screen.getByText(exercises.map((exercise) => exercise.name).join(", "))).toBeVisible();
  expect(document.querySelector(".train-shift-line")?.textContent).toMatch(/ON SHIFT.*to 06:00, night 3 of 3/);
  expect(screen.getByText("ON SHIFT", { exact: true }).elements()).toHaveLength(1);
  const start = screen.getByRole("button", { name: "START NEXT · B" });
  await expect.element(start).toHaveClass("btn-primary");
  await expect.element(start).toBeEnabled();
  await shot("on-shift");
  await screen.getByRole("button", { name: "Workout A · Upper A" }).click();
  await expect.element(screen.getByRole("heading", { name: "Workout A, after shift" })).toBeVisible();
  expect(screen.getByText(/^Last [AB]:/).elements()).toHaveLength(0);
});
