import { useCallback, useEffect, useRef, useState } from "react";
import { captureCommitFeedback } from "../../feel/feedback";
import { useDayRolloverRefresh } from "../../hooks/useDayRolloverRefresh";
import { LogSheet } from "../../components/LogSheet";
import { HoldButton } from "../../components/HoldButton";
import { TimeBox } from "../../components/TimeBox";
import { describeError } from "../../errorMessage";
import { getDayRatings, getShotLogView, type ShotLogView } from "../../../application/shotLogQueries";
import { correctShot, logShot, rateSymptoms, removeShot, setFoodNoise, type Undoable } from "../../../application/shotLogCommands";
import {
  currentDose,
  HIGH_RATING,
  HIGH_RATING_LINE,
  siteName,
  TABLE_DAYS,
  visibleSites,
  type CurrentDose,
  type Rating,
  type ShotEntry,
  type TableRow,
} from "../../../domain/body/shotLog";
import { CHANGED, dayWords, notifyShotLogChanged, Receipt, shotAlertChanged, shotWhen, two } from "./shotLogShared";
import { ShotMoverSheet } from "./ShotMover";
import { DoctorPageSheet } from "./DoctorPage";
import "./shotLog.css";

export { dayWords, notifyShotLogChanged, shotAlertChanged, shotWhen };

/**
 * GRAYSON-SHOT-LOG-001 L15a (Gavin, 2026-12-02 "Yes, write L15"): the shot log in DATA and the LOG sheet. Only while
 * Shot log is on (MORE → Shot log). It records and shows: neutral ink, no colours, no "missed", no verdict. Every entry
 * can be fixed or removed, and every write offers UNDO.
 */

/** The shot log's view, re-read after any shot-log write anywhere and at the 16:30 rollover. */
export function useShotLog(): { view: ShotLogView | null; refresh: () => void; failed: boolean } {
  const [view, setView] = useState<ShotLogView | null>(null);
  const [failed, setFailed] = useState(false);
  const live = useRef(true);
  const refresh = useCallback(() => {
    setFailed(false);
    void getShotLogView().then(
      (next) => { if (live.current) setView(next); },
      () => { if (live.current) setFailed(true); },
    );
  }, []);
  useDayRolloverRefresh(refresh);
  useEffect(() => {
    live.current = true;
    refresh();
    window.addEventListener(CHANGED, refresh);
    return () => { live.current = false; window.removeEventListener(CHANGED, refresh); };
  }, [refresh]);
  return { view, refresh, failed };
}

/** L15b: his dose for BODY's weight chart (ticks and the dose line), while Shot log is on. */
export function useDoseOnTrend(): CurrentDose | null {
  const { view } = useShotLog();
  return view?.plan.on ? currentDose([...view.shots].reverse()) : null;
}

const ymdDate = (ymd: string) => { const [y, m, d] = ymd.split("-").map(Number) as [number, number, number]; return new Date(y, m - 1, d); };
const doseWords = (dose: number, unit: string) => `${Number(dose.toFixed(3))} ${unit}`;
const ago = (days: number) => (days <= 0 ? "today" : days === 1 ? "1 day ago" : `${days} days ago`);
const localInput = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
const dateInput = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

/** "Last shot Sun Nov 29, 17:10 · 5 mg · belly left (4 days ago). Next: Sun Dec 6." */
export function lastShotLine(view: ShotLogView): string {
  const next = `Next: ${dayWords(ymdDate(view.nextOn))}.`;
  if (!view.last) return `No shot logged yet. ${next}`;
  const l = view.last;
  return `Last shot ${shotWhen(l.takenAt)} · ${doseWords(l.dose, l.unit)} · ${siteName(view.plan, l.siteId)} (${ago(view.daysSince ?? 0)}). ${next}`;
}

/**
 * Audit S1 (YOU sprint, 2026-12-14), the L18b ask on shots: a new shot inside his shortest gap of one already logged
 * asks first. Nothing logs until LOG ANOTHER; FIX THAT ONE opens the earlier shot instead. A failed read never blocks.
 */
export function nearbyShot(shots: readonly ShotEntry[], takenAt: Date, gapHours: number): ShotEntry | null {
  const gapMs = gapHours * 3_600_000;
  return shots.find((s) => Math.abs(Date.parse(s.takenAt) - takenAt.getTime()) < gapMs) ?? null;
}

/** Dose, site, time and note: LOG SHOT for a new shot, SAVE FIX for one he's fixing. */
function ShotForm({ view, editing, onSaved, onCancel, onFixEarlier }: {
  view: ShotLogView; editing?: ShotEntry | undefined; onSaved: (result: Undoable, summary: string) => void; onCancel?: (() => void) | undefined;
  onFixEarlier?: ((shot: ShotEntry) => void) | undefined;
}) {
  const { plan } = view;
  const [dose, setDose] = useState(editing ? String(editing.dose) : view.prefillDose !== null ? String(view.prefillDose) : "");
  const [siteId, setSiteId] = useState(editing?.siteId ?? view.nextSiteId ?? "");
  // P-TIME FP-T1: a day box and the shared 24-hour time box, in place of the phone's date-and-AM/PM wheel.
  const startWhen = localInput(editing ? new Date(editing.takenAt) : new Date());
  const [whenDay, setWhenDay] = useState(startWhen.slice(0, 10));
  const [whenTime, setWhenTime] = useState(startWhen.slice(11));
  const when = whenTime ? `${whenDay}T${whenTime}` : "";
  const [note, setNote] = useState(editing?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState<ShotEntry | null>(null);
  // The ask appears in place of a log, so move to it: a screen reader reads it, and he sees it before tapping again.
  // Focus goes to the words, not LOG ANOTHER, so a second tap or Enter can't log a duplicate by accident.
  const askLine = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (ask) askLine.current?.focus(); }, [ask]);
  // A fix opens on its dose, so focus follows the FIX tap instead of dropping to the page.
  const doseInput = useRef<HTMLInputElement>(null);
  useEffect(() => { if (editing) doseInput.current?.focus(); }, [editing?.rootEventId]);
  const sites = visibleSites(plan);
  // A fixed shot keeps its site even if he hid it since.
  const offered = editing && !sites.some((s) => s.id === editing.siteId) ? [...sites, { id: editing.siteId, name: siteName(plan, editing.siteId), hidden: true }] : sites;
  const unit = editing?.unit ?? plan.unit;

  async function save(confirmed = false) {
    const acknowledge = captureCommitFeedback();
    if (busy) return;
    const value = Number(dose);
    const takenAt = new Date(when);
    if (!dose.trim() || !Number.isFinite(value) || value <= 0 || value > 1000) { setError("Enter the dose: more than 0, up to 1000."); return; }
    if (!siteId) { setError("Pick a site."); return; }
    if (!Number.isFinite(takenAt.getTime())) { setError("Enter when you took it."); return; }
    if (takenAt.getTime() > Date.now()) { setError("That time hasn't come yet. Pick now or earlier."); return; }
    // LOG ANOTHER keeps its ask if the save fails, so he can try it again without the check asking twice.
    setBusy(true); setError(null); if (!confirmed) setAsk(null);
    try {
      if (!editing && !confirmed) {
        const shots = await getShotLogView().then((v) => v.shots, () => view.shots);
        const near = nearbyShot(shots, takenAt, plan.shortestGapHours);
        if (near) { setAsk(near); return; }
      }
      const input = { takenAt: takenAt.toISOString(), dose: value, unit, siteId, ...(note.trim() ? { note: note.trim() } : {}) };
      const result = editing ? await correctShot(editing.rootEventId, editing.headEventId, input) : await logShot(input);
      acknowledge("LIGHT");
      shotAlertChanged();
      onSaved(result, `${editing ? "Fixed" : "Logged"}: ${shotWhen(input.takenAt)} · ${doseWords(value, unit)} · ${siteName(plan, siteId)}.`);
    } catch (cause) {
      setError(describeError(cause, editing ? "Shot not fixed." : "Shot not logged."));
    } finally { setBusy(false); }
  }

  return <div className="shot-log__form">
    <label className="field">Dose ({unit})
      <input ref={doseInput} className="input" type="number" inputMode="decimal" min="0" step="any" aria-label={`Dose in ${unit}`} value={dose} onChange={(e) => { setDose(e.target.value); setAsk(null); }} />
    </label>
    <fieldset className="shot-log__sites">
      <legend className="meta">Site{!editing && view.lastSiteId ? ` · Last: ${siteName(plan, view.lastSiteId)}` : ""}</legend>
      <div className="shot-log__chips" role="radiogroup" aria-label="Site">
        {offered.map((s) => <button key={s.id} type="button" role="radio" aria-checked={siteId === s.id} className={`chip${siteId === s.id ? " chip--selected" : ""}`} onClick={() => setSiteId(s.id)}>{s.name}</button>)}
      </div>
    </fieldset>
    <div className="shot-log__when">
      <label className="field">Day
        <input className="input" type="date" aria-label="Day taken" max={localInput(new Date()).slice(0, 10)} value={whenDay} onChange={(e) => { if (e.target.value) { setWhenDay(e.target.value); setAsk(null); } }} />
      </label>
      <label className="field">Time
        <TimeBox aria-label="Time taken" value={whenTime} onChange={(hhmm) => { setWhenTime(hhmm); setAsk(null); }} />
      </label>
    </div>
    <label className="field">Note (optional)
      <input className="input" type="text" maxLength={280} aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} />
    </label>
    {error && <p className="meta" role="alert">{error}</p>}
    {ask && <div className="shot-log__ask" role="group" aria-label="Shot logged already">
      <p ref={askLine} tabIndex={-1} className="meta" role="status">You logged a shot {shotWhen(ask.takenAt)} · {doseWords(ask.dose, ask.unit)} · {siteName(plan, ask.siteId)}. Log another?</p>
      <div className="shot-log__actions">
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void save(true)}>LOG ANOTHER</button>
        {onFixEarlier && <button type="button" className="btn-secondary" data-fix-earlier disabled={busy} onClick={() => onFixEarlier(ask)}>FIX THAT ONE</button>}
      </div>
    </div>}
    <div className="shot-log__actions">
      <button type="button" className="btn-primary" disabled={busy} onClick={() => void save()}>{editing ? "SAVE FIX" : "LOG SHOT"}</button>
      {onCancel && <button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>CANCEL</button>}
    </div>
  </div>;
}

/** A 0–10 tap scale; tapping the chosen value again clears it. */
function Scale({ label, value, onPick, disabled, low, high }: { label: string; value: Rating; onPick: (v: Rating) => void; disabled: boolean; low?: string; high?: string }) {
  // Audit S3: two rows (0-5, 6-10) so each button is wide enough to hit at 360px.
  return <div className="shot-log__scale" role="group" aria-label={label}>
    {Array.from({ length: 11 }, (_, n) => <button key={n} type="button" disabled={disabled} aria-pressed={value === n} aria-label={`${label} ${n}`}
      className={`shot-log__step${value === n ? " shot-log__step--on" : ""}`} onClick={() => onPick(value === n ? null : n)}>{n}</button>)}
    {(low || high) && <span className="meta shot-log__ends"><span>{low}</span><span>{high}</span></span>}
  </div>;
}

/** Side-effect ratings (and food noise when on) for one lived day: today, or a past day he picks to fix. */
export function RatingsPanel({ view, title = "SIDE EFFECTS" }: { view: ShotLogView; title?: string }) {
  const todayDate = new Date(view.today);
  const [day, setDay] = useState(dateInput(todayDate));
  const [values, setValues] = useState<{ ratings: Record<string, Rating>; foodNoise: Rating } | null>(null);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<{ key: number; text: string; undo: () => Promise<boolean>; high: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = useRef(0);
  // An instant inside the lived day that starts on the chosen date (its 16:30 start plus a few hours).
  const at = useCallback(() => { const d = ymdDate(day); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 20, 0); }, [day]);
  const isToday = day === dateInput(todayDate);
  // #800 review: at 16:30 the panel rolls to the new lived day when it was showing the day that just ended. A past day
  // he picked to fix stays where he put it.
  const shownToday = useRef(dateInput(todayDate));
  useEffect(() => {
    const next = dateInput(new Date(view.today));
    if (next === shownToday.current) return;
    const was = shownToday.current;
    shownToday.current = next;
    setDay((current) => (current === was ? next : current));
    setReceipt(null);
  }, [view.today]);
  const read = useCallback(() => { void getDayRatings(at()).then((v) => setValues({ ratings: v.ratings, foodNoise: v.foodNoise }), () => setValues({ ratings: {}, foodNoise: null })); }, [at]);
  useEffect(() => { read(); }, [read, view]);

  async function pick(name: string, write: () => Promise<Undoable>, value: Rating, highId: string | null) {
    if (busy) return;
    const acknowledge = captureCommitFeedback();
    setBusy(true); setError(null);
    try {
      const result = await write();
      acknowledge("LIGHT");
      setReceipt({ key: ++key.current, text: value === null ? `${name} cleared.` : `${name} ${value} saved.`, undo: result.undo, high: value !== null && value >= HIGH_RATING ? highId : null });
      notifyShotLogChanged();
      read();
    } catch (cause) { setError(describeError(cause, "Rating not saved.")); } finally { setBusy(false); }
  }

  const symptoms = view.plan.symptoms.filter((s) => !s.hidden);
  return <section className="shot-log__ratings" aria-label={title}>
    <div className="shot-log__row">
      <p className="tool-label">{title}</p>
      <label className="meta shot-log__day">Day from 16:30 <input className="input" type="date" aria-label="Day to rate" max={dateInput(todayDate)} value={day} onChange={(e) => { if (e.target.value) { setDay(e.target.value); setReceipt(null); } }} /></label>
    </div>
    <p className="meta">{isToday ? "Today, 0 to 10. Leave any blank." : `${dayWords(ymdDate(day))}, 0 to 10. Leave any blank.`}</p>
    {values && symptoms.map((s) => <div key={s.id} className="shot-log__rating">
      <span className="shot-log__name">{s.name}</span>
      <Scale label={s.name} value={values.ratings[s.id] ?? null} disabled={busy} onPick={(v) => void pick(s.name, () => rateSymptoms(at(), { [s.id]: v }), v, s.id)} />
      {receipt?.high === s.id && <p className="meta">{HIGH_RATING_LINE}</p>}
    </div>)}
    {values && view.plan.foodNoiseOn && <div className="shot-log__rating">
      <span className="shot-log__name">{isToday ? "Food noise today" : "Food noise"}</span>
      <Scale label="Food noise" value={values.foodNoise} disabled={busy} low="0 quiet" high="10 loud" onPick={(v) => void pick("Food noise", () => setFoodNoise(at(), v), v, null)} />
      <p className="meta">Information only. Nothing reads a loud day as anything more.</p>
    </div>}
    {error && <p className="meta" role="alert">{error}</p>}
    {receipt && <Receipt key={receipt.key} text={receipt.text} undo={receipt.undo} onDone={read} />}
  </section>;
}

/** Rows: his symptoms (and food noise); columns: days since the shot. Each cell: average (how many ratings). */
export function SideEffectsTable({ rows, shots }: { rows: TableRow[]; shots: number }) {
  if (rows.length === 0) return null;
  return <div className="shot-log__table-wrap">
    <table className="shot-log__table">
      <caption className="meta">Average over your last {shots} shots, by days since the shot. In brackets: how many ratings. Blank: nothing logged.</caption>
      <thead><tr><th scope="col">Days since shot</th>{Array.from({ length: TABLE_DAYS }, (_, d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id}><th scope="row">{r.name}</th>{r.cells.map((c, d) => <td key={d} aria-label={c.average === null ? `${r.name}, day ${d}: nothing logged` : `${r.name}, day ${d}: ${c.average} from ${c.count}`}>
        {c.average === null ? "" : <>{c.average}<span className="shot-log__count"> ({c.count})</span></>}
      </td>)}</tr>)}</tbody>
    </table>
  </div>;
}

/** A pending focus target that means the SHOT LOG heading, not a row. */
const HEADING = "heading";

/** The LOG SHOT sheet's body: the form, then the receipt with UNDO and the offered rating step. */
export function ShotLogSheetBody({ view, onClose }: { view: ShotLogView; onClose: () => void }) {
  const [saved, setSaved] = useState<{ text: string; undo: () => Promise<boolean>; fixed: boolean } | null>(null);
  const [rating, setRating] = useState(false);
  const [fixing, setFixing] = useState<ShotEntry | null>(null);
  const newShot = useRef<HTMLDivElement>(null);
  // CANCEL goes back to FIX THAT ONE, where he was, rather than to the top of the page.
  const cancelFix = () => { setFixing(null); requestAnimationFrame(() => newShot.current?.querySelector<HTMLElement>("[data-fix-earlier]")?.focus()); };
  // FIX THAT ONE: the new shot's form stays (hidden) under the fix, so CANCEL comes back to what he typed.
  if (!saved) return <>
    {fixing && <ShotForm key={fixing.rootEventId} view={view} editing={fixing} onCancel={cancelFix} onSaved={(r, text) => { setFixing(null); setSaved({ text, undo: r.undo, fixed: true }); }} />}
    <div ref={newShot} hidden={!!fixing}><ShotForm view={view} onFixEarlier={setFixing} onSaved={(r, text) => setSaved({ text, undo: r.undo, fixed: false })} /></div>
  </>;
  // A fix changes a shot he already rated around; only a new shot offers the rating step.
  if (saved.fixed) return <div className="shot-log__after">
    <Receipt text={saved.text} undo={saved.undo} onDone={() => {}} alert />
    <button type="button" className="btn-secondary" onClick={onClose}>DONE</button>
  </div>;
  return <div className="shot-log__after">
    <Receipt text={saved.text} undo={saved.undo} onDone={() => {}} alert />
    {rating ? <RatingsPanel view={view} /> : <>
      <p className="card-body">How are you feeling? You can rate this later.</p>
      <div className="shot-log__actions">
        <button type="button" className="btn-secondary" onClick={() => setRating(true)}>RATE NOW</button>
        <button type="button" className="btn-secondary" onClick={onClose}>DONE</button>
      </div>
    </>}
    {rating && <button type="button" className="btn-secondary" onClick={onClose}>DONE</button>}
  </div>;
}

/** The SHOT sheet, opened from DATA's SHOT button or the SHOT LOG section. */
function ShotSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { view } = useShotLog();
  const [round, setRound] = useState(0);
  useEffect(() => { if (open) setRound((r) => r + 1); }, [open]);
  return <LogSheet open={open} title="SHOT" onClose={onClose}>
    {open && view && <ShotLogSheetBody key={round} view={view} onClose={onClose} />}
  </LogSheet>;
}

/** DATA's SHOT recording action: only while Shot log is on. */
export function ShotRecordButton({ disabled = false }: { disabled?: boolean }) {
  const { view } = useShotLog();
  const [open, setOpen] = useState(false);
  if (!view?.plan.on) return null;
  return <>
    <button className="btn-secondary" aria-label="Open SHOT" disabled={disabled} onClick={() => setOpen(true)}>SHOT</button>
    <ShotSheet open={open} onClose={() => setOpen(false)} />
  </>;
}

/** DATA's SHOT LOG section: the last-shot line, LOG SHOT, ratings, the table, and the last 8 shots to fix or remove. */
export function ShotLogSection({ onOpenSettings }: { onOpenSettings?: () => void } = {}) {
  const { view, refresh, failed } = useShotLog();
  const [sheet, setSheet] = useState(false);
  const [mover, setMover] = useState(false);
  const [doctor, setDoctor] = useState(false);
  const [fixing, setFixing] = useState<ShotEntry | null>(null);
  const [receipt, setReceipt] = useState<{ key: number; text: string; undo: () => Promise<boolean> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = useRef(0);
  const list = useRef<HTMLUListElement>(null);
  // Closing a row's fix (CANCEL or SAVE FIX) puts focus back on that row, so he keeps his place in the list. The focus
  // moves after the render that shows the row again (SAVE FIX renders after an await), and goes to the heading if the
  // row isn't in the list at that render.
  const pendingFocus = useRef<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const closeFix = (rootId: string) => { pendingFocus.current = rootId; setFixing(null); };
  useEffect(() => {
    const rootId = pendingFocus.current;
    if (!rootId || fixing) return;
    pendingFocus.current = null;
    const row = rootId === HEADING ? undefined : [...(list.current?.querySelectorAll<HTMLElement>("[data-shot-root]") ?? [])].find((el) => el.dataset.shotRoot === rootId);
    (row ?? heading.current)?.focus();
  });
  if (!view?.plan.on) {
    if (!onOpenSettings) return null;
    if (failed) return <><p role="alert">Could not read Shot log.</p><button type="button" className="btn-secondary" onClick={refresh}>RETRY SHOT LOG</button></>;
    if (!view) return <p role="status">Reading Shot log…</p>;
    return <><p>Shot log is off.</p><button type="button" className="btn-secondary" onClick={onOpenSettings}>Shot log settings</button></>;
  }
  const recent = view.shots.slice(0, 8);

  async function remove(shot: ShotEntry) {
    const acknowledge = captureCommitFeedback();
    setError(null);
    try {
      const result = await removeShot(shot.rootEventId);
      acknowledge("HEAVY");
      // The removed row is gone, so focus goes to the SHOT LOG heading rather than dropping to the page.
      pendingFocus.current = HEADING; setFixing(null);
      setReceipt({ key: ++key.current, text: `Removed: ${shotWhen(shot.takenAt)}.`, undo: result.undo });
      shotAlertChanged();
    } catch (cause) { setError(describeError(cause, "Shot not removed.")); }
  }

  return <section className="shot-log" aria-labelledby="shot-log-title">
    <div className="shot-log__row">
      <h2 ref={heading} id="shot-log-title" className="tool-label" tabIndex={-1}>SHOT LOG{view.plan.name !== "Shot" ? ` · ${view.plan.name}` : ""}</h2>
      <button type="button" className="btn-secondary" onClick={() => setSheet(true)}>LOG SHOT</button>
    </div>
    <p className="card-body" data-shot-last>{lastShotLine(view)}</p>
    <RatingsPanel view={view} />
    <SideEffectsTable rows={view.table} shots={view.plan.tableShots} />
    {recent.length > 0 && <div className="shot-log__list">
      <p className="tool-label">LAST {recent.length === 1 ? "SHOT" : `${recent.length} SHOTS`}</p>
      <ul ref={list}>{recent.map((s) => <li key={s.rootEventId}>
        {fixing?.rootEventId === s.rootEventId
          ? <div className="shot-log__fix">
            <ShotForm view={view} editing={s} onCancel={() => closeFix(s.rootEventId)} onSaved={(r, text) => { closeFix(s.rootEventId); setReceipt({ key: ++key.current, text, undo: r.undo }); }} />
            {/* Audit S2: removing a shot is a hold, like a weigh-in's DELETE; UNDO still follows. */}
            <HoldButton className="btn-secondary" hint="Hold to remove." onConfirm={() => void remove(s)}>REMOVE SHOT</HoldButton>
          </div>
          : <button type="button" className="shot-log__entry" data-shot-root={s.rootEventId} aria-label={`Fix shot ${shotWhen(s.takenAt)}`} onClick={() => { setFixing(s); setReceipt(null); }}>
            <span>{shotWhen(s.takenAt)} · {doseWords(s.dose, s.unit)} · {siteName(view.plan, s.siteId)}{s.corrected ? " · fixed" : ""}{s.note ? ` · ${s.note}` : ""}</span>
            <span className="shot-log__entry-fix" aria-hidden="true">FIX</span>
          </button>}
      </li>)}</ul>
    </div>}
    {error && <p className="meta" role="alert">{error}</p>}
    {receipt && <Receipt key={receipt.key} text={receipt.text} undo={receipt.undo} onDone={() => {}} alert />}
    <div className="shot-log__actions">
      <button type="button" className="btn-secondary" onClick={() => setMover(true)}>MOVE THIS WEEK'S SHOT</button>
      <button type="button" className="btn-secondary" onClick={() => setDoctor(true)}>DOCTOR PAGE</button>
    </div>
    <ShotSheet open={sheet} onClose={() => setSheet(false)} />
    <ShotMoverSheet open={mover} view={view} onClose={() => setMover(false)} />
    <DoctorPageSheet open={doctor} name={view.plan.name} onClose={() => setDoctor(false)} />
  </section>;
}
