import axe from "axe-core";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import "../../src/ui/styles/global.css";
import { HomePanel } from "../../src/ui/components/HomePanel";
import { addHomeItem } from "../../src/application/homeCommands";
import { db } from "../../src/persistence/db";

/** GRAYSON-HOME-REST-001: REST UNTIL on a home job. Invented house details only. */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
beforeEach(async () => {
  await page.viewport(360, 800);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 31, 18));
  await addHomeItem({ item: "Mow the lawn", repeat: { every: 1, unit: "WEEKS", firstDue: "2027-01-02" } });
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); await page.viewport(1280, 800); });
const row = () => document.querySelector<HTMLElement>('[data-home-job="Mow the lawn"]')!;
const due = async () => (await db.obligations.toArray()).map((o) => o.dueAt);

it("SPRING moves it to its first date from Apr 1, says so, and UNDO brings it back", async () => {
  const screen = await render(<HomePanel active />);
  await screen.getByRole("button", { name: "Rest Mow the lawn" }).click();
  await expect.element(screen.getByRole("button", { name: "SPRING · Apr 1" })).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "FALL · Oct 1" })).toBeVisible();
  for (const width of [320, 360, 412]) { await page.viewport(width, 800); expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width); }
  await page.viewport(360, 800);
  expect((await axe.run(document.body)).violations).toEqual([]);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/rest-open-360.png` });
  await screen.getByRole("button", { name: "SPRING · Apr 1" }).click();
  await expect.element(screen.getByText("Mow the lawn: resting until Apr 1. Next one Apr 3.")).toBeVisible();
  await expect.poll(() => row()?.textContent ?? "").toContain("Apr 3 · in 93 days");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/rested-360.png` });
  await screen.getByRole("button", { name: "UNDO" }).click();
  await expect.element(screen.getByText("Undone.")).toBeVisible();
  expect(await due()).toEqual(["2027-01-02"]);
});

it("PICK A DATE rests until that day; CANCEL changes nothing; a day before it's due is explained", async () => {
  const screen = await render(<HomePanel active />);
  await screen.getByRole("button", { name: "Rest Mow the lawn" }).click();
  await screen.getByRole("button", { name: "CANCEL" }).click();
  expect(await due()).toEqual(["2027-01-02"]);
  await screen.getByRole("button", { name: "Rest Mow the lawn" }).click();
  await screen.getByRole("button", { name: "PICK A DATE" }).click();
  await expect.element(screen.getByRole("button", { name: "REST IT" })).toBeDisabled();
  await screen.getByLabelText("Not before").fill("2027-01-01");
  await screen.getByRole("button", { name: "REST IT" }).click();
  await expect.element(screen.getByRole("alert")).toHaveTextContent("It isn't due before then anyway. Nothing changed.");
  await screen.getByLabelText("Not before").fill("2027-02-13");
  await screen.getByRole("button", { name: "REST IT" }).click();
  await expect.element(screen.getByText("Mow the lawn: resting until Feb 13.")).toBeVisible();
  expect(await due()).toEqual(["2027-02-13"]);
});
