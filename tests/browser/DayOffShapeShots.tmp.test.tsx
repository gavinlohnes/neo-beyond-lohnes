import { afterEach, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/global.css";
import "../../src/ui/styles/fonts";
import "../../src/ui/screens/today/lifeState.css";
import { DayOffShapeCard } from "../../src/ui/screens/today/DayOffShape";
import { deriveDayOffShape } from "../../src/application/dayOffShape";
afterEach(async () => { await cleanup(); localStorage.clear(); });
it("shots", async () => {
  await page.viewport(360, 900);
  const cases = [
    ["day-off-shape-360", { firstDayOffAfterRun: false, lastEnergy: 2, house: { id: "h", title: "Home: Furnace filter" }, training: { name: "Workout B" }, person: "Sam", sleep: null }],
    ["day-off-shape-run-over-360", { firstDayOffAfterRun: true, lastEnergy: null, house: { id: "h", title: "Home: Furnace filter" }, training: null, person: null, sleep: { start: 400, end: 880, basis: "" } }],
  ] as const;
  for (const [name, input] of cases) {
    const screen = await render(<div className="redesign-today screen"><DayOffShapeCard now={new Date()} firstDayOffAfterRun={input.firstDayOffAfterRun} contractPlanned={false} person={input.person} busy={false} onSaved={() => undefined} read={async () => deriveDayOffShape(input)} /></div>);
    await expect.element(screen.getByText("SHAPE TODAY? · optional")).toBeVisible();
    const card = screen.getByRole("region", { name: "Shape today" }).element();
    const b64 = await page.screenshot({ save: false, element: card });
    for (let i = 0; i * 60000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 60000, (i + 1) * 60000)}`);
    console.log(`PSHOT|${name}|END|${b64.length}`);
    await cleanup();
  }
});
