import { useState } from "react";
import { unseenWhatsNew } from "../../domain/whatsNew";
import { markWhatsNewSeen, readWhatsNewSeen } from "./whatsNewSeen";
import "./whatsNew.css";

const day = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/**
 * GRAYSON-WHATS-NEW-001: one quiet card on TODAY after an update, listing what changed in plain words. CLOSE hides it on
 * this phone until the next entry. No red, no count, nothing to do.
 */
export function WhatsNewCard() {
  const [entries, setEntries] = useState(() => unseenWhatsNew(readWhatsNewSeen()));
  if (entries.length === 0) return null;
  const shown = entries.slice(0, 3);
  return <section className="whats-new" aria-labelledby="whats-new-heading" data-whats-new>
    <div className="whats-new__head">
      <h2 id="whats-new-heading" className="section-label">WHAT'S NEW</h2>
      <button type="button" className="btn-secondary whats-new__close" aria-label="Close what's new"
        onClick={() => { markWhatsNewSeen(); setEntries([]); }}>CLOSE</button>
    </div>
    {shown.map((entry) => <div key={entry.id} className="whats-new__entry">
      <p className="meta">{day(entry.date)}</p>
      <ul>{entry.lines.map((line) => <li key={line}>{line}</li>)}</ul>
    </div>)}
    {entries.length > shown.length && <p className="meta">And {entries.length - shown.length} earlier {entries.length - shown.length === 1 ? "update" : "updates"}.</p>}
  </section>;
}
