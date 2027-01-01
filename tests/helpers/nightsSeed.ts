import { vi } from "vitest";
import { endDay, markWorkEnded, markWorkStarted, startDay, updateSchedulePattern } from "../../src/application/commands";
import { setNightTag } from "../../src/application/nightDebrief";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import type { NightTag } from "../../src/domain/nightTag";

/**
 * GRAYSON-SHIFT-TIMELINE-001 slice C: made-up work nights on the default 2-2-3 rotation (18:00–06:00), Oct 1–26 2026,
 * through the app's own commands. On each work night he taps in at 18:00 plus `inLate` minutes, out at 06:00 plus
 * `outBy(n)` minutes (n counts work nights from 0), and names it `tag(n)`. Leaves fake Date on at Oct 27 17:00.
 */
export async function seedNights(outBy: (n: number) => number | null, tag: (n: number) => NightTag | null, inLate = 2): Promise<number> {
  vi.useFakeTimers({ toFake: ["Date"] });
  const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m);
  const { id: _i, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  vi.setSystemTime(at(1, 16, 30));
  await updateSchedulePattern(schedule);
  let n = 0;
  for (let d = 1; d <= 26; d++) {
    vi.setSystemTime(at(d, 16, 31));
    const day = await startDay(at(d, 16, 30).toISOString());
    if (day.workContext === "WORK") {
      vi.setSystemTime(at(d, 18, inLate)); await markWorkStarted(day.id);
      const by = outBy(n);
      if (by !== null) { vi.setSystemTime(at(d + 1, 6, by)); await markWorkEnded(day.id); }
      const t = tag(n);
      if (t) { vi.setSystemTime(at(d + 1, 6, 30)); await setNightTag(day.id, t); }
      n++;
    }
    vi.setSystemTime(at(d + 1, 16, 29));
    await endDay(day.id);
  }
  vi.setSystemTime(at(27, 17));
  return n;
}
