import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render, cleanup } from "vitest-browser-react";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { captureItem, startDay, submitCheckIn } from "../../src/application/commands";
import { buildAlfredContext } from "../../src/application/alfred/alfredContext";
import { COACH_NOW_ASK, COACH_REVIEW_ASK, PLAN_MY_WEEK_ASK } from "../../src/ui/components/AlfredSheet";
import { getDays, searchRecords } from "../../src/application/alfred/alfredSearch";
import { getMemories } from "../../src/application/alfred/alfredMemory";
import { getMemoryFacts } from "../../src/application/memory";
import { formatLocalDate } from "../../src/engine/scheduledContext";
import { db } from "../../src/persistence/db";

/** ALFRED-004: Alfred remembers, searches the whole history, reads periods, talks back, and debriefs. */
let requests: Record<string, unknown>[] = [];
const chats = () => requests.filter((b) => b.tools);
function reply(content: unknown[], stop = "tool_use") {
  return new Response(JSON.stringify({ id: "msg_1", type: "message", role: "assistant", model: "claude-haiku-5-5", content, stop_reason: stop, stop_sequence: null,
    usage: { input_tokens: 2000, output_tokens: 120, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }), { headers: { "content-type": "application/json" } });
}
let replies: (() => Response)[] = [];
beforeEach(async () => {
  await page.viewport(412, 915);
  requests = []; replies = [];
  try { localStorage.clear(); } catch { /* ignore */ }
  vi.spyOn(window, "fetch").mockImplementation(async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.startsWith("https://api.anthropic.com/")) throw new Error(`unexpected fetch ${url}`);
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    requests.push(body);
    if (!body.tools) return reply([{ type: "text", text: "Brief." }], "end_turn");
    return (replies.shift() ?? (() => reply([{ type: "text", text: "Done." }], "end_turn")))();
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function openAlfred() {
  const screen = await render(<App />);
  await screen.getByRole("button", { name: "Ask Alfred" }).first().click();
  return { screen, sheet: screen.getByRole("dialog", { name: "ALFRED" }) };
}

describe("ALFRED-004 memory", () => {
  it("keeps a fact on SAVE, carries it into his records, opens it in MORE · Memory and stops it on the owner's word", async () => {
    await startDay();
    localStorage.setItem("beyond.alfredKey", "sk-ant-test-key");
    replies = [() => reply([{ type: "tool_use", id: "t1", name: "remember", input: { text: "Sam's birthday is March 3", topic: "PERSON" } }])];
    const { screen, sheet } = await openAlfred();
    await sheet.getByRole("textbox", { name: "Message Alfred" }).fill("remember Sam's birthday is March 3");
    await sheet.getByRole("button", { name: "SEND", exact: true }).click();
    await sheet.getByRole("group", { name: "Remember (person): Sam's birthday is March 3" }).getByRole("button", { name: "SAVE" }).click();
    await expect.poll(() => getMemories().then((m) => m.length)).toBe(1);
    expect(await buildAlfredContext()).toMatch(/WHAT HE ASKED YOU TO REMEMBER.*PERSON: Sam's birthday is March 3/);
    // GRAYSON-ONE-MEMORY-001: the card says "Remembered." and OPEN goes to the one list, MORE · Memory.
    await expect.element(sheet.getByText("Remembered.", { exact: true })).toBeVisible();
    expect((await axe.run(sheet.element())).violations).toEqual([]);
    await sheet.getByRole("button", { name: /^Open in Memory: / }).click();
    await expect.element(sheet).not.toBeInTheDocument();
    const fact = screen.getByRole("article").filter({ hasText: "Sam's birthday is March 3" });
    await expect.element(fact).toBeVisible();
    await expect.element(fact).toHaveTextContent("You told Delta");
    // OPEN lands on this fact with its editor already open.
    await fact.getByRole("button", { name: "STOP USING", exact: true }).click();
    await expect.poll(() => getMemories().then((m) => m.length)).toBe(0);
    expect((await getMemoryFacts())[0]!.status).toBe("IRRELEVANT");
    expect((await getMemoryFacts())[0]!.history).toHaveLength(2);
  });
});

describe("ALFRED-004 reading the whole history", () => {
  it("runs search_records himself and answers from what it found", async () => {
    await startDay();
    await captureItem("Called the CPAP supply place about a new mask");
    localStorage.setItem("beyond.alfredKey", "sk-ant-test-key");
    replies = [
      () => reply([{ type: "tool_use", id: "r1", name: "search_records", input: { query: "CPAP" } }]),
      () => reply([{ type: "text", text: "You last noted the CPAP place today." }], "end_turn"),
    ];
    const { sheet } = await openAlfred();
    await sheet.getByText("MORE THINGS ALFRED CAN DO", { exact: true }).click();
    await sheet.getByRole("button", { name: "When did I last…?" }).click();
    await expect.element(sheet.getByRole("textbox", { name: "Message Alfred" })).toHaveValue("When did I last ");
    await sheet.getByRole("textbox", { name: "Message Alfred" }).fill("What's the story with the CPAP place?");
    await sheet.getByRole("button", { name: "SEND", exact: true }).click();
    await expect.element(sheet.getByText("You last noted the CPAP place today.")).toBeVisible();
    expect(chats()).toHaveLength(2);
    const result = JSON.stringify((chats()[1]!.messages as { content: unknown }[]).at(-1)!.content);
    expect(result).toContain("tool_result");
    expect(result).toContain("CPAP supply place");
    expect(sheet.element().querySelectorAll(".alfred-card")).toHaveLength(0);
  });

  it("search and get_days read stored records only", async () => {
    const day = await startDay();
    await captureItem("Bench felt strong");
    expect(await searchRecords("bench strong")).toMatch(/^1 match for "bench strong"/);
    expect(await searchRecords("nothing-like-this")).toBe('No records match "nothing-like-this".');
    const around = (d: number) => formatLocalDate(new Date(new Date(day.startedAt).getTime() + d * 86_400_000));
    expect(await getDays(around(-1), around(1))).toMatch(/^1 lived days/);
    expect(await getDays("1999-01-01", "1999-01-07")).toMatch(/^No BEYOND days/);
  });
});

describe("ALFRED-004 talk mode and starters", () => {
  it("offers the debrief and the planning starters; Speak answers is remembered", async () => {
    await startDay();
    localStorage.setItem("beyond.alfredKey", "sk-ant-test-key");
    const { sheet } = await openAlfred();
    await expect.element(sheet.getByRole("button", { name: "DEBRIEF MY SHIFT" })).toBeVisible();
    await sheet.getByText("MORE THINGS ALFRED CAN DO", { exact: true }).click();
    for (const name of ["Weekly review", "Plan my flip", "Meal plan + grocery list"]) await expect.element(sheet.getByRole("button", { name })).toBeVisible();
    await sheet.getByRole("button", { name: "Speak answers" }).click();
    await expect.element(sheet.getByRole("button", { name: "Speaking answers" })).toHaveAttribute("aria-pressed", "true");
    expect(localStorage.getItem("beyond.alfredSpeak")).toBe("1");
    await sheet.getByRole("button", { name: "Weekly review" }).click();
    await expect.poll(() => chats().length).toBe(1);
    expect(JSON.stringify(chats()[0]!.messages)).toContain("weekly review");
  });

  it("opens as an owner-controlled coach workspace with bounded now, week and review jobs", async () => {
    const day = await startDay();
    const { recommendation } = await submitCheckIn(day.id, { energy: 2, stress: 4, mood: 2, soreness: 2, alcoholUrge: 1 });
    localStorage.setItem("beyond.alfredKey", "sk-ant-test-key");
    const { sheet } = await openAlfred();
    await expect.element(sheet.getByRole("heading", { name: "Understand. Plan. Decide." })).toBeVisible();
    await expect.element(sheet.getByText(/BEYOND keeps recommendation authority/)).toBeVisible();
    for (const width of [320, 360, 412]) {
      await page.viewport(width, 800);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    }
    await sheet.getByRole("button", { name: /Explain today/ }).click();
    await expect.poll(() => chats().length).toBe(1);
    expect(JSON.stringify(chats()[0]!.messages)).toContain(COACH_NOW_ASK);
    const suppliedContext = JSON.stringify(chats()[0]!.system);
    expect(suppliedContext).toContain(`BEYOND CURRENT RECOMMENDATION: ${recommendation.kind}`);
    expect(suppliedContext).toContain(recommendation.title);
    expect(suppliedContext).toContain(recommendation.rationale);
    expect(COACH_NOW_ASK).toContain("Do not create or rank a new recommendation");
    expect(COACH_REVIEW_ASK).not.toMatch(/end with|optional question/i);
    expect(PLAN_MY_WEEK_ASK).toContain("I'll save the ones I want");
    expect((await axe.run(sheet.element())).violations).toEqual([]);
  });
});

describe("GRAYSON-ONE-MEMORY-001 the sheet's Memory link", () => {
  it("opens MORE · Memory, the one list, instead of a list of its own", async () => {
    await startDay();
    await db.alfredMemories.add({ id: "old-1", text: "Garage code is 4471", topic: "HOME", savedAt: "2026-01-01T12:00:00.000Z" });
    const { screen, sheet } = await openAlfred();
    expect(sheet.getByRole("group", { name: "What Alfred remembers" }).elements()).toHaveLength(0);
    await sheet.getByRole("button", { name: "Memory", exact: true }).click();
    await expect.element(sheet).not.toBeInTheDocument();
    await expect.element(screen.getByText("1 old Delta entry to review", { exact: true })).toBeVisible();
  });
});
