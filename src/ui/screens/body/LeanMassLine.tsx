import { LEAN_HOW, LEAN_NO_HEIGHT, LEAN_NO_TREND, LEAN_WAITING, leanMassLine, leanWaitingCount, leanReadout, type TapeEntry } from "../../../application/tapeEstimates";
import { formatShortDate, type WeighIn } from "../../../application/bodyTrendQueries";
import { WhyDisclosure } from "../../components/WhyDisclosure";

const W = 300;
const H = 48;
const PAD = 4;
const DAY_MS = 24 * 60 * 60 * 1000;
const LEAN_MIN_SPAN_LBS = 4;

/** A local YYYY-MM-DD as a time for spacing points; noon, so it never falls on a daylight-saving edge. */
const at = (date: string) => Date.parse(`${date}T12:00:00`);
const shortDate = (date: string) => formatShortDate(new Date(at(date)).toISOString());

/**
 * GRAYSON-BODY-DATA-001 L17e: the steady lean-mass line on YOU / Weight, beside the weight trend. A second small chart
 * in the same neutral ink; no colour, no band, no warning. `alpha` is the weight trend's own Smoothing setting.
 */
export function LeanMassLine({ history, entries, heightInches, alpha }: {
  history: readonly WeighIn[];
  entries: readonly TapeEntry[];
  heightInches: number | undefined;
  alpha: number;
}) {
  const line = leanMassLine(history, entries, heightInches, alpha);
  const how = <WhyDisclosure summary="How is this worked out?" className="lean-mass__why">{LEAN_HOW.map((text) => <p key={text} className="meta">{text}</p>)}</WhyDisclosure>;
  if (line.status !== "READY") {
    const text = line.status === "NO_HEIGHT" ? LEAN_NO_HEIGHT : line.status === "NO_TREND" ? LEAN_NO_TREND : LEAN_WAITING;
    return <section className="lean-mass" aria-label="Lean mass"><p className="meta lean-mass__waiting">{text}</p>
      {line.status === "WAITING" && line.tapeDays > 0 && <p className="meta">{leanWaitingCount(line.tapeDays, line.spanDays)}</p>}
      {how}</section>;
  }
  const { points, latest } = line;
  const values = points.map((p) => p.leanLbs);
  // At least LEAN_MIN_SPAN_LBS tall, centred, so a wobble of under a pound reads as flat rather than a cliff.
  const span = Math.max(Math.max(...values) - Math.min(...values), LEAN_MIN_SPAN_LBS);
  const hi = (Math.max(...values) + Math.min(...values)) / 2 + span / 2;
  const first = at(points[0]!.date);
  const tSpan = at(latest.date) - first || DAY_MS;
  const x = (date: string) => PAD + ((at(date) - first) / tSpan) * (W - 2 * PAD);
  const y = (lbs: number) => PAD + ((hi - lbs) / span) * (H - 2 * PAD);
  const label = `Lean mass estimate from ${shortDate(points[0]!.date)} to ${shortDate(latest.date)}, ${Math.round(points[0]!.leanLbs)} to ${Math.round(latest.leanLbs)} lb`;
  return <section className="lean-mass" aria-label="Lean mass">
    <p className="lean-mass__readout" data-lean-readout>{leanReadout(latest)}</p>
    {points.length > 1 && <div className="suit-data-frame"><svg className="suit-data-plot" role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ height: H }}>
      {[PAD, H - PAD].map((row) => <line key={row} x1={PAD} x2={W - PAD} y1={row} y2={row} className="suit-data-grid" />)}
      <polyline className="suit-data-line" data-lean-line points={points.map((p) => `${x(p.date).toFixed(1)},${y(p.leanLbs).toFixed(1)}`).join(" ")} />
    </svg><p className="suit-data-readout"><span>{shortDate(points[0]!.date)}–{shortDate(latest.date)}</span><strong>{points.length} tape days</strong></p></div>}
    {how}
  </section>;
}
