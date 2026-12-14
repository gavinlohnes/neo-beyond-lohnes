import { useCallback, useEffect, useRef, useState } from "react";
import { MovedTogetherList } from "./MovedTogether";
import {
  addCheck, answerCheck, clearNoAlcohol, confirmFromRecords, dismissDrinkNote, getDailyChecks, hideCheck, keepCheck, markNoAlcohol,
  moveCheck, recordDrink, removeDrink, setCheckNote, setRecordCheck, setUpDailyChecks, showCheck, takeOffCheck, undoAnswers,
  undoChecksChange, undoClearNoAlcohol, undoAddCheck, undoDrinkChange, undoTakeOff, type AnswerUndo, type CheckDay, type CheckRow, type ChecksUndo,
  type DailyChecksView, type DrinkUndo, pauseDailyChecks, resumeDailyChecks, undoChecksPause, type ChecksPauseUndo,
} from "../../../application/dailyChecks";
import { drinkLine, STANDARD_DRINK_LINE, timeInLivedDay, WITHDRAWAL_NOTE } from "../../../domain/body/drinks";
import { updateHabit, undoHabitEdit, type HabitEditUndo } from "../../../application/habitCommands";
import { markEatingWindow, setDayMark, undoDayMark, voidEatingWindowEvent, type EatingWindowView, type PastMarkUndo } from "../../../application/eatingWindow";
import { PAUSE_DAYS_MAX, pauseLine } from "../../../domain/body/eatingPlan";
import {
  dayMark, DAY_MARK_LABEL, RECORD_KINDS, RECORD_KIND_LABEL, recordLine, toAnswerLine, weekCounts, type CheckKey, type DayMark,
} from "../../../domain/dailyChecks";
import type { HabitAnswer } from "../../../domain/habits";
import { EMPTY_FORM, HabitFields, inputOf, type Form } from "../../components/HabitsPanel";
import { describeError } from "../../errorMessage";
import { handPlanToPhone } from "../../bridgeHandoff";
import "./dailyChecks.css";

/**
 * GRAYSON-DAILY-CHECKS-001 (L16b): YOU › Daily checks. His own list, an X and a check on each, the week in view, any
 * past lived day fixable with UNDO. Nothing from a workout record is saved until he taps. No ring, score or streak.
 */
type View = "1d" | "7d" | "4w" | "12w";
const VIEWS: View[] = ["1d", "7d", "4w", "12w"];
const MARK_GLYPH: Record<DayMark, string> = { YES: "✓", NO: "×", RECORDS: "○", NOT_TODAY: "·", UNKNOWN: "—" };
type Undo =
  | { kind: "ANSWERS"; undos: AnswerUndo[] }
  | { kind: "LIST"; undo: ChecksUndo }
  | { kind: "CLEAR_CLEAN"; voidId: string }
  | { kind: "DRINK"; undo: DrinkUndo }
  | { kind: "TAKE_OFF"; taken: Awaited<ReturnType<typeof takeOffCheck>> }
  | { kind: "ADD"; added: Awaited<ReturnType<typeof addCheck>> }
  | { kind: "EDIT"; undo: HabitEditUndo }
  | { kind: "EATING_MARK"; id: string }
  | { kind: "EATING_DAY"; undo: PastMarkUndo }
  | { kind: "PAUSE"; undo: ChecksPauseUndo };

const dayLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const span = (minutes: number) => `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
function eatingLine(view: EatingWindowView | null): string {
  const state = view?.state;
  if (!view || !state) return "Nothing planned today.";
  if (state.kind === "PAUSED") return state.line;
  if (state.kind === "SKIPPED") return "Skipped today.";
  if (state.kind === "FASTING") return `Fasting for ${span(state.elapsedMinutes)}${state.opensAt ? `, opens at ${state.opensAt}` : ""}.`;
  if (state.kind === "OPEN") return `Window open, closes at ${state.closesAt}.`;
  return `Opens at ${state.opensAt}, closes at ${state.closesAt}.`;
}
const markOf = (row: CheckRow, d: CheckDay): DayMark => dayMark(d.answer, d.applies, d.records.length > 0);
const markLabel = (row: CheckRow, m: DayMark, d?: CheckDay) => d?.paused && m === "NOT_TODAY" ? "Paused" : row.kind === "QUIT" && m === "NO" ? "No alcohol" : row.kind === "QUIT" && m === "YES" ? "Had a drink" : DAY_MARK_LABEL[m];
const timeOf = (iso: string | undefined) => iso ? new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "";

export function DailyChecksScreen({ active, onOpenEatingWindow, onOpenHabits, onOpenDayLine, focusDay = null }: {
  active: boolean; onOpenEatingWindow?: (() => void) | undefined; onOpenHabits?: (() => void) | undefined;
  /** L16g: today's 1d view links to ROUTE's day line (YOU › Cave › ROUTE). */
  onOpenDayLine?: (() => void) | undefined;
  /** L16h: open on this BEYOND day's lived day, 1d (TODAY's "Log the night"); a new key repeats the request. */
  focusDay?: { dayId: string; key: number } | null;
}) {
  const [data, setData] = useState<DailyChecksView | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<View>("1d");
  const [offset, setOffset] = useState(0); // lived days back from today
  const [status, setStatus] = useState<{ text: string; undo: Undo | null } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [noteOpen, setNoteOpen] = useState<CheckKey | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [editing, setEditing] = useState<{ habitId: string; form: Form } | null>(null);
  const [adding, setAdding] = useState<Form | null>(null);
  // L16c: a day holds a clean day or a drink. Swapping one for the other asks first.
  const [swap, setSwap] = useState<{ date: string; to: "DRINK" | "CLEAN" } | null>(null);
  const [drinkForm, setDrinkForm] = useState<{ date: string; drinks: string; time: string } | null>(null);
  // L16d: a fast start or end being added or fixed on the open day (replaces names the time it fixes).
  const [fastForm, setFastForm] = useState<{ boundary: "CLOSED" | "OPENED"; time: string; replaces: string | null } | null>(null);
  const [pauseDays, setPauseDays] = useState(3);
  const lock = useRef(false), mounted = useRef(true), generation = useRef(0);
  // L16h: the day he was sent to, waiting for the next read (the read after TODAY's "Log the night" tap).
  const pendingFocus = useRef<{ dayId: string; key: number } | null>(null);
  const focusKey = useRef<number | null>(null);
  if (focusDay && focusKey.current !== focusDay.key) { focusKey.current = focusDay.key; pendingFocus.current = focusDay; }

  const load = useCallback(async () => {
    const request = ++generation.current;
    try {
      const next = await getDailyChecks();
      if (mounted.current && request === generation.current) {
        setData(next); setFailed(false);
        // L16h: a fresh read after he was sent to a day goes to that day, 1d, once per request.
        const focus = pendingFocus.current;
        if (focus) {
          pendingFocus.current = null;
          const i = next.dates.findIndex((d) => d.dayId === focus.dayId);
          if (i >= 0) { setOffset(next.dates.length - 1 - i); setView("1d"); }
        }
      }
    } catch { if (mounted.current && request === generation.current) setFailed(true); }
  }, []);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; generation.current++; }; }, []);
  useEffect(() => { if (active) void load(); }, [active, load]);
  useEffect(() => { setFastForm(null); }, [offset]);

  async function run(write: () => Promise<Undo | null | void>, text: string | ((u: Undo | null) => string), handOff = false) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const undo = (await write()) ?? null;
      // G1: a fast started, ended, marked on a past day or undone here reaches the phone's timer, as TODAY's card does.
      if (handOff || undo?.kind === "EATING_MARK" || undo?.kind === "EATING_DAY") void handPlanToPhone(undefined, { onlyIfSentBefore: true });
      if (mounted.current) setStatus({ text: typeof text === "string" ? text : text(undo), undo });
      await load();
    } catch (e) {
      // "CODE: words" shows the words (L16c: a drink count or time it can't take says why).
      if (mounted.current) setError(describeError(e, "That couldn't be saved. Try again."));
    } finally { lock.current = false; if (mounted.current) setBusy(false); }
  }

  async function undoLast() {
    const undo = status?.undo;
    if (!undo) return;
    await run(async () => {
      let done = true;
      if (undo.kind === "ANSWERS") done = await undoAnswers(undo.undos);
      if (undo.kind === "LIST") done = await undoChecksChange(undo.undo);
      if (undo.kind === "CLEAR_CLEAN") await undoClearNoAlcohol(undo.voidId);
      if (undo.kind === "DRINK") done = await undoDrinkChange(undo.undo);
      if (undo.kind === "TAKE_OFF") done = await undoTakeOff(undo.taken);
      if (undo.kind === "ADD") done = await undoAddCheck(undo.added);
      if (undo.kind === "EDIT") done = await undoHabitEdit(undo.undo);
      if (undo.kind === "EATING_MARK") await voidEatingWindowEvent(undo.id);
      if (undo.kind === "EATING_DAY") await undoDayMark(undo.undo);
      if (undo.kind === "PAUSE") done = await undoChecksPause(undo.undo);
      if (!done) throw new Error("It changed again since, so nothing was undone.");
    }, "Undone.", undo.kind === "EATING_MARK" || undo.kind === "EATING_DAY");
  }

  if (failed) return <section className="daily-checks" aria-label="Daily checks"><p role="alert">Daily checks couldn't be read.</p><button type="button" className="btn-secondary" onClick={() => void load()}>RETRY</button></section>;
  if (!data) return <section className="daily-checks" aria-label="Daily checks" aria-busy="true"><p className="meta">Reading your checks…</p></section>;
  if (!data.settings) {
    return <section className="daily-checks" aria-label="Daily checks">
      <p className="dc-copy">A short list you answer in a tap each: your habits, the quit tracker, the Eating Window, and two new ones, Light exercise and Vigorous exercise. Rename, reorder or remove any of them.</p>
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run(async () => { await setUpDailyChecks(); }, "Daily checks are ready.")}>SET UP DAILY CHECKS</button>
      {error && <p role="alert">{error}</p>}
    </section>;
  }

  const last = data.dates.length - 1;
  const index = Math.max(0, last - offset);
  const selected = data.dates[index]!;
  const isToday = offset === 0;
  const habitRows = data.rows.filter((r): r is Extract<CheckRow, { kind: "HABIT" }> => r.kind === "HABIT");
  const dayOf = (r: Extract<CheckRow, { days: CheckDay[] }>) => r.days[index]!;
  const answerable = data.rows.filter((r) => r.kind !== "EATING" && dayOf(r as Extract<CheckRow, { days: CheckDay[] }>).applies);
  const toAnswer = isToday ? answerable.filter((r) => (r as Extract<CheckRow, { days: CheckDay[] }>).days[index]!.answer === "UNRECORDED").length : 0;
  const prefilled = habitRows.filter((r) => dayOf(r).records.length > 0 && dayOf(r).answer === "UNRECORDED");
  const shown = data.rows.filter((r) => r.kind === "EATING" || dayOf(r).applies || dayOf(r).answer !== "UNRECORDED" || dayOf(r).records.length > 0);
  const notToday = data.rows.filter((r) => !shown.includes(r));
  const openDay = (i: number) => { setOffset(last - i); setView("1d"); };

  const answer = (r: Extract<CheckRow, { kind: "HABIT" }>, next: HabitAnswer) => {
    const d = dayOf(r);
    if (!d.dayId) return;
    const value: HabitAnswer = d.answer === next ? "UNRECORDED" : next;
    void run(async () => { const u = await answerCheck(r.habitId, value, d.dayId!); return u ? { kind: "ANSWERS", undos: [u] } : null; },
      `${r.name}, ${isToday ? "today" : dayLabel(d.date)}: ${value === "DONE" ? "Done" : value === "NOT_DONE" ? "Didn't do it" : "Not recorded"}.`);
  };
  const dayWord = (date: string) => isToday ? "today" : dayLabel(date);
  const quitX = (r: Extract<CheckRow, { kind: "QUIT" }>, replaceDrink = false) => {
    const d = dayOf(r);
    if (!d.dayId) return;
    setSwap(null);
    if (d.cleanEventId) return void run(async () => ({ kind: "CLEAR_CLEAN", voidId: await clearNoAlcohol(d.cleanEventId!) }), `${r.name}, ${dayWord(d.date)}: Not recorded.`);
    if (d.drink && !replaceDrink) return setSwap({ date: d.date, to: "CLEAN" });
    void run(async () => ({ kind: "DRINK", undo: await markNoAlcohol(d.dayId!, { replaceDrink }) }), `${r.name}, ${dayWord(d.date)}: No alcohol.`);
  };
  const quitCheck = (r: Extract<CheckRow, { kind: "QUIT" }>, replaceClean = false) => {
    const d = dayOf(r);
    if (!d.dayId) return;
    setSwap(null); setDrinkForm(null);
    if (d.drink) return void run(async () => ({ kind: "DRINK", undo: await removeDrink(d.drink!.eventId) }), `${r.name}, ${dayWord(d.date)}: Not recorded.`);
    if (d.cleanEventId && !replaceClean) return setSwap({ date: d.date, to: "DRINK" });
    void run(async () => ({ kind: "DRINK", undo: await recordDrink(d.dayId!, {}, { replaceClean }) }), `${r.name}, ${dayWord(d.date)}: Had a drink.`);
  };
  const saveDrinkDetails = (r: Extract<CheckRow, { kind: "QUIT" }>) => {
    const d = dayOf(r), form = drinkForm;
    if (!d.dayId || !form) return;
    const drinks = form.drinks.trim() === "" ? undefined : Number(form.drinks);
    const at = form.time ? timeInLivedDay(d.date, form.time) : null;
    if (form.time && !at) return setError("That time couldn't be read.");
    void run(async () => {
      const undo = await recordDrink(d.dayId!, { ...(drinks !== undefined ? { drinks } : {}), ...(at ? { at: at.toISOString() } : {}) });
      setDrinkForm(null);
      return { kind: "DRINK", undo };
    }, "Drink details saved.");
  };

  const week = (row: Extract<CheckRow, { days: CheckDay[] }>) => {
    const days = row.days.slice(index - Math.min(index, 6), index + 1);
    return <div className="dc-week" role="group" aria-label={`${row.name}, 7 lived days`}>
      {days.map((d) => { const m = markOf(row, d); const i = row.days.indexOf(d); return <button key={d.date} type="button" className="dc-square" data-mark={m}
        aria-current={i === index ? "date" : undefined} aria-label={`${dayLabel(d.date)}: ${markLabel(row, m, d)}. Open this day.`} onClick={() => openDay(i)}>
        <span aria-hidden="true">{new Date(`${d.date}T12:00:00`).getDate()}</span><span aria-hidden="true">{MARK_GLYPH[m]}</span>
      </button>; })}
    </div>;
  }

  const noteToggle = (row: CheckRow) => {
    const open = noteOpen === row.key;
    return <>
      <button type="button" className="dc-info" aria-expanded={open} aria-label={`What ${row.name} is`} onClick={() => { setNoteOpen(open ? null : row.key); setNoteDraft(row.note ?? ""); }}>i</button>
      {open && <div className="dc-note">
        <p className="dc-copy">{row.note ?? "Add a line about what this is."}</p>
        <label className="field"><span>Your line</span><input className="input" value={noteDraft} maxLength={120} onChange={(e) => setNoteDraft(e.target.value)} /></label>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run(async () => ({ kind: "LIST", undo: await setCheckNote(row.key, noteDraft) }), "Line saved.")}>SAVE LINE</button>
      </div>}
    </>;
  }

  const rowView = (row: CheckRow) => {
    if (row.kind === "EATING") {
      const state = row.view?.state;
      const dayMarks = selected.dayId ? row.marks[selected.dayId] ?? [] : [];
      const word = (b: "CLOSED" | "OPENED") => b === "CLOSED" ? "Fast started" : "Fast ended";
      return <li key={row.key} className="dc-row" aria-label={row.name}>
        <div className="dc-row__head"><h3>{row.name}</h3>{noteToggle(row)}</div>
        {isToday && <>
          <p className="dc-copy">{eatingLine(row.view)}</p>
          {/* L16d (idea 2): one tap starts or ends a fast; the timer is derived from these marks, so it survives reload. */}
          {state && state.kind !== "PAUSED" && state.kind !== "SKIPPED" && <div className="dc-answer" role="group" aria-label="Fast">
            {state.kind === "FASTING"
              ? <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run(async () => ({ kind: "EATING_MARK", id: await markEatingWindow("OPENED") }), "Fast ended.")}>END FAST</button>
              : <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run(async () => ({ kind: "EATING_MARK", id: await markEatingWindow("CLOSED") }), "Fast started.")}>START FAST</button>}
          </div>}
        </>}
        {/* L16d (idea 7): any recorded day's fast start and end, added or fixed, with UNDO. */}
        {dayMarks.length > 0 && <ul className="dc-marks" aria-label={`Fast times, ${isToday ? "today" : dayLabel(selected.date)}`}>
          {dayMarks.map((m) => <li key={m.id}><span>{word(m.boundary)} at {timeOf(m.at)}</span>
            <button type="button" className="btn-secondary" disabled={busy} aria-label={`Fix: ${word(m.boundary)} at ${timeOf(m.at)}`}
              onClick={() => setFastForm({ boundary: m.boundary, time: timeOf(m.at), replaces: m.id })}>FIX</button></li>)}
        </ul>}
        {!isToday && dayMarks.length === 0 && <p className="dc-copy">No fast times recorded on this day.</p>}
        {selected.dayId && (fastForm ? <div className="dc-form" role="group" aria-label={fastForm.replaces ? "Fix a fast time" : "Add a fast time"}>
          <fieldset className="dc-kind"><legend className="meta">Which</legend>
            {(["CLOSED", "OPENED"] as const).map((b) => <button key={b} type="button" className="btn-secondary" aria-pressed={fastForm.boundary === b} onClick={() => setFastForm({ ...fastForm, boundary: b })}>{b === "CLOSED" ? "FAST STARTED" : "FAST ENDED"}</button>)}
          </fieldset>
          <label className="field"><span>Time</span><input className="input" type="time" value={fastForm.time} onChange={(e) => setFastForm({ ...fastForm, time: e.target.value })} /></label>
          <p className="meta">Placed in this lived day (16:30 to 16:30), never later than now.</p>
          <button type="button" className="btn-secondary" disabled={busy || !fastForm.time}
            onClick={() => void run(async () => { const undo = await setDayMark(selected.dayId!, fastForm.boundary, fastForm.time, fastForm.replaces); setFastForm(null); return { kind: "EATING_DAY", undo }; },
              `${word(fastForm.boundary)} at ${fastForm.time}${isToday ? "" : `, ${dayLabel(selected.date)}`}.`)}>SAVE TIME</button>
          <button type="button" className="btn-secondary" onClick={() => setFastForm(null)}>CANCEL</button>
        </div> : <button type="button" className="btn-secondary" disabled={busy} onClick={() => setFastForm({ boundary: "CLOSED", time: "", replaces: null })}>ADD A FAST TIME</button>)}
        {!selected.dayId && <p className="meta">No day record for this day, so it can't be changed here.</p>}
        {onOpenEatingWindow && <button type="button" className="btn-secondary" onClick={onOpenEatingWindow}>OPEN EATING WINDOW</button>}
      </li>;
    }
    const d = dayOf(row);
    const noDay = !d.dayId;
    const lit = row.kind === "QUIT" ? !!d.cleanEventId : d.answer === "NOT_DONE";
    const swapping = row.kind === "QUIT" && swap?.date === d.date ? swap.to : null;
    return <li key={row.key} className="dc-row" aria-label={row.name}>
      <div className="dc-row__head">
        <h3>{row.name}</h3>{noteToggle(row)}
        <div className="dc-answer" role="group" aria-label={`Answer ${row.name}`}>
          <button type="button" className="dc-x" aria-pressed={lit} disabled={busy || noDay}
            aria-label={row.kind === "QUIT" ? `No alcohol: ${row.name}` : `Didn't do it: ${row.name}`}
            onClick={() => row.kind === "QUIT" ? quitX(row) : answer(row, "NOT_DONE")}>×</button>
          {row.kind === "QUIT" && <button type="button" className="dc-check" aria-pressed={!!d.drink} disabled={busy || noDay}
            aria-label={`Had a drink: ${row.name}`} onClick={() => quitCheck(row)}>✓</button>}
          {row.kind === "HABIT" && <button type="button" className="dc-check" aria-pressed={d.answer === "DONE"} data-prefilled={d.answer === "UNRECORDED" && d.records.length > 0 ? "true" : undefined}
            disabled={busy || noDay} aria-label={`Done: ${row.name}`} onClick={() => answer(row, "DONE")}>✓</button>}
        </div>
      </div>
      {row.kind === "QUIT" && data.settings && !data.settings.drinkNoteSeen && <div className="dc-question" role="note" aria-label="Before you stop">
        {WITHDRAWAL_NOTE.map((line) => <p key={line} className="dc-copy">{line}</p>)}
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run(async () => { await dismissDrinkNote(); }, "That note won't show again.")}>GOT IT</button>
      </div>}
      {swapping && <div className="dc-question" role="group" aria-label={swapping === "DRINK" ? "Record a drink instead" : "Mark no alcohol instead"}>
        <p className="dc-copy">{swapping === "DRINK" ? `${isToday ? "Today" : dayLabel(d.date)} is marked No alcohol. Record a drink instead?` : `${isToday ? "Today" : dayLabel(d.date)} has a drink recorded. Mark No alcohol instead?`}</p>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => swapping === "DRINK" ? quitCheck(row as Extract<CheckRow, { kind: "QUIT" }>, true) : quitX(row as Extract<CheckRow, { kind: "QUIT" }>, true)}>
          {swapping === "DRINK" ? "RECORD A DRINK" : "MARK NO ALCOHOL"}</button>
        <button type="button" className="btn-secondary" onClick={() => setSwap(null)}>CANCEL</button>
      </div>}
      {row.kind === "QUIT" && d.drink && <>
        <p className="dc-records">{drinkLine(d.drink.details)}</p>
        {drinkForm?.date === d.date ? <div className="dc-form" role="group" aria-label="Drink details">
          <label className="field"><span>Standard drinks (optional)</span><input className="input" type="number" inputMode="decimal" min={0.5} max={30} step={0.5}
            value={drinkForm.drinks} onChange={(e) => setDrinkForm({ ...drinkForm, drinks: e.target.value })} /></label>
          <label className="field"><span>Time (optional)</span><input className="input" type="time" value={drinkForm.time} onChange={(e) => setDrinkForm({ ...drinkForm, time: e.target.value })} /></label>
          <p className="meta">{STANDARD_DRINK_LINE}</p>
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => saveDrinkDetails(row as Extract<CheckRow, { kind: "QUIT" }>)}>SAVE DETAILS</button>
          <button type="button" className="btn-secondary" onClick={() => setDrinkForm(null)}>CANCEL</button>
        </div> : <button type="button" className="btn-secondary" disabled={busy}
          onClick={() => setDrinkForm({ date: d.date, drinks: d.drink!.details.drinks !== undefined ? String(d.drink!.details.drinks) : "", time: timeOf(d.drink!.details.at) })}>ADD OR FIX DETAILS</button>}
      </>}
      {row.kind === "HABIT" && d.records.map((r, i) => <p key={i} className="dc-records">{recordLine(r)}{d.answer === "UNRECORDED" ? ". Not saved until you tap ✓." : "."}</p>)}
      {noDay && <p className="meta">No day record for this day, so it can't be answered here.</p>}
      {view === "1d" && week(row)}
    </li>;
  }

  return <section className="daily-checks" aria-label="Daily checks">
    <div className="dc-views" role="group" aria-label="View">
      {VIEWS.map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{v}</button>)}
    </div>

    {view === "1d" && <>
      <div className="dc-day" role="group" aria-label="Day">
        <button type="button" className="btn-secondary" aria-label="Previous day" disabled={index === 0} onClick={() => setOffset(offset + 1)}>‹</button>
        <h2>{isToday ? "Today" : dayLabel(selected.date)}</h2>
        <button type="button" className="btn-secondary" aria-label="Next day" disabled={isToday} onClick={() => setOffset(offset - 1)}>›</button>
      </div>
      {toAnswerLine(toAnswer) && <p className="dc-copy">{toAnswerLine(toAnswer)}</p>}
      {isToday && onOpenDayLine && <button type="button" className="btn-secondary dc-day-line" onClick={onOpenDayLine}>SEE THE DAY LINE</button>}
      {/* L16d (idea 12): pause the checks (and the Eating Window, when it's on) without losing anything. */}
      {isToday && (data.pause ? <p className="dc-copy dc-pause" role="group" aria-label="Paused"><span>{pauseLine(data.pause, selected.date)}</span>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run(async () => ({ kind: "PAUSE", undo: await resumeDailyChecks() }), "Resumed. Your checks are back as they were.")}>RESUME</button></p>
        : <details className="dc-pause-pick"><summary>Pause</summary>
          <p className="meta">Paused days read "Paused" and aren't counted. Nothing is lost{data.rows.some((r) => r.kind === "EATING") ? "; the Eating Window pauses too" : ""}.</p>
          <div className="dc-answer" role="group" aria-label="Pause for">
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run(async () => ({ kind: "PAUSE", undo: await pauseDailyChecks(1) }), "Paused for today.")}>TODAY</button>
            <label className="field dc-pause-days"><span>Days</span><input className="input" type="number" min={1} max={PAUSE_DAYS_MAX} value={pauseDays}
              onChange={(e) => setPauseDays(Math.max(1, Math.min(PAUSE_DAYS_MAX, Math.round(Number(e.target.value) || 1))))} /></label>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run(async () => ({ kind: "PAUSE", undo: await pauseDailyChecks(pauseDays) }), `Paused for ${pauseDays} ${pauseDays === 1 ? "day" : "days"}.`)}>PAUSE {pauseDays} {pauseDays === 1 ? "DAY" : "DAYS"}</button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run(async () => ({ kind: "PAUSE", undo: await pauseDailyChecks(null) }), "Paused until you resume.")}>UNTIL I RESUME</button>
          </div>
        </details>)}
      {prefilled.length > 0 && selected.dayId && <button type="button" className="btn-secondary" disabled={busy}
        onClick={() => void run(async () => ({ kind: "ANSWERS", undos: await confirmFromRecords(prefilled.map((r) => r.habitId), selected.dayId!) }), "Saved from your records.")}>
        CONFIRM ALL ({prefilled.length})</button>}
      {isToday && data.twoWeek && <div className="dc-question" role="group" aria-label="Keep this check">
        <p className="dc-copy">You haven't used {data.twoWeek.name} in two weeks. Keep it on your checks?</p>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run(async () => ({ kind: "LIST", undo: await keepCheck(data.twoWeek!.habitId) }), `${data.twoWeek!.name} stays.`)}>KEEP</button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run(async () => ({ kind: "TAKE_OFF", taken: await takeOffCheck(data.twoWeek!.habitId) }), `${data.twoWeek!.name} put away. Its history stays.`)}>TAKE OFF</button>
      </div>}
      <ul className="dc-list">{shown.map(rowView)}</ul>
      {notToday.length > 0 && <details className="dc-not-today"><summary>Not today ({notToday.length})</summary><ul className="dc-list">{notToday.map(rowView)}</ul></details>}
      {!data.rows.length && <p className="dc-copy">No checks on your list. Add one below.</p>}
    </>}

    {view === "7d" && <ul className="dc-list">{data.rows.map((r) => r.kind === "EATING" ? null : <li key={r.key} className="dc-row" aria-label={r.name}>
      <h3>{r.name}</h3>
      <ol className="dc-grid" aria-label={`${r.name}, last 7 lived days`}>{r.days.slice(-7).map((d) => { const m = markOf(r, d); return <li key={d.date}>
        <button type="button" className="dc-square" data-mark={m} onClick={() => openDay(r.days.indexOf(d))} aria-label={`${dayLabel(d.date)}: ${markLabel(r, m, d)}. Open this day.`}>
          <span aria-hidden="true">{dayLabel(d.date).split(",")[0]}</span><span aria-hidden="true">{MARK_GLYPH[m]}</span>
        </button></li>; })}</ol>
    </li>)}</ul>}

    {(view === "4w" || view === "12w") && <ul className="dc-list">{data.rows.map((r) => r.kind === "EATING" ? null : <li key={r.key} className="dc-row" aria-label={r.name}>
      <h3>{r.name}</h3>
      <table className="dc-counts"><caption className="meta">Each row is 7 lived days.</caption>
        <thead><tr><th scope="col">From</th><th scope="col">{r.kind === "QUIT" ? "No alcohol" : "Done"}</th><th scope="col">{r.kind === "QUIT" ? "Had a drink" : "Didn't"}</th><th scope="col">Not recorded</th></tr></thead>
        <tbody>{weekCounts(r.kind === "QUIT" ? r.days.map((d) => ({ ...d, answer: d.cleanEventId ? "DONE" as const : d.drink ? "NOT_DONE" as const : "UNRECORDED" as const })) : r.days, view === "4w" ? 4 : 12).map((w) => <tr key={w.from}>
          <th scope="row">{dayLabel(w.from)}</th><td>{w.yes}</td><td>{w.no}</td><td>{w.unknown}</td></tr>)}</tbody>
      </table>
    </li>)}</ul>}
    {/* L16i: patterns, not streaks, under the counts (the shot line on 12w only). */}
    {(view === "4w" || view === "12w") && <MovedTogetherList from={data.dates.slice(-(view === "4w" ? 28 : 84))[0]?.date ?? null}
      through={data.dates.at(-1)?.date ?? null} withShot={view === "12w"} refreshKey={data} />}

    {status && <p role="status" className="dc-status"><span>{status.text}</span>{status.undo && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void undoLast()}>UNDO</button>}</p>}
    {error && <p role="alert">{error}</p>}

    <details className="dc-edit">
      <summary>Edit your checks</summary>
      <ul className="dc-list">{data.rows.map((r, i) => <li key={r.key} className="dc-edit__row" aria-label={`Edit ${r.name}`}>
        <span className="dc-edit__name">{r.name}</span>
        <button type="button" className="btn-secondary" aria-label={`Move ${r.name} up`} disabled={busy || i === 0} onClick={() => void run(async () => ({ kind: "LIST", undo: await moveCheck(r.key, -1) }), `${r.name} moved up.`)}>UP</button>
        <button type="button" className="btn-secondary" aria-label={`Move ${r.name} down`} disabled={busy || i === data.rows.length - 1} onClick={() => void run(async () => ({ kind: "LIST", undo: await moveCheck(r.key, 1) }), `${r.name} moved down.`)}>DOWN</button>
        {r.kind === "HABIT" && <button type="button" className="btn-secondary" aria-label={`Rename or reschedule ${r.name}`} disabled={busy}
          onClick={() => setEditing({ habitId: r.habitId, form: { name: r.name, kind: r.schedule.kind, weekdays: r.schedule.weekdays ?? [], perWeek: r.schedule.perWeek ?? 3 } })}>EDIT</button>}
        <button type="button" className="btn-secondary" aria-label={`Take ${r.name} off the list`} disabled={busy} onClick={() => void run(async () => ({ kind: "LIST", undo: await hideCheck(r.key) }), `${r.name} is off the list. Its history stays.`)}>REMOVE</button>
        {editing?.habitId === (r.kind === "HABIT" ? r.habitId : null) && <div className="dc-form" role="group" aria-label={`Edit ${r.name}`}>
          <HabitFields form={editing!.form} idPrefix={`dc-${r.key}`} onChange={(form) => setEditing({ habitId: editing!.habitId, form })} />
          <p className="meta">A new schedule counts from today. Earlier days keep the schedule they had.</p>
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run(async () => { const u = await updateHabit(editing!.habitId, inputOf(editing!.form)); setEditing(null); return u ? { kind: "EDIT", undo: u } : null; }, (u) => u ? "Changes saved." : "Nothing changed.")}>SAVE CHANGES</button>
          <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>CANCEL</button>
        </div>}
      </li>)}</ul>
      {data.available.length > 0 && <div className="dc-available"><p className="section-label">PUT BACK ON THE LIST</p>
        <ul className="dc-list">{data.available.map((a) => <li key={a.key} className="dc-edit__row"><span className="dc-edit__name">{a.name}</span>
          <button type="button" className="btn-secondary" aria-label={`Add ${a.name} to the list`} disabled={busy} onClick={() => void run(async () => ({ kind: "LIST", undo: await showCheck(a.key) }), `${a.name} is on the list.`)}>ADD</button></li>)}</ul></div>}
      {adding ? <div className="dc-form" role="group" aria-label="Add a check">
        <HabitFields form={adding} idPrefix="dc-new" onChange={setAdding} />
        <button type="button" className="btn-secondary" disabled={busy || !adding.name.trim()} onClick={() => void run(async () => { const added = await addCheck(inputOf(adding)); setAdding(null); return { kind: "ADD", added }; }, `${adding.name.trim()} added.`)}>ADD CHECK</button>
        <button type="button" className="btn-secondary" onClick={() => setAdding(null)}>CANCEL</button>
      </div> : <button type="button" className="btn-secondary" onClick={() => setAdding(EMPTY_FORM)}>ADD A CHECK</button>}
      <fieldset className="dc-records-map"><legend>Workout records light</legend>
        {RECORD_KINDS.map((kind) => <label key={kind} className="field"><span>{RECORD_KIND_LABEL[kind]}</span>
          <select className="input" value={data.settings!.records[kind] ?? ""} disabled={busy}
            onChange={(e) => { const id = e.target.value || null; void run(async () => ({ kind: "LIST", undo: await setRecordCheck(kind, id) }), "Saved."); }}>
            <option value="">Nothing</option>{data.habits.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select></label>)}
      </fieldset>
      {onOpenHabits && <button type="button" className="btn-secondary" onClick={onOpenHabits}>ALL HABITS AND HISTORY</button>}
    </details>
  </section>;
}
