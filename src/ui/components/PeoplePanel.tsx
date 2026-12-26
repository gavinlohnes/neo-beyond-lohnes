import { useEffect, useRef, useState } from "react";
import { addPersonDate, describeMonthDay, getPeopleView, OCCASIONS, type PeopleView } from "../../application/peopleCommands";
import { captureCommitFeedback } from "../feel/feedback";
import { useSessionDraft } from "../sessionDrafts";
import { describeError } from "../errorMessage";
import { askAlfred } from "./AlfredSheet";
import { getPeopleNames } from "../../application/personQueries";
import { PersonPage } from "./PersonPage";
import { PersonDateEdits, PlaceFactList, PlaceUndoLine, type PlaceUndo } from "./PlaceEdits";
import { ShowEarly } from "./ShowEarly";
import { describeLead, PEOPLE_DATE_LEAD_DAYS } from "../../domain/intent/leadDays";

/**
 * RELATIONSHIPS-001: the people who matter, from records BEYOND already keeps — yearly dates as
 * ordinary repeating commitments, and the facts you asked Alfred to keep. A view, not a contacts app.
 * Nothing here nudges, counts or scores; a date simply shows when it's coming.
 */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const when = (days: number) => days === 0 ? "today" : days === 1 ? "tomorrow" : days > 1 ? `in ${days} days` : `${-days} ${days === -1 ? "day" : "days"} ago, still open`;
const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

export function PeoplePanel({ active, focusPerson = null }: { active: boolean; focusPerson?: string | null }) {
  const [names, setNames] = useState<string[]>([]);
  const [openName, setOpenName] = useState<string | null>(focusPerson);
  useEffect(() => { setOpenName(focusPerson); }, [focusPerson]);
  const [view, setView] = useState<PeopleView | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [person, setPerson] = useState("");
  const [occasion, setOccasion] = useState<string>("Birthday");
  const [month, setMonth] = useState("");
  const [day, setDay] = useState("");
  const [note, setNote] = useState("");
  // GRAYSON-COMING-UP-001: new dates start at 2 weeks early (a gift often needs ordering), one tap to change.
  const [lead, setLead] = useState<{ days: number | null; ok: boolean }>({ days: PEOPLE_DATE_LEAD_DAYS, ok: true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const sequence = useRef(0);
  // GRAYSON-HOME-PEOPLE-EDIT-001: the last EDIT or REMOVE of a date, with its UNDO.
  const [dateStatus, setDateStatus] = useState<{ message: string; undo?: PlaceUndo["undo"] } | null>(null);
  useSessionDraft("people-add-date", [person, month, day, note].some((v) => v.length > 0));

  async function load() {
    const mine = ++sequence.current;
    try { const next = await getPeopleView(); if (mine === sequence.current) { setView(next); setReadError(null); } }
    catch (cause) { if (mine === sequence.current) setReadError(describeError(cause, "Could not read people.")); }
  }
  useEffect(() => { if (active) { void load(); void getPeopleNames().then(setNames).catch(() => setNames([])); } }, [active]);

  async function save() {
    if (busy || !person.trim() || !month || !day || !lead.ok) return;
    setBusy(true); setError(null); setSaved(null);
    const acknowledge = captureCommitFeedback();
    try {
      await addPersonDate({ person, occasion, month: Number(month), day: Number(day), ...(note.trim() ? { note } : {}), ...(lead.days !== null ? { leadDays: lead.days } : {}) });
      acknowledge("LIGHT");
      setSaved(`Saved: ${person.trim()}'s ${occasion.toLowerCase()}, ${describeMonthDay(Number(month), Number(day))}. It repeats every year${lead.days !== null ? ` and shows ${describeLead(lead.days)}` : ""}.`);
      setPerson(""); setMonth(""); setDay(""); setNote(""); setLead({ days: PEOPLE_DATE_LEAD_DAYS, ok: true });
      await load();
    } catch (cause) {
      const m = cause instanceof Error ? cause.message : "";
      setError(m.startsWith("INVALID_DATE") ? "That date doesn't exist. Nothing was saved." : describeError(cause, "That didn't save. Nothing changed."));
    } finally { setBusy(false); }
  }

  if (openName) return <PersonPage name={openName} onBack={() => setOpenName(null)} />;
  return <section aria-label="People">
    <h2 className="tool-label">THE PEOPLE WHO MATTER</h2>
    <p>Their dates come round every year as ordinary reminders, and you'll see them in the week ahead. Keep only what helps.</p>
    {readError && <div><p role="alert">{readError} People are unavailable, not empty. Nothing changed.</p><button type="button" className="btn-secondary" onClick={() => void load()}>RETRY PEOPLE</button></div>}
    {names.length > 0 && <><h3 className="tool-label">PEOPLE</h3><div className="people-names">{names.map((name) => <button type="button" key={name} className="btn-secondary" onClick={() => setOpenName(name)}>{name}</button>)}</div></>}
    {view && <>
      <h3 className="tool-label">COMING UP</h3>
      {view.upcoming.length === 0 && <p className="meta">No yearly dates yet.</p>}
      <PlaceUndoLine state={dateStatus} onUndone={(message) => { setDateStatus({ message }); void load(); }} />
      {view.upcoming.slice(0, 12).map(({ reminder, daysAway }) => <div key={reminder.id} className="understanding-item">
        <p><strong>{reminder.title}</strong> · {shortDate(reminder.dueAt!)} · {when(daysAway)}{reminder.leadDays !== undefined ? ` · shows ${describeLead(reminder.leadDays)}` : ""}</p>
        {reminder.description && <p className="understanding-words">{reminder.description}</p>}
        <button type="button" className="btn-secondary" onClick={() => askAlfred(`Help me plan for ${reminder.title} on ${shortDate(reminder.dueAt!)}. Use what I've told you about them and my schedule, and offer a few ideas I can choose from.`)}>ASK DELTA</button>
        <PersonDateEdits key={`${reminder.id}-${reminder.updatedAt}`} date={reminder} busy={busy} onDone={(next, message) => { setDateStatus(next ?? (message ? { message } : null)); void load(); }} />
      </div>)}
      <h3 className="tool-label">WHAT YOU'VE TOLD DELTA</h3>
      <PlaceFactList facts={view.facts} onChanged={load} empty={<p className="meta">Nothing about people yet.</p>} />
      <p className="meta">Change or remove these here, or in YOU → Life → Memory.</p>
    </>}
    <h3 className="tool-label">ADD A DATE</h3>
    <label className="field">Who<input className="input" value={person} maxLength={80} disabled={busy} onChange={(e) => setPerson(e.target.value)} /></label>
    <label className="field">What<select className="input" value={occasion} disabled={busy} onChange={(e) => setOccasion(e.target.value)}>{OCCASIONS.map((o) => <option key={o} value={o}>{o}</option>)}</select></label>
    <div className="intent-dates">
      <label className="field">Month<select className="input" value={month} disabled={busy} onChange={(e) => setMonth(e.target.value)}><option value="">Choose</option>{MONTHS.map((m, n) => <option key={m} value={n + 1}>{m}</option>)}</select></label>
      <label className="field">Day<input className="input" type="number" inputMode="numeric" min={1} max={31} value={day} disabled={busy} onChange={(e) => setDay(e.target.value)} /></label>
    </div>
    <label className="field">Note (optional)<input className="input" value={note} maxLength={200} placeholder="Gift idea, what they like" disabled={busy} onChange={(e) => setNote(e.target.value)} /></label>
    <ShowEarly key={saved ?? "new"} value={lead.days} disabled={busy} onChange={(days, ok) => setLead({ days, ok })} />
    <button type="button" className="btn-primary" disabled={busy || !person.trim() || !month || !day || !lead.ok} onClick={() => void save()}>SAVE DATE</button>
    {saved && <p role="status" className="meta">{saved}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
