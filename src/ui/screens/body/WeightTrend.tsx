import { waterExplanation, type getWeighInEvidence } from "../../../application/weighInEvidence";
import {
  describeBestSince,
  describeMilestone,
  formatShortDate,
  projectGoalDate,
  trendDirection,
  type WeighIn,
} from "../../../application/bodyTrendQueries";
import { latestTrend, readWeightTrendPreference, smoothWeights, TREND_ALPHA, trendReady, WATER_BANDS, WEIGHT_TREND_WINDOWS, writeWeightTrendPreference, type WeightTrendPreference } from "../../../application/weightTrend";
import { FASTER_WHY, NO_PACE, PACE_WHY, sevenDayTrendRate, weeklyPaceLine } from "../../../application/weeklyPace";
import { GOAL_STEP_SIZES, goalSteps, goalStepText } from "../../../application/goalSteps";
import { WhyDisclosure } from "../../components/WhyDisclosure";
import { useId, useState } from "react";
import { doseLine, doseMarks, type CurrentDose } from "../../../application/shotLogInsights";
import "../../charts/suitData.css";
import { LeanMassLine } from "./LeanMassLine";
import type { TapeEntry } from "../../../application/tapeEstimates";

const WINDOW_DAYS = 60;
const W = 300;
const H = 64;
const PAD = 4;

/**
 * Drop 5: BODY's weight trend — a quiet line of the last 60 days plus the
 * facts derived from it (best-since, milestone, projected goal date). Neutral
 * ink only; red never decorates. Renders nothing until there are two
 * weigh-ins to draw a line between.
 *
 * GRAYSON-WEIGHT-TREND-001 (Gavin, 2026-11-24): where the chart draws, a smoothed trend weight sits beside the
 * scale weight and as a second, lighter line, with Show trend and Smoothing settings under the chart. The facts
 * below (best-since, milestone, projection) keep reading the scale weigh-ins.
 */
export function WeightTrend({
  history,
  goalWeightLbs,
  hideChart = false,
  hideFacts = false,
  evidence,
  onExclude,
  dose = null,
  now = new Date(),
  pacePercent,
  steps = false,
  leanMass,
}: {
  /**
   * GRAYSON-BODY-DATA-001 L17e: his tapes and height for the steady lean-mass line, a second small chart beside the trend
   * that follows the same Smoothing window. YOU / Weight passes it; left out, nothing shows.
   */
  leanMass?: { entries: readonly TapeEntry[]; heightInches: number | undefined } | undefined;
  /**
   * GRAYSON-BODY-DATA-001 L17a: his saved pace (% of body weight a week, set at the block review or in Targets). With the
   * facts shown, one line gives the last 7 days' rate beside it, amber when faster. Null: no pace set (the line says
   * so). Left out: no line (a caller that hasn't read his targets, or a screen the line doesn't belong on).
   */
  pacePercent?: number | null | undefined;
  /**
   * GRAYSON-SHOT-LOG-001 L15b: his dose (with its changes) while Shot log is on. A thin tick marks each change inside the
   * 60 days, and one line under the chart says the dose, since when, and the trend's pace since then. Never advice.
   */
  dose?: CurrentDose | null;
  now?: Date;
  history: readonly WeighIn[];
  evidence?: Awaited<ReturnType<typeof getWeighInEvidence>> | null;
  onExclude?: (id: string) => void;
  goalWeightLbs?: number | undefined;
  /** L17b: the next steps to the goal and their step-size choice. YOU / Weight and the weight metric sheet pass it. */
  steps?: boolean;
  /** CLEANUP-003: the facts stay; the 60-day line hides while the timeline is open. */
  hideChart?: boolean;
  /** Reuse the established historical graph without repeating the visible facts. */
  hideFacts?: boolean;
}) {
  // GRAYSON-WEIGHT-TREND-001: hooks before the early return, so the hook order never changes.
  const [preference, setPreference] = useState<WeightTrendPreference>(readWeightTrendPreference);
  const settingsId = useId();
  const latest = history.at(-1);
  if (!latest || history.length < 2) return null;

  const direction = trendDirection(history, goalWeightLbs);
  const bestSince = describeBestSince(history, direction);
  const milestone = describeMilestone(history, direction);
  const projection = projectGoalDate(history, goalWeightLbs);

  const end = new Date(latest.recordedAt).getTime();
  const start = end - WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const shown = history.filter((w) => new Date(w.recordedAt).getTime() >= start);
  const weights = shown.map((w) => w.weightLbs);
  // GRAYSON-WEIGHT-TREND-001: the smoothed trend, only where the chart draws and only while he has it on. Off leaves
  // every line of the chart below exactly as it was.
  const alpha = TREND_ALPHA[preference.windowDays];
  const trendOn = !hideChart && preference.show;
  const trend = trendOn ? latestTrend(history, alpha) : null;
  const candidate = evidence?.rows.filter((row) => !row.excluded).at(-1);
  const water = preference.waterLine && candidate && evidence && trend && !("waiting" in trend) && candidate.recordedAt === trend.scaleAt
    ? waterExplanation(trend.scaleLbs - trend.trendLbs, evidence.swing, preference.waterBand, evidence.yesterday, evidence.typical) : null;
  const trendShown = trendOn && trend && !("waiting" in trend)
    ? smoothWeights(history, { alpha }).filter((p) => new Date(p.recordedAt).getTime() >= start)
    : [];
  const scaleWeights = [...weights, ...trendShown.map((p) => p.trendLbs)];
  const goalInView =
    goalWeightLbs !== undefined && goalWeightLbs >= Math.min(...weights) - 10 && goalWeightLbs <= Math.max(...weights) + 10;
  const lo = Math.min(...scaleWeights, ...(goalInView ? [goalWeightLbs!] : []));
  const hi = Math.max(...scaleWeights, ...(goalInView ? [goalWeightLbs!] : []));
  const span = hi - lo || 1;
  const firstT = new Date(shown[0]!.recordedAt).getTime();
  const tSpan = end - firstT || 1;
  const x = (iso: string) => PAD + ((new Date(iso).getTime() - firstT) / tSpan) * (W - 2 * PAD);
  const y = (lbs: number) => PAD + ((hi - lbs) / span) * (H - 2 * PAD);
  const points = shown.map((w) => `${x(w.recordedAt).toFixed(1)},${y(w.weightLbs).toFixed(1)}`).join(" ");
  const trendPoints = trendShown.map((p) => `${x(p.recordedAt).toFixed(1)},${y(p.trendLbs).toFixed(1)}`).join(" ");
  const marks = doseMarks(dose).filter((m) => { const t = new Date(m.at).getTime(); return t >= firstT && t <= end; });
  const doseSentence = !hideChart ? doseLine(dose, history, alpha, now) : null;
  const chartLabel = `Weight over the last ${WINDOW_DAYS} days ending ${formatShortDate(latest.recordedAt)}, from ${shown[0]!.weightLbs} to ${latest.weightLbs} lb`;
  const update = (next: WeightTrendPreference) => { writeWeightTrendPreference(next); setPreference(next); };
  // L17a: the guardrail's own 7-day rate, only once the trend has its 5 weigh-ins over a week.
  const rate = !hideFacts && pacePercent !== undefined && trendReady(history) ? sevenDayTrendRate(history, alpha, now) : null;
  const pace = rate ? weeklyPaceLine(rate, pacePercent) : null;
  // L17b: the next whole steps and the goal, dated from the goal date's own line.
  const next = steps && !hideFacts ? goalSteps(history, goalWeightLbs, preference.stepLbs) : null;

  return (
    <div className="weight-trend" style={{ marginTop: 16, borderTop: "1px solid var(--border-subtle)", paddingTop: 12 }}>
      {!hideChart && <p className="meta" style={{ marginBottom: 6 }}>Last {WINDOW_DAYS} days · latest {formatShortDate(latest.recordedAt)}</p>}
      {trend && ("waiting" in trend
        ? <p className="meta weight-trend__waiting">Trend shows after 5 weigh-ins over a week</p>
        : <p className="weight-trend__readout"><strong>Trend {trend.trendLbs.toFixed(1)} lb</strong> · scale {trend.scaleLbs} lb {formatShortDate(trend.scaleAt)}</p>)}
      {water && candidate && <div className="weight-water-line"><p className="meta">{water}</p>
        {onExclude && <button type="button" className="btn-secondary" onClick={() => onExclude(candidate.rootEventId)}>DOESN'T COUNT</button>}
      </div>}
      {pace && <div className="weight-trend__pace" data-weekly-pace={pace.faster ? "faster" : "plain"}>
        <p className={pace.faster ? "weight-trend__pace-line weight-trend__pace-line--faster" : "weight-trend__pace-line"}>{pace.text}</p>
        {pace.faster && <p className="meta weight-trend__pace-why">{FASTER_WHY}</p>}
        {pace.noPace && <p className="meta">{NO_PACE}</p>}
        <WhyDisclosure summary="Why this number?" className="weight-trend__why"><p className="meta">{PACE_WHY}</p></WhyDisclosure>
      </div>}
      {!hideChart && <div className="suit-data-frame"><div className="weight-trend__plot"><svg
        className="suit-data-plot"
        role="img"
        aria-label={(trendShown.length > 1
          ? `${chartLabel}. Two lines: scale weight, and the smoothed trend from ${trendShown[0]!.trendLbs.toFixed(1)} to ${trendShown.at(-1)!.trendLbs.toFixed(1)} lb`
          : chartLabel) + (marks.length ? `. Dose changes: ${marks.map((m) => m.spoken).join("; ")}` : "")}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        style={{ height: H }}
      >
        {[PAD, H / 2, H - PAD].map((line) => <line key={line} x1={PAD} x2={W - PAD} y1={line} y2={line} className="suit-data-grid" />)}
        {goalInView && (
          <line
            x1={0}
            x2={W}
            y1={y(goalWeightLbs!)}
            y2={y(goalWeightLbs!)}
            stroke="var(--text-3)"
            strokeDasharray="4 4"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        )}
        {shown.length > 1 && (
          <polyline className="suit-data-line"
            points={points}
            strokeLinejoin="miter"
          />
        )}
        {trendShown.length > 1 && <polyline className="suit-data-line suit-data-line--trend" data-weight-trend-line points={trendPoints} />}
        {marks.map((m) => <line key={m.at} data-dose-mark x1={x(m.at)} x2={x(m.at)} y1={0} y2={H} className="suit-data-grid" />)}
        <rect x={x(latest.recordedAt) - 3.5} y={y(latest.weightLbs) - 3.5} width="7" height="7" transform={`rotate(45 ${x(latest.recordedAt)} ${y(latest.weightLbs)})`} className="suit-data-selection" />
      </svg>{marks.map((m) => { const left = (x(m.at) / W) * 100; return <span key={m.at} aria-hidden="true" className={`weight-trend__dose${left > 70 ? " weight-trend__dose--end" : ""}`} style={{ left: `${left}%` }}>{m.label}</span>; })}</div><p className="suit-data-readout"><span>{formatShortDate(shown[0]!.recordedAt)}–{formatShortDate(latest.recordedAt)}</span><strong>{latest.weightLbs} lb</strong></p>
        {trendShown.length > 1 && <p className="weight-trend__legend meta" aria-hidden="true"><span className="weight-trend__key weight-trend__key--scale" />Scale<span className="weight-trend__key weight-trend__key--trend" />Trend</p>}</div>}
      {doseSentence && <p className="meta weight-trend__dose-line" data-dose-line>{doseSentence}</p>}
      {!hideChart && leanMass && <LeanMassLine history={history} entries={leanMass.entries} heightInches={leanMass.heightInches} alpha={alpha} />}
      {!hideChart && <div className="weight-trend__settings" role="group" aria-labelledby={`${settingsId}-label`}>
        <p id={`${settingsId}-label`} className="visually-hidden">Weight trend settings</p>
        <button type="button" className="btn-secondary weight-trend__toggle" aria-pressed={preference.show}
          onClick={() => update({ ...preference, show: !preference.show })}>Show trend: {preference.show ? "On" : "Off"}</button>
        {preference.show && <div className="weight-trend__smoothing">
          <label className="field" htmlFor={`${settingsId}-window`}>Window
            <select className="input" id={`${settingsId}-window`} value={preference.windowDays}
              onChange={(e) => { const value = WEIGHT_TREND_WINDOWS.find((days) => String(days) === e.target.value); if (value) update({ ...preference, windowDays: value }); }}>
              {WEIGHT_TREND_WINDOWS.map((days) => <option key={days} value={days}>{days} days</option>)}
            </select>
          </label>
          <button type="button" className="btn-secondary" aria-pressed={preference.waterLine} onClick={() => update({ ...preference, waterLine: !preference.waterLine })}>
            Water line: {preference.waterLine ? "On" : "Off"}
          </button>
          {preference.waterLine && <label className="field" htmlFor={`${settingsId}-band`}>Water jump band
            <select className="input" id={`${settingsId}-band`} value={preference.waterBand}
              onChange={(e) => { const value = WATER_BANDS.find((band) => String(band) === e.target.value); if (value) update({ ...preference, waterBand: value }); }}>
              {WATER_BANDS.map((band) => <option key={band} value={band}>{band}× usual swing</option>)}
            </select>
          </label>}
        </div>}
        {next && <label className="field weight-trend__step" htmlFor={`${settingsId}-step`}>Step size
          <select className="input" id={`${settingsId}-step`} value={preference.stepLbs}
            onChange={(e) => { const value = GOAL_STEP_SIZES.find((size) => String(size) === e.target.value); if (value) update({ ...preference, stepLbs: value }); }}>
            {GOAL_STEP_SIZES.map((size) => <option key={size} value={size}>{size} lb</option>)}
          </select>
        </label>}
        {preference.show && <details className="weight-trend__why">
          <summary>What's the trend?</summary>
          <p className="meta">Your weigh-ins averaged so one day's water or salt barely moves it. It only moves when your weight really does.</p>
          <p className="meta">Weigh in after your main sleep, before you eat. On work days that's afternoon.</p>
        </details>}
      </div>}
      {!hideFacts && bestSince && <p className="meta-strong" style={{ margin: "8px 0 0" }}>{bestSince}</p>}
      {!hideFacts && milestone && <p className="meta" style={{ margin: "4px 0 0" }}>{milestone}</p>}
      {/* L17c follow-up (Gavin, 2026-12-12): while the next steps show, their last line carries the goal's date, so
          the separate goal-date line would say it twice. */}
      {!hideFacts && !next && projection.kind === "DATE" && (
        <p className="meta" style={{ margin: "4px 0 0" }}>
          Goal {goalWeightLbs} lb — at this pace, about {formatShortDate(projection.date)}
        </p>
      )}
      {!hideFacts && projection.kind === "REACHED" && (
        <p className="meta" style={{ margin: "4px 0 0" }}>At or past your goal of {goalWeightLbs} lb</p>
      )}
      {next && <section className="weight-trend__steps" aria-labelledby={`${settingsId}-steps`} data-next-steps>
        <h3 id={`${settingsId}-steps`} className="meta-strong weight-trend__steps-title">Next steps</h3>
        <ul className="weight-trend__steps-list">{next.steps.map((item) => <li key={item.lbs} className="meta">{goalStepText(item)}</li>)}</ul>
        {next.undated && <p className="meta">{next.undated}</p>}
        {next.reached && <p className="meta weight-trend__reached">{next.reached}</p>}
      </section>}
    </div>
  );
}
