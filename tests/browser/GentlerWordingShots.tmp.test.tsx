import { afterEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { db } from "../../src/persistence/db";
import { DailyNoteScreen } from "../../src/ui/screens/more/DailyNoteScreen";
import { WeeklyInterviewView } from "../../src/ui/screens/weekly/WeeklyInterviewView";
import { seedRotation } from "./helpers/rotation";
import "../../src/ui/screens/more/operator.css";

afterEach(async () => { await cleanup(); vi.useRealTimers(); });
const shout = (name: string, b64: string) => {
  for (let i = 0; i * 3000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 3000, (i + 1) * 3000)}`);
  console.log(`PSHOT|${name}|END|${b64.length}`);
};

it("temporary: 360 px shots of the gentler wording (INSIDE-014)", async () => {
  await page.viewport(360, 800);
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 3, stress: 2, mood: 1, soreness: 1, alcoholUrge: 0 });
  const { App } = await import("../../src/app/App");
  const app = await render(<App />);
  const why = app.getByText("See the reasoning").first();
  await expect.element(why).toBeVisible();
  await why.click();
  await expect.element(app.getByText(/^Today's plan keeps to the basics because you said mood is very low/).first()).toBeVisible();
  const plain = document.querySelector<HTMLElement>("[data-why-plain]")!;
  plain.scrollIntoView({ block: "center" });
  shout("today-why-mood-1-360", await page.screenshot({ save: false, element: plain }));
  await cleanup();

  await db.dailyNotes.clear();
  await page.viewport(360, 1500);
  const note = await render(<DailyNoteScreen active />);
  await note.getByRole("button", { name: "WORK DAY PROMPTS" }).click();
  const link = note.getByRole("button", { name: "Feelings go in INSIDE", exact: true });
  await expect.element(link).toBeVisible();
  window.scrollTo(0, 0);
  shout("daily-note-work-prompts-360", await page.screenshot({ save: false }));
  await cleanup();
  await page.viewport(360, 800);

  await seedRotation();
  const now = new Date(2026, 9, 27, 12);
  vi.setSystemTime(now);
  const week = await render(<WeeklyInterviewView now={now} />);
  await expect.element(week.getByText("What was hard this week?", { exact: true })).toBeVisible();
  const heading = document.getElementById("week-interview-heading")!.closest("section")!;
  heading.scrollIntoView({ block: "start" });
  shout("weekly-interview-questions-360", await page.screenshot({ save: false, element: heading }));
});
