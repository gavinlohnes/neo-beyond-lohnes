import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render, cleanup } from "vitest-browser-react";
import axe from "axe-core";
import { AlfredSheet } from "../../src/ui/components/AlfredSheet";
import { startDay, logWater, setWorkContext } from "../../src/application/commands";
import { getObligations } from "../../src/application/intentQueries";
import { db } from "../../src/persistence/db";
import { disconnectGoogleCalendar } from "../../src/application/googleCalendar";
import "../../src/ui/styles/global.css";

const shots = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const key = "beyond.alfredKey";
const text = (value: string) => ({ type: "text", text: value });
const reminder = (date: string) => ({ type: "tool_use", id: "toolu_appointment", name: "add_reminder", input: { title: "Sleep Doctor appointment", due_date: date, when_note: "08:45", note: "Peoria" } });
const reply = (content: unknown[]) => new Response(JSON.stringify({
  id: "msg_test", type: "message", role: "assistant", model: "claude-haiku-5-5", content,
  stop_reason: "end_turn", usage: { input_tokens: 40, output_tokens: 18 },
}), { headers: { "content-type": "application/json" } });

beforeEach(async () => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 29, 20, 2));
  await page.viewport(360, 800);
});
afterEach(async () => { await cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); localStorage.clear(); });

function mockClaude(queue: (() => Response | Promise<Response>)[]) {
  const requests: Record<string, unknown>[] = [];
  vi.spyOn(window, "fetch").mockImplementation(async (input, init) => {
    if (!String(input instanceof Request ? input.url : input).startsWith("https://api.anthropic.com/")) throw new Error("Unexpected network request");
    requests.push(JSON.parse(String(init?.body ?? "{}")));
    const call = queue.shift();
    if (!call) throw new Error("Unexpected Claude request");
    return call();
  });
  return requests;
}

const renderSheet = () => render(<AlfredSheet open onClose={() => {}} onSaved={() => {}} />);
async function send(sheet: Awaited<ReturnType<typeof render>>, words: string) {
  await sheet.getByRole("textbox", { name: "Message Delta" }).fill(words);
  await sheet.getByRole("button", { name: "SEND", exact: true }).click();
}
async function capture(name: string) {
  if (shots) await page.screenshot({ path: `${shots}/360-${name}.png` });
}

it("keeps the Sleep Doctor exchange when a send fails, then edits and saves what is shown", async () => {
  await startDay();
  localStorage.setItem(key, "sk-ant-synthetic");
  const requests = mockClaude([
    () => reply([text("I have the Sleep Doctor appointment in Peoria.")]),
    () => new Response(JSON.stringify({ error: { message: "synthetic failure" } }), { status: 400 }),
    () => reply([text("Sleep Doctor appointment: Mon, Nov 30 at 08:45."), reminder("2026-11-30")]),
  ]);
  const sheet = await renderSheet();
  await send(sheet, "I need to discuss the Sleep Doctor appointment.");
  await expect.element(sheet.getByText("I have the Sleep Doctor appointment in Peoria.")).toBeVisible();
  await send(sheet, "Tomorrow, please.");
  await expect.element(sheet.getByText(/Didn't send/)).toBeVisible();
  await expect.element(sheet.getByRole("textbox", { name: "Message Delta" })).toHaveValue("Tomorrow, please.");
  await capture("failed-retry");
  await sheet.getByRole("button", { name: "RETRY", exact: true }).click();
  await expect.element(sheet.getByText("Sleep Doctor appointment: Mon, Nov 30 at 08:45.")).toBeVisible();
  const history = JSON.stringify(requests.at(-1)?.messages);
  expect(history).toContain("I have the Sleep Doctor appointment in Peoria.");
  expect(history.match(/Tomorrow, please\./g)).toHaveLength(1);
  await capture("after-retry");
  await expect.element(sheet.getByRole("group", { name: /Remind: Sleep Doctor appointment · Mon, Nov 30 · 08:45/ })).toBeVisible();
  const card = sheet.getByRole("group", { name: /^Remind: Sleep Doctor appointment/ });
  await capture("reminder");
  await card.getByRole("button", { name: "CHANGE" }).click();
  await card.getByLabelText("Reminder date").fill("2026-12-01");
  // P-TIME FP-T1: the reminder time is the typed 24-hour box, four digits.
  await expect.element(card.getByLabelText("Reminder time (optional)")).toHaveAttribute("inputmode", "numeric");
  await card.getByLabelText("Reminder time (optional)").fill("0915");
  await capture("change");
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 800);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    expect((await axe.run(sheet.getByRole("dialog").element(), { runOnly: ["wcag2a", "wcag2aa"] })).violations).toEqual([]);
  }
  await card.getByRole("button", { name: "SAVE", exact: true }).click();
  await expect.poll(getObligations).toMatchObject([{ title: "Sleep Doctor appointment", dueAt: "2026-12-01", remindAt: "09:15", description: "Peoria" }]);
}, 30_000);

it("uses the offline appointment card and the editable lived-night preference", async () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const day = await startDay();
  await setWorkContext(day.id, "WORK", "MANUAL");
  const sheet = await renderSheet();
  await send(sheet, "Add Sleep Doctor appointment for 0845 in Peoria to my calendar");
  await expect.element(sheet.getByRole("group", { name: /Sleep Doctor appointment · Mon, Nov 30 · 08:45 · Peoria/ })).toBeVisible();
  vi.setSystemTime(new Date(2026, 10, 30, 2));
  await send(sheet, "Remind me to call the lab tomorrow");
  await expect.element(sheet.getByRole("group", { name: /Call the lab · Mon, Nov 30/ })).toBeVisible();
  await sheet.getByRole("button", { name: "Limits", exact: true }).click();
  const setting = sheet.getByLabelText("After midnight, 'tomorrow' means");
  await expect.element(setting).toHaveValue("sleep");
  await capture("night-setting");
  await setting.selectOptions("calendar");
  await send(sheet, "Remind me to call the clinic tomorrow");
  await expect.element(sheet.getByRole("group", { name: /Call the clinic · Tue, Dec 1/ })).toBeVisible();
});

it("refreshes operational records without losing history, retries once mid-send, and rejects past cards", async () => {
  const day = await startDay();
  localStorage.setItem(key, "sk-ant-synthetic");
  const requests = mockClaude([
    () => reply([text("I have the earlier appointment details.")]),
    async () => { await logWater(day.id, 8); return reply([text("Discard this stale reply.")]); },
    () => reply([reminder("2026-11-27")]),
    () => reply([text("That date has passed.")]),
  ]);
  const sheet = await renderSheet();
  await send(sheet, "Discuss the appointment.");
  await expect.element(sheet.getByText("I have the earlier appointment details.")).toBeVisible();
  await logWater(day.id, 7);
  await send(sheet, "Use that date, please.");
  await expect.element(sheet.getByText("That date has passed.")).toBeVisible();
  expect(requests).toHaveLength(4);
  expect(JSON.stringify(requests[1]?.messages)).toContain("[BEYOND: records refreshed at 20:02.");
  expect(JSON.stringify(requests[2]?.messages)).toContain("I have the earlier appointment details.");
  expect(JSON.stringify(requests[2]?.messages)).not.toContain("Discard this stale reply.");
  expect(JSON.stringify(requests[3]?.messages)).toContain("That date has passed; check the day with him.");
  expect(sheet.getByRole("group", { name: /Remind: Sleep Doctor/ }).elements()).toHaveLength(0);
});

it("clears model and visible history on the personal-context toggle and on New Conversation", async () => {
  await startDay();
  localStorage.setItem(key, "sk-ant-synthetic");
  const requests = mockClaude([
    () => reply([text("Private first exchange.")]),
    () => reply([text("Fresh after changing sharing.")]),
    () => reply([text("Fresh on request.")]),
  ]);
  const sheet = await renderSheet();
  await send(sheet, "Discuss my appointment details.");
  await expect.element(sheet.getByText("Private first exchange.")).toBeVisible();
  await sheet.getByText("CONTEXT & SOURCES", { exact: true }).click();
  await sheet.getByRole("checkbox", { name: /^Include my Missions/ }).click();
  await send(sheet, "Discuss the second appointment.");
  await expect.element(sheet.getByText("Fresh after changing sharing.")).toBeVisible();
  expect(JSON.stringify(requests[1]?.messages)).not.toContain("Private first exchange.");
  expect(sheet.getByText("Private first exchange.").elements()).toHaveLength(0);
  await sheet.getByRole("button", { name: "NEW CONVERSATION" }).click();
  await send(sheet, "Discuss the third appointment.");
  await expect.element(sheet.getByText("Fresh on request.")).toBeVisible();
  expect(JSON.stringify(requests[2]?.messages)).not.toContain("Fresh after changing sharing.");
});

it("drops past replies when a shared note is removed or Calendar is disconnected", async () => {
  const day = await startDay();
  await db.dailyNotes.put({ dayId: day.id, text: "Private note details.", createdAt: day.startedAt, updatedAt: day.startedAt });
  localStorage.setItem(key, "sk-ant-synthetic");
  localStorage.setItem("beyond.googleCalendar", JSON.stringify({ accessToken: "synthetic" }));
  localStorage.setItem("beyond.googleCalendar.events", JSON.stringify([
    { id: "private-event", title: "Private event details", start: "2026-12-01", end: "2026-12-02", allDay: true, calendar: "primary" },
  ]));
  const requests = mockClaude([
    () => reply([text("I read the private note details.")]),
    () => reply([text("I read the private event details.")]),
    () => reply([text("Calendar disconnected.")]),
  ]);
  const sheet = await renderSheet();
  await sheet.getByText("CONTEXT & SOURCES", { exact: true }).click();
  await sheet.getByRole("checkbox", { name: /^Include my Missions/ }).click();
  await send(sheet, "Discuss the uploaded information.");
  await expect.element(sheet.getByText("I read the private note details.")).toBeVisible();
  expect(JSON.stringify(requests[0]?.system)).toContain("Private note details.");
  await db.dailyNotes.delete(day.id);
  await send(sheet, "Discuss the other information.");
  await expect.element(sheet.getByText("I read the private event details.")).toBeVisible();
  expect(JSON.stringify(requests[1])).not.toMatch(/private note details/i);
  disconnectGoogleCalendar();
  await send(sheet, "Discuss what you can see now.");
  await expect.element(sheet.getByText("Calendar disconnected.")).toBeVisible();
  expect(JSON.stringify(requests[2])).not.toMatch(/private event details/i);
});

it("ignores late voice callbacks when sharing is disabled or a new conversation starts", async () => {
  await startDay();
  localStorage.setItem(key, "sk-ant-synthetic");
  localStorage.setItem("beyond.alfredSpeak", "1");
  const requests = mockClaude([]);
  const instances: FakeRecognition[] = [];
  class FakeRecognition {
    onresult?: (event: { results: { transcript: string }[][] }) => void;
    onend?: () => void;
    constructor() { instances.push(this); }
    start() {}
    stop() { this.onend?.(); }
    abort() {}
  }
  vi.stubGlobal("SpeechRecognition", FakeRecognition);
  try {
    const sheet = await renderSheet();
    await sheet.getByText("CONTEXT & SOURCES", { exact: true }).click();
    const sharing = sheet.getByRole("checkbox", { name: /^Include my Missions/ });
    await sharing.click();
    for (const reset of [sharing, sheet.getByRole("button", { name: "NEW CONVERSATION" })]) {
      await sheet.getByRole("button", { name: "TALK", exact: true }).click();
      const recognition = instances.at(-1)!;
      recognition.onresult?.({ results: [[{ transcript: "Private voice draft." }]] });
      const draft = sheet.getByRole("textbox", { name: "Message Delta" });
      await expect.element(draft).toHaveValue("Private voice draft.");
      await reset.click();
      recognition.onresult?.({ results: [[{ transcript: "Late private voice draft." }]] });
      recognition.onend?.();
      await expect.element(draft).toHaveValue("");
      expect(requests).toHaveLength(0);
    }
  } finally { vi.unstubAllGlobals(); }
});
