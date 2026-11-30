import { afterEach, expect, it, vi } from "vitest";
import { AlfredSession } from "../src/application/alfred/alfredClient";

const reply = (content: unknown[]) => new Response(JSON.stringify({
  id: "msg_test", type: "message", role: "assistant", model: "claude-haiku-5-5", content,
  stop_reason: "end_turn", usage: { input_tokens: 15, output_tokens: 5 },
}), { headers: { "content-type": "application/json" } });
const text = (value: string) => ({ type: "text", text: value });
const read = (id: string) => ({ type: "tool_use", id, name: "search_records", input: { query: "appointment" } });
const state = (client: AlfredSession) => {
  const session = client as unknown as { messages: unknown[]; openToolUses: unknown[]; pendingReads: unknown[] };
  return structuredClone([session.messages, session.openToolUses, session.pendingReads]);
};
afterEach(() => vi.restoreAllMocks());

it.each(["first request", "third round", "freshness guard"])("rolls back the %s and retains the preceding exchange", async (failure) => {
  let checks = 0;
  let stale = false;
  const requests: unknown[] = [];
  const queue = [reply([text("Sleep Doctor appointment"), { type: "tool_use", id: "toolu_reminder", name: "add_reminder", input: { title: "Sleep Doctor" } }])];
  const request = vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
    requests.push(JSON.parse(String(init?.body)));
    const response = queue.shift();
    if (!response) return new Response(JSON.stringify({ error: { message: "synthetic request failure" } }), { status: 400 });
    return response;
  });
  // Construct after the fetch stub so the SDK captures the synthetic transport.
  const conversation = new AlfredSession("sk-ant-synthetic", "Synthetic records", {
    includePersonal: false,
    assertFresh: async () => { if (stale && ++checks === 2) throw new Error("CONTEXT_CHANGED"); },
  });
  await conversation.send("Sleep Doctor appointment");
  const before = state(conversation);
  if (failure === "third round") queue.push(reply([read("toolu_a")]), reply([read("toolu_b")]));
  if (failure === "freshness guard") { stale = true; queue.push(reply([text("Discard me")])); }
  const usage = conversation.usageUsd;
  await expect(conversation.send("Tomorrow, please")).rejects.toThrow();
  expect(state(conversation)).toEqual(before);
  if (failure !== "first request") expect(conversation.usageUsd).toBeGreaterThan(usage);
  stale = false;
  queue.push(reply([text("Sleep Doctor appointment tomorrow.")]));
  await expect(conversation.send("Tomorrow, please")).resolves.toMatchObject({ text: "Sleep Doctor appointment tomorrow." });
  const last = JSON.stringify(requests.at(-1));
  expect(last).toContain("Sleep Doctor appointment");
  expect(last.match(/Tomorrow, please/g)).toHaveLength(1);
  expect(request).toHaveBeenCalled();
});
