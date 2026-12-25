import { HABIT_ANSWER_LABEL } from "../../../domain/habits";
import { useEffect, useState, type ReactNode } from "react";
import { ChevronRight, Droplet, Footprints, HeartPulse, Moon, Scale, Utensils } from "lucide-react";
import type { BeyondDay, HydrationEntry } from "../../../domain/common/types";
import type { WeighIn } from "../../../application/bodyTrendQueries";
import { clockOf, garminFreshness, stepsSoFar, waterByHour, weightChange } from "../../../application/bodyDashboard";
import { mostRecentBoundaryAtOrBefore } from "../../../engine/dayRollover";
import { getBodyDashboardExtras, type BodyDashboardExtras } from "../../../application/bodyDashboardQueries";
import { minuteOfDay, paceReading } from "../../../application/pace";
import { sleepMinutes } from "../../../domain/health/measuredSeries";
import { describeDayContext } from "../../../application/dayContext";
import { formatShortDate, projectGoalDate } from "../../../application/bodyTrendQueries";
import { hoursMinutes } from "../health/healthFormat";
import { clock24, describeNightOf, describeNightStrip, describeWeightSpan, livedDayStartFor } from "./youCopy";
import { WATER_QUICK_ADD_OZ } from "./bodyScreenCopy";
import { FIX_UNDO_MS } from "../../hooks/useUndoWindow";
import { Meter, Panel, SourceTag as Source, Sparkline as Spark, SPARK_H, SPARK_W } from "../../foundation/primitives";
import "./bodyDashboard.css";
import "./youHome.css";
import { MetricDetailSheet } from "../../metrics/MetricDetailSheet";
import type { DetailMetric } from "../../../application/metricDetail";

/**
 * BODY-DASH-001 (Gavin, 2026-11-14; approved Protected change to DATA's primary information architecture): DATA opens
 * on the numbers. A compact header with the lived day's context and LOG, then adaptive cards — hydration and sleep
 * wide, the rest paired — each with its value, a picture of it, where it came from, and the way in to its existing
 * history or logging. Everything is read from BEYOND's existing queries; every write is an existing command. Garmin's
 * watch measurements wear Garmin blue and say how fresh they are; your own logs are white. Nothing is invented: a
 * missing reading says so, and no goal appears that you didn't set. The cave and every shortcut stay below.
 */
/** GRAYSON-Q5-PROTEIN-TAP-001: "protein" is the NUTRITION card's Protein meter, opening the protein page. */
export type DashMetric = "water" | "sleep" | "weight" | "nutrition" | "protein";
export type DashLog = "log" | "meal" | "weight" | "sleep" | "urge" | "water";

export interface BodyDashboardProps {
  section?: "health" | "nutrition" | "water";
  day: BeyondDay | null;
  now: Date;
  water: { totalOz: number; entries: readonly HydrationEntry[] };
  sleep: { minutes: number; occurredAt?: string | undefined; fromGarmin: boolean } | null;
  weight: { history: readonly WeighIn[]; goalLbs?: number | undefined };
  nutrition: { calories: number; mealsLogged: number; proteinG: number; proteinTargetG?: number | undefined; dayCalorieTargetKcal?: number | undefined };
  busy: boolean;
  refreshKey: number;
  /** The water quick-add's own confirmation (BODY's existing command and undo). */
  waterConfirmation?: string | null;
  /** P-FUEL A8: the add the confirmation belongs to (its head event), so the undo time restarts only on a new add. */
  waterConfirmationKey?: string | null;
  /** P-FUEL Layout A: FUEL's water card sits beside the eating window at half width: one column, the chart under the
   *  total, and its add button under its title. */
  waterCompact?: boolean | undefined;
  onAddWater: (oz: number) => void;
  onUndoWater?: (() => void) | undefined;
  onOpen: (metric: DashMetric) => void;
  onLog?: ((target: DashLog) => void) | undefined;
  /** Lifestyle opens the existing habits page (YOUR LIFE); the quit tracker opens through LOG ("urge"). */
  onOpenHabits?: (() => void) | undefined;
  /** YOU Layout A: the last weigh-in named by its night, with its clock time ("Day off Sat, Dec 12 · 16:05"). */
  lastWeighInLabel?: string | undefined;
  /** YOU Layout A, spec item 2: the Settings · Backup · Daily checks row sits right under the night strip. */
  topRow?: ReactNode;
}

const W = SPARK_W, H = SPARK_H;
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const hm = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(Math.round(minutes % 60)).padStart(2, "0")}m`;

/** BODY's panel: the foundation's framed panel with BODY's heading ids and test hooks. */
function Card({ id, ...rest }: Omit<Parameters<typeof Panel>[0], "headingId" | "data"> & { id: string }) {
  return <Panel headingId={`bd-${id}`} data={{ "data-dash": id }} {...rest} />;
}

function WaterBars({ slots, nowSlot }: { slots: readonly number[]; nowSlot: number }) {
  const max = Math.max(16, ...slots), bw = W / 24;
  return (
    <svg className="bd-bars" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      {[0.5, 1].map((f) => <line key={f} className="bd-bars__guide" x1={0} x2={W} y1={H - f * (H - 6)} y2={H - f * (H - 6)} />)}
      {[6, 12, 18].map((h) => <line key={h} className="bd-bars__tick" x1={h * bw} x2={h * bw} y1={H - 4} y2={H} />)}
      <line className="bd-bars__base" x1={0} x2={W} y1={H - 0.5} y2={H - 0.5} />
      {slots.map((oz, i) => oz > 0 && <rect key={i} className="bd-bars__bar" x={i * bw + 1} width={bw - 2} y={H - (oz / max) * (H - 6)} height={(oz / max) * (H - 6)} />)}
      {nowSlot >= 0 && nowSlot < 24 && <line className="bd-bars__now" x1={(nowSlot + 0.5) * bw} x2={(nowSlot + 0.5) * bw} y1={0} y2={H} />}
    </svg>
  );
}

/** A8: true for FIX_UNDO_MS after each water confirmation; only a new add (a new key) starts the time again. */
function useWaterUndoOpen(message: string | null, key: string | null): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (message === null) { setOpen(false); return; }
    setOpen(true);
    const timer = setTimeout(() => setOpen(false), FIX_UNDO_MS);
    return () => clearTimeout(timer);
  }, [message, key]);
  return open;
}

export function BodyDashboard(p: BodyDashboardProps) {
  const [extras, setExtras] = useState<BodyDashboardExtras | null>(null);
  // METRIC-PAGE-001: hydration, steps and resting heart rate open their metric page; water history stays one tap further.
  const [detailOpen, setDetailOpen] = useState<DetailMetric | null>(null);
  // GRAYSON-BRISK-001: the STEPS page can change his brisk goal and pace, so closing a metric page re-reads the tiles.
  const [detailCloses, setDetailCloses] = useState(0);
  const dayId = p.day?.id ?? null;
  useEffect(() => {
    let live = true;
    void getBodyDashboardExtras(p.day, new Date(), { brisk: !p.section || p.section === "health" }).then((e) => { if (live) setExtras(e); }, () => { if (live) setExtras({ measured: null, pace: null, habits: null, quit: null, schedule: null, brisk: null }); });
    return () => { live = false; };
    // Re-read when the day, the data or BODY's refresh changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayId, p.refreshKey, p.water.totalOz, p.nutrition.calories, detailCloses]);

  const now = p.now, nowMs = now.getTime();
  const m = extras?.measured ?? null;
  const fresh = m?.any ? garminFreshness(m.garminAsOf, nowMs) : null;
  const garminSource = fresh ? <Source garmin>{fresh.stale ? "GARMIN · OLD" : "GARMIN"}</Source> : null;

  // Header: the lived day and, from the record or the saved schedule, its shift.
  const { text: context, basis: contextBasis } = describeDayContext(p.day, extras?.schedule ?? null);

  // Water: the lived day's hours from 16:30 (review of #512: not from when the day was started), and your own usual pace.
  const livedStart = p.day ? mostRecentBoundaryAtOrBefore(new Date(p.day.startedAt)).toISOString() : null;
  const slots = livedStart ? waterByHour(p.water.entries, livedStart) : [];
  const nowSlot = livedStart ? Math.floor((nowMs - Date.parse(livedStart)) / 3_600_000) : -1;
  const pace = p.day && extras?.pace ? paceReading("water", p.water.totalOz, extras.pace.water, minuteOfDay(p.day.startedAt, now)) : null;
  const lastWater = [...p.water.entries].filter((e) => e.effectiveAmountOz > 0).sort((a, b) => b.at.localeCompare(a.at))[0];
  // P-FUEL A8: the "added" line and its UNDO leave after FIX_UNDO_MS, FUEL's one undo time; then the Last line shows.
  const compactWater = !!p.waterCompact && p.section === "water";
  const waterUndoOpen = useWaterUndoOpen(p.waterConfirmation ?? null, p.waterConfirmationKey ?? null);

  // Sleep: Garmin's night when it is the main sleep; otherwise your logged main sleep.
  const night = m?.lastNight ?? null;
  const sleepFromGarmin = !!night && (p.sleep?.fromGarmin ?? !p.sleep);

  // Weight: last weigh-in, its change over two weeks, the same two weeks as a line, the goal and when the trend reaches it.
  const sortedWeights = [...p.weight.history].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  const latestWeight = sortedWeights.at(-1) ?? null;
  const change = weightChange(p.weight.history, 14);
  const weightSeries = sortedWeights.filter((w) => Date.parse(w.recordedAt) > nowMs - 14 * 86_400_000).map((w) => w.weightLbs);
  const goal = p.weight.goalLbs ? projectGoalDate(p.weight.history, p.weight.goalLbs) : null;
  const burned = m?.anyCalories ? m.burnedToday.at(-1)?.total ?? null : null;
  // Only real watch data, read as TODAY reads it (review of #512).
  const steps = stepsSoFar(m);
  const restingLatest = m?.any ? [...m.resting].reverse().find((r) => r.value !== null) ?? null : null;
  const usualSteps = m?.usual.steps.value ?? null, usualResting = m?.usual.resting.value ?? null;
  const log = (target: DashLog, label: string) => (p.onLog ? { label, onClick: () => p.onLog!(target), disabled: p.busy } : undefined);

  const health = !p.section || p.section === "health";
  const water = !p.section || p.section === "water";
  const nutrition = !p.section || p.section === "nutrition";
  const titleId = health ? "bd-title" : `bd-title-${p.section}`;
  return (
    <section className="bf bd" aria-labelledby={titleId}>
      <h2 id={titleId} className="visually-hidden">{health ? "Your numbers" : water ? "Water today" : "Nutrition today"}</h2>
      {/* YOU Layout A (Gavin, 2026-12-13, "option 1", spec item 1): one quiet strip names the night and its shift. The
          header's own LOG and the +LOG tab already log anything, so YOU keeps one main action: LOG WEIGH-IN, below. */}
      {health && <p className="you-strip" data-dash-day><Moon size={14} aria-hidden="true" />{describeNightStrip(p.day, { text: context, basis: contextBasis })}</p>}
      {health && p.topRow}
      {health && <div className="you-health">
        {/* Spec item 3: weight first, open. The trend, goal and goal date stay; "Trend ›" opens the WEIGHT screen. */}
        <article className="you-weight" aria-labelledby="bd-weight" data-dash="weight">
          <header className="you-weight__head">
            <h3 id="bd-weight" className="you-label"><Scale size={16} aria-hidden="true" />WEIGHT <span>· LAST 2 WEEKS</span></h3>
            <button type="button" className="you-link" onClick={() => p.onOpen("weight")}>Trend<ChevronRight size={16} aria-hidden="true" /></button>
          </header>
          <div className="you-weight__row">
            <p className="bf-value bf-value--xl">{latestWeight ? <>{latestWeight.weightLbs}<small> lb</small></> : <span className="bf-none">Not logged</span>}</p>
            {change && <p className="bf-delta">{change.lbs > 0 ? "▲ +" : change.lbs < 0 ? "▼ " : ""}{change.lbs} lb {describeWeightSpan(change)}</p>}
          </div>
          {weightSeries.length > 1 && <Spark values={weightSeries} tone="own" />}
          {p.weight.goalLbs ? <p className="bf-meta" data-you-goal>Goal {p.weight.goalLbs} lb{goal?.kind === "DATE" ? <> · on pace for <b>{formatShortDate(goal.date)}</b></> : ""}</p> : null}
          <p className="bf-meta">{latestWeight ? <>Last weigh-in: {p.lastWeighInLabel ?? `${describeNightOf(livedDayStartFor(latestWeight.recordedAt), null)} · ${clock24(latestWeight.recordedAt)}`}</> : "Weigh in to start a trend."}</p>
          {p.onLog && <button type="button" className="you-weigh-in" disabled={p.busy} onClick={() => p.onLog!("weight")}>LOG WEIGH-IN</button>}
        </article>

        {/* Spec item 5: sleep, steps and resting heart rate as one row of matching tiles, › in the same corner.
            Logging sleep lives inside the sleep screen the tile opens. */}
        <div className="you-tiles" role="group" aria-label="Sleep, steps and resting heart rate">
          <Tile id="sleep" label="SLEEP" icon={<Moon size={16} />} openLabel="Open sleep history" onOpen={() => p.onOpen("sleep")}
            value={sleepFromGarmin && night ? hm(sleepMinutes(night)) : p.sleep ? hm(p.sleep.minutes) : null}
            meta={sleepFromGarmin && night ? `${clockOf(night.startTime)}–${clockOf(night.endTime)}` : p.sleep ? "Logged" : "Not logged"}
            source={sleepFromGarmin && night ? garminSource : null} />
          <Tile id="steps" label="STEPS" icon={<Footprints size={16} />} openLabel="Open steps history" onOpen={m?.any ? () => setDetailOpen("steps") : undefined}
            value={steps !== null ? fmt(steps) : null} empty="Not measured"
            meta={usualSteps !== null ? `Usual ${m!.usual.steps.dayKind === "WORK" ? "work day" : "day off"} ${fmt(usualSteps)}` : steps !== null ? "So far tonight" : "From your watch"}
            source={steps !== null ? garminSource : null}
            extra={extras?.brisk != null ? { text: `Brisk ${hoursMinutes(extras.brisk)}`, spoken: `Brisk ${extras.brisk} ${extras.brisk === 1 ? "minute" : "minutes"}` } : null} />
          <Tile id="resting" label="RESTING HR" icon={<HeartPulse size={16} />} openLabel="Open resting heart rate history" onOpen={m?.any ? () => setDetailOpen("resting") : undefined}
            value={restingLatest ? `${Math.round(restingLatest.value!)}` : null} unit="bpm" empty="Not measured"
            meta={usualResting !== null ? `Usual ${Math.round(usualResting)}` : restingLatest ? "Usual after 14 days" : "From your watch"}
            source={restingLatest ? garminSource : null} />
        </div>
        {/* The watch's numbers say when they're old, as the sleep card did. */}
        {fresh?.stale && <p className="bf-meta you-tiles__fresh" data-you-fresh>{fresh.label}</p>}

        {/* Spec item 6: lifestyle on one line, the habits as pills, then the two ways in that already existed. */}
        <section className="you-life" aria-labelledby="bd-lifestyle" data-dash="lifestyle">
          <h3 id="bd-lifestyle" className="visually-hidden">LIFESTYLE</h3>
          <ul className="bd-chips" aria-label="Today's habits and quit tracker">
            {(extras?.habits ?? []).map((h) => <li key={h.name} className={h.done ? "bd-chip bd-chip--done" : "bd-chip"}>{h.name}{h.week ? ` · ${h.week.done} of ${h.week.target}` : ""}<span className="visually-hidden">{`${h.week ? " this week" : ""}, ${HABIT_ANSWER_LABEL[h.answer ?? (h.done ? "DONE" : "UNRECORDED")].toLowerCase()} today`}</span><span className="bd-chip__mark" aria-hidden="true">{h.done ? "✓" : h.answer === "NOT_DONE" ? "×" : "—"}</span></li>)}
            {extras?.quit && <li className={extras.quit.cleanToday ? "bd-chip bd-chip--done" : "bd-chip"}>{extras.quit.habit.name} · {extras.quit.cleanThisMonth} clean this month{extras.quit.cleanToday ? " · today ✓" : ""}</li>}
            {extras && !extras.habits?.length && !extras.quit && <li className="bd-chip bd-chip--empty">No habits or quit tracker set up</li>}
          </ul>
          {p.onOpenHabits && <button type="button" className="you-link" onClick={p.onOpenHabits}>Habits<ChevronRight size={16} aria-hidden="true" /></button>}
          {p.onLog && <button type="button" className="you-link" disabled={p.busy} onClick={() => p.onLog!("urge")}>Quit tracker<ChevronRight size={16} aria-hidden="true" /></button>}
        </section>
      </div>}

      {p.section !== "health" && <div className={p.section === "nutrition" || compactWater ? "bd-grid bd-grid--single" : "bd-grid"}>
        {water && <Card id="water" primary icon={<Droplet size={18} />} label="HYDRATION" wide={!compactWater} source={<Source>LOGGED</Source>} action={log("water", "Log water")} onOpen={() => setDetailOpen("water")} openLabel="Open water history">
          <div className={compactWater ? "bd-split bd-split--compact" : "bd-split"}>
            <div className="bd-split__num">
              <p className="bf-value bf-value--xl">{p.water.totalOz > 0 ? <>{fmt(p.water.totalOz)}<small> oz</small></> : <span className="bf-none">Not logged</span>}</p>
              <p className="bf-meta" data-dash-water-pace>{pace?.usual.kind === "RANGE" ? <>Usual by now <b>{fmt(pace.usual.low)}–{fmt(pace.usual.high)} oz</b></> : pace ? `Learning your usual · ${pace.usual.days}/${pace.usual.need} days` : "Usual after 10 logged days"}</p>
            </div>
            <div className="bd-viz">{p.day && <><WaterBars slots={slots} nowSlot={nowSlot} /><div className="bd-axis" aria-hidden="true"><span>Start<br />{clockOf(livedStart!)}</span><span className="bd-axis__end">End<br />{clockOf(Date.parse(livedStart!) + 86_400_000)}</span></div></>}</div>
          </div>
          <div className="bd-quick" role="group" aria-label="Add water">
            {WATER_QUICK_ADD_OZ.map((oz) => <button key={oz} type="button" disabled={p.busy} onClick={() => p.onAddWater(oz)}>+{oz} oz</button>)}
          </div>
          {waterUndoOpen && p.waterConfirmation ? <p className="bd-confirm" role="status">{p.waterConfirmation}{p.onUndoWater && <button type="button" disabled={p.busy} onClick={p.onUndoWater}>UNDO</button>}</p>
            : lastWater && <p className="bf-meta">Last {clockOf(lastWater.at)} · +{fmt(lastWater.effectiveAmountOz)} oz</p>}
        </Card>}

        {nutrition && <Card id="nutrition" icon={<Utensils size={18} />} label="NUTRITION" source={p.nutrition.mealsLogged || p.nutrition.proteinG ? <Source>LOGGED</Source> : null} action={log("meal", "Log food")} onOpen={() => p.onOpen("nutrition")} openLabel="Open nutrition history">
          {/* Review of #512: no bare zero (DENSITY-001). Calories need a logged meal; protein needs a protein record. */}
          {p.nutrition.mealsLogged > 0 || p.nutrition.proteinG > 0 ? <>
            {p.nutrition.mealsLogged > 0 ? <Meter label="Eaten" value={p.nutrition.calories} of={p.nutrition.dayCalorieTargetKcal} unit="kcal" /> : <p className="bf-meta">No meals logged</p>}
            {p.nutrition.proteinG > 0 && <Meter label="Protein" value={p.nutrition.proteinG} of={p.nutrition.proteinTargetG} unit="g" onOpen={() => p.onOpen("protein")} openLabel="open protein page" />}
          </> : <p className="bf-value"><span className="bf-none">No food logged</span></p>}
          {burned !== null && <p className="bf-meta bf-meta--garmin" data-dash-burned>Burned (Garmin estimate) {fmt(burned)} kcal</p>}
        </Card>

        }
      </div>}
      <MetricDetailSheet open={detailOpen !== null} metric={detailOpen ?? "water"} onClose={() => { setDetailOpen(null); setDetailCloses((n) => n + 1); }} refreshKey={p.refreshKey}
        onRecords={detailOpen === "water" || detailOpen === "weight" ? () => p.onOpen(detailOpen) : undefined}
        onLog={(detailOpen === "water" || detailOpen === "weight") && p.onLog ? () => p.onLog!(detailOpen) : undefined} />
    </section>
  );
}

/** YOU Layout A: one of three matching tiles. The whole tile opens its screen; › sits in the same corner on each. */
function Tile({ id, label, icon, value, unit, empty = "Not logged", meta, extra, source, onOpen, openLabel }: {
  id: string; label: string; icon: ReactNode; value: string | null; unit?: string; empty?: string; meta: string; source: ReactNode;
  /**
   * GRAYSON-BRISK-001: one more measured line under the meta (STEPS: "Brisk 12m", read aloud as "Brisk 12 minutes").
   * Kept to one short line so the three tiles stay as tall as they are at 320 px.
   */
  extra?: { text: string; spoken: string } | null;
  onOpen?: (() => void) | undefined; openLabel: string;
}) {
  const body = <>
    <span className="you-tile__head"><span className="you-tile__icon" aria-hidden="true">{icon}</span><span className="you-tile__label" id={`bd-${id}`}>{label}</span>{onOpen && <ChevronRight className="you-tile__open" size={16} aria-hidden="true" />}</span>
    <span className="you-tile__value" id={`bd-${id}-value`}>{value !== null ? <>{value}{unit && <small> {unit}</small>}</> : <span className="bf-none">{empty}</span>}</span>
    <span className="you-tile__meta">{meta}</span>
    {extra && <span className="you-tile__meta you-tile__extra" id={`bd-${id}-extra`} data-dash-extra><span aria-hidden="true">{extra.text}</span><span className="visually-hidden">{extra.spoken}</span></span>}
    {source && <span className="you-tile__src">{source}</span>}
  </>;
  return onOpen
    ? <button type="button" className="you-tile" data-dash={id} aria-label={openLabel} aria-describedby={extra ? `bd-${id}-value bd-${id}-extra` : `bd-${id}-value`} onClick={onOpen}>{body}</button>
    : <div className="you-tile" data-dash={id}>{body}</div>;
}
