import { afterEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { startDay } from "../../src/application/commands";
import { saveQuitHabit } from "../../src/application/quitCommands";
import { QuitTracker } from "../../src/ui/screens/body/QuitTracker";
import "../../src/ui/screens/more/operator.css";

afterEach(async () => { await cleanup(); vi.useRealTimers(); });
const shout = (name: string, b64: string) => {
  for (let i = 0; i * 3000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 3000, (i + 1) * 3000)}`);
  console.log(`PSHOT|${name}|END|${b64.length}`);
};

it("temporary: 360 px shots of BREATHE", async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 11, 9, 20));
  await page.viewport(360, 800);
  await saveQuitHabit({ name: "Smoking", ifThenPlans: { STRESS: "Walk outside" } });
  await startDay(new Date(2026, 11, 9, 17).toISOString());
  const screen = await render(<QuitTracker initiallyOpen />);
  await screen.getByRole("button", { name: "Log urge: Stress" }).click();
  await expect.element(screen.getByRole("button", { name: "BREATHE, a paced breathing guide" })).toBeVisible();
  shout("quit-breathe-first-360", await page.screenshot({ save: false, element: document.querySelector<HTMLElement>(".equipment-row")! }));
  await screen.getByRole("button", { name: "BREATHE, a paced breathing guide" }).click();
  const sheet = screen.getByRole("dialog", { name: "BREATHE" });
  vi.setSystemTime(new Date(2026, 11, 9, 20, 0, 3));
  await expect.element(sheet.getByText("4:57 left", { exact: true })).toBeVisible();
  shout("quit-breathe-guide-360", await page.screenshot({ save: false }));
  await sheet.getByRole("button", { name: "ADJUST", exact: true }).click();
  await expect.element(sheet.getByRole("button", { name: "RESET TO THE NHS PACE" })).toBeVisible();
  shout("quit-breathe-adjust-360", await page.screenshot({ save: false, element: sheet.element() as HTMLElement }));
});
