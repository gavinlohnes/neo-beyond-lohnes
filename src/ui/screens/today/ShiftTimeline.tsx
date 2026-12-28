import type { PlacedMark } from "../../../application/livedDayMap";
import "./shiftTimeline.css";

/**
 * GRAYSON-SHIFT-TIMELINE-001 (Gavin, 2026-12-28: "Build the shift timeline"; on the mockup, "I approve. Make it happen.").
 * TODAY's shift card while the shift runs: one big count to the end, one line for the in and out times (with FIX), and
 * the lived day's bar with the shift drawn on it: the window outlined, the part already worked filled, NOW, and the
 * night's marks on the bar itself. Reads only; FIX opens the existing shift sheet (SHIFT-CORRECT-001).
 */
export interface ShiftTimelineModel {
  /** The scheduled shift. */
  start: Date;
  end: Date;
  /** The recorded marks (tapped, or by schedule). */
  startedAt: Date;
  startBySchedule: boolean;
  /** The plan's last caffeine, when tonight has one. */
  caffeineAt?: Date | null;
}

const DAY = 24 * 3_600_000;
const clock = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const pct = (n: number) => `${(Math.min(1, Math.max(0, n)) * 100).toFixed(2)}%`;

/** "10:49" left to the scheduled end, or "0:20" past it. */
export function shiftCount(end: Date, now: Date): { text: string; over: boolean } {
  const ms = end.getTime() - now.getTime(), over = ms < 0, m = Math.ceil(Math.abs(ms) / 60_000);
  return { text: `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`, over };
}

const PIN_KINDS = new Set<PlacedMark["kind"]>(["CHECK_IN", "MEAL", "WATER"]);
const KEY: { kind: string; label: string }[] = [
  { kind: "CHECK_IN", label: "CHECK-IN" }, { kind: "MEAL", label: "MEAL" }, { kind: "WATER", label: "WATER" },
];

const SPAN_KEY: { kind: string; label: string }[] = [
  { kind: "SLEEP", label: "SLEEP" }, { kind: "WORKOUT", label: "LIFT" }, { kind: "NAP_PLAN", label: "NAP PLAN" },
  { kind: "SLEEP_PLAN", label: "SLEEP PLAN" }, { kind: "DAYLIGHT_PLAN", label: "DAYLIGHT" },
  { kind: "TONIGHT_PLAN", label: "TONIGHT" },
];

export function ShiftTimeline({ model, now, dayStart, marks, onFix }: {
  model: ShiftTimelineModel; now: Date; dayStart: Date; marks: readonly PlacedMark[];
  onFix?: (() => void) | undefined;
}) {
  const base = dayStart.getTime();
  const at = (d: Date) => (d.getTime() - base) / DAY;
  const inAt = model.startedAt, count = shiftCount(model.end, now);
  const sleepPlan = marks.find((m) => m.kind === "SLEEP_PLAN" && m.to !== null && m.from >= at(model.end) - 0.001);
  const pins = marks.filter((m) => PIN_KINDS.has(m.kind) && m.to === null);
  // Everything else the day map carries (Garmin sleep, a workout, the other planned windows) stays on the bar as a span;
  // the work span itself is the shift outline.
  const spans = marks.filter((m) => m.to !== null && m.kind !== "WORK" && m !== sleepPlan);
  const caffeine = model.caffeineAt && at(model.caffeineAt) > 0 && at(model.caffeineAt) < 1 ? model.caffeineAt : null;
  const midnight = new Date(dayStart); midnight.setHours(24, 0, 0, 0);
  const label = `Tonight: shift ${clock(model.start)} to ${clock(model.end)}, in ${clock(inAt)}${model.startBySchedule ? " by schedule" : ""}, now ${clock(now)}, ${count.over ? `${count.text} past the end` : `${count.text} left`}.`;
  return <div className="stl" data-shift-timeline>
    <p className="stl__count" aria-hidden="true"><b>{count.over ? `+${count.text}` : count.text}</b><span>{count.over ? `PAST ${clock(model.end)}` : "LEFT"}</span></p>
    <p className="stl__meta mode-header__source">
      In <strong>{clock(inAt)}</strong>{model.startBySchedule ? " by schedule" : ""} · out <strong>{clock(model.end)}</strong>
      {onFix && <> · <button type="button" className="stl__fix" aria-label="Fix the shift's times" onClick={onFix}>FIX</button></>}
    </p>
    <div className="stl__bar" role="img" aria-label={label}>
      <i className="stl__shift" style={{ left: pct(at(inAt < model.start ? inAt : model.start)), width: pct(at(model.end) - at(inAt < model.start ? inAt : model.start)) }} />
      <i className="stl__done" style={{ left: pct(at(inAt)), width: pct(Math.max(0, at(now) - at(inAt))) }} />
      {sleepPlan && <i data-mark className={`stl__sleep${sleepPlan.fresh ? " cc-tl-fresh" : ""}`} style={{ left: pct(sleepPlan.from), width: pct(sleepPlan.to! - sleepPlan.from) }} />}
      {spans.map((m, i) => <i key={`s${i}`} data-mark className={`stl__span stl__span--${m.kind.toLowerCase()}${m.fresh ? " cc-tl-fresh" : ""}`} style={{ left: pct(m.from), width: pct(Math.max(m.to! - m.from, 0.008)) }} />)}
      {pins.map((m, i) => <i key={i} data-mark className={`stl__mark stl__mark--${m.kind.toLowerCase()}${m.fresh ? " cc-tl-fresh" : ""}`} style={{ left: pct(m.from) }} />)}
      {caffeine && <i className="stl__mark stl__mark--caffeine" style={{ left: pct(at(caffeine)) }} />}
      <i className="stl__now" style={{ left: pct(at(now)) }} />
    </div>
    <div className="stl__ticks" aria-hidden="true">
      <span className="stl__edge" style={{ left: pct(at(model.start)) }}>{clock(model.start)}</span>
      {at(midnight) - at(model.start) > 0.12 && at(model.end) - at(midnight) > 0.12 && <span style={{ left: pct(at(midnight)) }}>00:00</span>}
      <span className="stl__edge" style={{ left: pct(at(model.end)) }}>{clock(model.end)}</span>
      {sleepPlan && <span style={{ left: pct((sleepPlan.from + sleepPlan.to!) / 2) }}>SLEEP</span>}
    </div>
    {(pins.length > 0 || spans.length > 0 || caffeine || sleepPlan) && <div className="stl__key" aria-hidden="true">
      {KEY.filter((k) => pins.some((m) => m.kind === k.kind)).map((k) => <span key={k.kind}><i className={`stl__swatch stl__swatch--${k.kind.toLowerCase()}`} />{k.label}</span>)}
      {caffeine && <span><i className="stl__swatch stl__swatch--caffeine" />LAST CAFFEINE {clock(caffeine)}</span>}
      {sleepPlan && <span><i className="stl__swatch stl__swatch--plan" />SLEEP PLAN</span>}
      {SPAN_KEY.filter((k) => spans.some((m) => m.kind === k.kind)).map((k) => <span key={k.kind}><i className={`stl__swatch stl__swatch--${k.kind.toLowerCase()}`} />{k.label}</span>)}
    </div>}
  </div>;
}
