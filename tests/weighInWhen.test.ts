/**
 * Polish audit W5 (YOU sprint, 2026-12-14): a weigh-in can go on an earlier time that night. It counts at that time:
 * in the night's list, the weight trend and the most recent weight.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "../src/persistence/db";
import { logBodyweight, startDay } from "../src/application/commands";
import { getBodyweightEntries, getMostRecentBodyweight } from "../src/application/queries";
import { getBodyweightHistoryWithSources } from "../src/application/bodyTrendQueries";

beforeEach(async () => { await db.delete(); await db.open(); vi.useFakeTimers({ toFake: ["Date"] }); });
afterEach(() => { vi.useRealTimers(); });

it("an earlier time places the weigh-in before one logged since, everywhere weight is read", async () => {
  vi.setSystemTime(new Date(2026, 11, 14, 18, 0));
  const day = await startDay();
  vi.setSystemTime(new Date(2026, 11, 14, 20, 0));
  await logBodyweight(day.id, 182);
  vi.setSystemTime(new Date(2026, 11, 14, 21, 0));
  // He weighed at 18:30 before work and logs it now.
  await logBodyweight(day.id, 184, new Date(2026, 11, 14, 18, 30).toISOString());

  expect((await getBodyweightEntries(day.id)).map((e) => [e.effectiveWeightLbs, new Date(e.recordedAt).getHours()])).toEqual([[184, 18], [182, 20]]);
  expect((await getBodyweightHistoryWithSources()).map((w) => w.weightLbs)).toEqual([184, 182]);
  expect(await getMostRecentBodyweight()).toBe(182);
});

it("refuses a time ahead of now or outside the night, and writes nothing", async () => {
  vi.setSystemTime(new Date(2026, 11, 14, 18, 0));
  const day = await startDay();
  vi.setSystemTime(new Date(2026, 11, 14, 20, 0));
  await expect(logBodyweight(day.id, 182, new Date(2026, 11, 14, 22, 0).toISOString())).rejects.toThrow(/WEIGH_IN_AHEAD/);
  await expect(logBodyweight(day.id, 182, new Date(2026, 11, 14, 12, 0).toISOString())).rejects.toThrow(/LOG_TIME_OUTSIDE_DAY/);
  expect(await db.events.where("type").equals("BODYWEIGHT_LOGGED").count()).toBe(0);
});

it("without a time it is logged now, as before", async () => {
  vi.setSystemTime(new Date(2026, 11, 14, 18, 0));
  const day = await startDay();
  vi.setSystemTime(new Date(2026, 11, 14, 19, 15));
  await logBodyweight(day.id, 183.2);
  const [event] = await db.events.where("type").equals("BODYWEIGHT_LOGGED").toArray();
  expect(event!.occurredAt).toBe(event!.recordedAt);
});
