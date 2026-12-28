import type { FlipPlan } from "../../../application/flipPlan";
import "./lifeState.css";

/**
 * Dry-run sweep #4 (2026-12-25): after the last shift of a run, "Stay late: bed about 03:00, up about 12:00." showed at
 * 07:15, when 03:00 had passed and he was going to bed at 08:00. Those times are for his days off, so the line says so,
 * with the plan's own words ("Days off: bed about 03:00, up about 12:00"). Flip back and flip day keep their short line.
 */
export function flipLineText(plan: Pick<FlipPlan, "kind" | "short" | "card">): string {
  return plan.kind === "STAY_LATE" ? `${plan.card.plan.title}.` : plan.short;
}

/**
 * GRAYSON-FLIP-PLAN-001 (Gavin, 2026-11-25: "Quiet line"): the rotation flip's one short line among TODAY's quiet
 * lines (FLIP_PLAN), so the day's next action never moves. Muted, 16 px, never red; the tap opens ROUTE at the card.
 */
export function FlipPlanLine({ line, onOpen }: { line: string; onOpen?: (() => void) | undefined }) {
  return onOpen
    ? <button type="button" className="today-flip-line" data-flip-line onClick={onOpen} aria-label={`${line} Open the flip plan in ROUTE`}>{line}</button>
    : <p className="today-flip-line" data-flip-line>{line}</p>;
}
