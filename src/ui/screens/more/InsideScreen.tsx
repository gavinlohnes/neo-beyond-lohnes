import { useEffect, useState } from "react";
import { INSIDE_OPEN_EVENT, INSIDE_SECTION_HEADINGS, takeInsideSection } from "../../insideNav";
import { getInsideEntries, undoVoidInside, voidInside } from "../../../application/insideCommands";
import { getInsideRowsOn, setInsideRowOn } from "../../../application/insideSettings";
import { INSIDE_ROWS, answerWords, type InsideEntry, type InsideRowId } from "../../../domain/inside";
import "../../components/insideRows.css";
import { ToolCards } from "./ToolCards";
import { FeelingWords } from "./FeelingWords";
import { SessionNotes } from "./SessionNotes";
import { SessionSummary } from "./SessionSummary";
import { BringToSession } from "./BringToSession";

const MOMENT_WORDS: Record<InsideEntry["moment"], string> = { START: "Start of day", CLOSE: "Looking back", ANYTIME: "Anytime" };
const when = (iso: string) => new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/**
 * INSIDE-001: YOU › INSIDE. What he recorded, in his words on each row's own scale: no totals, no trends, no arrows,
 * opened only when he opens it. Which rows he asks himself. What stays private.
 */
export function InsideScreen({ active }: { active: boolean }) {
  const [entries, setEntries] = useState<InsideEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [rowsOn, setRowsOn] = useState(() => getInsideRowsOn());
  const [undo, setUndo] = useState<string | null>(null);
  // INSIDE-012: NOTES and BRING TO SESSION read the same notes; a change in one reloads the other.
  const [notesRev, setNotesRev] = useState(0);
  const [openNote, setOpenNote] = useState<string | null>(null);
  const notesChanged = () => setNotesRev((r) => r + 1);
  const load = () => { setFailed(false); void getInsideEntries().then(setEntries, () => setFailed(true)); };
  useEffect(() => { if (active) { load(); setRowsOn(getInsideRowsOn()); } }, [active]);
  // INSIDE-010: FEEL and MY TOOLS (the app icon's shortcuts, later +LOG) open here at NAME IT or MY TOOLS.
  useEffect(() => {
    if (!active) return;
    const go = () => {
      const section = takeInsideSection();
      if (!section) return;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const heading = document.getElementById(INSIDE_SECTION_HEADINGS[section]);
        if (!heading) return;
        heading.tabIndex = -1;
        heading.scrollIntoView({ block: "start" });
        heading.focus({ preventScroll: true });
      }));
    };
    go();
    window.addEventListener(INSIDE_OPEN_EVENT, go);
    return () => window.removeEventListener(INSIDE_OPEN_EVENT, go);
  }, [active]);
  const toggle = (id: InsideRowId) => { setInsideRowOn(id, !rowsOn.has(id)); setRowsOn(getInsideRowsOn()); };
  const [actionError, setActionError] = useState<string | null>(null);
  const takeOut = async (id: string) => { try { await voidInside(id); setUndo(id); setActionError(null); load(); } catch { setActionError("That didn't change. Try again."); } };
  const putBack = async () => { if (!undo) return; try { await undoVoidInside(undo); setUndo(null); setActionError(null); load(); } catch { setActionError("That didn't change. Try again."); } };
  return <section className="inside-screen" aria-label="Inside">
    <ToolCards active={active} />
    <FeelingWords active={active} onSaved={load} />
    <SessionNotes active={active} refresh={notesRev} onChanged={notesChanged} openNote={openNote} onOpened={() => setOpenNote(null)} />
    <BringToSession active={active} refresh={notesRev} onChanged={notesChanged} onOpenNote={setOpenNote} />
    <SessionSummary active={active} />
    <p className="meta">Optional rows for how it is inside, kept apart from your check-in. Skip any of them, any day. Nothing here is scored, added up or compared.</p>
    <p className="meta">Kept on this phone and in your encrypted Drive backup. A backup you export or share from the phone leaves them out, and restoring one keeps the ones on this phone. Delta never reads these. BEYOND doesn't watch them or act on them.</p>
    <details>
      <summary>WHAT YOU RECORDED</summary>
      {failed && <p role="alert">Inside entries couldn't be read. <button type="button" className="btn-secondary" onClick={load}>RETRY</button></p>}
      {!failed && entries === null && <p className="meta">Reading…</p>}
      {entries?.length === 0 && <p className="meta">Nothing yet. The rows show up in your check-in and when you close the day, and NAME IT above saves words.</p>}
      {actionError && <p role="alert">{actionError}</p>}
      <div role="status">{undo ? <>Taken out. <button type="button" className="btn-secondary" onClick={() => void putBack()}>UNDO</button></> : ""}</div>
      {entries?.map((e) => <div key={e.id} className="inside-screen__entry">
        <p className="section-label">{when(e.recordedAt)} · {MOMENT_WORDS[e.moment]}</p>
        {(Object.keys(e.ratings) as InsideRowId[]).map((id) => <p key={id}>{INSIDE_ROWS.find((r) => r.id === id)?.label}: {answerWords(id, e.ratings[id]!)}</p>)}
        {e.words?.length ? <p>Words: {e.words.join(", ")}</p> : null}
        {e.note ? <p>Note: {e.note}</p> : null}
        {e.goodMoment ? <p>Good moment: {e.goodMoment}</p> : null}
        <button type="button" className="btn-secondary" aria-label={`Take out the entry from ${when(e.recordedAt)}`} onClick={() => void takeOut(e.id)}>TAKE OUT</button>
      </div>)}
    </details>
    <fieldset className="inside-screen__rows">
      <legend className="section-label">ROWS YOU ASK YOURSELF</legend>
      {INSIDE_ROWS.map((r) => <label key={r.id} style={{ display: "block" }}>
        <input type="checkbox" checked={rowsOn.has(r.id)} onChange={() => toggle(r.id)} /> {r.question} ({r.moment === "START" ? "in your check-in" : "when you close the day"})
      </label>)}
    </fieldset>
    <p className="meta inside-screen__safety">In danger or thinking about suicide: call or text 988. COPLINE is a confidential line for officers: copline.org.</p>
  </section>;
}
