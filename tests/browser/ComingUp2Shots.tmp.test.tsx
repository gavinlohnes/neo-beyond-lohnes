import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/fonts";
import "../../src/ui/screens/more/operator.css";
import "../../src/ui/cc/skin.css";
import { PlanTodayScreen } from "../../src/ui/screens/more/PlanTodayScreen";
import { PeoplePanel } from "../../src/ui/components/PeoplePanel";
import { createObligation } from "../../src/application/intentCommands";
import { addPersonDate } from "../../src/application/peopleCommands";
import { rememberFact } from "../../src/application/alfred/alfredMemory";

beforeEach(() => { try { localStorage.clear(); } catch { /* */ } vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 11, 1, 17)); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); });
async function shot(name: string, el: Element) {
  const b64 = await page.screenshot({ save: false, element: el });
  for (let i = 0; i * 60000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 60000, (i + 1) * 60000)}`);
  console.log(`PSHOT|${name}|END|${b64.length}`);
}
it("shots", async () => {
  await page.viewport(360, 900);
  await createObligation({ title: "Car registration", dueAt: "2026-12-07", leadDays: 7 });
  await addPersonDate({ person: "Sam", occasion: "Birthday", month: 12, day: 11, leadDays: 14 }, new Date(2026, 11, 1, 17));
  await rememberFact("Sam: gift idea, a record player", "PERSON", "PEOPLE");
  let screen = await render(<div className="screen more-operator"><PlanTodayScreen onOpen={() => {}} /></div>);
  const section = screen.getByRole("region", { name: "Coming up" });
  await expect.element(section.getByText("Coming up: due Mon, Dec 7")).toBeVisible();
  await shot("plans-coming-up-360", section.element());
  await screen.getByText("Date, Mission, repeat & estimate").click();
  await screen.getByLabelText("Due date (optional)").fill("2026-12-20");
  await shot("plans-task-show-early-360", screen.getByRole("group", { name: "Show it early" }).element());
  await cleanup();
  screen = await render(<PeoplePanel active />);
  await screen.getByText("New dates show early", { exact: true }).click();
  await screen.getByRole("group", { name: "New dates start at" }).getByRole("button", { name: "1 week" }).click();
  await expect.element(screen.getByText("New dates now start 1 week early.")).toBeVisible();
  await shot("people-start-value-360", screen.getByText("New dates show early", { exact: true }).element().closest("details")!);
}, 120_000);
