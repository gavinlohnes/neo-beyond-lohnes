import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { logSleep, setWorkContext, startDay, submitCheckIn } from "../../src/application/commands";
import { describeComms, getCaveTonight } from "../../src/application/caveTonight";
import { getOrientation } from "../../src/application/orientation";
import { db } from "../../src/persistence/db";

/**
 * GRAYSON-CHECKIN-FACTS-001 (review of #1108) against real records, invented: four on, four off for 40 lived days,
 * main sleep about 6:30 on work days and 8:15 on days off. ORIENT names the kind of day the sleep belongs to; MESSAGES
 * compares with today's kind. A night is only "close to your usual" when it's near for the kind the sentence names.
 */
const at = (n: number, h: number, m = 0) => new Date(2026, 8, 1 + n, h, m);
const kindOf = (n: number) => Math.floor(n / 4) % 2 === 0 ? "WORK" as const : "OFF" as const;

async function live(days: number, last: number) {
  for (let n = 0; n < days; n++) {
    vi.setSystemTime(at(n, 16, 31));
    const day = await startDay(at(n, 16, 30).toISOString());
    await setWorkContext(day.id, kindOf(n), "MANUAL");
    vi.setSystemTime(at(n, 16, 45));
    await submitCheckIn(day.id, { energy: n % 2 ? 4 : 3, stress: 2, mood: 3, soreness: 1, alcoholUrge: 0 });
    vi.setSystemTime(at(n + 1, 13));
    await logSleep(day.id, n === days - 1 ? last : (kindOf(n) === "WORK" ? 385 : 490) + (n % 3) * 5, "PRIMARY");
  }
  vi.setSystemTime(at(days, 16, 40));
  const today = await startDay(at(days, 16, 30).toISOString());
  await setWorkContext(today.id, kindOf(days), "MANUAL");
  return today;
}
beforeEach(async () => { await db.open(); vi.useFakeTimers({ toFake: ["Date"] }); });
afterEach(() => { vi.useRealTimers(); db.close(); });

it("a short last night off isn't close to a day-off usual on the first work night, before or after the check-in", async () => {
  const today = await live(40, 395);
  expect(kindOf(39)).toBe("OFF"); expect(kindOf(40)).toBe("WORK");
  const before = (await getOrientation(new Date()))!;
  expect(before.sleep).toMatchObject({ state: "KNOWN", under: true, band: { kind: "OFF" } });
  expect(before.delta).toMatch(/^Last night was under your usual for a day off\./);
  await submitCheckIn(today.id, { energy: 2, stress: 2, mood: 3, soreness: 1, alcoholUrge: 0 });
  expect((await getOrientation(new Date()))!.delta).toBe("Energy 2, lower than your usual 3–4. Stress near your usual. Last night was under your usual for a day off.");
});

it("a night just under the usual of the same kind of day is close on ORIENT and near in MESSAGES", async () => {
  const today = await live(35, 370);
  expect(kindOf(34)).toBe("WORK"); expect(kindOf(35)).toBe("WORK");
  expect((await getOrientation(new Date()))!.delta).toMatch(/^Last night was close to your usual for a work day\./);
  await submitCheckIn(today.id, { energy: 2, stress: 2, mood: 3, soreness: 1, alcoholUrge: 0 });
  expect((await getOrientation(new Date()))!.delta).toBe("Energy 2, lower than your usual 3–4. Stress near your usual.");
  expect(describeComms(await getCaveTonight(new Date()))).toBe("Energy 2, lower than your usual 3–4. Sleep and stress near your usual.");
});
