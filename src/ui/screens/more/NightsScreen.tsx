import { useEffect, useState } from "react";
import { byWeek, getNights, outBy, NIGHTS_PATTERN_FLOOR, type NightRow, type NightsView } from "../../../application/nightsQueries";
import { describeError } from "../../errorMessage";
import "./nights.css";

/**
 * GRAYSON-SHIFT-TIMELINE-001 slice C: YOU › NIGHTS. His work nights of the last 8 weeks as recorded, newest first,
 * by week: in, out, how he named it and the sleep after, with one pattern line on top. Reads only; a night is fixed
 * where it was recorded (OPEN DAY). No score, streak or verdict; "on time" is his own mark against his schedule.
 */
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dayWords = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const weekWords = (ymd: string) => { const [y, m, d] = ymd.split("-").map(Number) as [number, number, number]; return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" }).toUpperCase(); };
const ORDINAL = ["", "1st", "2nd", "3rd"];
// Review of #1120 (nit): 21st, 22nd, 23rd, but 11th to 13th.
const suffix = (n: number) => (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
const place = (n: number) => `${ORDINAL[n] ?? `${n}${suffix(n)}`} night`;
const TAG_WORDS = { CALM: "Calm", NORMAL: "Normal", BUSY: "Busy" } as const;

export function nightTimes(n: NightRow): string {
  const parts: string[] = [];
  if (n.inAt) parts.push(`In ${clock(n.inAt)}${n.inBySchedule ? " by schedule" : ""}`);
  if (n.outAt) {
    const by = outBy(n);
    parts.push(`out ${clock(n.outAt)}${n.outBySchedule ? " by schedule" : by !== null && by !== 0 ? ` (${by > 0 ? "+" : "−"}${Math.abs(by)} min)` : ""}`);
  }
  if (!parts.length) return n.scheduledStart && n.scheduledEnd ? `No marks · scheduled ${clock(n.scheduledStart)}–${clock(n.scheduledEnd)}` : "No marks";
  const s = parts.join(" · ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function NightsScreen({ active = true, onOpenDay }: { active?: boolean; onOpenDay?: ((dayId: string) => void) | undefined }) {
  const [view, setView] = useState<NightsView | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!active) return;
    let live = true;
    void getNights().then((v) => { if (live) { setView(v); setError(null); } }).catch((e) => { if (live) setError(describeError(e, "Your nights couldn't be read.")); });
    return () => { live = false; };
  }, [active]);
  if (error) return <p role="alert" className="meta">{error}</p>;
  if (!view) return <p role="status" className="meta">Reading your nights…</p>;
  const marked = view.nights.filter((n) => outBy(n) !== null).length;
  return <section className="nights" aria-label="Your nights">
    <p className="meta">Your work nights as recorded, the last 8 weeks. Fix a night on its day.</p>
    {view.nights.length === 0 ? <p className="meta">No finished work nights in the last 8 weeks yet.</p> : <>
      <p className="nights__pattern" data-nights-pattern>{view.line ?? `A pattern line shows once you've marked ${NIGHTS_PATTERN_FLOOR} nights out yourself; ${marked} so far.`}</p>
      <p className="meta">{view.summary.worked} {view.summary.worked === 1 ? "night" : "nights"} worked · {view.summary.tagged} named · {view.summary.busy} busy</p>
      {byWeek(view.nights).map((w) => <section key={w.monday} className="nights__week" aria-labelledby={`nights-${w.monday}`}>
        <h3 className="section-label" id={`nights-${w.monday}`}>WEEK OF {weekWords(w.monday)}</h3>
        <ul className="nights__list">
          {w.nights.map((n) => <li key={n.start} className="nights__night" data-night={n.dayId}>
            <div className="nights__head"><span className="nights__day">{dayWords(n.start)} · {place(n.position)}</span>{n.tag && <span className={`nights__tag nights__tag--${n.tag.toLowerCase()}`}>{TAG_WORDS[n.tag]}</span>}</div>
            <p className="meta nights__times">{nightTimes(n)}</p>
            {n.sleepHours !== undefined && <p className="meta">Slept {n.sleepHours.toFixed(1)} h after</p>}
            {onOpenDay && <button type="button" className="btn-secondary nights__open" aria-label={`Open ${dayWords(n.start)}`} onClick={() => onOpenDay(n.dayId)}>OPEN DAY ›</button>}
          </li>)}
        </ul>
      </section>)}
    </>}
  </section>;
}
