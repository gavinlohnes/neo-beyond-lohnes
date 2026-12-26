import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { logBodyweight, logSleep, logWater, startDay } from "../../src/application/commands";
import { createObligation } from "../../src/application/intentCommands";
import { rememberFact } from "../../src/application/alfred/alfredMemory";
import { addHomeItem } from "../../src/application/homeCommands";
import { answerQuestion } from "../../src/application/helper/freeAnswers";

/** FREE-HELPER-001: answers come from his records, say what's missing, and never invent. Invented data. */
beforeEach(async () => { await db.open(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 2, 17)); });
afterEach(() => { vi.useRealTimers(); db.close(); });

it("says honestly when nothing is logged", async () => {
  expect(await answerQuestion("how much water today?")).toBe("No day is started yet, so there's no water to count.");
  await startDay();
  expect(await answerQuestion("how much water today?")).toBe("No water logged today yet.");
  expect(await answerQuestion("how did I sleep this week?")).toBe("No main sleep logged in the last 7 days.");
});

it("answers today's numbers and sleep with how many days stand behind them", async () => {
  const day = await startDay();
  await logWater(day.id, 16); await logWater(day.id, 20);
  await logSleep(day.id, 390, "PRIMARY");
  expect(await answerQuestion("how much water so far")).toBe("Water today: 36 oz.");
  expect(await answerQuestion("how did I sleep this week?")).toBe("Main sleep, last 7 days: average 6h 30m, from 1 of 1 days logged.");
  expect(await answerQuestion("how did I sleep last night?")).toMatch(/^Last main sleep logged: 6h 30m/);
});

it("lists what's planned or due, and looks up what he asked Alfred to keep", async () => {
  await createObligation({ title: "Call the bank", plannedAt: "2026-11-03" });
  await createObligation({ title: "Pay the car", dueAt: "2026-11-05" });
  expect(await answerQuestion("what's due this week?")).toBe("Tue, Nov 3: Call the bank (planned)\nThu, Nov 5: Pay the car (due)");
  expect(await answerQuestion("what's planned tomorrow?")).toBe("Tue, Nov 3: Call the bank (planned)");
  expect(await answerQuestion("anything due friday?")).toBe("Nothing planned or due on Fri, Nov 6.");
  await rememberFact("Locker number is 214", "WORK");
  await addHomeItem({ item: "Furnace filter", details: "16x25x1" });
  expect(await answerQuestion("locker number?")).toMatch(/^Locker number is 214 \(saved /);
  expect(await answerQuestion("filter size?")).toMatch(/^Furnace filter: 16x25x1 \(saved /);
});

it("knows when it doesn't know", async () => {
  expect(await answerQuestion("should I train tonight?")).toBeNull();
  expect(await answerQuestion("why am I so tired lately")).toBeNull();
  expect(await answerQuestion("what's the capital of France?")).toBeNull();
});

it("doesn't answer advice, food facts or other days with today's totals (review of #366)", async () => {
  const day = await startDay();
  await logWater(day.id, 16);
  for (const q of ["how many calories in a banana?", "how much water should I drink?", "how many calories did I eat Monday?",
    "should I sleep more?", "is my protein enough?", "how much protein in my shake?"]) expect(await answerQuestion(q), q).toBeNull();
  expect(await answerQuestion("how much water have I had?")).toBe("Water today: 16 oz.");
});

it("yesterday means the lived day before this one, not just the second-newest record", async () => {
  vi.setSystemTime(new Date(2026, 9, 28, 17)); await startDay();
  vi.setSystemTime(new Date(2026, 10, 2, 17)); await startDay();
  expect(await answerQuestion("what did I eat yesterday?")).toBe("No day is recorded for yesterday.");
});

it("says how much protein is left against his own target, or that none is set (FREE-HELPER-002)", async () => {
  const day = await startDay();
  expect(await answerQuestion("how much protein do I have left?")).toBe("Protein today: nothing logged yet. No protein target is set.");
  await logBodyweight(day.id, 160);
  expect(await answerQuestion("how much protein do I have left?")).toMatch(/^No protein logged today yet\. Target: \d+ g\.$/);
});

it("next day off comes from the saved schedule, or says there is none (SHIFT-RUN-001)", async () => {
  expect(await answerQuestion("when is my next day off?")).toBe("There's no saved schedule to read that from. Set it in YOU → Plan → Work schedule.");
});

describe("SUPERCHARGE-001 item 5: more answered free", () => {
  it("answers steps, resting heart rate, weight and this week vs last honestly when nothing is recorded", async () => {
    const { answerQuestion } = await import("../../src/application/helper/freeAnswers");
    expect(await answerQuestion("How many steps today?")).toBe("No Garmin steps for today yet.");
    expect(await answerQuestion("What's my resting heart rate?")).toBe("No Garmin resting heart rate yet.");
    expect(await answerQuestion("What's my weight?")).toBe("No weight logged yet.");
    expect(await answerQuestion("What weight did I squat last time?")).not.toBe("No weight logged yet.");
    expect(await answerQuestion("Compare this week vs last week?")).toBe("No days recorded in the last two weeks.");
  });
});

it("answers what Delta has cost this month, by its new name or the old one, for free", async () => {
  localStorage.setItem("beyond.alfredSpend", JSON.stringify({ month: "2026-11", usd: 1.234 }));
  const line = "Delta this month: about $1.23 (BEYOND's estimate; the Anthropic console has the real bill).";
  expect(await answerQuestion("how much has delta cost this month?")).toBe(line);
  expect(await answerQuestion("what did I spend on Delta")).toBe(line);
  expect(await answerQuestion("how much did alfred cost")).toBe(line);
  expect(await answerQuestion("delta's spend this month")).toBe(line);
  expect(await answerQuestion("delta’s spend this month")).toBe(line);
  expect(await answerQuestion("what's the cost of claude")).toBe(line);
  expect(await answerQuestion("how much have I spent on the ai")).toBe(line);
  // Delta is also an airline and a plain word: these aren't about the assistant, so they get no spend line.
  for (const other of ["how much did my Delta flight cost", "Delta, what did I spend on groceries", "the delta in what I spent vs last month"]) {
    expect(await answerQuestion(other)).not.toBe(line);
  }
});
