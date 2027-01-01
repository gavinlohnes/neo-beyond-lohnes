import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import "../../src/ui/styles/fonts";
import { App } from "../../src/app/App";
import { logSleep, startDay, submitCheckIn } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { getPerformedSets } from "../../src/application/trainQueries";
import { getCheckInChain, getSleepEntries } from "../../src/application/queries";

/**
 * GRAYSON-TELL-DELTA-FIX-001 parts 1 and 2 on the phone: "last night I slept 6 and a half, not 7" and "my stress was a
 * 2, not a 4" each give one card with before and after; SAVE fixes it; UNDO puts it back; an UNDO that finds the entry
 * changed since says so and changes nothing. Invented records.
 */
let replies: (() => Response)[] = [];
function reply(content: unknown[], stop = "tool_use") {
  return new Response(JSON.stringify({ id: "msg_1", type: "message", role: "assistant", model: "claude-haiku-5-5", content, stop_reason: stop, stop_sequence: null,
    usage: { input_tokens: 2000, output_tokens: 120, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }), { headers: { "content-type": "application/json" } });
}
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  replies = [];
  try { localStorage.clear(); } catch { /* ignore */ }
  vi.spyOn(window, "fetch").mockImplementation(async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.startsWith("https://api.anthropic.com/")) throw new Error(`unexpected fetch ${url}`);
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    if (!body.tools) return reply([{ type: "text", text: "Brief." }], "end_turn");
    return (replies.shift() ?? (() => reply([{ type: "text", text: "Done." }], "end_turn")))();
  });
});
afterEach(async () => { await cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); try { localStorage.clear(); } catch { /* ignore */ } });

async function openDelta() {
  await page.viewport(360, 800);
  const screen = await render(<App />);
  await screen.getByRole("button", { name: "Ask Delta" }).first().click();
  return screen.getByRole("dialog", { name: "DELTA" });
}
const send = async (sheet: ReturnType<typeof page.getByRole>, text: string) => {
  await sheet.getByRole("textbox", { name: "Message Delta" }).fill(text);
  await sheet.getByRole("button", { name: "SEND", exact: true }).click();
};

describe("GRAYSON-TELL-DELTA-FIX-001", () => {
  it("a sleep: the card shows 7 h 00 min → 6 h 30 min; SAVE fixes it; UNDO puts it back", async () => {
    vi.setSystemTime(new Date(2026, 10, 20, 17));
    const day = await startDay();
    vi.setSystemTime(new Date(2026, 10, 21, 8));
    await logSleep(day.id, 420);
    vi.setSystemTime(new Date(2026, 10, 21, 9));
    const [sleep] = await getSleepEntries(day.id);
    localStorage.setItem("beyond.alfredKey", "sk-ant-test-key");
    replies = [() => reply([{ type: "tool_use", id: "f1", name: "fix_entry", input: { entry_id: sleep!.rootEventId, action: "correct", minutes: 390 } }])];
    const sheet = await openDelta();
    await send(sheet, "last night I slept 6 and a half, not 7");
    const card = sheet.getByRole("group", { name: /^Sleep on .+: 7 h 00 min → 6 h 30 min$/ });
    await expect.element(card).toBeVisible();
    expect((await getSleepEntries(day.id))[0]!.effectiveDurationMinutes).toBe(420);
    expect((await axe.run(sheet.element(), { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
    await card.getByRole("button", { name: "SAVE" }).click();
    await expect.poll(async () => (await getSleepEntries(day.id))[0]!.effectiveDurationMinutes).toBe(390);
    await card.getByRole("button", { name: /^Undo: / }).click();
    await expect.poll(async () => (await getSleepEntries(day.id))[0]!.effectiveDurationMinutes).toBe(420);
  });

  it("a check-in: only stress changes; UNDO after he changed it again says so and leaves it", async () => {
    vi.setSystemTime(new Date(2026, 10, 23, 17));
    const day = await startDay();
    vi.setSystemTime(new Date(2026, 10, 23, 20));
    const { checkIn } = await submitCheckIn(day.id, { energy: 3, stress: 4, mood: 3, soreness: 1, alcoholUrge: 0 });
    vi.setSystemTime(new Date(2026, 10, 23, 21));
    localStorage.setItem("beyond.alfredKey", "sk-ant-test-key");
    replies = [() => reply([{ type: "tool_use", id: "c1", name: "fix_check_in", input: { check_in_id: checkIn.id, stress: 2 } }])];
    const sheet = await openDelta();
    await send(sheet, "my stress was a 2 tonight, not a 4");
    const card = sheet.getByRole("group", { name: /^Check-in on .+ at 20:00: stress 4 → 2$/ });
    await expect.element(card).toBeVisible();
    await card.getByRole("button", { name: "SAVE" }).click();
    await expect.poll(async () => (await getCheckInChain(checkIn.id))!.current.stress).toBe(2);
    // He fixes it again on screen; Delta's UNDO no longer applies.
    const { correctCheckIn } = await import("../../src/application/checkInCorrectionCommands");
    await correctCheckIn((await getCheckInChain(checkIn.id))!.current.id, { energy: 3, stress: 1, mood: 3, soreness: 1, alcoholUrge: 0 });
    await card.getByRole("button", { name: /^Undo: / }).click();
    await expect.element(sheet.getByRole("alert")).toHaveTextContent("That couldn't be undone");
    expect((await getCheckInChain(checkIn.id))!.current.stress).toBe(1);
  });

  it("a set: the card shows 100 lb × 5 → 100 lb × 6; SAVE fixes it; UNDO puts it back", async () => {
    vi.setSystemTime(new Date(2026, 10, 23, 17));
    const day = await startDay();
    await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
    vi.setSystemTime(new Date(2026, 10, 23, 18));
    const s = await startWorkout(day.id, "A", "STANDARD");
    vi.setSystemTime(new Date(2026, 10, 23, 18, 2));
    await logSet(day.id, s.id, "machine-chest-press", 1, 100, 5);
    vi.setSystemTime(new Date(2026, 10, 23, 18, 30));
    await completeWorkout(day.id, s.id, "STANDARD", "COMPLETED");
    vi.setSystemTime(new Date(2026, 10, 23, 21));
    const [set] = await getPerformedSets(s.id);
    localStorage.setItem("beyond.alfredKey", "sk-ant-test-key");
    replies = [() => reply([{ type: "tool_use", id: "s1", name: "fix_set", input: { set_id: set!.id, action: "correct", reps: 6 } }])];
    const sheet = await openDelta();
    await send(sheet, "my chest press set was 6 reps, not 5");
    const card = sheet.getByRole("group", { name: / set 1 on .+: 100 lb × 5 → 100 lb × 6$/ });
    await expect.element(card).toBeVisible();
    await card.getByRole("button", { name: "SAVE" }).click();
    await expect.poll(async () => (await getPerformedSets(s.id))[0]!.reps).toBe(6);
    await card.getByRole("button", { name: /^Undo: / }).click();
    await expect.poll(async () => (await getPerformedSets(s.id))[0]!.reps).toBe(5);
  });
});
