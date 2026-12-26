import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { App } from "../../src/app/App";
import { startDay, logBodyweight } from "../../src/application/commands";

/**
 * 360 px sweep, Dec 25: YOU's tiles show every label whole (RESTING HR was cut to "RESTING …"), and Whole picture's
 * "Choose your next focus" isn't red, and its day filters are 44 px tall.
 */
type Screen = Awaited<ReturnType<typeof render>>;
const nav = (screen: Screen, name: string) => screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name, exact: true });
const redOf = () => { const el = document.createElement("span"); el.style.color = "#D0141B"; document.body.append(el); const c = getComputedStyle(el).color; el.remove(); return c; };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 5, 20));
  await page.viewport(360, 800);
  localStorage.setItem("beyond.orientation.v1", "seen-elsewhere");
  const day = await startDay();
  await logBodyweight(day.id, 182.4);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.removeItem("beyond.orientation.v1"); });

it("shows each YOU tile label whole at 360 px", async () => {
  const screen = await render(<App />);
  await nav(screen, "YOU").click();
  await expect.element(screen.getByText("RESTING HR", { exact: true })).toBeVisible();
  const labels = [...document.querySelectorAll<HTMLElement>(".you-tile__label")].filter((el) => el.getClientRects().length);
  expect(labels.length).toBeGreaterThan(0);
  for (const label of labels) expect(label.scrollWidth, label.textContent ?? "").toBeLessThanOrEqual(label.clientWidth + 1);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
});

it("keeps Whole picture's next-focus button off red, with 44 px day filters", async () => {
  const screen = await render(<App />);
  await nav(screen, "YOU").click();
  await screen.getByRole("navigation", { name: "YOU shortcuts" }).getByRole("button", { name: /^Whole picture/ }).first().click();
  const next = screen.getByRole("button", { name: /Choose your next focus/ });
  await expect.element(next).toBeVisible();
  const style = getComputedStyle(next.element());
  expect(style.backgroundColor).not.toBe(redOf());
  expect(style.color).not.toBe(redOf());
  for (const name of ["All days", "Work days", "Days off"]) {
    expect(screen.getByRole("button", { name, exact: true }).element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  }
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
});
