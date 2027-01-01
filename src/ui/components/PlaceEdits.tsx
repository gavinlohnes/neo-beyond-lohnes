import { useState, type ReactNode } from "react";
import { editPlaceFact, removePlaceFact, undoPlaceFact } from "../../application/placeFacts";
import { describeRepeat, editHomeItem, HOME_PREFIX, removeHomeItem, repeatOf, REPEAT_UNITS, undoHomeItemEdit, undoHomeItemRemove, type RepeatUnit } from "../../application/homeCommands";
import { FROM_DONE_WORDS, type CountsFrom } from "../../application/homeRepeat";
import { CountsFromPick } from "./CountsFromPick";
import { HomeRest } from "./HomeRest";
import { HomeStepsField } from "./HomeSteps";
import { stepLines, stepsText } from "../../domain/intent/homeSteps";
import { editPersonDate, OCCASIONS, personDateOf, removePersonDate, undoPersonDateEdit, undoPersonDateRemove } from "../../application/peopleCommands";
import { MEMORY_MAX } from "../../domain/memory";
import type { AlfredMemory } from "../../domain/alfred/types";
import type { Obligation } from "../../domain/intent/types";
import { formatLocalDate } from "../../engine/scheduledContext";
import { captureCommitFeedback } from "../feel/feedback";
import { describeError } from "../errorMessage";
import { TimeBox } from "./TimeBox";
import { ShowEarly } from "./ShowEarly";
import { describeLead } from "../../domain/intent/leadDays";
import "./placeEdits.css";

/**
 * GRAYSON-HOME-PEOPLE-EDIT-001: EDIT and REMOVE, right where he sees them, on Home's jobs, People's dates and the facts
 * both pages show. Every change saves at once and shows UNDO; no "Are you sure". REMOVE is a release (a reminder) or a
 * stop (a fact), never a delete, so History keeps it and UNDO brings it back.
 */
export interface PlaceUndo { message: string; undo: () => Promise<unknown> }
type Done = (next: PlaceUndo | null, message?: string) => void;

/** The one status line with UNDO, under the list it belongs to. */
export function PlaceUndoLine({ state, onUndone, busy }: { state: { message: string; undo?: PlaceUndo["undo"] } | null; onUndone: (message: string) => void; busy?: boolean }) {
  const [working, setWorking] = useState(false);
  if (!state) return null;
  return <div className="place-undo" role="status">
    <span className="meta">{state.message}</span>
    {state.undo && <button type="button" className="btn-secondary" disabled={working || busy} onClick={() => {
      setWorking(true);
      void state.undo!().then(() => onUndone("Undone."), (e) => onUndone(describeError(e, "It wasn't undone."))).finally(() => setWorking(false));
    }}>UNDO</button>}
  </div>;
}

/** Facts on Home, People and a person's page, each with EDIT and REMOVE. */
export function PlaceFactList({ facts, onChanged, empty }: { facts: readonly AlfredMemory[]; onChanged: () => Promise<unknown> | void; empty?: ReactNode }) {
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ message: string; undo?: PlaceUndo["undo"] } | null>(null);
  async function run(write: () => Promise<PlaceUndo | null>, failed: string) {
    if (busy) return;
    setBusy(true); setStatus(null);
    const acknowledge = captureCommitFeedback();
    try { const next = await write(); acknowledge("LIGHT"); await onChanged(); setStatus(next); }
    catch (e) { setStatus({ message: describeError(e, failed) }); }
    finally { setBusy(false); }
  }
  return <>
    {facts.length === 0 && empty}
    {facts.length > 0 && <ul className="place-facts">
      {facts.map((f) => <li key={f.id} className="place-facts__item">
        {editing?.id === f.id ? <div className="place-form" role="group" aria-label={`Edit the fact: ${f.text}`}>
          <label className="field">Fact<textarea className="input" value={editing.text} maxLength={MEMORY_MAX} rows={2} disabled={busy} onChange={(e) => setEditing({ id: f.id, text: e.target.value })} /></label>
          <div className="place-actions">
            <button type="button" className="btn-primary" disabled={busy || !editing.text.trim()} onClick={() => void run(async () => {
              const undo = await editPlaceFact(f, editing.text); setEditing(null);
              return { message: "Fact changed.", undo: () => undoPlaceFact(undo) };
            }, "That fact didn't change.")}>SAVE CHANGES</button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setEditing(null)}>CANCEL</button>
          </div>
        </div> : <>
          <span className="understanding-words">{f.text}</span>
          <div className="place-actions">
            <button type="button" className="btn-secondary" disabled={busy} aria-label={`Edit: ${f.text}`} onClick={() => { setStatus(null); setEditing({ id: f.id, text: f.text }); }}>EDIT</button>
            <button type="button" className="btn-secondary" disabled={busy} aria-label={`Remove: ${f.text}`} onClick={() => void run(async () => {
              const undo = await removePlaceFact(f);
              return { message: "Removed. Delta won't use it.", undo: () => undoPlaceFact(undo) };
            }, "That fact wasn't removed.")}>REMOVE</button>
          </div>
        </>}
      </li>)}
    </ul>}
    <PlaceUndoLine state={status} busy={busy} onUndone={(message) => { setStatus({ message }); void onChanged(); }} />
  </>;
}

const UNIT_LABEL: Record<RepeatUnit, string> = { WEEKS: "weeks", MONTHS: "months", YEARS: "years" };

/** EDIT and REMOVE under one home job; the form opens filled with the job. */
export function HomeJobEdits({ job, busy, onDone }: { job: Obligation; busy: boolean; onDone: Done }) {
  const repeat = repeatOf(job.recurrence?.rrule);
  const name = job.title.slice(HOME_PREFIX.length);
  const [open, setOpen] = useState(false);
  const [item, setItem] = useState(name);
  const [details, setDetails] = useState(job.description ?? "");
  const [every, setEvery] = useState(String(repeat?.every ?? ""));
  const [unit, setUnit] = useState<RepeatUnit>(repeat?.unit ?? "MONTHS");
  const [resting, setResting] = useState(false);
  const savedCountsFrom: CountsFrom = job.recurrence?.from === "DONE" ? "DONE" : "DUE";
  const [countsFrom, setCountsFrom] = useState<CountsFrom>(savedCountsFrom);
  const [nextDue, setNextDue] = useState(job.dueAt ?? "");
  const [remindAt, setRemindAt] = useState(job.remindAt ?? "");
  const [lead, setLead] = useState<{ days: number | null; ok: boolean }>({ days: job.leadDays ?? null, ok: true });
  const [steps, setSteps] = useState(stepsText(job.steps));
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reset = () => { setItem(name); setSteps(stepsText(job.steps)); setDetails(job.description ?? ""); setEvery(String(repeat?.every ?? "")); setUnit(repeat?.unit ?? "MONTHS"); setCountsFrom(savedCountsFrom); setNextDue(job.dueAt ?? ""); setRemindAt(job.remindAt ?? ""); setLead({ days: job.leadDays ?? null, ok: true }); setError(null); };
  const off = busy || working;
  async function save() {
    setWorking(true); setError(null);
    const acknowledge = captureCommitFeedback();
    try {
      const undo = await editHomeItem(job.id, { item, details, every: Number(every), unit, countsFrom, nextDue, ...(remindAt ? { remindAt } : {}), leadDays: lead.days, steps: stepLines(steps) });
      acknowledge("LIGHT"); setOpen(false);
      onDone({ message: `Saved: ${item.trim()}, ${describeRepeat(Number(every), unit)}${countsFrom === "DONE" ? `, ${FROM_DONE_WORDS}` : ""}, next ${nextDue}${lead.days !== null ? `, shows ${describeLead(lead.days)}` : ""}.`, undo: () => undoHomeItemEdit(undo) });
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      setError(m.startsWith("INVALID_") ? "Check the repeat, the next due date and the alert time. Nothing changed." : describeError(e, "That didn't save. Nothing changed."));
    } finally { setWorking(false); }
  }
  async function remove() {
    setWorking(true);
    const acknowledge = captureCommitFeedback();
    try { await removeHomeItem(job.id); acknowledge("MEDIUM"); onDone({ message: `Removed: ${name}. It won't come round again.`, undo: () => undoHomeItemRemove(job.id) }); }
    catch (e) { onDone(null, describeError(e, "It wasn't removed.")); }
    finally { setWorking(false); }
  }
  return <div className="place-edits">
    {!open && !resting && <div className="place-actions">
      {repeat && <button type="button" className="btn-secondary" disabled={off} aria-label={`Edit ${name}`} onClick={() => { reset(); setOpen(true); }}>EDIT</button>}
      {job.recurrence && job.dueAt && <button type="button" className="btn-secondary" disabled={off} aria-label={`Rest ${name}`} onClick={() => setResting(true)}>REST UNTIL</button>}
      <button type="button" className="btn-secondary" disabled={off} aria-label={`Remove ${name}`} onClick={() => void remove()}>REMOVE</button>
    </div>}
    {resting && <HomeRest jobId={job.id} name={name} disabled={off} onClose={() => setResting(false)} onRested={(message, undo) => { setResting(false); onDone({ message, undo }); }} />}
    {!repeat && <p className="meta">Its repeat isn't one this page can rebuild, so it can't be edited here.</p>}
    {open && <div className="place-form" role="group" aria-label={`Edit ${name}`}>
      <label className="field">What<input className="input" value={item} maxLength={80} disabled={off} onChange={(e) => setItem(e.target.value)} /></label>
      <label className="field">Details<input className="input" value={details} maxLength={200} disabled={off} onChange={(e) => setDetails(e.target.value)} /></label>
      <HomeStepsField value={steps} details={details} disabled={off} onChange={setSteps} />
      <div className="intent-dates">
        <label className="field">Repeat every<input className="input" type="number" inputMode="numeric" min={1} max={60} value={every} disabled={off} onChange={(e) => setEvery(e.target.value)} /></label>
        <label className="field">Unit<select className="input" value={unit} disabled={off} onChange={(e) => setUnit(e.target.value as RepeatUnit)}>{REPEAT_UNITS.map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}</select></label>
      </div>
      <CountsFromPick value={countsFrom} disabled={off} onChange={setCountsFrom} />
      <label className="field">Next due<input className="input" type="date" min={formatLocalDate(new Date())} value={nextDue} disabled={off} onChange={(e) => setNextDue(e.target.value)} /></label>
      <label className="field">Alert time (optional)<TimeBox value={remindAt} disabled={off} onChange={setRemindAt} /></label>
      <ShowEarly value={lead.days} disabled={off} onChange={(days, ok) => setLead({ days, ok })} />
      <p className="meta">This changes the job from now on. Past done ones stay as they were.</p>
      {error && <p role="alert">{error}</p>}
      <div className="place-actions">
        <button type="button" className="btn-primary" disabled={off || !item.trim() || !every || !nextDue || !lead.ok} onClick={() => void save()}>SAVE CHANGES</button>
        <button type="button" className="btn-secondary" disabled={off} onClick={() => setOpen(false)}>CANCEL</button>
      </div>
    </div>}
  </div>;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** EDIT and REMOVE under one person's yearly date; the form opens filled with it. */
export function PersonDateEdits({ date, busy, onDone }: { date: Obligation; busy: boolean; onDone: Done }) {
  const read = personDateOf(date);
  const [open, setOpen] = useState(false);
  const [person, setPerson] = useState(read?.person ?? "");
  const [occasion, setOccasion] = useState(read?.occasion ?? "Birthday");
  const [month, setMonth] = useState(String(read?.month ?? ""));
  const [day, setDay] = useState(String(read?.day ?? ""));
  const [note, setNote] = useState(read?.note ?? "");
  const [lead, setLead] = useState<{ days: number | null; ok: boolean }>({ days: read?.leadDays ?? null, ok: true });
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reset = () => { setPerson(read?.person ?? ""); setOccasion(read?.occasion ?? "Birthday"); setMonth(String(read?.month ?? "")); setDay(String(read?.day ?? "")); setNote(read?.note ?? ""); setLead({ days: read?.leadDays ?? null, ok: true }); setError(null); };
  const off = busy || working;
  const occasions = (OCCASIONS as readonly string[]).includes(occasion) ? OCCASIONS : [...OCCASIONS, occasion];
  async function save() {
    setWorking(true); setError(null);
    const acknowledge = captureCommitFeedback();
    try {
      const undo = await editPersonDate(date.id, { person, occasion, month: Number(month), day: Number(day), ...(note.trim() ? { note } : {}), leadDays: lead.days });
      acknowledge("LIGHT"); setOpen(false);
      onDone({ message: `Saved: ${person.trim()}'s ${occasion.toLowerCase()}, ${MONTHS[Number(month) - 1]} ${Number(day)}${lead.days !== null ? `, shows ${describeLead(lead.days)}` : ""}.`, undo: () => undoPersonDateEdit(undo) });
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      setError(m.startsWith("INVALID_DATE") ? "That date doesn't exist. Nothing changed." : describeError(e, "That didn't save. Nothing changed."));
    } finally { setWorking(false); }
  }
  async function remove() {
    setWorking(true);
    const acknowledge = captureCommitFeedback();
    try { await removePersonDate(date.id); acknowledge("MEDIUM"); onDone({ message: `Removed: ${date.title}. It won't come round again.`, undo: () => undoPersonDateRemove(date.id) }); }
    catch (e) { onDone(null, describeError(e, "It wasn't removed.")); }
    finally { setWorking(false); }
  }
  return <div className="place-edits">
    {!open && <div className="place-actions">
      {read && <button type="button" className="btn-secondary" disabled={off} aria-label={`Edit ${date.title}`} onClick={() => { reset(); setOpen(true); }}>EDIT</button>}
      <button type="button" className="btn-secondary" disabled={off} aria-label={`Remove ${date.title}`} onClick={() => void remove()}>REMOVE</button>
    </div>}
    {!read && <p className="meta">Its repeat isn't a plain yearly one, so it can't be edited here.</p>}
    {open && <div className="place-form" role="group" aria-label={`Edit ${date.title}`}>
      <label className="field">Who<input className="input" value={person} maxLength={80} disabled={off} onChange={(e) => setPerson(e.target.value)} /></label>
      <label className="field">What<select className="input" value={occasion} disabled={off} onChange={(e) => setOccasion(e.target.value)}>{occasions.map((o) => <option key={o} value={o}>{o}</option>)}</select></label>
      <div className="intent-dates">
        <label className="field">Month<select className="input" value={month} disabled={off} onChange={(e) => setMonth(e.target.value)}>{MONTHS.map((m, n) => <option key={m} value={n + 1}>{m}</option>)}</select></label>
        <label className="field">Day<input className="input" type="number" inputMode="numeric" min={1} max={31} value={day} disabled={off} onChange={(e) => setDay(e.target.value)} /></label>
      </div>
      <label className="field">Note (optional)<input className="input" value={note} maxLength={200} disabled={off} onChange={(e) => setNote(e.target.value)} /></label>
      <ShowEarly value={lead.days} disabled={off} onChange={(days, ok) => setLead({ days, ok })} />
      {error && <p role="alert">{error}</p>}
      <div className="place-actions">
        <button type="button" className="btn-primary" disabled={off || !person.trim() || !month || !day || !lead.ok} onClick={() => void save()}>SAVE CHANGES</button>
        <button type="button" className="btn-secondary" disabled={off} onClick={() => setOpen(false)}>CANCEL</button>
      </div>
    </div>}
  </div>;
}
