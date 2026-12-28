import { useEffect, useRef, useState } from "react";
import { getBringNotes, getInsideSessions, recordSession, undoVoidSession, voidSession } from "../../../application/insideSessionCommands";
import { fieldNotesLine, type InsideSession, type SessionNote } from "../../../domain/inside";
import { localDayOf } from "../../../application/sessionSummaryQueries";
import "./toolCards.css";

const today = () => localDayOf(new Date().toISOString());
const dayWords = (key: string) => { const [y, m, d] = key.split("-").map(Number) as [number, number, number]; return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); };
/** What a list row says: his first words, or the Field Notes page, or the note's words. */
const noteName = (n: SessionNote) => n.text ? (n.text.length > 80 ? `${n.text.slice(0, 80)}…` : n.text)
  : n.marks?.fieldNotes ? fieldNotesLine(n.marks.fieldNotes) : n.words?.length ? n.words.join(", ") : "A note with photos";

/**
 * INSIDE-012: BRING TO SESSION on YOU · INSIDE. The notes he marked to bring, oldest first, each opening its note.
 * SESSION DONE records the date and clears those marks (the notes don't change); UNDO puts both back. MY SESSIONS
 * lists the dates he recorded. No counts, no gaps between dates, no reminders, and Delta reads none of it.
 */
export function BringToSession({ active, refresh, onChanged, onOpenNote }: { active: boolean; refresh: number; onChanged: () => void; onOpenNote: (id: string) => void }) {
  const [notes, setNotes] = useState<SessionNote[] | null>(null);
  const [sessions, setSessions] = useState<InsideSession[]>([]);
  const [on, setOn] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [undo, setUndo] = useState<{ kind: "done" | "out"; id: string } | null>(null);
  const busy = useRef(false);
  const doneRef = useRef<HTMLButtonElement>(null);
  const load = async () => {
    try { const [n, s] = await Promise.all([getBringNotes(), getInsideSessions()]); setNotes(n); setSessions(s); }
    catch { setError("This list couldn't be read. Try again."); }
  };
  useEffect(() => { if (active) void load(); }, [active, refresh]);
  const run = async (fn: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try { await fn(); setError(null); await load(); onChanged(); }
    catch (e) { const m = e instanceof Error ? e.message : ""; setError(/^INSIDE_SESSION_INVALID: /.test(m) ? m.replace(/^[A-Z_]+: /, "") : "That didn't save. Try again."); }
    finally { busy.current = false; doneRef.current?.focus(); }
  };

  return <section className="bring-session tool-cards" aria-labelledby="bring-session-heading">
    <h2 id="bring-session-heading" className="section-label">BRING TO SESSION</h2>
    {error && <p role="alert" className="meta">{error}</p>}
    {notes?.length === 0 && <p className="meta">Nothing marked.</p>}
    {notes && notes.length > 0 && <ul className="bring-session__list">{notes.map((n) => <li key={n.id}>
      <button type="button" className="btn-secondary" aria-label={`Open the note for ${dayWords(n.sessionOn)}: ${noteName(n)}`} onClick={() => onOpenNote(n.id)}>
        <span className="section-label">{dayWords(n.sessionOn)}</span> <span>{noteName(n)}</span>
      </button>
    </li>)}</ul>}
    <form className="bring-session__done" aria-label="Session done" onSubmit={(e) => { e.preventDefault(); void run(async () => {
      const s = await recordSession(on);
      setUndo({ kind: "done", id: s.id }); setSaid(`Session on ${dayWords(s.on)} recorded.`); setOn(today());
    }); }}>
      <label>Session date<input className="input" type="date" required value={on} max={today()} onChange={(e) => setOn(e.target.value)} /></label>
      <button type="submit" className="btn-secondary" ref={doneRef}>SESSION DONE</button>
    </form>
    <div role="status" className="meta">{said}{undo && <> <button type="button" className="btn-secondary" onClick={() => void run(async () => {
      if (undo.kind === "done") { await voidSession(undo.id); setSaid("Put back as it was."); } else { await undoVoidSession(undo.id); setSaid("Session put back."); }
      setUndo(null);
    })}>UNDO</button></>}</div>
    {sessions.length > 0 && <details className="session-notes__list">
      <summary>MY SESSIONS</summary>
      <ul className="bring-session__sessions">{sessions.map((s) => <li key={s.id}>
        <span>{dayWords(s.on)}</span>
        <button type="button" className="btn-secondary" aria-label={`Take out the session on ${dayWords(s.on)}`} onClick={() => void run(async () => {
          await voidSession(s.id); setUndo({ kind: "out", id: s.id }); setSaid(`Session on ${dayWords(s.on)} taken out.`);
        })}>TAKE OUT</button>
      </li>)}</ul>
    </details>}
  </section>;
}
