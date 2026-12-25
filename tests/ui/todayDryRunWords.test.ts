import { describe, expect, it } from "vitest";
import { flipLineText } from "../../src/ui/screens/today/FlipPlanLine";
import { prepPendingLine } from "../../src/ui/screens/today/plainShiftWords";
import type { FlipPlan } from "../../src/application/flipPlan";

/** Dry-run sweep of 2026-12-25, TODAY items #4 and #6 (pure). */
const plan = (kind: FlipPlan["kind"], short: string, title: string) => ({ kind, short, card: { plan: { title, plannedAt: "2026-10-28" } } }) as unknown as FlipPlan;

describe("#4: the flip line after the last shift", () => {
  it("stay late names its times as the days-off ones, so 03:00 doesn't read as tonight's bed at 07:15", () => {
    expect(flipLineText(plan("STAY_LATE", "Stay late: bed about 03:00, up about 12:00.", "Days off: bed about 03:00, up about 12:00")))
      .toBe("Days off: bed about 03:00, up about 12:00.");
  });
  it("flip back and the flip day keep their short line", () => {
    expect(flipLineText(plan("FLIP_BACK", "Flip back: up by 13:00, daylight 14:00–16:00, bed at your usual time.", "Up by 13:00, daylight 14:00, bed at your usual time")))
      .toBe("Flip back: up by 13:00, daylight 14:00–16:00, bed at your usual time.");
    expect(flipLineText(plan("BACK_ON", "Tonight stay up a couple of hours later than usual; nap before your 18:00 shift.", "x")))
      .toBe("Tonight stay up a couple of hours later than usual; nap before your 18:00 shift.");
  });
});

describe("#6: the shift-start message about PREP", () => {
  it("names work food and the water bottle, not food in general", () => {
    expect(prepPendingLine(["food", "bottle"])).toBe("On shift. Work food and bottle weren't marked ready before the shift.");
    expect(prepPendingLine(["food"])).toBe("On shift. Work food wasn't marked ready before the shift.");
    expect(prepPendingLine(["bottle"])).toBe("On shift. Your bottle wasn't marked filled before the shift.");
  });
});
