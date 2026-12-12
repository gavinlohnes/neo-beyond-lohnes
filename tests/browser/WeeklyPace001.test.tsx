/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { logBodyweight, startDay } from "../../src/application/commands";
import { updateNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { getNutritionTargets } from "../../src/application/nutritionTargetQueries";
import { App } from "../../src/app/App";
import { WeightTrend } from "../../src/ui/screens/body/WeightTrend";
import { elementShot } from "./helpers/elementShot";

/**
 * GRAYSON-BODY-DATA-001 L17a: YOU / Weight's trend card says the last 7 days' rate as a percent of body weight beside his
 * saved pace, amber with one plain why when faster. VITE_WALKTHROUGH_SHOTS=<dir> saves the PR screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const NOW = new Date(2026, 11, 20, 20).getTime();
const DAY = 86_400_000;

async function seed(days: number, start: number, perDay: number) {
  vi.setSystemTime(NOW - days * DAY);
  const day = await startDay();
  for (let i = 0; i < days; i += 1) {
    vi.setSystemTime(NOW - (days - 1 - i) * DAY - 12 * 3_600_000);
    await logBodyweight(day.id, Math.round((start - i * perDay) * 10) / 10);
  }
  vi.setSystemTime(NOW);
}
async function pace(percent: number | null) {
  const current = await getNutritionTargets();
  await updateNutritionTargets({ ...current, weightChangeTargetPercentPerWeek: percent } as Parameters<typeof updateNutritionTargets>[0]);
}
async function openWeight() {
  const screen = await render(<App />);
  await screen.getByRole("navigation").getByRole("button", { name: "YOU", exact: true }).click();
  await expect.element(screen.getByRole("region", { name: "Your numbers" })).toBeVisible();
  await expect.poll(() => [...document.querySelectorAll("summary")].some((s) => s.textContent === "Today's readings")).toBe(true);
  [...document.querySelectorAll("summary")].find((s) => s.textContent === "Today's readings")!.click();
  await expect.poll(() => document.querySelector(".data-weight-instrument")).not.toBeNull();
  return screen;
}
const block = () => document.querySelector<HTMLElement>(".data-weight-instrument [data-weekly-pace]");
const line = () => block()?.querySelector(".weight-trend__pace-line")?.textContent ?? null;
async function settle() {
  for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish();
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}
async function axeClean(label: string, root: Element) {
  await settle();
  const r = await axe.run(root, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), label).toEqual([]);
}
async function shot(name: string) {
  if (!SHOTS) return;
  await settle();
  await elementShot(`${SHOTS}/${name}.png`, document.querySelector(".data-weight-instrument") as HTMLElement);
}

beforeEach(async () => {
  await page.viewport(360, 900);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  localStorage.clear();
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

describe("L17a · pace as a percent on YOU / Weight", () => {
  it("faster than his pace: amber, with the why; axe clean at 320, 360 and 412", async () => {
    await seed(30, 210, 0.3); // about 1% a week
    await pace(0.5);
    await openWeight();
    await expect.poll(line).toMatch(/^Last 7 days: down 0\.\d+% of body weight a week · your pace 0\.5%$/);
    expect(block()!.dataset.weeklyPace).toBe("faster");
    expect(block()!.textContent).toContain("Faster than your pace. Losing faster is the main way a cut costs muscle.");
    const amber = getComputedStyle(block()!.querySelector(".weight-trend__pace-line")!).color;
    const warning = getComputedStyle(document.documentElement).getPropertyValue("--warning").trim();
    expect(warning).not.toBe("");
    const probe = document.createElement("span"); probe.style.color = "var(--warning)"; document.body.append(probe);
    expect(amber).toBe(getComputedStyle(probe).color); probe.remove();
    // The why opens and says where the number comes from.
    const why = [...block()!.querySelectorAll("summary")].find((s) => s.textContent === "Why this number?")!;
    why.click();
    expect(block()!.textContent).toContain("Your trend's change over the last 7 days, as a share of your weight.");
    expect(block()!.textContent).not.toMatch(/great|well done|streak|score|!/i);
    for (const width of [320, 360, 412]) {
      await page.viewport(width, 900);
      await axeClean(`faster at ${width}`, block()!);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    }
    await page.viewport(360, 900);
    await shot("l17a-faster-360");
  });

  it("slower than his pace: neutral ink, no comment", async () => {
    await seed(30, 210, 0.1); // about 0.33% a week
    await pace(0.75);
    await openWeight();
    await expect.poll(line).toMatch(/^Last 7 days: down 0\.\d+% of body weight a week · your pace 0\.75%$/);
    expect(block()!.dataset.weeklyPace).toBe("plain");
    expect(block()!.textContent).not.toContain("Faster than your pace");
    expect(block()!.querySelector(".weight-trend__pace-line--faster")).toBeNull();
    await shot("l17a-plain-360");
  });

  it("no pace saved: the % alone, with where to set one", async () => {
    await seed(30, 210, 0.3);
    await pace(null);
    await openWeight();
    await expect.poll(line).toMatch(/^Last 7 days: down 0\.\d+% of body weight a week$/);
    expect(block()!.textContent).toContain("No pace set. Set one in YOU › Settings › Targets.");
    expect(block()!.dataset.weeklyPace).toBe("plain");
    await shot("l17a-no-pace-360");
  });

  it("too few weigh-ins: nothing new shows, and the existing wait line stays", async () => {
    await seed(3, 210, 0.3);
    await pace(0.5);
    await openWeight();
    await expect.poll(() => document.querySelector(".data-weight-instrument .weight-trend__waiting")?.textContent).toBe("Trend shows after 5 weigh-ins over a week");
    expect(block()).toBeNull();
  });

  it("a screen that passes no pace shows no line", async () => {
    const history = Array.from({ length: 30 }, (_, i) => ({ recordedAt: new Date(NOW - (29 - i) * DAY - 12 * 3_600_000).toISOString(), weightLbs: 210 - i * 0.3 }));
    const screen = await render(<WeightTrend history={history} goalWeightLbs={170} hideChart now={new Date(NOW)} />);
    await expect.poll(() => document.querySelector(".weight-trend")).not.toBeNull();
    expect(document.querySelector("[data-weekly-pace]")).toBeNull();
    await screen.unmount();
    await render(<WeightTrend history={history} goalWeightLbs={170} hideChart hideFacts pacePercent={0.5} now={new Date(NOW)} />);
    await expect.poll(() => document.querySelector(".weight-trend")).not.toBeNull();
    expect(document.querySelector("[data-weekly-pace]")).toBeNull(); // facts hidden: no line either
  });
});
