import { useRef, useState } from "react";
import { unseenWhatsNew } from "../../domain/whatsNew";
import { markWhatsNewSeen, readWhatsNewSeen } from "./whatsNewSeen";
import "./whatsNew.css";

const FOCUSABLE = "button:not([disabled]), a[href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex='-1'])";
const day = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/**
 * GRAYSON-WHATS-NEW-001: one quiet card on TODAY after an update, listing what changed in plain words. CLOSE hides it on
 * this phone until the next entry. No red, no count, nothing to do.
 */
export function WhatsNewCard() {
  const [entries, setEntries] = useState(() => unseenWhatsNew(readWhatsNewSeen()));
  const card = useRef<HTMLElement>(null);
  // Focus goes on to what follows the card on TODAY, not back to the top of the page.
  const close = () => {
    let next = card.current?.nextElementSibling ?? null;
    let target: HTMLElement | null = null;
    while (next && !target) { target = next.matches(FOCUSABLE) ? next as HTMLElement : next.querySelector<HTMLElement>(FOCUSABLE); next = next.nextElementSibling; }
    markWhatsNewSeen(); setEntries([]);
    requestAnimationFrame(() => target?.focus());
  };
  if (entries.length === 0) return null;
  const shown = entries.slice(0, 3);
  return <section ref={card} className="whats-new" aria-labelledby="whats-new-heading" data-whats-new>
    <div className="whats-new__head">
      <h2 id="whats-new-heading" className="section-label">WHAT'S NEW</h2>
      <button type="button" className="btn-secondary whats-new__close" aria-label="Close what's new"
        onClick={close}>CLOSE</button>
    </div>
    {shown.map((entry) => <div key={entry.id} className="whats-new__entry">
      <p className="meta">{day(entry.date)}</p>
      <ul>{entry.lines.map((line) => <li key={line}>{line}</li>)}</ul>
    </div>)}
    {entries.length > shown.length && <p className="meta">And {entries.length - shown.length} earlier {entries.length - shown.length === 1 ? "update" : "updates"}.</p>}
  </section>;
}
