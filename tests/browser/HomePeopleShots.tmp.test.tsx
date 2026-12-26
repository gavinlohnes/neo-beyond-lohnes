import { afterEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { HomePanel } from "../../src/ui/components/HomePanel";
import { PeoplePanel } from "../../src/ui/components/PeoplePanel";
import { addHomeItem } from "../../src/application/homeCommands";
import { addPersonDate } from "../../src/application/peopleCommands";

afterEach(async () => { await cleanup(); vi.useRealTimers(); });
const shout = (name: string, b64: string) => {
  for (let i = 0; i * 3000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 3000, (i + 1) * 3000)}`);
  console.log(`PSHOT|${name}|END|${b64.length}`);
};

it("temporary: 360 px shots of EDIT and REMOVE on Home and People", async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 9, 31, 17));
  await page.viewport(360, 800);
  await addHomeItem({ item: "Furnace filter", details: "16x25x1", repeat: { every: 3, unit: "MONTHS", firstDue: "2026-11-15" } });
  await addHomeItem({ item: "Gutters", details: "Front and back", repeat: { every: 6, unit: "MONTHS", firstDue: "2026-12-01" } });
  const home = await render(<HomePanel active />);
  await expect.element(home.getByRole("button", { name: "Edit Furnace filter", exact: true })).toBeVisible();
  shout("home-jobs-360", await page.screenshot({ save: false }));
  await home.getByRole("button", { name: "Edit Furnace filter", exact: true }).click();
  const form = home.getByRole("group", { name: "Edit Furnace filter" });
  await expect.element(form).toBeVisible();
  shout("home-job-edit-360", await page.screenshot({ save: false, element: document.querySelector<HTMLElement>("[data-home-job='Furnace filter']")! }));
  await form.getByRole("button", { name: "CANCEL" }).click();
  await home.getByRole("button", { name: "Remove Gutters", exact: true }).click();
  await expect.element(home.getByText("Removed: Gutters. It won't come round again.")).toBeVisible();
  shout("home-job-removed-360", await page.screenshot({ save: false }));
  await cleanup();
  await addPersonDate({ person: "Sam", occasion: "Birthday", month: 11, day: 14, note: "Likes gardening" });
  const people = await render(<PeoplePanel active />);
  await people.getByRole("button", { name: "Edit Sam's birthday", exact: true }).click();
  await expect.element(people.getByRole("group", { name: "Edit Sam's birthday" })).toBeVisible();
  shout("people-date-edit-360", await page.screenshot({ save: false }));
});
