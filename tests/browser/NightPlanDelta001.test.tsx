import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { getNightPlan } from "../../src/application/nightPlan";
import { seedRotation } from "./helpers/rotation";

/**
 * GRAYSON-NIGHTPLAN-001 L7a part 2 (Night Loop piece 1b; Gavin, 2026-12-28 "Build the Night Loop"). At 16:40 on a work
 * day: PLAN MY NIGHT in Delta's sheet, he says what he wants, Delta offers one night_plan card; OPEN shows TONIGHT'S PLAN
 * on TODAY with his shift, travel, get ready and sleep already around Delta's blocks. Nothing is stored until his ADD TO
 * MY NIGHT; then the blocks show on the lived-day bar. VITE_NIGHT_PLAN_SHOTS=<dir> (inside the repo) saves screenshots.
 */
const SHOTS = import.meta.env.VITE_NIGHT_PLAN_SHOTS as string | undefined;
const t = (day: number, h: number, m = 0) => new Date(2026, 9, day, h, m);
function reply(content: unknown[], stop = "tool_use") {
  return new Response(JSON.stringify({ id: "msg_1", type: "message", role: "assistant", model: "claude-test", content, stop_reason: stop, stop_sequence: null,
    usage: { input_tokens: 2000, output_tokens: 120, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }), { headers: { "content-type": "application/json" } });
}
let asked: string[] = [];

beforeEach(async () => {
  await seedRotation();
  vi.setSystemTime(t(27, 16, 31));
  await startDay();
  localStorage.setItem("beyond.alfredKey", "sk-ant-test-key");
  asked = [];
  vi.spyOn(window, "fetch").mockImplementation(async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.startsWith("https://api.anthropic.com/")) throw new Error(`unexpected fetch ${url}`);
    const body = JSON.parse(String(init?.body ?? "{}")) as { tools?: unknown; messages?: { content: unknown }[] };
    if (!body.tools) return reply([{ type: "text", text: "Shift at 18:00." }], "end_turn");
    asked.push(JSON.stringify(body.messages?.at(-1)?.content ?? ""));
    return reply([
      { type: "text", text: "Here's tonight. Change anything on the plan." },
      { type: "tool_use", id: "toolu_1", name: "night_plan", input: { blocks: [
        { kind: "WORKOUT", name: "Lift", time: "16:45", minutes: 15 },
        { kind: "OTHER", name: "Dogs", time: "17:00", minutes: 10 },
        { kind: "MEAL", name: "Lunch", time: "01:30", minutes: 30 },
      ] } },
    ]);
  });
}, 120_000);
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

it("PLAN MY NIGHT → Delta's card → OPEN shows tonight's plan around his shift and sleep; only ADD TO MY NIGHT stores it", async () => {
  await page.viewport(412, 900);
  vi.setSystemTime(t(27, 16, 40));
  const screen = await render(<App />);
  await screen.getByRole("button", { name: "Ask Delta" }).first().click();
  const sheet = screen.getByRole("dialog", { name: "DELTA" });
  await sheet.getByRole("button", { name: "PLAN MY NIGHT" }).click();
  const box = sheet.getByRole("textbox", { name: "Message Delta" });
  await expect.element(box).toHaveValue("Plan my night. Tonight I want to ");
  await box.fill("Plan my night. Tonight I want to lift at 4:45, walk the dogs at 5 and eat at 1:30.");
  await sheet.getByRole("button", { name: "SEND", exact: true }).click();
  const card = sheet.getByRole("group", { name: /^Tonight's plan: / });
  await expect.element(card).toBeVisible();
  expect(card.element().getAttribute("aria-label")).toBe("Tonight's plan: Lift 16:45 · Dogs 17:00 · Lunch 01:30");
  await expect.element(card.getByText(/Nothing is saved until you tap ADD TO MY NIGHT/)).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/night-plan-delta-card-412.png`, element: card.element() as HTMLElement });
  await card.getByRole("button", { name: "OPEN" }).click();

  // TODAY, with the plan open: Delta's blocks, and BEYOND's own shift, travel, get ready and sleep around them.
  const plan = screen.getByRole("dialog", { name: "TONIGHT'S PLAN" });
  await expect.element(plan.getByRole("button", { name: "ADD TO MY NIGHT" })).toBeVisible();
  await expect.element(plan.getByText("From what you told Delta, with your shift and sleep around it.", { exact: false })).toBeVisible();
  await expect.poll(() => [...document.querySelectorAll("[data-night-plan] [data-block]")].map((b) => b.getAttribute("data-block")))
    .toEqual(["WORKOUT", "OTHER", "GET_READY", "TRAVEL", "SHIFT", "MEAL", "SLEEP"]);
  expect(await db.events.filter((e) => e.type === "NIGHT_PLAN_SET").count()).toBe(0);
  for (const width of [412, 360, 320]) {
    await page.viewport(width, 900);
    expect(document.documentElement.scrollWidth, `${width} overflows`).toBeLessThanOrEqual(width);
  }
  await page.viewport(360, 900);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/night-plan-from-delta-360.png` });
  expect((await axe.run(plan.element(), { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
  await plan.getByRole("button", { name: "ADD TO MY NIGHT" }).click();
  await expect.element(screen.getByText("Added to your night.")).toBeVisible();
  const dayId = (await db.beyondDays.orderBy("startedAt").last())!.id;
  const saved = (await getNightPlan(dayId)).plan!;
  expect(saved.blocks.filter((b) => !b.fixed).map((b) => b.name)).toEqual(["Lift", "Dogs", "Lunch"]);

  // The lived-day bar: his blocks still ahead, outlined, and in the list as tonight's plan.
  await expect.poll(() => document.querySelectorAll(".cc-tl-span--tonight_plan").length).toBe(3);
  expect(document.querySelector("[data-day-map-summary]")?.textContent).toContain("Lift 16:45–17:00 (tonight's plan)");
});
