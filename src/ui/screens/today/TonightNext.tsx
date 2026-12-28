import { useEffect, useState } from "react";
import { ListOrdered, Lock } from "lucide-react";
import { getDayLine, livedDayAround, type DayLinePoint } from "../../../application/dayLine";
import { getShiftSleepPlan, type ShiftSleepPlan } from "../../../application/shiftSleepPlan";
import { formatLocalDate } from "../../../engine/scheduledContext";
import { Panel } from "../../foundation/primitives";
import "../../foundation/foundation.css";
import "./tonightNext.css";

/**
 * P-TODAY, Layout A item 6 (Gavin, 2026-12-12, "1 A and A"): WHAT'S NEXT TONIGHT. The next few things he already has
 * tonight, in time order: the shift, the last caffeine, the eating window, a planned workout or shot day, and sleep,
 * shown as locked. Read only: every row comes from a plan or record the app already keeps (the day line ROUTE reads,
 * and the shift sleep plan), nothing is worked out here and nothing is saved by reading it. The full editable night
 * plan with its Edit plan button is row L7, not this pass.
 *
 * The shift sleep plan is read for the lived day TODAY shows (at its 16:30 start), not for now: read for now, it moves on to the
 * next shift the moment tonight's shift ends, and tonight's sleep would vanish just when he opens the phone after work.
 * The plan follows the standing schedule only, so its shift and sleep rows show only on a day TODAY holds as a work day;
 * on a day changed to OFF they would be untrue, and so would the caffeine cut-off made from them.
 */
export interface TonightItem {
  key: string;
  at: number;
  /** Sleep's end, for "07:30–15:00". */
  until?: number;
  label: string;
  locked?: true;
}

/** How many rows the list shows: "the next few". */
export const TONIGHT_NEXT_MAX = 6;

const clock = (at: number) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

const POINT_LABEL: Record<DayLinePoint["kind"], string> = {
  CAFFEINE: "Last caffeine",
  WINDOW_OPENS: "Eating window opens",
  WINDOW_CLOSES: "Eating window closes",
  WORKOUT: "Workout", // a planned workout shows its own name, "Workout B"
  SHOT_DAY: "Shot day",
};

/**
 * Pure: tonight's rows still ahead of `now` and inside the lived day (`dayEnd`), oldest first, at most
 * TONIGHT_NEXT_MAX. Sleep stays on the list while it is under way, and is never the row cut for room.
 */
export function buildTonightNext(points: readonly DayLinePoint[], plan: ShiftSleepPlan | null, now: Date, dayEnd: Date,
  day: { date: string; work: boolean; workStarted?: boolean; workEnded?: boolean } = { date: plan?.shift.date ?? "", work: true }): TonightItem[] {
  const at = now.getTime(), end = dayEnd.getTime();
  const ahead = (t: number) => t > at && t < end;
  const tonight = !!plan && plan.shift.date === day.date;
  const items: TonightItem[] = [];
  for (const p of points) {
    const t = Date.parse(p.at);
    if (p.passed || !ahead(t)) continue;
    // With tonight's plan in hand, its caffeine cut-off comes from it (below), so the rows agree. A plan that is
    // tonight's on a day TODAY holds as not a work day (a swap, leave) is the standing schedule's, not his: no
    // caffeine row then.
    if (tonight && p.kind === "CAFFEINE") continue;
    const name = p.kind === "WORKOUT" ? p.label.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : undefined;
    items.push({ key: `${p.kind}-${p.at}`, at: t, label: name ?? POINT_LABEL[p.kind] });
  }
  if (plan && tonight && day.work) {
    const start = Date.parse(plan.shift.start), stop = Date.parse(plan.shift.end), caffeine = Date.parse(plan.caffeineAt);
    // His own marks win over the schedule: a started shift has no "starts" row, an ended one no "ends" row.
    if (!day.workStarted && !day.workEnded && ahead(start)) items.push({ key: `SHIFT_START-${plan.shift.start}`, at: start, label: "Shift starts" });
    if (!day.workEnded && ahead(stop)) items.push({ key: `SHIFT_END-${plan.shift.end}`, at: stop, label: "Shift ends" });
    if (ahead(caffeine)) items.push({ key: `CAFFEINE-${plan.caffeineAt}`, at: caffeine, label: POINT_LABEL.CAFFEINE });
    for (const w of plan.windows) {
      if (w.kind !== "SLEEP") continue;
      const from = Date.parse(w.start), to = Date.parse(w.end);
      if (!(to > at) || from >= end) continue;
      items.push({ key: `SLEEP-${w.start}`, at: from, until: to, label: "Sleep", locked: true });
    }
  }
  items.sort((a, b) => a.at - b.at || a.key.localeCompare(b.key));
  const shown = items.slice(0, TONIGHT_NEXT_MAX);
  // Sleep is the night's anchor, shown as locked: it keeps its row, and the last other row gives way.
  const sleep = items.find((i) => i.locked);
  if (sleep && !shown.includes(sleep)) shown.splice(TONIGHT_NEXT_MAX - 1, 1, sleep);
  return shown;
}

type TonightRead = { points: DayLinePoint[]; plan: ShiftSleepPlan | null };
function readTonight(start: Date, end: Date, now: Date): Promise<TonightRead> {
  return Promise.all([getDayLine(start, end, now), getShiftSleepPlan(start).catch(() => null)]).then(([line, plan]) => ({ points: line.points, plan }));
}

/** Shortest form of a row for the tonight line: "18:00 shift", "07:30–14:15 sleep". */
const LINE_WORDS: Record<string, string> = { "Shift starts": "shift", "Shift ends": "shift ends", "Last caffeine": "last caffeine",
  "Eating window opens": "eating window opens", "Eating window closes": "eating window closes", "Shot day": "shot day", Sleep: "sleep" };
/** How many of tonight's rows the line under the shift header carries. */
export const TONIGHT_LINE_MAX = 4;

/** Pure: the tonight line's words from the list's rows, the first few, sleep kept like the list keeps it. */
export function tonightLineText(items: readonly TonightItem[], now: Date): string | null {
  if (items.length === 0) return null;
  const shown = items.slice(0, TONIGHT_LINE_MAX);
  const sleep = items.find((i) => i.locked);
  if (sleep && !shown.includes(sleep)) shown.splice(TONIGHT_LINE_MAX - 1, 1, sleep);
  return shown.map((i) => `${i.at <= now.getTime() ? "now" : clock(i.at)}${i.until !== undefined ? `–${clock(i.until)}` : ""} ${LINE_WORDS[i.label] ?? i.label}`).join(" · ");
}

export function TonightNext({ active, refreshKey, now, dayStart, work, workStarted, workEnded, variant = "list" }: {
  active: boolean; refreshKey: number; now: Date;
  /** The lived day TODAY shows: a day opened early (EARLY-DAY-START-001) is tonight's, though now is before 16:30. */
  dayStart: Date;
  work: boolean; workStarted: boolean; workEnded: boolean;
  /**
   * "list": WHAT'S NEXT TONIGHT, Layout A item 6. "line": one line under the shift header with the next few times, so
   * 16:30's first screen shows tonight's plan with no scroll (Gavin, 2026-12-25, "All your picks": the tonight line).
   */
  variant?: "list" | "line";
}) {
  const [read, setRead] = useState<TonightRead | null | "ERROR">(null);
  const { start, end } = livedDayAround(dayStart);
  const tick = Math.floor(now.getTime() / (15 * 60_000));
  useEffect(() => {
    if (!active) return;
    let live = true;
    void readTonight(start, end, now)
      .then((r) => { if (live) setRead(r); }, () => { if (live) setRead("ERROR"); });
    return () => { live = false; };
    // Re-read when the lived day or the records change, and every 15 minutes; a passed row leaves on the next render.
  }, [active, refreshKey, start.getTime(), tick]);
  if (read === null) return null;
  if (read === "ERROR") return variant === "line" ? null
    : <section className="today-next" aria-label="What's next tonight"><p className="bf-meta" role="status">Tonight's plan couldn't be read. Your records are unchanged.</p></section>;
  const items = buildTonightNext(read.points, read.plan, now, end, { date: formatLocalDate(start), work, workStarted, workEnded });
  if (variant === "line") {
    const text = tonightLineText(items, now);
    return text ? <p className="today-tonight-line" data-tonight-line><span className="today-tonight-line__key">TONIGHT</span> {text}</p> : null;
  }
  // T5 (polish audit): an empty card hides; a hidden mark says the read has landed.
  if (items.length === 0) return <span hidden data-today-next="none" />;
  return <section className="today-next" aria-label="What's next tonight">
    <Panel headingLevel={2} headingId="today-next-title" wide icon={<ListOrdered size={18} />} label="WHAT'S NEXT TONIGHT">
      <ol className="today-next__list">
        {items.map((item) => <li key={item.key} className={`today-next__row${item.locked ? " today-next__row--locked" : ""}`} data-today-next-row={item.key.split("-")[0]}>
          <span className="today-next__time">{item.at <= now.getTime() ? "NOW" : clock(item.at)}{item.until !== undefined && `–${clock(item.until)}`}</span>
          <span className="today-next__what">{item.label}</span>
          {item.locked && <span className="today-next__lock"><Lock size={14} aria-hidden="true" />LOCKED</span>}
        </li>)}
      </ol>
    </Panel>
  </section>;
}
