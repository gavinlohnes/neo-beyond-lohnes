import { afterEach, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { GymMode, type GymModeProps } from "../../src/ui/screens/train/GymMode";

/** #630 review: Gym mode keeps Delta (the pain stop included) in every state: set pending, exercise done, and every
 *  set logged. Exactly one Delta block and one pain stop in each. GRAYSON-TRAIN-LAYOUT-001: Gym Mode is the workout, so
 *  Delta's line sits under the set and the pain stop is its own quiet amber line at the bottom. */
afterEach(() => cleanup());
const noop = () => {};
const base: GymModeProps = {
  routineTitle: "WORKOUT A",
  exercise: { exerciseId: "ex-1", name: "Curl", sets: 2, repRangeLow: 8, repRangeHigh: 12, incrementLbs: 5 },
  exerciseIndex: 0, exerciseCount: 1, progress: { done: 0, total: 2 }, setNumber: 1, allComplete: false,
  weight: "20", reps: "10", ghost: undefined, exerciseUntouched: true, sessionExerciseIds: ["ex-1"],
  notice: null, busy: false, onAdjustWeight: noop, onAdjustReps: noop, onSetWeight: noop, onSetReps: noop, onLog: noop,
  onExit: noop, onNextExercise: noop, onSaveCue: async () => {}, nextLabel: null, onOpenList: noop, onOpenSheet: noop,
  delta: <p>DELTA Try 25 lb</p>,
  pain: <button type="button">PAIN OR SOMETHING WRONG</button>,
};

for (const [name, patch] of [["set pending", {}], ["exercise done", { setNumber: null }], ["every set logged", { setNumber: null, allComplete: true }]] as const) {
  it(`shows Delta once when ${name}`, async () => {
    const screen = await render(<GymMode {...base} {...patch} />);
    await expect.element(screen.getByRole("button", { name: "PAIN OR SOMETHING WRONG" })).toBeVisible();
    expect(screen.getByRole("button", { name: "PAIN OR SOMETHING WRONG" }).elements()).toHaveLength(1);
    expect(document.querySelectorAll(".gym-mode__delta")).toHaveLength(1);
  });
}
