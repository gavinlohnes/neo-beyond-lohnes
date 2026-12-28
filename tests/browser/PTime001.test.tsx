import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { useState } from "react";
import "../../src/ui/styles/global.css";
import { TimeBox } from "../../src/ui/components/TimeBox";
import { LogEntrySheet } from "../../src/ui/components/LogEntrySheet";
import { App } from "../../src/app/App";
import { resetBootSequenceForTests } from "../../src/ui/components/BootSequence";
import { startDay } from "../../src/application/commands";
import { createSavedMeal, logMeal } from "../../src/application/nutritionCommands";
import { getDayLogEntry } from "../../src/application/logEntries";
import { getHydrationEntries } from "../../src/application/queries";
import { openLogTarget } from "./helpers/logSheet";

/**
 * GRAYSON-POLISH-001 P-TIME, first PR (his pick, 2026-12-13): FP-T1's typed 24-hour time box in place of the phone's
 * AM/PM wheel, and A5's 24-hour clock on FUEL. Synthetic meals only. VITE_WALKTHROUGH_SHOTS=<dir> saves 360 px shots.
 */
type Screen = Awaited<ReturnType<typeof render>>;
const navTab = (screen: Screen, name: string) => screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name, exact: true });
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;

function Harness({ start = "", daytime = false }: { start?: string; daytime?: boolean }) {
  const [value, setValue] = useState(start);
  return <div>
    <label>Time<TimeBox value={value} onChange={setValue} {...(daytime ? { allows: (t: string) => t >= "06:00" && t <= "18:00" } : {})} /></label>
    <output aria-label="Saved time">{value || "none"}</output>
    <button type="button" onClick={() => setValue("06:00")}>RESET</button>
  </div>;
}

afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
  resetBootSequenceForTests();
  window.history.replaceState(null, "", window.location.pathname);
});

describe("FP-T1 · the time box", () => {
  it("four digits are a time: 0130 is 01:30, shown as 01:30 when he leaves the box", async () => {
    const screen = await render(<Harness />);
    const box = screen.getByRole("textbox", { name: "Time", exact: true });
    await expect.element(box).toHaveAttribute("inputmode", "numeric");
    await box.click();
    await userEvent.keyboard("01");
    await expect.element(screen.getByLabelText("Saved time")).toHaveTextContent("none");
    await userEvent.keyboard("30");
    await expect.element(screen.getByLabelText("Saved time")).toHaveTextContent("01:30");
    await expect.element(box).toHaveValue("0130");
    await userEvent.tab();
    await expect.element(box).toHaveValue("01:30");
    await expect.element(box).not.toHaveAttribute("aria-invalid");
  });

  it("1900 is 19:00; a colon typed by habit works too", async () => {
    const screen = await render(<Harness />);
    const box = screen.getByRole("textbox", { name: "Time", exact: true });
    await box.fill("1900");
    await expect.element(screen.getByLabelText("Saved time")).toHaveTextContent("19:00");
    await box.fill("7:45");
    await expect.element(screen.getByLabelText("Saved time")).toHaveTextContent("07:45");
  });

  it("what isn't a time saves nothing and, on leaving, says how to type one", async () => {
    const screen = await render(<Harness start="19:00" />);
    const box = screen.getByRole("textbox", { name: "Time", exact: true });
    await expect.element(box).toHaveValue("19:00");
    await box.fill("2500");
    await expect.element(screen.getByLabelText("Saved time")).toHaveTextContent("none");
    await userEvent.tab();
    await expect.element(box).toHaveAttribute("aria-invalid", "true");
    await expect.element(box).toHaveAccessibleDescription("Type four digits, like 0130 or 1900.");
    await box.fill("2330");
    await expect.element(box).not.toHaveAttribute("aria-invalid");
    await expect.element(screen.getByLabelText("Saved time")).toHaveTextContent("23:30");
  });

  it("#916 review: three digits count once he leaves the box; a screen's own range turns the box red", async () => {
    const screen = await render(<Harness />);
    const box = screen.getByRole("textbox", { name: "Time", exact: true });
    await box.fill("130");
    await expect.element(screen.getByLabelText("Saved time")).toHaveTextContent("none");
    await userEvent.tab();
    await expect.element(screen.getByLabelText("Saved time")).toHaveTextContent("01:30");
    await expect.element(box).toHaveValue("01:30");
    await cleanup();
    const day = await render(<Harness start="09:00" daytime />);
    const dayBox = day.getByRole("textbox", { name: "Time", exact: true });
    await dayBox.fill("0500");
    await userEvent.tab();
    // 05:00 is never reported; this harness keeps the blank it gets instead.
    await expect.element(day.getByLabelText("Saved time")).toHaveTextContent("none");
    await expect.element(dayBox).toHaveAttribute("aria-invalid", "true");
  });

  it("a change from the screen replaces what he typed", async () => {
    const screen = await render(<Harness />);
    const box = screen.getByRole("textbox", { name: "Time", exact: true });
    await box.fill("12");
    await expect.element(box).toHaveValue("12");
    // A button tapped right after a half-typed time stays where it was: the box only turns red.
    await screen.getByRole("button", { name: "RESET" }).click();
    await expect.element(screen.getByLabelText("Saved time")).toHaveTextContent("06:00");
    await expect.element(box).toHaveValue("06:00");
  });
});

describe("P-TIME on FUEL", () => {
  let dayId = ""; let rootEventId = "";
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await page.viewport(360, 800);
    vi.setSystemTime(new Date(2026, 11, 14, 19, 0));
    dayId = (await startDay()).id;
    const bowl = await createSavedMeal({ name: "Chicken rice bowl", calories: 520, proteinG: 45, carbsG: 51, fatG: 13 });
    vi.setSystemTime(new Date(2026, 11, 14, 19, 30));
    rootEventId = (await logMeal(dayId, bowl.id, 1)).eventId;
    vi.setSystemTime(new Date(2026, 11, 14, 23, 0));
  });

  it("the fix sheet's CHANGE TIME takes four digits: 2215 moves the meal to 22:15", async () => {
    const screen = await render(<LogEntrySheet target={{ beyondDayId: dayId, rootEventId }} onClose={() => {}} onChanged={() => {}} />);
    await screen.getByRole("button", { name: /^Change the time of Chicken rice bowl, now 19:30$/ }).click();
    const box = screen.getByRole("textbox", { name: "New time for Chicken rice bowl" });
    await expect.element(box).toHaveValue("19:30");
    await box.click();
    await userEvent.keyboard("{Control>}a{/Control}2215");
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fuel/fix-sheet-time-box-360.png` });
    await screen.getByRole("button", { name: "SAVE TIME" }).click();
    await expect.poll(async () => { const at = new Date((await getDayLogEntry(dayId, rootEventId))!.at); return [at.getHours(), at.getMinutes()]; }).toEqual([22, 15]);
  });

  it("FUEL's meal rows read 24-hour (A5): Logged 19:30, never 7:30 PM", async () => {
    const screen = await render(<App />);
    await navTab(screen, "FUEL").click();
    const fuel = () => document.querySelector<HTMLElement>("#workspace-FUEL")!;
    await expect.poll(() => fuel()?.textContent ?? "").toContain("Chicken rice bowl19:30");
    expect(fuel().textContent).not.toMatch(/\d:\d\d ?[AP]M/);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fuel/meal-rows-24-hour-360.png` });
  });

  it("+LOG's WHEN row takes four digits too: 2145 puts the water at 21:45", async () => {
    const screen = await render(<App />);
    await openLogTarget(screen, "WATER");
    const sheet = screen.getByRole("dialog", { name: "WATER", exact: true });
    const box = sheet.getByRole("group", { name: "When" }).getByRole("textbox", { name: "Pick a time" });
    await box.click();
    await userEvent.keyboard("2145");
    await userEvent.tab();
    await expect.element(box).toHaveValue("21:45");
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fuel/log-when-time-box-360.png` });
    await sheet.getByRole("button", { name: "+8 oz", exact: true }).click();
    await expect.poll(async () => (await getHydrationEntries(dayId)).map((e) => { const at = new Date(e.at); return [at.getHours(), at.getMinutes()]; })).toEqual([[21, 45]]);
  });
});
