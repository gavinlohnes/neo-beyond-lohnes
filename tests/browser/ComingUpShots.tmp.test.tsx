import { beforeEach as optionalToolFixture } from "vitest";
import { setHiddenFeature } from "../../src/ui/hiddenFeatures";
optionalToolFixture(() => { for (const feature of ["minimumDay", "smallSteps", "foodLookup"] as const) setHiddenFeature(feature, true); });
import { afterEach, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/fonts";
import { HomePanel } from "../../src/ui/components/HomePanel";
import { PeoplePanel } from "../../src/ui/components/PeoplePanel";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { createObligation } from "../../src/application/intentCommands";
import { formatLocalDate } from "../../src/engine/scheduledContext";
import { DailyControls as TodayScreen } from "../../src/ui/screens/today/TodayScreen";

afterEach(async () => { await cleanup(); });
async function shot(name: string, el: Element) {
  const b64 = await page.screenshot({ save: false, element: el });
  for (let i = 0; i * 60000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 60000, (i + 1) * 60000)}`);
  console.log(`PSHOT|${name}|END|${b64.length}`);
}
it("shots", async () => {
  await page.viewport(360, 800);
  const ten = new Date(); ten.setDate(ten.getDate() + 10);
  await createObligation({ title: "Ana's birthday", dueAt: formatLocalDate(ten), leadDays: 14, recurrence: { rrule: "FREQ=YEARLY" } });
  let screen = await render(<PeoplePanel active />);
  await screen.getByRole("textbox", { name: "Who" }).fill("Sam");
  await shot("people-show-early-360", screen.getByRole("group", { name: "Show it early" }).element());
  await shot("people-list-360", document.querySelector(".understanding-item")!);
  await cleanup();
  screen = await render(<HomePanel active />);
  await screen.getByRole("textbox", { name: "What" }).fill("Gutters");
  await screen.getByRole("spinbutton", { name: "Repeat every (optional)" }).fill("6");
  const early = screen.getByRole("group", { name: "Show it early" });
  await early.getByRole("button", { name: "Other" }).click();
  await early.getByRole("spinbutton", { name: "Days early (3 to 60)" }).fill("10");
  await shot("home-show-early-other-360", early.element());
  await cleanup();
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  screen = await render(<TodayScreen />);
  const row = screen.getByRole("button", { name: "Open COMMITMENT" });
  await expect.element(row).toBeVisible();
  await shot("today-coming-up-row-360", row.element());
  await row.click();
  await expect.element(screen.getByText(/^Coming up: due /)).toBeVisible();
  await shot("today-coming-up-open-360", screen.getByText(/^Coming up: due /).element().closest(".signal-row, .equipment-row")!);
}, 120_000);
