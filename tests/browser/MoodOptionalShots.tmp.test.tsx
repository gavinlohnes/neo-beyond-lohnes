import { afterEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { startDay } from "../../src/application/commands";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import { todaySettled } from "./helpers/todaySettled";

afterEach(async () => { await cleanup(); vi.useRealTimers(); });
const shout = (name: string, b64: string) => {
  for (let i = 0; i * 3000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 3000, (i + 1) * 3000)}`);
  console.log(`PSHOT|${name}|END|${b64.length}`);
};

it("temporary: 360 px shots of the optional mood row (INSIDE-015)", async () => {
  vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
  vi.setSystemTime(new Date(2026, 11, 26, 19, 0));
  await page.viewport(360, 800);
  await startDay();
  const screen = await render(<TodayScreen />);
  await todaySettled();
  await screen.getByRole("button", { name: "CHECK IN", exact: true }).click();
  const sheet = screen.getByRole("dialog", { name: "CHECK IN", exact: true });
  for (const [field, n] of [["Energy", 3], ["Stress", 2], ["Soreness", 1], ["Alcohol urge", 0]] as const)
    await sheet.getByRole("group", { name: field, exact: true }).getByRole("button", { name: String(n), exact: true }).click();
  const mood = sheet.getByRole("group", { name: "Mood", exact: true }).element().closest("section")!;
  mood.scrollIntoView({ block: "center" });
  shout("check-in-mood-optional-360", await page.screenshot({ save: false }));
  const submit = sheet.getByRole("button", { name: "SUBMIT CHECK-IN" });
  await expect.element(submit).toBeEnabled();
  submit.element().scrollIntoView({ block: "center" });
  shout("check-in-submit-without-mood-360", await page.screenshot({ save: false }));
});
