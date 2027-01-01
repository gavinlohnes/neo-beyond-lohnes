import axe from "axe-core";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import "../../src/ui/styles/global.css";
import { HomePanel } from "../../src/ui/components/HomePanel";
import { IntentScreen } from "../../src/ui/screens/more/IntentScreen";
import { CommitmentsCard } from "../../src/ui/screens/today/CommitmentsCard";
import { addHomeItem, repeatRule } from "../../src/application/homeCommands";
import { db } from "../../src/persistence/db";

/** GRAYSON-HOME-FROM-DONE-001: Next one counts from DUE DATE or WHEN I DO IT. Invented house details only. */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
beforeEach(async () => {
  await page.viewport(360, 800);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2027, 0, 24, 18));
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); await page.viewport(1280, 800); });
const row = (name: string) => document.querySelector<HTMLElement>(`[data-home-job="${name}"]`)!;
const openJobs = async () => (await db.obligations.toArray()).filter((o) => o.status === "OPEN");
const clean = async () => {
  for (const width of [320, 360, 412]) { await page.viewport(width, 800); expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width); }
  await page.viewport(360, 800);
  expect((await axe.run(document.body)).violations).toEqual([]);
};

it("set on the form, the confirm names the next date, and that is the date it makes", async () => {
  const screen = await render(<HomePanel active />);
  await screen.getByRole("textbox", { name: "What" }).fill("Furnace filter");
  await screen.getByLabelText("Repeat every (optional)").fill("3");
  await expect.element(screen.getByRole("button", { name: "DUE DATE" })).toHaveAttribute("aria-pressed", "true");
  await screen.getByRole("button", { name: "WHEN I DO IT" }).click();
  await expect.element(screen.getByRole("button", { name: "WHEN I DO IT" })).toHaveAttribute("aria-pressed", "true");
  await screen.getByLabelText("Next due").fill("2027-01-30");
  await clean();
  if (SHOTS) { await page.viewport(360, 1500); await page.screenshot({ path: `${SHOTS}/form-360.png` }); await page.viewport(360, 800); }
  await screen.getByRole("button", { name: "SAVE", exact: true }).click();
  await expect.element(screen.getByText("Saved: Furnace filter, every 3 months from Jan 30, then from when you do it.")).toBeVisible();
  await expect.element(screen.getByRole("textbox", { name: "What" })).toHaveValue("");
  await expect.poll(() => row("Furnace filter")?.textContent ?? "").toContain("every 3 months, from when you do it");

  await screen.getByRole("group", { name: "Task: Home: Furnace filter" }).getByRole("button", { name: "DONE" }).click();
  await expect.element(screen.getByText('Mark "Furnace filter" done? Next one: Apr 24, 3 months from today.')).toBeVisible();
  await clean();
  if (SHOTS) { row("Furnace filter").scrollIntoView({ block: "center" }); await page.screenshot({ path: `${SHOTS}/done-confirm-360.png` }); }
  await screen.getByRole("button", { name: "YES, DONE" }).click();
  await expect.poll(() => row("Furnace filter")?.querySelector("[data-last-done]")?.textContent).toBe("Last done Jan 24");
  expect(row("Furnace filter").textContent).toContain("Apr 24");
  expect(await openJobs()).toMatchObject([{ dueAt: "2027-04-24", recurrence: { from: "DONE" } }]);
});

it("EDIT switches a job he already has, and UNDO puts it back", async () => {
  await addHomeItem({ item: "Gutters", repeat: { every: 6, unit: "MONTHS", firstDue: "2027-02-05" } });
  const screen = await render(<HomePanel active />);
  await screen.getByRole("button", { name: "Edit Gutters" }).click();
  const form = screen.getByRole("group", { name: "Edit Gutters" });
  await expect.element(form.getByRole("button", { name: "DUE DATE" })).toHaveAttribute("aria-pressed", "true");
  await form.getByRole("button", { name: "WHEN I DO IT" }).click();
  await clean();
  await form.getByRole("button", { name: "SAVE CHANGES" }).click();
  await expect.element(screen.getByText("Saved: Gutters, every 6 months, from when you do it, next 2027-02-05.")).toBeVisible();
  expect((await openJobs())[0]!.recurrence!.from).toBe("DONE");
  await screen.getByRole("button", { name: "UNDO" }).click();
  await expect.element(screen.getByText("Undone.")).toBeVisible();
  expect((await openJobs())[0]!.recurrence).not.toHaveProperty("from");
});

it("a job on its due date says nothing new in the confirm", async () => {
  await addHomeItem({ item: "Gutters", repeat: { every: 6, unit: "MONTHS", firstDue: "2027-02-05" } });
  const screen = await render(<HomePanel active />);
  await screen.getByRole("group", { name: "Task: Home: Gutters" }).getByRole("button", { name: "DONE" }).click();
  await expect.element(screen.getByText('Mark "Gutters" done?')).toBeVisible();
  expect(document.body.textContent).not.toContain("Next one:");
});

it("MISSIONS & OBLIGATIONS says it, names the next date, and keeps it through a date change; a repeat it does not fit drops it", async () => {
  await addHomeItem({ item: "Furnace filter", repeat: { every: 3, unit: "MONTHS", firstDue: "2027-01-30", countsFrom: "DONE" } });
  const screen = await render(<IntentScreen />);
  await screen.getByRole("button", { name: "Open Home: Furnace filter" }).click();
  await expect.element(screen.getByText("Repeats: every 3 months, from when you do it", { exact: true })).toBeVisible();
  await screen.getByRole("button", { name: "SATISFY", exact: true }).click();
  await expect.element(screen.getByText("Next one: Apr 24, 3 months from today.")).toBeVisible();
  await screen.getByRole("button", { name: "CANCEL" }).click();
  await screen.getByRole("button", { name: "EDIT", exact: true }).click();
  await screen.getByLabelText("Due", { exact: true }).fill("2027-02-02");
  await screen.getByRole("button", { name: "SAVE", exact: true }).click();
  await expect.element(screen.getByText("Due: 2027-02-02")).toBeVisible();
  expect(await openJobs()).toMatchObject([{ dueAt: "2027-02-02", recurrence: { from: "DONE" } }]);
  await screen.getByRole("button", { name: "EDIT", exact: true }).click();
  await screen.getByRole("combobox", { name: "Repeats" }).selectOptions("DAILY");
  await screen.getByRole("button", { name: "SAVE", exact: true }).click();
  await expect.element(screen.getByText(/^Repeats: every/)).not.toHaveTextContent("from when you do it");
  expect((await openJobs())[0]!.recurrence).not.toHaveProperty("from");
});

it.each([
  ["a new date", async (screen: Awaited<ReturnType<typeof render>>) => { await screen.getByLabelText("Due", { exact: true }).fill("2027-02-02"); }, repeatRule(2, "WEEKS", "2027-02-02")],
  ["a new length", async (screen: Awaited<ReturnType<typeof render>>) => { await screen.getByRole("spinbutton", { name: /interval/i }).fill("3"); }, repeatRule(3, "WEEKS", "2027-01-30")],
] as const)("a weekly job keeps it through %s in MISSIONS & OBLIGATIONS", async (_name, change, rrule) => {
  await addHomeItem({ item: "Dog food", repeat: { every: 2, unit: "WEEKS", firstDue: "2027-01-30", countsFrom: "DONE" } });
  const screen = await render(<IntentScreen />);
  await screen.getByRole("button", { name: "Open Home: Dog food" }).click();
  await screen.getByRole("button", { name: "EDIT", exact: true }).click();
  await change(screen);
  await screen.getByRole("button", { name: "SAVE", exact: true }).click();
  await expect.element(screen.getByRole("button", { name: "EDIT", exact: true })).toBeVisible();
  expect((await openJobs())[0]!.recurrence).toEqual({ rrule, from: "DONE" });
});

it("a weekly job he pins to other weekdays goes back to its due date", async () => {
  await addHomeItem({ item: "Dog food", repeat: { every: 2, unit: "WEEKS", firstDue: "2027-01-30", countsFrom: "DONE" } });
  const screen = await render(<IntentScreen />);
  await screen.getByRole("button", { name: "Open Home: Dog food" }).click();
  await screen.getByRole("button", { name: "EDIT", exact: true }).click();
  await screen.getByRole("button", { name: "Tue", exact: true }).click();
  await screen.getByRole("button", { name: "SAVE", exact: true }).click();
  await expect.element(screen.getByRole("button", { name: "EDIT", exact: true })).toBeVisible();
  const saved = (await openJobs())[0]!.recurrence!;
  expect(saved.rrule).toMatch(/BYDAY=(TU,SA|SA,TU)/);
  expect(saved).not.toHaveProperty("from");
});

it("TODAY's commitments card names the next date in its confirm", async () => {
  const { reminder } = await addHomeItem({ item: "Furnace filter", repeat: { every: 3, unit: "MONTHS", firstDue: "2027-01-24", countsFrom: "DONE" } });
  const nothing = () => {};
  const card = (obligation: typeof reminder & object) => <CommitmentsCard headlineCommitment={{ obligation, tier: "DUE_TODAY" }} unresolvedObligationsCount={1} commitmentsOpen setCommitmentsOpen={nothing}
    headlineCommitmentMission={null} commitmentConfirmation={{ id: obligation.id, title: obligation.title }} busy={false} onRequestSatisfaction={nothing} onCancelSatisfaction={nothing} onConfirmSatisfaction={nothing} />;
  const screen = await render(card(reminder!));
  await expect.element(screen.getByText(/cannot currently be undone\. Next one: Apr 24, 3 months from today\./)).toBeVisible();
  await screen.rerender(card({ ...reminder!, recurrence: { rrule: reminder!.recurrence!.rrule } }));
  await expect.element(screen.getByText(/cannot currently be undone\.$/)).toBeVisible();
});
