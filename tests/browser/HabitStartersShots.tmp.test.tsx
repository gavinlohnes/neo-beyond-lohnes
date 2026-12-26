import { afterEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { startDay } from "../../src/application/commands";
import { HabitsPanel } from "../../src/ui/components/HabitsPanel";
import "../../src/ui/screens/more/operator.css";

afterEach(() => { cleanup(); vi.useRealTimers(); });
const shout = (name: string, b64: string) => {
  for (let i = 0; i * 3000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 3000, (i + 1) * 3000)}`);
  console.log(`PSHOT|${name}|END|${b64.length}`);
};

it("temporary: 360 px shots of Add a habit's starters", async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 18, 20));
  await page.viewport(360, 800);
  await startDay(new Date(2026, 10, 18, 17).toISOString());
  const screen = await render(<HabitsPanel active />);
  await expect.element(screen.getByRole("group", { name: "Habit starters" })).toBeVisible();
  document.querySelector(".habits-create")!.scrollIntoView({ block: "start" });
  shout("habit-starters-360x800", await page.screenshot({ save: false }));
  await screen.getByRole("button", { name: /^Drink-free day/ }).click();
  await expect.element(screen.getByText("The NHS suggests at least 3 days off drinking a week.", { exact: true })).toBeVisible();
  document.querySelector(".habits-create")!.scrollIntoView({ block: "start" });
  shout("habit-starters-drink-free-360x800", await page.screenshot({ save: false }));
});
