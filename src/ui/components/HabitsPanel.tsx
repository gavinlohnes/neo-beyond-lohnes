import { useCallback, useEffect, useRef, useState } from "react";
import { createHabit, setHabitArchived, setHabitAnswer, undoHabitEdit, updateHabit, type HabitEditUndo } from "../../application/habitCommands";
import { getArchivedHabits, getHabitWorkspace } from "../../application/habitQueries";
import { HABIT_ANSWERS, HABIT_ANSWER_LABEL, HABIT_PER_WEEK_MAX, HABIT_PER_WEEK_MIN, type Habit, type HabitAnswer, type HabitScheduleKind } from "../../domain/habits";
import { CommandBar, Panel } from "../foundation/primitives";
import { LogSheet } from "./LogSheet";
import { DRINK_FREE_LINE, readHabitStartersOn, showsDrinkFreeLine, startersToShow, writeHabitStartersOn, type HabitStarter } from "./habitStarters";
import "../foundation/foundation.css";
import "./habitsPanel.css";

type Workspace = Awaited<ReturnType<typeof getHabitWorkspace>>;
type Row = Workspace["habits"][number];
type Day = Row["history"][number];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dateLabel = (d: Day) => new Date(d.from).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const contextLabel = (d: Day) => d.work === "UNKNOWN" ? "Work context not recorded" : `${d.workBasis === "CONFIRMED" ? "Confirmed " : d.workPlanned ? "Planned " : ""}${d.work === "WORK" ? "work day" : "day off"}`;
const answerLabel = (d: Day) => d.answer === "UNRECORDED" && !d.applies ? "Not scheduled · Not recorded" : HABIT_ANSWER_LABEL[d.answer];
const MARK: Record<HabitAnswer, string> = { DONE: "✓", NOT_DONE: "×", UNRECORDED: "—" };
const PER_WEEK = Array.from({ length: HABIT_PER_WEEK_MAX - HABIT_PER_WEEK_MIN + 1 }, (_, i) => HABIT_PER_WEEK_MIN + i);
/** HABIT-QUOTA-001: a quota habit reads "1 of 3 this week"; once met and not done today, "Done for this week". */
function weekLine(r: Row) {
  if (r.perWeek === null) return `${r.thisWeek} this week · ${r.fourWeeks} in 4 weeks${!r.applies ? " · Not scheduled today" : ""}`;
  const met = r.thisWeek >= r.perWeek;
  return `${r.thisWeek} of ${r.perWeek} this week${met ? " · Done for this week" : ""} · ${r.fourWeeks} in 4 weeks`;
}

function DayGrid({ days, selected, onPick }: { days: Day[]; selected?: string | undefined; onPick: (d: Day) => void }) {
  return <div className="habit-calendar" role="group" aria-label={`${days.length} lived days`}>
    {days.map((d) => <button key={d.date} type="button" className="habit-calendar__day" aria-pressed={selected === d.date}
      data-answer={d.answer} aria-label={`${dateLabel(d)} · ${answerLabel(d)} · ${contextLabel(d)}${!d.dayId ? " · No day record" : ""}`}
      onClick={() => onPick(d)}>
      <span>{new Date(d.from).getDate()}</span><span aria-hidden="true">{MARK[d.answer]}</span>
      <span aria-hidden="true">{d.work === "WORK" ? (d.workBasis === "CONFIRMED" ? "C" : d.workPlanned ? "P" : "W") : "·"}</span>
    </button>)}
  </div>;
}

function Answers({ answer, disabled, onAnswer }: { answer: HabitAnswer; disabled: boolean; onAnswer: (a: HabitAnswer) => void }) {
  return <div className="habit-answer" role="group" aria-label="Record an answer">
    {HABIT_ANSWERS.map((a) => <button key={a} type="button" aria-pressed={answer === a} disabled={disabled} onClick={() => onAnswer(a)}>{HABIT_ANSWER_LABEL[a]}</button>)}
  </div>;
}

export type Form = { name: string; kind: HabitScheduleKind; weekdays: number[]; perWeek: number };
export const EMPTY_FORM: Form = { name: "", kind: "ANY_DAY", weekdays: [], perWeek: 3 };
export const formOf = (h: Habit): Form => ({ name: h.name, kind: h.schedule.kind, weekdays: h.schedule.weekdays ?? [], perWeek: h.schedule.perWeek ?? 3 });
export const inputOf = (f: Form) => ({ name: f.name, kind: f.kind, ...(f.kind === "WEEKDAYS" ? { weekdays: f.weekdays } : {}), ...(f.kind === "TIMES_A_WEEK" ? { perWeek: f.perWeek } : {}) });

/** The same fields for Add a habit and EDIT (GRAYSON-HABIT-EDIT-001). */
export function HabitFields({ form, onChange, idPrefix }: { form: Form; onChange: (f: Form) => void; idPrefix: string }) {
  const set = (patch: Partial<Form>) => onChange({ ...form, ...patch });
  return <>
    <label className="field"><span>Habit name</span><input className="input" value={form.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} placeholder="Evening walk" /></label>
    <label className="field"><span>When</span><select className="input" value={form.kind} onChange={(e) => set({ kind: e.target.value as HabitScheduleKind })}>
      <option value="ANY_DAY">Any day</option><option value="WEEKDAYS">Chosen days</option><option value="WORK_DAYS">Work days</option><option value="DAYS_OFF">Days off</option><option value="TIMES_A_WEEK">Times a week</option>
    </select></label>
    {form.kind === "TIMES_A_WEEK" && <label className="field"><span>Times each week (Monday to Sunday)</span><select className="input" value={form.perWeek} onChange={(e) => set({ perWeek: Number(e.target.value) })}>
      {PER_WEEK.map((n) => <option key={n} value={n}>{n} {n === 1 ? "time" : "times"} a week</option>)}
    </select></label>}
    {form.kind === "WEEKDAYS" && <fieldset className="habit-days-fieldset"><legend>Days</legend><div className="habit-days">
      {DAYS.map((d, i) => <label key={`${idPrefix}-${d}`} className="habit-day-toggle"><input type="checkbox" checked={form.weekdays.includes(i)} onChange={() => set({ weekdays: form.weekdays.includes(i) ? form.weekdays.filter((n) => n !== i) : [...form.weekdays, i] })} /><span>{d}</span></label>)}
    </div></fieldset>}
  </>;
}

type Undo = { kind: "EDIT"; undo: HabitEditUndo } | { kind: "ARCHIVE"; id: string; archived: boolean };

export function HabitsPanel({ active }: { active: boolean }) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  // GRAYSON-HABIT-EDIT-001 (L16a): EDIT a habit in place, the put-away list, and the UNDO after a change.
  const [editing, setEditing] = useState<{ id: string; form: Form } | null>(null);
  const [archived, setArchived] = useState<Habit[]>([]);
  const [awayOpen, setAwayOpen] = useState(false);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [error, setError] = useState("");
  const [readFailed, setReadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false), generation = useRef(0), mounted = useRef(true);
  const [saved, setSaved] = useState("");
  const [selection, setSelection] = useState<{ habitId: string; date: string } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  // GRAYSON-STARTER-HABITS-001: one-tap starters above Add a habit's name field, and the switch that hides them.
  const [startersOn, setStartersOn] = useState(readHabitStartersOn);
  const createRef = useRef<HTMLDivElement>(null);
  const fillFromStarter = (s: HabitStarter) => {
    setForm({ ...EMPTY_FORM, name: s.name, kind: s.kind, perWeek: s.perWeek ?? EMPTY_FORM.perWeek });
    setSaved("");
    createRef.current?.querySelector<HTMLInputElement>('input:not([type="checkbox"])')?.focus();
  };
  const load = useCallback(async () => {
    const request = ++generation.current;
    try {
      const [next, away] = await Promise.all([getHabitWorkspace(), getArchivedHabits()]);
      if (mounted.current && request === generation.current) { setWorkspace(next); setArchived(away); setReadFailed(false); }
    } catch {
      if (mounted.current && request === generation.current) { setReadFailed(true); setError("Habits couldn't be read. Retry to see current records."); }
    }
  }, []);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; generation.current++; }; }, []);
  useEffect(() => { if (active) void load(); }, [active, load]);
  useEffect(() => {
    if (!active || !workspace) return;
    const timer = setTimeout(() => void load(), Math.max(1, workspace.nextBoundary - Date.now() + 1));
    return () => clearTimeout(timer);
  }, [active, workspace, load]);

  async function run(write: () => Promise<unknown>, message: string, next: Undo | null = null) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(""); setSaved(""); setUndo(null);
    try { await write(); if (mounted.current) { setSaved(message); setUndo(next); } await load(); }
    catch { if (mounted.current) setError("That change couldn't be saved. Your selection is still here; try again."); }
    finally { lock.current = false; if (mounted.current) setBusy(false); }
  }
  const pick = (row: Row, day: Day) => { setSelection({ habitId: row.habit.id, date: day.date }); setHistoryOpen(true); setSaved(""); };
  const row = workspace?.habits.find((r) => r.habit.id === selection?.habitId);
  const selected = row?.history.find((d) => d.date === selection?.date);
  const record = (r: Row, d: Day, a: HabitAnswer) => {
    if (d.dayId) void run(() => setHabitAnswer(r.habit.id, a, d.dayId!), `${r.habit.name} · ${dateLabel(d)}: ${HABIT_ANSWER_LABEL[a]} saved.`);
  };
  const blocked = busy || readFailed;

  return <><section className="bf habits-panel" aria-label="Habits">
    <CommandBar eyebrow="HABITS // DAILY" context={<p className="habit-copy">A quiet record. Missing answers stay unrecorded; past answers can be corrected.</p>} />
    {workspace && <p className="habit-copy">{new Date(workspace.from).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })} · Lived day since 16:30</p>}
    <p className="habit-copy">✓ Done · × Didn't do it · — Not recorded. W marks recorded work; C marks confirmed work; P marks planned work.</p>
    {error && <p role="alert" className="habit-copy">{error}</p>}
    {readFailed && <button type="button" className="btn-secondary" disabled={busy} onClick={() => { setError(""); void load(); }}>RETRY HABITS</button>}
    <p role="status" className="habit-copy">{saved}</p>
    {!workspace && !readFailed && <p className="habit-copy">Reading habits…</p>}
    {workspace && !workspace.dayId && <p className="habit-copy">No record for this lived day yet. Return to TODAY to start it. Existing past days can still be corrected.</p>}
    <div className="habit-list">
      {workspace?.habits.map((r) => <Panel key={r.habit.id} headingId={`habit-${r.habit.id}`} label={r.habit.name} icon={null} wide>
        <p className="habit-copy">{weekLine(r)}</p>
        <p className="habit-copy"><b>Today:</b> {HABIT_ANSWER_LABEL[r.answer]}</p>
        <Answers answer={r.answer} disabled={blocked || !workspace.dayId} onAnswer={(a) => record(r, r.history.at(-1)!, a)} />
        <DayGrid days={r.history.slice(-7)} onPick={(d) => pick(r, d)} />
        <div className="habit-actions">
          <button type="button" className="btn-secondary" onClick={() => pick(r, r.history.at(-1)!)}>28-DAY HISTORY</button>
          <button type="button" className="btn-secondary" disabled={blocked} aria-expanded={editing?.id === r.habit.id}
            onClick={() => setEditing(editing?.id === r.habit.id ? null : { id: r.habit.id, form: formOf(r.habit) })}>EDIT</button>
          <button type="button" className="btn-secondary" disabled={blocked} onClick={() => void run(() => setHabitArchived(r.habit.id, true), `${r.habit.name} put away.`, { kind: "ARCHIVE", id: r.habit.id, archived: true })}>PUT AWAY</button>
        </div>
        {editing?.id === r.habit.id && <div className="habits-edit" role="group" aria-label={`Edit ${r.habit.name}`}>
          <HabitFields form={editing.form} idPrefix={`edit-${r.habit.id}`} onChange={(f) => setEditing({ id: r.habit.id, form: f })} />
          <p className="habit-copy">A new schedule counts from today. Earlier days keep the schedule they had.</p>
          <div className="habit-actions">
            <button type="button" className="btn-primary" disabled={blocked} onClick={() => {
              let result: HabitEditUndo | null = null;
              void run(async () => { result = await updateHabit(r.habit.id, inputOf(editing.form)); if (mounted.current) setEditing(null); }, "Changes saved.")
                .then(() => { if (mounted.current && result) setUndo({ kind: "EDIT", undo: result }); else if (mounted.current) setSaved((s) => s && "Nothing changed."); });
            }}>SAVE CHANGES</button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setEditing(null)}>CANCEL</button>
          </div>
        </div>}
      </Panel>)}
    </div>
    {undo && saved && <button type="button" className="btn-secondary habit-undo" disabled={busy} onClick={() => {
      const u = undo;
      let stale = false;
      void run(async () => {
        if (u.kind === "EDIT") { if (!(await undoHabitEdit(u.undo))) stale = true; }
        else await setHabitArchived(u.id, !u.archived);
      }, u.kind === "EDIT" ? "Change undone." : u.archived ? "Habit back." : "Put away again.")
        .then(() => { if (stale && mounted.current) setSaved("It changed again since, so nothing was undone."); });
    }}>UNDO</button>}
    {archived.length > 0 && <div className="habits-away">
      <button type="button" className="btn-secondary" aria-expanded={awayOpen} onClick={() => setAwayOpen(!awayOpen)}>Put away ({archived.length})</button>
      {awayOpen && <ul aria-label="Put away habits" className="habits-away__list">
        {archived.map((h) => <li key={h.id}><span className="habit-copy">{h.name}</span>
          <button type="button" className="btn-secondary" disabled={blocked} onClick={() => void run(() => setHabitArchived(h.id, false), `${h.name} is back, with its history.`, { kind: "ARCHIVE", id: h.id, archived: false })}>BRING BACK</button>
        </li>)}
      </ul>}
    </div>}
    {workspace && !workspace.habits.length && <p className="habit-copy">No habits yet. Add one below.</p>}

    <div className="habits-create" ref={createRef}>
      <h3>Add a habit</h3>
      {workspace && startersOn && (() => {
        const starters = startersToShow(workspace.habits.map((r) => r.habit.name));
        return starters.length > 0 && <div className="habit-starters" role="group" aria-label="Habit starters">
          {starters.map((s) => <button key={s.name} type="button" className="habit-starter" onClick={() => fillFromStarter(s)}>
            <span className="habit-starter__name">{s.name}</span><span className="habit-starter__when">{s.schedule}</span>
          </button>)}
        </div>;
      })()}
      <HabitFields form={form} idPrefix="add" onChange={setForm} />
      {showsDrinkFreeLine(form) && <p className="habit-copy">{DRINK_FREE_LINE}</p>}
      <button type="button" className="btn-primary" disabled={busy || readFailed} onClick={() => void run(async () => {
        await createHabit(inputOf(form));
        if (mounted.current) setForm(EMPTY_FORM);
      }, "Habit saved.")}>SAVE HABIT</button>
      <label className="habit-starters-switch"><input type="checkbox" checked={startersOn}
        onChange={(e) => { setStartersOn(e.target.checked); writeHabitStartersOn(e.target.checked); }} /><span>Show habit starters</span></label>
    </div>
  </section>
    <LogSheet open={historyOpen} title={historyOpen && row ? `${row.habit.name} history` : ""} onClose={() => { if (!lock.current) setHistoryOpen(false); }} canClose={() => !lock.current}>
      {historyOpen && row && !selected && <p className="habit-copy">This date is outside the last 28 days. Close history and choose a recent day.</p>}
      {historyOpen && !row && <p className="habit-copy">This habit is no longer active. Close history to return.</p>}
      {historyOpen && row && selected && <div className="bf habit-history">
        <p className="habit-copy">Last 28 lived days. Select a date to inspect or correct it. W is recorded work, C confirmed work and P planned work.</p>
        <DayGrid days={row.history} selected={selected.date} onPick={(d) => { if (!lock.current) setSelection({ habitId: row.habit.id, date: d.date }); }} />
        <h3>{dateLabel(selected)}</h3>
        <p className="habit-copy">{contextLabel(selected)} · {answerLabel(selected)}</p>
        {!selected.applies && <p className="habit-copy">Not scheduled. You can still record what happened.</p>}
        {!selected.dayId ? <p className="habit-copy">No BEYOND day was recorded here. This gap stays unrecorded; browsing never creates a past day.</p>
          : <Answers answer={selected.answer} disabled={blocked} onAnswer={(a) => record(row, selected, a)} />}
        {error && <p role="alert" className="habit-copy">{error}</p>}
        {readFailed && <button type="button" className="btn-secondary" disabled={busy} onClick={() => { setError(""); void load(); }}>RETRY HABITS</button>}
        <p role="status" className="habit-copy">{saved}</p>
      </div>}
    </LogSheet>
  </>;
}
