import { useEffect, useRef, useState } from "react";
import { captureCommitFeedback } from "../../feel/feedback";
import { LogSheet } from "../../components/LogSheet";
import { TimeBox } from "../../components/TimeBox";
import { describeError } from "../../errorMessage";
import type { ShotLogView } from "../../../application/shotLogQueries";
import { getMoverDays, type GapCheck, type MoverDay } from "../../../application/shotLogInsights";
import { moveShot } from "../../../application/shotLogCommands";
import { gapWords } from "../../../domain/body/shotLog";
import { dayWords, Receipt, shotAlertChanged, two } from "./shotLogShared";

/**
 * GRAYSON-SHOT-LOG-001 L15b, Part 5: MOVE THIS WEEK'S SHOT. He picks the day and time; GRAYSON shows his shift beside
 * each day and checks both gaps against his shortest gap. It never picks a day, never brings this up on its own, and
 * has no override: MOVE IT shows only for a day and time that fit. Every move has UNDO.
 */
const ymdDate = (ymd: string) => { const [y, m, d] = ymd.split("-").map(Number) as [number, number, number]; return new Date(y, m - 1, d); };
const shiftWords = (shift: MoverDay["shift"]) => (shift === "WORK" ? "work night" : shift === "OFF" ? "day off" : "");

/** "4 days after your last shot. 3 days before your next (Sun Dec 13)." Or which side is short, and by how much. */
export function gapLine(check: GapCheck): string {
  const next = `(${dayWords(new Date(check.next))})`;
  // A shortfall rounds up, so it never reads "0 hours short".
  const short = (hours: number) => gapWords(Math.max(1, Math.ceil(check.gapHours - hours)));
  const after = check.afterHours === null ? "No shot logged yet." :
    check.afterOk ? `${gapWords(check.afterHours)} after your last shot.` :
      `Only ${gapWords(Math.max(0, check.afterHours))} after your last shot: ${short(check.afterHours)} short of your ${check.gapHours}-hour gap.`;
  const before = check.beforeOk ? `${gapWords(check.beforeHours)} before your next ${next}.` :
    `Only ${gapWords(Math.max(0, check.beforeHours))} before your next ${next}: ${short(check.beforeHours)} short of your ${check.gapHours}-hour gap.`;
  return `${after} ${before}`;
}

function dayStatus(d: MoverDay, past: boolean): string {
  if (past) return "time passed";
  if (d.once.ok) return "fits";
  if (!d.once.afterOk) return "too soon after your last shot";
  // #801 review: too close to the next usual day this week, but fine as his new usual day.
  if (d.fromNowOn.ok) return "fits from now on";
  return "too close to your next";
}

export function ShotMover({ view }: { view: ShotLogView }) {
  const [time, setTime] = useState(view.plan.time);
  const [days, setDays] = useState<MoverDay[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ key: number; text: string; undo: () => Promise<boolean> } | null>(null);
  const key = useRef(0);
  useEffect(() => {
    let live = true;
    void getMoverDays(time).then((r) => { if (live) setDays(r.days); }, () => { if (live) setDays([]); });
    return () => { live = false; };
  }, [time, view]);

  const chosen = days?.find((d) => d.ymd === picked) ?? null;
  const atOf = (ymd: string) => { const d = ymdDate(ymd); const [h, m] = time.split(":").map(Number) as [number, number]; return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m); };
  const isPast = (ymd: string) => atOf(ymd).getTime() <= Date.now();

  async function move(fromNowOn: boolean) {
    if (!chosen || busy) return;
    const acknowledge = captureCommitFeedback();
    setBusy(true); setError(null);
    try {
      const at = atOf(chosen.ymd);
      const result = await moveShot(at, fromNowOn);
      acknowledge("LIGHT");
      shotAlertChanged();
      setReceipt({ key: ++key.current, undo: result.undo,
        text: `Moved to ${dayWords(at)}, ${two(at.getHours())}:${two(at.getMinutes())}.${fromNowOn ? ` ${["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"][at.getDay()]} from now on.` : ""}` });
      setPicked(null);
    } catch (cause) { setError(describeError(cause, "Not moved.")); } finally { setBusy(false); }
  }

  return <div className="shot-mover">
    <p className="meta">Your shot is due {dayWords(ymdDate(view.nextOn))}. Pick a day and time; your shift shows beside each day. Your shortest gap is {view.plan.shortestGapHours} hours.</p>
    <label className="field">Time
      <TimeBox aria-label="Time for the moved shot" value={time} onChange={(hhmm) => { if (hhmm) { setTime(hhmm); setReceipt(null); } }} />
    </label>
    <div className="shot-mover__days" role="radiogroup" aria-label="Day for this week's shot">
      {days?.map((d) => {
        const past = isPast(d.ymd);
        const words = [dayWords(ymdDate(d.ymd)), shiftWords(d.shift), dayStatus(d, past)].filter(Boolean).join(" · ");
        return <button key={d.ymd} type="button" role="radio" aria-checked={picked === d.ymd} disabled={past}
          className={`shot-mover__day${picked === d.ymd ? " shot-mover__day--on" : ""}`} onClick={() => { setPicked(d.ymd); setReceipt(null); setError(null); }}>{words}</button>;
      })}
    </div>
    {chosen && <div className="shot-mover__check" aria-live="polite">
      <p className="card-body" data-gap-line>{gapLine(chosen.once)}</p>
      {chosen.once.ok
        ? <div className="shot-log__actions">
          <button type="button" className="btn-primary" disabled={busy} onClick={() => void move(false)}>MOVE IT</button>
          {chosen.fromNowOn.ok && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void move(true)}>ALSO FROM NOW ON</button>}
        </div>
        : chosen.fromNowOn.ok
          ? <>
            <p className="meta">MOVE IT doesn't fit this week. As your usual day from now on it does: {gapLine(chosen.fromNowOn)}</p>
            <div className="shot-log__actions">
              <button type="button" className="btn-primary" disabled={busy} onClick={() => void move(true)}>ALSO FROM NOW ON</button>
            </div>
          </>
          : <p className="meta">This day doesn't fit your shortest gap. Pick a day marked "fits"; your gap can be changed in YOU → Settings → Shot log settings.</p>}
      {chosen.once.ok && chosen.fromNowOn.ok && <p className="meta">MOVE IT moves this week's shot and its reminder only. ALSO FROM NOW ON makes {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][ymdDate(chosen.ymd).getDay()]} your usual day.</p>}
    </div>}
    {error && <p className="meta" role="alert">{error}</p>}
    {receipt && <Receipt key={receipt.key} text={receipt.text} undo={receipt.undo} onDone={() => {}} alert />}
  </div>;
}

export function ShotMoverSheet({ open, view, onClose }: { open: boolean; view: ShotLogView; onClose: () => void }) {
  const [round, setRound] = useState(0);
  useEffect(() => { if (open) setRound((r) => r + 1); }, [open]);
  return <LogSheet open={open} title="MOVE THIS WEEK'S SHOT" onClose={onClose}>
    {open && <ShotMover key={round} view={view} />}
  </LogSheet>;
}
