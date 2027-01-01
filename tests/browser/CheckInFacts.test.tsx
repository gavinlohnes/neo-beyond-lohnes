import { afterEach, expect, it, vi } from "vitest";
import axe from "axe-core";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import "../../src/ui/styles/fonts";
import { App } from "../../src/app/App";
import { logSleep, setWorkContext, startDay, submitCheckIn } from "../../src/application/commands";
import { settleShiftBySchedule } from "../../src/application/shiftBySchedule";
import { db } from "../../src/persistence/db";
import { todaySettled } from "./helpers/todaySettled";

/** GRAYSON-CHECKIN-FACTS-001: after a check-in, plain facts in MESSAGES and one optional step only when the Engine asks. Invented history. */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
afterEach(async () => { await cleanup(); vi.useRealTimers(); });
const at = (d: number, h: number) => new Date(2026, 9, d, h, 0);
type Answers = Parameters<typeof submitCheckIn>[1];

async function open(width: number, answers: Answers, sleep: number, usual = (d: number) => 410 + (d % 4) * 12) {
  await page.viewport(width, 900);
  vi.useFakeTimers({ toFake: ["Date"] });
  for (let d = 1; d <= 14; d++) {
    vi.setSystemTime(at(d, 17));
    const day = await startDay(); await setWorkContext(day.id, "WORK", "MANUAL");
    await logSleep(day.id, usual(d), "PRIMARY");
    await submitCheckIn(day.id, { energy: d % 2 ? 4 : 3, stress: d % 2 ? 3 : 2, mood: 3, soreness: 2, alcoholUrge: 0 });
  }
  vi.setSystemTime(at(15, 20));
  const day = await startDay(); await setWorkContext(day.id, "WORK", "MANUAL");
  await logSleep(day.id, sleep, "PRIMARY");
  const { recommendation } = await submitCheckIn(day.id, answers);
  await settleShiftBySchedule();
  const screen = await render(<App />); await todaySettled();
  return { screen, recommendation, day };
}
const message = () => document.querySelector(".comms-line__text")?.textContent ?? "";
// Any strong red, since the palette dims its red on shift.
const isRed = (b: Element) => { const [r = 0, g = 0, bl = 0, a = 1] = (getComputedStyle(b).backgroundColor.match(/[\d.]+/g) ?? []).map(Number); return a > 0 && r > 100 && g < 60 && bl < 60; };
const reds = () => [...document.querySelectorAll<HTMLElement>(".redesign-today button")].filter((b) => b.getClientRects().length && isRed(b)).map((b) => b.textContent);
const shot = async (name: string) => { if (SHOTS) { await document.fonts.ready; await new Promise((r) => setTimeout(r, 400)); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
async function sound(width: number) {
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish();
  expect((await axe.run(document.querySelector(".console-guidance")!)).violations).toEqual([]);
}

it.each([320, 360, 412])("something is off: the facts, one optional step, and no red on it at %ipx", async (width) => {
  const { screen, recommendation } = await open(width, { energy: 2, stress: 1, mood: 3, soreness: 2, alcoholUrge: 0 }, 290);
  await expect.poll(message).toBe("Sleep 4:50, 2 h 18 m under your usual. Energy 2, lower than your usual 3–4. Stress 1, lower than your usual 2–3.");
  expect(document.querySelector(".comms-line--off")).not.toBeNull();
  const card = document.querySelector<HTMLElement>(".cc-step")!;
  expect(card.querySelector(".cc-lbl")!.textContent).toBe("ONE STEP");
  await expect.element(screen.getByRole("heading", { name: "Go lighter today, if you want to", exact: true })).toBeVisible();
  await expect.element(screen.getByText("Because you said energy is low (2 of 5).", { exact: true })).toBeVisible();
  expect(document.querySelector("#workspace-TODAY")!.textContent).not.toMatch(/Protect recovery|constrained/);
  await expect.poll(reds).toEqual(["LOG MEAL"]);
  for (const b of card.querySelectorAll<HTMLElement>(".cc-step-actions button")) { expect(b.getBoundingClientRect().height).toBeGreaterThanOrEqual(44); expect(b.scrollWidth).toBeLessThanOrEqual(b.clientWidth); }
  await sound(width); await shot(`off-${width}`);
  // The Engine's record is untouched, and the answer is the same decision as before.
  expect(recommendation).toMatchObject({ kind: "RECOVER", title: "Protect recovery", rationale: "Capacity is constrained." });
  await screen.getByRole("button", { name: "Not today", exact: true }).click();
  await expect.element(screen.getByRole("button", { name: "NOT DOING THIS — RECORDED", exact: true })).toBeVisible();
  expect((await db.events.toArray()).filter((e) => e.type === "RECOMMENDATION_DECLINED")).toHaveLength(1);
  expect(await db.recommendations.get(recommendation.id)).toEqual(recommendation);
});

it.each([320, 360, 412])("an ordinary day: one calm line and no extra card at %ipx", async (width) => {
  await open(width, { energy: 4, stress: 1, mood: 4, soreness: 1, alcoholUrge: 0 }, 420);
  await expect.poll(message).toBe("Stress 1, lower than your usual 2–3. Sleep and energy near your usual.");
  expect(document.querySelector(".comms-line--off")).toBeNull();
  expect(document.querySelector(".cc-step")).toBeNull();
  await expect.poll(reds).toEqual(["LOG MEAL"]);
  await sound(width); await shot(`ordinary-${width}`);
});

it("a hard day keeps to the basics, and mood or urge stay private until See the reasoning", async () => {
  const { screen } = await open(360, { energy: 1, stress: 4, mood: 1, soreness: 2, alcoholUrge: 4 }, 420);
  await expect.poll(message).toBe("Energy 1, lower than your usual 3–4. Stress 4, higher than your usual 2–3. Sleep near your usual.");
  await expect.element(screen.getByRole("heading", { name: "Just the basics today, if you want to", exact: true })).toBeVisible();
  await expect.element(screen.getByText("Because of your check-in.", { exact: true })).toBeVisible();
  expect(document.querySelector<HTMLElement>("#workspace-TODAY")!.innerText).not.toMatch(/mood|urge|alcohol/i);
  await sound(360); await shot("hard-360");
  await screen.getByText("See the reasoning", { exact: true }).click();
  await expect.element(screen.getByText(/mood is very low \(1 of 5\)/).first()).toBeVisible();
});

it("ORIENT says the same: the facts, then the one step", async () => {
  const { screen } = await open(360, { energy: 2, stress: 1, mood: 3, soreness: 2, alcoholUrge: 0 }, 290);
  await screen.getByRole("button", { name: /^ORIENT/ }).click();
  await expect.element(screen.getByText(/^Energy 2, lower than your usual 3–4\. Stress 1, lower than your usual 2–3\./)).toBeVisible();
  await expect.element(screen.getByRole("heading", { name: "ONE STEP", exact: true })).toBeVisible();
  await expect.element(screen.getByText("Go lighter today, if you want to", { exact: true })).toBeVisible();
  await expect.element(screen.getByText("Because you said energy is low (2 of 5).", { exact: true })).toBeVisible();
  await page.viewport(360, 1050); await shot("orient-360");
});

it("a night just under the range reads as near on both screens (review of #1108)", async () => {
  const { screen } = await open(360, { energy: 2, stress: 2, mood: 3, soreness: 2, alcoholUrge: 0 }, 400, (d) => 414 + (d % 3) * 6);
  await expect.poll(message).toBe("Energy 2, lower than your usual 3–4. Sleep and stress near your usual.");
  await screen.getByRole("button", { name: /^ORIENT/ }).click();
  await expect.element(screen.getByText(/^Energy 2, lower than your usual 3–4\. Stress near your usual\./)).toBeVisible();
  expect(document.querySelector(".orientation")!.textContent).not.toMatch(/came in short|under your usual/);
});

it("advice that arrived while he was away uses today's words (review of #1108)", async () => {
  const { screen, day } = await open(360, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 }, 420);
  await expect.poll(() => Object.values({ ...localStorage }).some((v) => String(v).includes("No action required"))).toBe(true);
  await screen.unmount();
  vi.setSystemTime(at(15, 22));
  await submitCheckIn(day.id, { energy: 2, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  const again = await render(<App />); await todaySettled();
  await expect.element(again.getByText(/New advice: Go lighter today, if you want to/)).toBeVisible();
  expect(document.querySelector("#workspace-TODAY")!.textContent).not.toContain("Protect recovery");
});
