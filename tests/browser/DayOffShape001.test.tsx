import { afterEach, beforeEach, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import "../../src/ui/screens/today/lifeState.css";
import { DayOffShapeCard } from "../../src/ui/screens/today/DayOffShape";
import { TodayQuietSettings } from "../../src/ui/screens/more/TodayQuietSettings";
import { deriveDayOffShape } from "../../src/application/dayOffShape";
import { getObligations } from "../../src/application/intentQueries";
import { DAY_OFF_SHAPE_KEY, readDayOffShapeSettings } from "../../src/ui/screens/today/dayOffShapeStore";

/** GRAYSON-DAY-OFF-SHAPE-001: the Shape today? card and its MORE · TODAY switches, at 320 and 360 px. Invented names. */
const read = async () => deriveDayOffShape({ firstDayOffAfterRun: false, lastEnergy: 2, house: null, training: { name: "Workout B" }, person: "Sam", sleep: null });
beforeEach(() => { localStorage.clear(); });
afterEach(async () => { await cleanup(); localStorage.clear(); });

const Card = ({ onSaved = () => undefined }: { onSaved?: () => void }) => (
  <div className="redesign-today"><DayOffShapeCard now={new Date()} firstDayOffAfterRun={false} contractPlanned={false} person="Sam" busy={false} onSaved={onSaved} read={read} /></div>
);

it.each([320, 360])("rows on until taken off, open time follows, KEEP THIS plans them, UNDO takes them back, at %ipx", async (width) => {
  await page.viewport(width, 900);
  const screen = await render(<Card />);
  await expect.element(screen.getByText("SHAPE TODAY? · optional")).toBeVisible();
  for (const title of ["Easy day or rest", "Train: Workout B", "Time with Sam"]) await expect.element(screen.getByRole("checkbox", { name: title })).toBeChecked();
  await expect.element(screen.getByText("About 11 hours open after this. (08:00 to 22:00, until Garmin has more days off)")).toBeVisible();
  await userEvent.click(screen.getByRole("checkbox", { name: "Time with Sam" }));
  await expect.element(screen.getByText(/^About 13 hours open after this/)).toBeVisible();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  const card = screen.getByRole("region", { name: "Shape today" }).element();
  expect((await axe.run(card, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);
  for (const el of card.querySelectorAll("label, button")) expect(el.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  const before = (await getObligations()).length;
  // U10: one live region, mounted empty before KEEP THIS and kept across the switch, so "Kept for …" is announced.
  const status = card.querySelector("[data-shape-status]");
  expect(status?.getAttribute("role")).toBe("status");
  expect(status?.textContent).toBe("");
  await userEvent.click(screen.getByRole("button", { name: "KEEP THIS" }));
  await expect.element(screen.getByText(/^Kept for \w{3}: Easy day or rest, Train: Workout B\.$/)).toBeVisible();
  expect(screen.getByRole("region", { name: "Shape today" }).element().querySelector("[data-shape-status]")).toBe(status);
  expect(status?.isConnected).toBe(true);
  expect((await getObligations()).length).toBe(before + 2);
  await userEvent.click(screen.getByRole("button", { name: "UNDO" }));
  await expect.element(screen.getByRole("button", { name: "KEEP THIS" })).toBeVisible();
  expect((await getObligations()).filter((o) => o.status === "OPEN").length).toBe(before);
});

it("NOT TODAY hides the card for the lived day, and it stays hidden on a reload", async () => {
  const screen = await render(<Card />);
  await userEvent.click(screen.getByRole("button", { name: "NOT TODAY" }));
  await expect.element(screen.getByText("SHAPE TODAY? · optional")).not.toBeInTheDocument();
  await cleanup();
  const again = await render(<Card />);
  await new Promise((r) => setTimeout(r, 200));
  expect(again.container.textContent).toBe("");
});

it("MORE · TODAY: the card on by default and off for good; the person row off by default, then a person from People", async () => {
  await page.viewport(360, 1400);
  const screen = await render(<TodayQuietSettings />);
  const card = screen.getByRole("button", { name: "Shape today on days off" });
  await expect.element(card).toHaveAttribute("aria-pressed", "true");
  const person = screen.getByRole("button", { name: "Something with someone" });
  await expect.element(person).toHaveAttribute("aria-pressed", "false");
  await userEvent.click(person);
  await expect.element(screen.getByText(/No one in People yet/)).toBeVisible();
  expect(readDayOffShapeSettings()).toEqual({ on: true, personOn: true, person: null });
  await userEvent.click(card);
  expect(JSON.parse(localStorage.getItem(DAY_OFF_SHAPE_KEY)!)).toMatchObject({ on: false });
  await expect.element(screen.getByRole("button", { name: "Something with someone" })).not.toBeInTheDocument();
});
