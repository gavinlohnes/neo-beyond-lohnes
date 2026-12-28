import { useEffect, useState } from "react";
import { describeOpenTime, getDayOffShape, keepDayOffShape, openMinutesOf, undoDayOffShape, type DayOffShape, type ShapeRow } from "../../../application/dayOffShape";
import { readShapeToday, writeShapeToday, type ShapeToday } from "./dayOffShapeStore";
import { livedDayKey } from "../../components/BootSequence";
import { contractDate } from "../../../application/recoveryContract";

/**
 * GRAYSON-DAY-OFF-SHAPE-001: one Shape today? card on a day off. Every row is on until he takes it off; KEEP THIS
 * writes them as plan items for today, NOT TODAY hides the card for this lived day, and nothing is written before a
 * tap. On RUN OVER it carries the recovery contract, so there's one card, not two.
 */
export function DayOffShapeCard({ now, firstDayOffAfterRun, contractPlanned, person, busy, onSaved, read = getDayOffShape }: {
  now: Date;
  firstDayOffAfterRun: boolean;
  /** The recovery contract is already in his plans (from before): its rows aren't offered again. */
  contractPlanned: boolean;
  person: string | null;
  busy: boolean;
  onSaved: () => void;
  read?: typeof getDayOffShape;
}) {
  const [shape, setShape] = useState<DayOffShape | null>(null);
  const [off, setOff] = useState<ShapeRow["key"][]>([]);
  const [today, setToday] = useState<ShapeToday>(() => readShapeToday(now));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Review note #1078: a new lived day (16:30) reads its own answer, so yesterday's KEEP or NOT TODAY doesn't linger.
  const dayKey = livedDayKey(now);
  useEffect(() => { setToday(readShapeToday(now)); setOff([]); setError(null); }, [dayKey]);
  // The plan items' day: the lived day's daytime date, named so an evening KEEP reads right (review note #1078).
  const dayLabel = new Date(`${contractDate(now)}T12:00:00`).toLocaleDateString("en-US", { weekday: "short" });
  useEffect(() => {
    let live = true;
    void read(now, firstDayOffAfterRun, person).then((s) => { if (live) setShape(s); }, () => { if (live) setShape(null); });
    return () => { live = false; };
    // Read once per lived day and per answer; the minute clock doesn't re-read it.
  }, [firstDayOffAfterRun, person, today?.state, dayKey]);
  if (today?.state === "NOT_TODAY") return null;
  if (today?.state === "KEPT") return (
    <section className="today-life-state__contract day-off-shape" aria-label="Shape today">
      {/* U10: the same status element as the offer view's (first child, same key), so its new text is announced. */}
      <p key="shape-status" className="meta" role="status" data-shape-status>Kept for {dayLabel}: {today.kept.titles.join(", ")}.</p>
      {today.kept.failed && <p className="meta" role="alert">The rest couldn't be saved. Add them in MORE → PLAN TODAY if you still want them.</p>}
      {error && <p className="meta" role="alert">{error}</p>}
      <p className="meta">Change or remove any of them in MORE → PLAN TODAY.</p>
      <button type="button" className="btn-secondary today-life-state__follow" disabled={saving || busy} onClick={() => {
        setSaving(true); setError(null);
        void undoDayOffShape(today.kept).then(() => { writeShapeToday(now, null); setToday(null); onSaved(); },
          () => setError("That couldn't be undone. Change them in MORE → PLAN TODAY.")).finally(() => setSaving(false));
      }}>UNDO</button>
    </section>
  );
  if (!shape) return null;
  const rows = shape.rows.filter((r) => !(contractPlanned && (r.key === "SLEEP" || r.key === "TRAINING" || r.key === "LIGHT")));
  if (!rows.length) return null;
  const kept = rows.filter((r) => !off.includes(r.key));
  return (
    <section className="today-life-state__contract day-off-shape" aria-label="Shape today">
      {/* U10: mounted first and empty before KEEP THIS; the kept view keeps this same element, so a screen reader announces "Kept for …". */}
      <p key="shape-status" className="meta" role="status" data-shape-status style={{ margin: 0 }} />
      <p className="meta-strong" style={{ margin: 0, color: "var(--text-1)" }}>SHAPE TODAY? · optional</p>
      <p className="meta" style={{ margin: "2px 0 4px" }}>{firstDayOffAfterRun ? `A light ${dayLabel}, your first full day off. Keep any, or none.` : `A rough shape for ${dayLabel}, your day off. Keep any, or none.`}</p>
      {rows.map((row) => (
        <label key={row.key} className="today-life-state__choice">
          <input type="checkbox" checked={!off.includes(row.key)} disabled={saving}
            onChange={(e) => setOff((o) => (e.target.checked ? o.filter((k) => k !== row.key) : [...o, row.key]))} />
          <span>{row.title}</span>
        </label>
      ))}
      <p className="meta" data-open-time>{describeOpenTime(openMinutesOf(kept, shape.wakingMinutes))}{shape.fromSleep ? "" : " (08:00 to 22:00, until Garmin has more days off)"}</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn-secondary today-life-state__follow" disabled={saving || busy || !kept.length} onClick={() => {
          setSaving(true); setError(null);
          void keepDayOffShape(kept, now).then((done) => { const next = { state: "KEPT" as const, kept: done }; writeShapeToday(now, next); setToday(next); onSaved(); },
            () => setError("That couldn't be saved. Check MORE → PLAN TODAY for anything that was.")).finally(() => setSaving(false));
        }}>KEEP THIS</button>
        <button type="button" className="btn-secondary today-life-state__follow" disabled={saving || busy} onClick={() => { const next = { state: "NOT_TODAY" as const }; writeShapeToday(now, next); setToday(next); }}>NOT TODAY</button>
      </div>
      {error && <p className="meta" role="alert">{error}</p>}
    </section>
  );
}
