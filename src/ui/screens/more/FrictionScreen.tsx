import { useEffect, useState } from "react";
import { FRICTION_CHANGED, getFrictionNotes, removeFrictionNote, restoreFrictionNote } from "../../../application/friction";
import { frictionListText, type FrictionNote } from "../../../domain/friction";
import { openFriction } from "../../frictionEvent";
import { clock24 } from "../../formatTime";
import "../../components/friction.css";

const when = (at: string) => `${new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" })} ${clock24(new Date(at))}`;

/**
 * GRAYSON-FRICTION-001: YOU › Friction. His notes, newest first, each with REMOVE and an UNDO; COPY ALL puts the list on
 * the clipboard as plain lines so he can paste it to a builder. Nothing leaves the phone on its own.
 */
export function FrictionScreen({ active }: { active: boolean }) {
  const [notes, setNotes] = useState<FrictionNote[]>(() => getFrictionNotes());
  const [removed, setRemoved] = useState<FrictionNote | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  useEffect(() => {
    if (!active) return;
    const read = () => setNotes(getFrictionNotes());
    read();
    window.addEventListener(FRICTION_CHANGED, read);
    return () => window.removeEventListener(FRICTION_CHANGED, read);
  }, [active]);

  async function copyAll() {
    try {
      await navigator.clipboard.writeText(frictionListText(notes, when));
      setStatus(`Copied ${notes.length} ${notes.length === 1 ? "note" : "notes"}. Paste them where you like.`);
    } catch { setStatus("Couldn't copy here. Press and hold a note's words to select them instead."); }
  }

  return <section className="friction-screen" aria-labelledby="friction-heading" data-friction-screen>
    <h2 id="friction-heading">FRICTION</h2>
    <p className="meta">What got in your way, in your words, with where you were. Hold +LOG on any tab, then Friction, to add one. This list stays on this phone and in your backup; nothing is sent.</p>
    <div className="friction-screen__acts">
      <button type="button" className="btn-secondary" disabled={notes.length === 0} onClick={() => void copyAll()}>COPY ALL</button>
      <button type="button" className="btn-secondary" onClick={openFriction}>+ ADD ONE</button>
    </div>
    {(status || removed) && <p role="status" className="meta">
      {removed ? <><span>Removed “{removed.words}”.</span> <button type="button" className="btn-secondary" onClick={() => { restoreFrictionNote(removed); setRemoved(null); setStatus("Put back."); }}>UNDO</button></> : status}
    </p>}
    {notes.length === 0 ? <p className="meta">Nothing yet.</p> : <ul className="friction-list" aria-label="Friction notes">
      {notes.map((n) => <li key={n.id} className="friction-list__row">
        <div>
          <p className="meta">{when(n.at)} · {n.screen}</p>
          <p className="friction-list__words">{n.words}</p>
        </div>
        <button type="button" className="btn-secondary" aria-label={`Remove: ${n.words}`} onClick={() => { const gone = removeFrictionNote(n.id); setRemoved(gone); setStatus(null); }}>REMOVE</button>
      </li>)}
    </ul>}
  </section>;
}
