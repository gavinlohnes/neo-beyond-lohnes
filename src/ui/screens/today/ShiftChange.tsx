import { useEffect, useId, useRef, useState } from "react";
import { getShiftChange, getWorkStart, type ShiftChange, type WorkStart } from "../../../application/shiftChange";
import { markShiftHandoffRead, markWorkStarted } from "../../../application/commands";
import { getArrival, type Arrival } from "../../../application/arrival";
import { captureCommitFeedback } from "../../feel/feedback";
import { describeError } from "../../errorMessage";
import { readStayingLate, setStayingLate } from "../../../application/shiftBySchedule";
import { Emblem } from "../../components/Emblem";
import "./shiftChange.css";

const STORE = "beyond.shiftChange";
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
function seen(key: string): boolean { try { return localStorage.getItem(STORE) === key; } catch { return false; } }
function remember(key: string) { try { localStorage.setItem(STORE, key); } catch { /* A private window still dismisses for this session. */ } }

/**
 * SHIFT-CHANGE-001: the edges of a shift, given the whole screen once. PREFLIGHT in the 90 minutes before
 * it (until STARTED WORK), LANDING in the last 45 minutes, SHIFT SECURED for 3 hours after. It plays once per shift and phase, a tap or Escape continues to
 * TODAY, and reduced motion shows it still. Volume 2: one moment, earned by the shift itself.
 */
export function ShiftChangeMoment({ refreshKey, now, onOpen, onStarted, onEndWork, showUnavailable = false }: { showUnavailable?: boolean; refreshKey: string; now: Date; onOpen: () => void; onStarted?: () => void; onEndWork?: () => void }) {
  const [moment, setMoment] = useState<ShiftChange | null | undefined>();
  const headingId = useId();
  const [closed, setClosed] = useState<string | null>(null);
  // GRAYSON C2.1: last shift's note and the one easy-to-forget BEFORE SHIFT step, shown in PREFLIGHT only.
  const [arrival, setArrival] = useState<Arrival | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const sequence = useRef(0);
  useEffect(() => {
    const request = ++sequence.current;
    getShiftChange(now).then(async (m) => {
      const extra = m?.phase === "PREFLIGHT" ? await getArrival(m.dayId, now).catch(() => null) : null;
      if (request === sequence.current) { setMoment(m); setArrival(extra); }
    }).catch(() => { if (request === sequence.current) setMoment(null); });
  }, [refreshKey]);
  const show = moment && closed !== moment.key && !seen(moment.key) ? moment : null;
  useEffect(() => { if (show) heading.current?.focus({ preventScroll: true }); }, [show?.key]);
  if (!show) return showUnavailable && moment !== undefined ? <p className="meta">No shift change is due.</p> : null;

  const dismiss = () => { remember(show.key); setClosed(show.key); };
  const landing = show.phase === "LANDING", preflight = show.phase === "PREFLIGHT";
  const startWork = async () => {
    const acknowledge = captureCommitFeedback();
    // GRAYSON C2.1: one tap marks work started and, since it was on screen, last shift's note read.
    try {
      const started = await markWorkStarted(show.dayId);
      if (arrival?.handoff) await markShiftHandoffRead(show.dayId, arrival.handoff.eventId).catch(() => undefined);
      if (started) acknowledge("MEDIUM");
      dismiss(); onStarted?.();
    }
    catch { dismiss(); }
  };
  const kicker = preflight ? `PREFLIGHT · SHIFT ${hhmm(show.end)}` : landing ? `LANDING · SHIFT ENDS ${hhmm(show.end)}` : `SHIFT SECURED · ${hhmm(show.end)}`;
  const spoken = preflight ? `Preflight. ${show.clock.replace("T–", "")} until the shift starts at ${hhmm(show.end)}.`
    : landing ? `Landing. ${show.clock.replace("T–", "")} until the shift ends at ${hhmm(show.end)}.` : `Shift secured. ${show.clock} on the clock.`;
  return (
    <div className={`shift-change shift-change--${show.phase.toLowerCase()}`} role="dialog" aria-modal="true" aria-labelledby={headingId}
      onKeyDown={(e) => { if (e.key === "Escape") dismiss(); }}>
      <div className="shift-change__panel">
        <span className="shift-change__sweep" aria-hidden="true" />
        <Emblem size={88} className="shift-change__mark" />
        <p className="shift-change__kicker">{kicker}</p>
        <h2 id={headingId} ref={heading} tabIndex={-1} className="shift-change__clock" aria-label={spoken}>
          {show.clock}<small>{preflight ? "TO SHIFT" : landing ? "TO GO" : "ON THE CLOCK"}</small>
        </h2>
        {show.line && <ShiftLine line={show.line} landing={landing} />}
        {show.signal && <p className="shift-change__signal">{show.signal}</p>}
        {show.rows.length > 0 && <ol className="shift-change__rows" aria-label={preflight ? "Systems" : landing ? "Still open" : "After-action"}>
          {show.rows.map((r, i) => (
            <li key={r.key} className={`shift-change__row shift-change__row--${r.tone.toLowerCase()}`} style={{ animationDelay: `${180 + i * 80}ms` }}>
              <span className="shift-change__label">{r.label}</span>
              <span className="shift-change__value">{r.value}{preflight ? null : r.tone === "OFF" ? <em> · off plan</em> : r.tone === "ON" ? <em> · on plan</em> : null}</span>
            </li>
          ))}
        </ol>}
        {landing && show.rows.length === 0 && <p className="shift-change__clear">Everything's closed out. Bring it home.</p>}
        <p className="shift-change__plan"><span>{preflight ? "BEFORE YOU GO" : "LANDING PLAN"}</span>{show.plan}</p>
        {preflight && arrival?.handoff && <p className="shift-change__plan shift-change__arrival"><span>FROM LAST SHIFT</span>{arrival.handoff.note}</p>}
        {preflight && arrival?.forget && <p className="shift-change__plan shift-change__arrival"><span>DON'T FORGET</span>{arrival.forget.text}</p>}
        {preflight && <button type="button" className="btn-secondary shift-change__start" onClick={() => void startWork()}>STARTED WORK</button>}
        {landing && onEndWork && <button type="button" className="btn-secondary shift-change__start" onClick={() => { dismiss(); onEndWork(); }}>WORK ENDED</button>}
        <div className="shift-change__actions">
          <button type="button" className="btn-secondary" onClick={dismiss}>CONTINUE</button>
          <button type="button" className="btn-secondary" onClick={() => { dismiss(); onOpen(); }}>{preflight || landing ? "OPEN BRIEF ›" : "FULL DEBRIEF ›"}</button>
        </div>
      </div>
    </div>
  );
}

/**
 * SHIFT-CHANGE-001: one tap and it's logged. Around the scheduled start, TODAY offers STARTED WORK; once
 * tapped, the line says when you went on the clock. The brief and the end of the shift count from it.
 */
export function StartedWork({ refreshKey, now, onSaved, onEndWork, card = false }: {
  refreshKey: string; now: Date; onSaved?: () => void; onEndWork?: (() => void) | undefined;
  /** GRAYSON-SHIFT-TIMELINE-001: the shift card above already says when he went in, so the ON THE CLOCK row steps aside. */
  card?: boolean;
}) {
  const [offer, setOffer] = useState<WorkStart | null>(null);
  const [late, setLate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sequence = useRef(0);
  async function load() {
    const request = ++sequence.current;
    try { const o = await getWorkStart(now); if (request === sequence.current) setOffer(o); }
    catch { if (request === sequence.current) setOffer(null); }
  }
  useEffect(() => { void load(); }, [refreshKey]);
  useEffect(() => { setLate(offer ? readStayingLate(offer.dayId) : false); }, [offer?.dayId]);
  if (!offer) return null;
  // FIELD-REHEARSAL-002: the end of a shift is one tap too, right where you look.
  // GRAYSON-SHIFT-TIMELINE-001: with nothing tapped the schedule ends it at its time; STAYING LATE holds that until WORK ENDED.
  if (offer.offerEnd && onEndWork) return <div className="work-start">
    <span className="work-start__key">{late ? "STAYING LATE · ENDS WHEN YOU TAP" : offer.startedAt ? `ON THE CLOCK · ${hhmm(offer.startedAt)}` : `SHIFT ENDS ${hhmm(offer.shiftEnd)}`}</span>
    <button type="button" className="btn-secondary work-start__go" onClick={() => { setStayingLate(offer.dayId, false); onEndWork(); }}>WORK ENDED</button>
    {offer.startedAt && <button type="button" className="btn-secondary work-start__go" aria-pressed={late}
      onClick={() => { setStayingLate(offer.dayId, !late); setLate(!late); }}>{late ? "NOT LATE" : "STAYING LATE"}</button>}
  </div>;
  if (offer.startedAt) return card ? null : <p className="work-start work-start--on"><span className="work-start__key">SHIFT</span><span>ON THE CLOCK · {hhmm(offer.startedAt)}</span></p>;
  if (offer.offerEnd) return null;
  const start = async () => {
    if (saving) return;
    const acknowledge = captureCommitFeedback();
    setSaving(true); setError(null);
    try { if (await markWorkStarted(offer.dayId)) acknowledge("MEDIUM"); await load(); onSaved?.(); }
    catch (e) { setError(describeError(e, "Nothing was saved.")); }
    finally { setSaving(false); }
  };
  return <div className="work-start">
    <span className="work-start__key">SHIFT {hhmm(offer.shiftStart)}</span>
    <button type="button" className="btn-secondary work-start__go" disabled={saving} onClick={() => void start()}>STARTED WORK</button>
    {error && <p className="meta meta--error" role="alert">{error}</p>}
  </div>;
}
/**
 * GRAYSON-SHIFT-TIMELINE-001: the next open after his schedule ended the shift, one line: "Shift ended at 06:00 by
 * schedule. Right?" KEEP settles it on this phone; FIX opens the shift sheet (SHIFT-CORRECT-001) to set the real time.
 */
const ENDED_CHECK = "beyond.shift.endedChecked";
export function ShiftEndedCheck({ dayId, endedAt, onFix, onKeep }: { dayId: string; endedAt: string; onFix?: (() => void) | undefined;
  /** GRAYSON-NIGHT-DEBRIEF-001: KEEP is his WORK ENDED on a night the schedule ended, so it opens THE NIGHT too. */
  onKeep?: (() => void) | undefined }) {
  const key = `${dayId}|${endedAt}`;
  const [done, setDone] = useState(() => { try { return localStorage.getItem(ENDED_CHECK) === key; } catch { return false; } });
  if (done) return null;
  const keep = () => { try { localStorage.setItem(ENDED_CHECK, key); } catch { /* kept for this view */ } setDone(true); onKeep?.(); };
  return <div className="shift-ended-check" data-shift-ended-check role="group" aria-label="Shift end">
    <span className="shift-ended-check__q">Ended at {hhmm(endedAt)}? Your schedule ended it; nothing was tapped.</span>
    <button type="button" className="btn-secondary" onClick={keep}>KEEP</button>
    {onFix && <button type="button" className="btn-secondary" onClick={onFix}>FIX</button>}
  </div>;
}

/** The shift on one line: clock-in to clock-out, a tick for every water log above, every meal below. */
function ShiftLine({ line, landing }: { line: NonNullable<ShiftChange["line"]>; landing: boolean }) {
  const s = Date.parse(line.start), e = Date.parse(line.end), span = Math.max(1, e - s);
  const W = 320, L = 8, R = 8, x = (at: string) => L + ((Date.parse(at) - s) / span) * (W - L - R);
  const label = `Your shift on one line, ${hhmm(line.start)} to ${hhmm(line.end)}: ${line.water.length} water log${line.water.length === 1 ? "" : "s"}, ${line.food.length} food log${line.food.length === 1 ? "" : "s"}.`;
  return (
    <figure className="shift-line">
      <svg viewBox={`0 0 ${W} 44`} role="img" aria-label={label}>
        <line x1={L} x2={W - R} y1={22} y2={22} className="shift-line__axis" />
        <line x1={L} x2={L} y1={14} y2={30} className="shift-line__edge" />
        <line x1={W - R} x2={W - R} y1={14} y2={30} className={landing ? "shift-line__edge shift-line__edge--ahead" : "shift-line__edge"} />
        {line.water.map((at, i) => <line key={`w${i}`} x1={x(at)} x2={x(at)} y1={8} y2={20} className="shift-line__water" style={{ animationDelay: `${300 + i * 40}ms` }} />)}
        {line.food.map((at, i) => <rect key={`f${i}`} x={x(at) - 3} y={26} width={6} height={6} className="shift-line__food" style={{ animationDelay: `${300 + i * 40}ms` }} />)}
      </svg>
      <figcaption aria-hidden="true"><span>{hhmm(line.start)}</span><span>▮ WATER · ■ FOOD</span><span>{hhmm(line.end)}</span></figcaption>
    </figure>
  );
}
