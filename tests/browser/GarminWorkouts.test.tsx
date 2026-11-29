import { expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import axe from "axe-core";
import { importWorkoutSnapshot } from "../../src/application/externalWorkouts";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { garminRun, garminWorkoutSnapshot } from "../helpers/syntheticGarminWorkouts";

for (const width of [320, 360, 412]) {
  it(`shows Garmin runs with and without distance at ${width}px`, async () => {
    const at = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString();
    await importWorkoutSnapshot(garminWorkoutSnapshot([
      garminRun("pace", at(90), at(60), 4500),
      { ...garminRun("no-pace", at(45), at(15), null), heartRateAvgBpm: null, heartRateMaxBpm: null },
    ]));
    await page.viewport(width, 900);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "PROGRESS", exact: true }).click();
    const runs = screen.getByRole("region", { name: "RUNS" });
    await expect.element(runs.getByText(/Garmin run · best/)).toBeVisible();
    await expect.element(runs.getByText(/2.80 mi/)).toBeVisible();
    await expect.element(runs.getByText(/Distance and pace unavailable/)).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    expect((await axe.run(runs.element())).violations).toEqual([]);
  });
}
