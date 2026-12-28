import { useEffect, useMemo, useRef, useState } from "react";
import { localDayOf, readSummarySources } from "../../../application/sessionSummaryQueries";
import { SUMMARY_DEFAULT_DAYS, SUMMARY_PARTS, buildSessionSummary, type SummaryPart } from "../../../domain/sessionSummary";
import "./toolCards.css";

const daysBefore = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return localDayOf(d.toISOString()); };
const dayAfter = (key: string) => { const [y, m, d] = key.split("-").map(Number) as [number, number, number]; return localDayOf(new Date(y, m - 1, d + 1, 12).toISOString()); };
/** The day after his last session (today at the latest), or the usual 14 days when there is none. */
const defaultFrom = (last: string | null) => { if (!last) return daysBefore(SUMMARY_DEFAULT_DAYS - 1); const today = daysBefore(0), start = dayAfter(last); return start < today ? start : today; };
const dayWords = (key: string) => { const [y, m, d] = key.split("-").map(Number) as [number, number, number]; return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); };
type Sources = Awaited<ReturnType<typeof readSummarySources>>;

/**
 * INSIDE-006: SESSION SUMMARY on YOU · INSIDE. He picks the dates and ticks what goes in (nothing is ticked to start),
 * reads the whole preview, then shares or copies it himself. BEYOND keeps no copy and sends nothing.
 */
export function SessionSummary({ active }: { active: boolean }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(() => daysBefore(SUMMARY_DEFAULT_DAYS - 1));
  const [to, setTo] = useState(() => daysBefore(0));
  const [parts, setParts] = useState<ReadonlySet<SummaryPart>>(new Set());
  const [sources, setSources] = useState<Sources | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  // INSIDE-012: until he changes them, the dates start the day after his last recorded session, and the notes he marked
  // to bring start ticked. He can change both.
  const touched = useRef({ dates: false, parts: false });
  useEffect(() => {
    if (!active || !open) return;
    let live = true;
    void readSummarySources().then((s) => {
      if (!live) return;
      setSources(s); setError(null);
      if (!touched.current.dates) { setFrom(defaultFrom(s.lastSessionOn)); setTo(daysBefore(0)); }
      if (!touched.current.parts) setParts((p) => { const next = new Set(p); if (s.hasBring) next.add("bring"); else next.delete("bring"); return next; });
    }, () => { if (live) setError("Your records couldn't be read. Close and open this again."); });
    return () => { live = false; };
  }, [active, open]);
  const badRange = !from || !to || from > to;
  const text = useMemo(() => sources && !badRange && parts.size
    ? buildSessionSummary({ from, to, parts, ...sources, dayOf: localDayOf }) : "", [sources, from, to, parts, badRange]);
  const toggle = (id: SummaryPart) => { touched.current.parts = true; const next = new Set(parts); if (next.has(id)) next.delete(id); else next.add(id); setParts(next); setSaid(""); };
  const share = async () => {
    try {
      if (typeof navigator.share === "function") { await navigator.share({ text }); setSaid("Shared from your phone."); }
      else { await navigator.clipboard.writeText(text); setSaid("Copied. Paste it where you like."); }
    } catch (e) { if ((e as { name?: string } | null)?.name !== "AbortError") setSaid("That didn't go. You can copy the preview instead."); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(text); setSaid("Copied. Paste it where you like."); } catch { setSaid("Copying didn't work on this phone. Select the preview and copy it."); } };

  return <section className="session-summary tool-cards" aria-labelledby="session-summary-heading">
    <h2 id="session-summary-heading" className="section-label">SESSION SUMMARY</h2>
    <details onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>BUILD A SUMMARY</summary>
      <p className="meta">Pick the dates and what to include. Notes you marked to bring start ticked; nothing else is included until you tick it. Read the preview, then share or copy it yourself. BEYOND keeps no copy and sends nothing.</p>
      <div className="tool-cards__form">
        {sources?.lastSessionOn && from === defaultFrom(sources.lastSessionOn) && <p className="meta">Since your last session on {dayWords(sources.lastSessionOn)}</p>}
        <label>From<input className="input" type="date" value={from} max={to || undefined} onChange={(e) => { touched.current.dates = true; setFrom(e.target.value); setSaid(""); }} /></label>
        <label>To<input className="input" type="date" value={to} min={from || undefined} onChange={(e) => { touched.current.dates = true; setTo(e.target.value); setSaid(""); }} /></label>
        {badRange && <p className="meta" role="alert">Pick a start date on or before the end date.</p>}
        <fieldset className="session-summary__parts">
          <legend className="section-label">INCLUDE</legend>
          {SUMMARY_PARTS.map((p) => <label key={p.id} className="session-summary__part">
            <input type="checkbox" checked={parts.has(p.id)} onChange={() => toggle(p.id)} /> {p.label}{p.freeText ? <span className="meta"> (your own words)</span> : null}
          </label>)}
        </fieldset>
      </div>
      {error && <p role="alert" className="meta">{error}</p>}
      <h3 className="section-label" id="session-summary-preview">PREVIEW</h3>
      {!sources && !error && <p className="meta">Reading…</p>}
      {sources && !text && parts.size === 0 && <p className="meta">Tick something to include.</p>}
      {sources && !text && parts.size > 0 && !badRange && <p className="meta">Nothing you ticked falls in these dates.</p>}
      {text && <pre className="session-summary__preview" role="region" aria-labelledby="session-summary-preview" tabIndex={0}>{text}</pre>}
      <div role="status" className="meta">{said}</div>
      <div className="tool-card__acts">
        <button type="button" className="btn-secondary" disabled={!text} onClick={() => void share()}>SHARE</button>
        <button type="button" className="btn-secondary" disabled={!text} onClick={() => void copy()}>COPY</button>
      </div>
    </details>
  </section>;
}
