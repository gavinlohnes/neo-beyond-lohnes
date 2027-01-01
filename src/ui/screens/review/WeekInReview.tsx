import { useEffect, useRef, useState } from "react";
import { getWeekInReview, type WeekInReview as Data, type WeekCell, type Tile } from "../../../application/weekInReview";
import { describeError } from "../../errorMessage";
import { addPlanForIt, findPlanForIt, readPlanForIt, removePlanForIt } from "../../../application/planForIt";
import { captureCommitFeedback } from "../../feel/feedback";
import "./weekInReview.css";

export const PLAN_FOR_IT_UNDO_MS = 10_000;

/**
 * GRAYSON-WEEKLY-REVIEW-V2-001 slice B: PLAN FOR IT on one notice. Grey, never preselected; his tap carries the line
 * into the week ahead's 16:30 briefings, TAKE IT OFF removes it, and either has UNDO for 10 s.
 */
function PlanForItButton({ line, from, until }: { line: string; from: string; until: string }) {
  const [id, setId] = useState<string | null>(() => findPlanForIt(readPlanForIt(), line, from, until)?.id ?? null);
  const [undo, setUndo] = useState<{ words: string; back: () => void } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), PLAN_FOR_IT_UNDO_MS);
    return () => clearTimeout(t);
  }, [undo]);
  const add = () => {
    const added = addPlanForIt(line, from, until);
    captureCommitFeedback()("LIGHT");
    setId(added);
    setUndo({ words: "Added to your 16:30 briefings.", back: () => { removePlanForIt(added); setId(null); } });
  };
  const takeOff = () => {
    if (!id) return;
    removePlanForIt(id);
    captureCommitFeedback()("LIGHT");
    setId(null);
    setUndo({ words: "Taken off your briefings.", back: () => setId(addPlanForIt(line, from, until)) });
  };
  return <span className="wir-plan">
    <button type="button" className="btn-secondary wir-plan__btn" aria-pressed={id !== null} onClick={id ? takeOff : add}>
      {id ? "PLANNED · TAKE IT OFF" : "PLAN FOR IT"}
    </button>
    {undo && <span role="status" className="wir-plan__undo"><span>{undo.words}</span>
      <button type="button" className="btn-secondary" onClick={() => { undo.back(); setUndo(null); }}>UNDO</button></span>}
  </span>;
}

/**
 * GRAYSON-WEEKLY-REVIEW-V2-001 (Gavin, 2026-12-28 "Build v2"): WEEK IN REVIEW, the one screen at the top of YOU's review.
 * Facts and counts only; black base; red only on START WEEKLY INTERVIEW and the Delta mark. Read only.
 */

const day = (date: string) => new Date(`${date}T12:00:00`);
const short = (date: string) => day(date).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const letter = (date: string) => day(date).toLocaleDateString("en-US", { weekday: "short" }).slice(0, 2).toUpperCase();
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const SLEEP_FULL = 9;

function change(tile: Tile, digits: number, unit: string): string {
  if (tile.now === undefined) return "Not recorded";
  if (tile.last === undefined) return "Nothing last week to compare";
  const d = tile.now - tile.last;
  const v = Math.abs(d).toFixed(digits);
  return Number(v) === 0 ? "Same as last week" : `${d > 0 ? "+" : "−"}${v}${unit ? ` ${unit}` : ""} on last week`;
}

function Cell({ cell, onOpen }: { cell: WeekCell; onOpen?: ((dayId: string) => void) | undefined }) {
  const label = [
    day(cell.date).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }),
    cell.context === "WORK" ? "work night" : cell.context === "OFF" ? "off" : "not known",
    cell.busy ? "tagged busy" : "",
    cell.sleepHours === undefined ? "no sleep recorded" : `slept ${cell.sleepHours.toFixed(1)} h`,
    cell.lifts ? plural(cell.lifts, "lift") : "", cell.runs ? plural(cell.runs, "run") : "",
  ].filter(Boolean).join(", ");
  const body = (
    <>
      <span className="wir-cell__day">{letter(cell.date)}</span>
      <span className={`wir-cell__shift wir-cell__shift--${cell.context.toLowerCase()}`} aria-hidden="true" />
      <span className="wir-cell__tag">{cell.busy ? "BUSY" : " "}</span>
      <span className="wir-cell__sleep" aria-hidden="true"><span style={{ height: `${Math.min(100, ((cell.sleepHours ?? 0) / SLEEP_FULL) * 100)}%` }} /></span>
      <span className="wir-cell__hours">{cell.sleepHours === undefined ? "—" : cell.sleepHours.toFixed(1)}</span>
      <span className="wir-cell__marks" aria-hidden="true">{"■".repeat(cell.lifts)}{"◆".repeat(cell.runs)}</span>
    </>
  );
  return cell.dayId && onOpen
    ? <li><button type="button" className="wir-cell" aria-label={`${label}. Open this night.`} onClick={() => onOpen(cell.dayId!)}>{body}</button></li>
    : <li><div className="wir-cell" role="img" aria-label={label}>{body}</div></li>;
}

export function WeekInReview({ active = true, onOpenDay, onOpenInterview, onOpenInside, onOpenMore, onOpenNights, onDrawn }: {
  /** Called after a week is on screen, so a link below can scroll to its place once the layout above is final. */
  onDrawn?: () => void;
  active?: boolean; onOpenDay?: ((dayId: string) => void) | undefined; onOpenInterview?: (() => void) | undefined;
  onOpenInside?: (() => void) | undefined; onOpenMore?: (() => void) | undefined;
  /** GRAYSON-SHIFT-TIMELINE-001 slice C: NIGHTS › opens YOU › NIGHTS. */
  onOpenNights?: (() => void) | undefined;
}) {
  const [weeksBack, setWeeksBack] = useState(0);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const version = useRef(0);
  useEffect(() => {
    if (!active) return;
    const v = ++version.current;
    setError(null);
    void getWeekInReview(weeksBack).then((d) => { if (v === version.current) setData(d); })
      .catch((e: unknown) => { if (v === version.current) setError(describeError(e, "Could not read this week.")); });
  }, [active, weeksBack]);
  // After the commit that draws the week (or its error line): the layout above INSIDE is final.
  const drawn = useRef(onDrawn); drawn.current = onDrawn;
  useEffect(() => { if (data || error) drawn.current?.(); }, [data, error]);

  if (error) return <section className="wir" aria-label="Week in review"><p role="alert">{error} This week's evidence is unavailable, not empty.</p></section>;
  if (!data) return <section className="wir" aria-label="Week in review"><p role="status">Reading the week…</p></section>;
  const { goal, nights, tiles, ahead } = data;
  // Review of #1110 (3): the last cell's own local date, not a UTC slice of a 16:30 local time.
  const first = data.cells[0]?.date ?? data.week.start.slice(0, 10);
  const lastDay = data.cells.at(-1)?.date ?? first;
  // The band bar runs 3 lb either side of the marks and the goal.
  const marks = goal ? [goal.goalLbs, goal.lowLbs, goal.weekAvg, goal.lastWeekAvg].filter((n): n is number => n !== undefined) : [];
  const goalWords = goal ? (goal.lowLbs !== undefined ? `${goal.lowLbs}–${goal.goalLbs}` : `${goal.goalLbs}`) : "";
  const lo = Math.floor(Math.min(...marks) - 3), hi = Math.ceil(Math.max(...marks) + 3);
  const at = (n: number) => `${((n - lo) / (hi - lo)) * 100}%`;

  // Slice B: only the week just closed plans the week ahead.
  const planDates = data.weeksBack === 0 && ahead ? { from: ahead.from, until: ahead.to } : null;
  return (
    <section className="wir" aria-labelledby="wir-title">
      <header className="wir-head">
        <button type="button" className="wir-nav" aria-label="Earlier week" disabled={!data.hasEarlier} onClick={() => setWeeksBack((w) => w + 1)}>‹</button>
        <div>
          <h2 id="wir-title" className="wir-title">WEEK IN REVIEW · {plural(data.workNights, "NIGHT").toUpperCase()}, {data.offDays} OFF</h2>
          <p className="wir-dates">{short(first)} – {short(lastDay)}</p>
        </div>
        <button type="button" className="wir-nav" aria-label="Later week" disabled={weeksBack === 0} onClick={() => setWeeksBack((w) => Math.max(0, w - 1))}>›</button>
      </header>
      <p className="wir-headline">{data.headline}</p>

      <ol className="wir-strip" aria-label="The week, night by night">
        {data.cells.map((c) => <Cell key={c.date} cell={c} onOpen={onOpenDay} />)}
      </ol>
      <p className="wir-legend" aria-hidden="true">■ lift · ◆ run · bar: sleep</p>

      {goal && <div className="wir-row" role="group" aria-labelledby="wir-goal">
        <h3 id="wir-goal" className="wir-label">GOAL · {goalWords} LB</h3>
        {goal.weekAvg === undefined ? <p className="wir-fact">No weigh-ins this week.</p> : <>
          <p className="wir-fact">Week average {goal.weekAvg.toFixed(1)} lb · {goal.above} of {plural(goal.weighIns, "weigh-in")} above {goal.goalLbs}{goal.inRange !== undefined ? ` · ${goal.inRange} in your range` : ""}</p>
          <div className="wir-band" role="img" aria-label={`Goal ${goalWords} lb; now ${goal.weekAvg.toFixed(1)} lb${goal.lastWeekAvg !== undefined ? `; last week ${goal.lastWeekAvg.toFixed(1)} lb` : ""}`}>
            {goal.lowLbs !== undefined && <span className="wir-band__range" style={{ left: at(goal.lowLbs), width: `calc(${at(goal.goalLbs)} - ${at(goal.lowLbs)})` }} />}
            <span className="wir-band__goal" style={{ left: at(goal.goalLbs) }} />
            {goal.lastWeekAvg !== undefined && <span className="wir-band__last" style={{ left: at(goal.lastWeekAvg) }} />}
            <span className="wir-band__now" style={{ left: at(goal.weekAvg) }} />
          </div>
          <p className="wir-fact">
            {goal.downBy === undefined ? "No weigh-ins last week to compare" : Math.abs(goal.downBy) < 0.05 ? "Same as last week" : goal.downBy > 0 ? `Down ${goal.downBy.toFixed(1)} lb this week` : `Up ${(-goal.downBy).toFixed(1)} lb this week`}
            {goal.pace && ` · your pace range ${goal.pace.low.toFixed(1)}–${goal.pace.high.toFixed(1)} lb a week`}
          </p>
        </>}
      </div>}

      <div className="wir-row" role="group" aria-labelledby="wir-nights">
        <h3 id="wir-nights" className="wir-label">NIGHTS</h3>
        <p className="wir-fact">
          {plural(nights.worked, "worked", "worked")} · {nights.busy} tagged busy
          {nights.withEnd > 0 && ` · out on time ${nights.onTime} of ${nights.withEnd}`}
          {nights.latestOut && ` · latest out ${nights.latestOut}`}
        </p>
        {data.nightsPattern && <p className="wir-fact wir-fact--pattern" data-nights-pattern>Last 8 weeks. {data.nightsPattern}</p>}
        {onOpenNights && <button type="button" className="btn-secondary wir-more" onClick={onOpenNights}>NIGHTS ›</button>}
      </div>

      <ul className="wir-tiles" aria-label="This week beside last week">
        <li className="wir-tile"><span className="wir-label">SLEEP</span><span className="wir-big">{tiles.sleep.now === undefined ? "—" : `${tiles.sleep.now.toFixed(1)} h`}</span><span className="wir-small">{change(tiles.sleep, 1, "h")}</span></li>
        <li className="wir-tile"><span className="wir-label">TRAINING</span><span className="wir-big">{tiles.training.now ?? 0}</span><span className="wir-small">{change(tiles.training, 0, "")}</span></li>
        <li className="wir-tile"><span className="wir-label">PROTEIN</span><span className="wir-big">{tiles.protein.now === undefined ? "—" : `${Math.round(tiles.protein.now)} g`}</span><span className="wir-small">{change(tiles.protein, 0, "g")}</span></li>
      </ul>

      <div className="wir-split" role="group" aria-label="More of this week">
        {onOpenInside && <button type="button" className="btn-secondary wir-more" onClick={onOpenInside}>INSIDE ›</button>}
        {onOpenMore && <button type="button" className="btn-secondary wir-more" onClick={onOpenMore}>MORE THIS WEEK ›</button>}
      </div>

      {data.notices.length > 0 && <div className="wir-row" role="group" aria-labelledby="wir-delta">
        <h3 id="wir-delta" className="wir-label"><span className="wir-delta" aria-hidden="true">Δ</span> DELTA NOTICED · PATTERNS, NOT CAUSES</h3>
        <ul className="wir-notices">{data.notices.map((n) => <li key={n}>
          <span>{n}</span>
          {planDates && <PlanForItButton line={n} from={planDates.from} until={planDates.until} />}
        </li>)}</ul>
        {planDates && <p className="wir-small">PLAN FOR IT shows that line in your 16:30 briefings, {short(planDates.from)} – {short(planDates.until)}. Nothing else changes.</p>}
      </div>}

      {ahead && <div className="wir-row" role="group" aria-labelledby="wir-ahead">
        <h3 id="wir-ahead" className="wir-label">WEEK AHEAD · {short(ahead.from)} – {short(ahead.to)}</h3>
        <ol className="wir-ahead" aria-label="The next seven days">
          {ahead.days.map((d) => <li key={d.date} className={`wir-ahead__day wir-ahead__day--${(d.work ?? "unknown").toLowerCase()}`}><span>{letter(d.date)}</span><span>{d.work === "WORK" ? "WORK" : d.work === "OFF" ? "OFF" : "?"}</span></li>)}
        </ol>
        <p className="wir-fact">{plural(ahead.workNights, "night")} · {ahead.off} off</p>
      </div>}

      {onOpenInterview && <button type="button" className="btn-primary wir-interview" onClick={onOpenInterview}>START WEEKLY INTERVIEW · {data.interviewQuestions} QUESTIONS</button>}
    </section>
  );
}
