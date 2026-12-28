import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { getStrengthCurve, type StrengthPoint } from "../../../application/viewQueries";
import { getLiftEstimatedMax, type EstimatedMaxPoint } from "../../../application/trainHistoryQueries";
import { formatShortDate } from "../../../application/bodyTrendQueries";

/**
 * VIEWS-001 (owner brief 2026-10-05): a lift's strength curve — the heaviest
 * counted set in each finished session, oldest to newest, with PR sessions
 * marked (a red-outlined square, the PR tag's own language) and a text
 * summary for anyone not reading the chart. Read only; opened from a record
 * card, closed with CLOSE.
 *
 * ULTIMATE-FOUNDATION-002: also opens from the current exercise during a
 * workout (LiftHistory), which adds its recent sets as `children` and takes
 * focus on open so the panel is announced where it appears.
 *
 * GRAYSON-LIFT-PROGRESS-001: TOP SET and EST. MAX views on the same chart (TOP SET on every open), the first and last
 * session's dates under it, and his best estimated max ever. Read only.
 */
const W = 320;
const H = 140;
const PAD = 12;

export function describeStrengthCurve(points: readonly StrengthPoint[]): string {
  if (points.length === 0) return "No finished sessions with this lift yet.";
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const prs = points.filter((p) => p.pr).length;
  const prText = `${prs} PR ${prs === 1 ? "session" : "sessions"}`;
  if (points.length === 1) return `One session so far: ${last.topWeight} lb (${formatShortDate(last.at)}) · ${prText}. The curve starts with the next.`;
  return `${first.topWeight} lb (${formatShortDate(first.at)}) → ${last.topWeight} lb (${formatShortDate(last.at)}) over ${points.length} sessions · ${prText}`;
}

/** The EST. MAX view's words: the same shape as TOP SET's, for anyone not reading the chart. */
export function describeEstimatedMax(points: readonly EstimatedMaxPoint[]): string {
  if (points.length === 0) return "No sets of 1 to 12 reps with this lift yet.";
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const prs = points.filter((p) => p.pr).length;
  return `Estimated max ${first.value} lb (${formatShortDate(first.at)}) → ${last.value} lb (${formatShortDate(last.at)}) over ${points.length} sessions · ${prs} PR ${prs === 1 ? "session" : "sessions"}`;
}

export function describeBestEstimate(best: EstimatedMaxPoint): string {
  return `Best estimated max ever: ${best.value} lb (${best.weight} × ${best.reps}, ${formatShortDate(best.at)})`;
}

type CurveView = "TOP" | "EST";
interface ChartPoint { sessionId: string; at: string; value: number; pr: boolean }

export function StrengthCurve({
  exerciseId,
  exerciseName,
  onClose,
  heading = exerciseName,
  focusOnOpen = false,
  children,
}: {
  exerciseId: string;
  exerciseName: string;
  onClose: () => void;
  heading?: string;
  focusOnOpen?: boolean;
  children?: ReactNode;
}) {
  const [points, setPoints] = useState<StrengthPoint[] | null>(null);
  const [estimate, setEstimate] = useState<{ points: EstimatedMaxPoint[]; best: EstimatedMaxPoint | null } | null>(null);
  const [view, setView] = useState<CurveView>("TOP");
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusOnOpen) headingRef.current?.focus();
  }, [focusOnOpen]);
  useEffect(() => {
    let current = true;
    void getStrengthCurve(exerciseId).then((next) => {
      if (current) setPoints(next);
    });
    // The estimate is extra: if it can't be read, TOP SET stands alone.
    void getLiftEstimatedMax(exerciseId).then((next) => {
      if (current) setEstimate(next);
    }, () => undefined);
    return () => {
      current = false;
    };
  }, [exerciseId]);

  const showChips = (points?.length ?? 0) > 1 && (estimate?.points.length ?? 0) > 1;
  const shown: CurveView = showChips ? view : "TOP";
  const chart: ChartPoint[] = shown === "EST" && estimate
    ? estimate.points.map((p) => ({ sessionId: p.sessionId, at: p.at, value: p.value, pr: p.pr }))
    : (points ?? []).map((p) => ({ sessionId: p.sessionId, at: p.at, value: p.topWeight, pr: p.pr }));

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} ref={headingRef} tabIndex={-1} className="section-label">{heading}</h2>
      {points === null ? (
        <p className="meta">Loading…</p>
      ) : (
        <>
          {showChips && (
            <div className="strength-curve__views" role="group" aria-label="Chart view">
              {([["TOP", "TOP SET"], ["EST", "EST. MAX"]] as const).map(([value, label]) => (
                <button key={value} type="button" className={`chip ${shown === value ? "chip--selected" : ""}`} aria-pressed={shown === value} onClick={() => setView(value)}>{label}</button>
              ))}
            </div>
          )}
          {chart.length > 1 && <CurveChart points={chart} />}
          {chart.length > 1 && (
            <p className="strength-curve__dates meta" aria-hidden="true">
              <span>{formatShortDate(chart[0]!.at)}</span>
              <span>{formatShortDate(chart[chart.length - 1]!.at)}</span>
            </p>
          )}
          <p className="meta" data-curve-summary style={{ margin: "8px 0 4px" }}>{shown === "EST" && estimate ? describeEstimatedMax(estimate.points) : describeStrengthCurve(points)}</p>
          {estimate?.best && <p className="meta" data-best-estimate style={{ margin: "0 0 12px" }}>{describeBestEstimate(estimate.best)}</p>}
        </>
      )}
      {children}
      <button className="btn-secondary" style={{ width: "auto", padding: "8px 14px" }} onClick={onClose}>
        CLOSE
      </button>
    </section>
  );
}

function CurveChart({ points }: { points: readonly ChartPoint[] }) {
  const times = points.map((p) => new Date(p.at).getTime());
  const weights = points.map((p) => p.value);
  const t0 = Math.min(...times);
  const t1 = Math.max(...times);
  const w0 = Math.min(...weights);
  const w1 = Math.max(...weights);
  const x = (t: number) => PAD + (t1 === t0 ? (W - 2 * PAD) / 2 : ((t - t0) / (t1 - t0)) * (W - 2 * PAD));
  const y = (w: number) => H - PAD - (w1 === w0 ? (H - 2 * PAD) / 2 : ((w - w0) / (w1 - w0)) * (H - 2 * PAD));
  const line = points.map((p) => `${x(new Date(p.at).getTime()).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  return (
    <svg className="strength-curve" viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Strength curve; the summary below says the same in words">
      <polyline points={line} fill="none" stroke="var(--text-2)" strokeWidth={1.5} />
      {points.map((p) => {
        const cx = x(new Date(p.at).getTime());
        const cy = y(p.value);
        return p.pr ? (
          <rect key={p.sessionId} data-pr-marker x={cx - 4} y={cy - 4} width={8} height={8} fill="var(--bg)" stroke="var(--red)" strokeWidth={1.5} />
        ) : (
          <circle key={p.sessionId} cx={cx} cy={cy} r={2.5} fill="var(--text-2)" />
        );
      })}
      {/* Scale labels in the top-left and bottom-right corners, away from a rising curve's ends. */}
      <text x={PAD} y={10} className="strength-curve__label">{w1} lb</text>
      <text x={W - PAD} y={H - 1} textAnchor="end" className="strength-curve__label">{w0} lb</text>
    </svg>
  );
}
