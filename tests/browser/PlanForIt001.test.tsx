import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { db } from "../../src/persistence/db";
import { logEvent, newId, startDay, submitCheckIn } from "../../src/application/commands";
import { readPlanForIt } from "../../src/application/planForIt";
import { WeekInReview } from "../../src/ui/screens/review/WeekInReview";
import { seedRotation } from "./helpers/rotation";

/**
 * GRAYSON-WEEKLY-REVIEW-V2-001 slice B: PLAN FOR IT. On eight weeks of invented rotation data with last week's nights
 * tagged: each Delta notice has a grey PLAN FOR IT (never preselected); his tap adds it with UNDO; the line then shows,
 * word for word, in the 16:30 briefing on TODAY. VITE_PLAN_FOR_IT_SHOTS=<dir> (inside the repo) saves screenshots.
 */
const SHOTS = import.meta.env.VITE_PLAN_FOR_IT_SHOTS as string | undefined;

beforeEach(async () => {
  await seedRotation();
  const from = new Date(2026, 9, 19).getTime(), to = new Date(2026, 9, 26).getTime();
  const nights = (await db.beyondDays.toArray()).filter((d) => d.workContext === "WORK" && Date.parse(d.startedAt) >= from && Date.parse(d.startedAt) < to);
  for (const d of nights) { const commandId = newId(); await logEvent(d.id, "NIGHT_TAG_SET", { commandId, tag: "BUSY" }, "USER", commandId); }
  vi.setSystemTime(new Date(2026, 9, 27, 16, 45));
}, 120_000);
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("PLAN FOR IT carries a notice into the 16:30 briefing, with UNDO and TAKE IT OFF", async () => {
  await page.viewport(360, 1400);
  const screen = await render(<WeekInReview onOpenDay={() => {}} onOpenInterview={() => {}} onOpenInside={() => {}} onOpenMore={() => {}} />);
  const notices = screen.getByRole("group", { name: /DELTA NOTICED/ });
  await expect.element(notices).toBeVisible();
  const first = notices.getByRole("button", { name: "PLAN FOR IT" }).first();
  await expect.element(first).toHaveAttribute("aria-pressed", "false");
  const line = first.element().closest("li")!.querySelector("span")!.textContent!;
  expect(readPlanForIt()).toEqual([]);
  // Only the one red button on the page.
  expect([...screen.container.querySelectorAll(".btn-primary")].map((b) => b.textContent)).toEqual(["START WEEKLY INTERVIEW · 3 QUESTIONS"]);
  await first.click();
  await expect.element(notices.getByText("Added to your 16:30 briefings.")).toBeVisible();
  await expect.element(notices.getByRole("button", { name: "PLANNED · TAKE IT OFF" })).toHaveAttribute("aria-pressed", "true");
  expect(readPlanForIt().map((p) => p.line)).toEqual([line]);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  expect((await axe.run(screen.container, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/plan-for-it-360.png`, element: notices.element() });
  await notices.getByRole("button", { name: "UNDO" }).click();
  expect(readPlanForIt()).toEqual([]);
  await expect.element(notices.getByRole("button", { name: "PLAN FOR IT" }).first()).toHaveAttribute("aria-pressed", "false");
  await notices.getByRole("button", { name: "PLAN FOR IT" }).first().click();
  await cleanup();

  // TODAY's 16:30 briefing shows it, word for word.
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 3, stress: 3, mood: 3, soreness: 1, alcoholUrge: 0 });
  await page.viewport(360, 900);
  const today = await render(<App />);
  const planned = today.getByRole("note", { name: "You planned for it" });
  await expect.element(planned).toBeVisible();
  await expect.element(planned.getByText(line)).toBeVisible();
  if (SHOTS) { planned.element().scrollIntoView({ block: "center" }); await page.screenshot({ path: `${SHOTS}/briefing-360.png`, element: planned.element().closest(".tonight-plan")! }); }
});
