import { useEffect, useRef, useState } from "react";
import { LogSheet } from "../../components/LogSheet";
import { describeError } from "../../errorMessage";
import {
  buildDoctorPage,
  doctorPageDefaultPeriod,
  doctorPageText,
  forgetDoctorPage,
  keepDoctorPage,
  markDoctorPageShared,
  readDoctorPage,
  type DoctorPageCopy,
} from "../../../application/shotLogInsights";
import { dayWords } from "./shotLogShared";

/**
 * GRAYSON-SHOT-LOG-001 L15b, Part 6: DOCTOR PAGE. One page from his own logs over a period he picks. Every line is his
 * to change or remove; his edited copy stays on this phone until START FRESH. SHARE uses the phone's share sheet (text),
 * PRINT the browser's print. GRAYSON sends nothing anywhere. Facts only.
 */
const ymdDate = (ymd: string) => { const [y, m, d] = ymd.split("-").map(Number) as [number, number, number]; return new Date(y, m - 1, d); };
const PRINT_CLASS = "print-doctor-page";

export function DoctorPage({ name }: { name: string }) {
  const kept = useRef(readDoctorPage().copy);
  const [period, setPeriod] = useState(() => kept.current ? { from: kept.current.from, to: kept.current.to } : doctorPageDefaultPeriod());
  const [copy, setCopy] = useState<DoctorPageCopy | null>(kept.current);
  const [edited, setEdited] = useState(kept.current !== null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const title = `${name} · doctor page`;

  // A fresh page builds from his logs whenever the period changes; an edited one stays until START FRESH.
  useEffect(() => {
    if (edited) return;
    let live = true;
    setError(null);
    void buildDoctorPage(period.from, period.to).then((c) => { if (live) setCopy(c); }, (cause) => { if (live) setError(describeError(cause, "The page couldn't be built.")); });
    return () => { live = false; };
  }, [period, edited]);

  useEffect(() => () => document.documentElement.classList.remove(PRINT_CLASS), []);

  function change(next: DoctorPageCopy) { setCopy(next); setEdited(true); keepDoctorPage(next); setStatus("Your edits are kept on this phone."); }
  const setLine = (sectionId: string, lineId: string, text: string | null) => copy && change({
    ...copy,
    sections: copy.sections.map((s) => s.id !== sectionId ? s : { ...s, lines: text === null ? s.lines.filter((l) => l.id !== lineId) : s.lines.map((l) => (l.id === lineId ? { ...l, text } : l)) }),
  });

  async function share() {
    if (!copy) return;
    const text = doctorPageText(copy, title);
    try {
      if (typeof navigator.share === "function") await navigator.share({ title, text });
      else { await navigator.clipboard.writeText(text); setStatus("Copied. Paste it where you like."); }
      markDoctorPageShared(copy.to);
    } catch (cause) {
      if ((cause as { name?: string } | null)?.name !== "AbortError") setError(describeError(cause, "Not shared."));
    }
  }

  function print() {
    if (!copy) return;
    document.documentElement.classList.add(PRINT_CLASS);
    const done = () => { document.documentElement.classList.remove(PRINT_CLASS); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    markDoctorPageShared(copy.to);
    window.print();
  }

  function startFresh() {
    forgetDoctorPage();
    setEdited(false);
    setCopy(null);
    setPeriod(doctorPageDefaultPeriod());
    setStatus("Rebuilt from your logs.");
  }

  return <div className="doctor-page">
    <div className="doctor-page__period">
      <label className="field">From<input className="input" type="date" aria-label="Doctor page from" max={period.to} value={period.from} disabled={edited}
        onChange={(e) => { if (e.target.value) setPeriod({ ...period, from: e.target.value }); }} /></label>
      <label className="field">To<input className="input" type="date" aria-label="Doctor page to" min={period.from} value={period.to} disabled={edited}
        onChange={(e) => { if (e.target.value) setPeriod({ ...period, to: e.target.value }); }} /></label>
    </div>
    {edited && <p className="meta">This is your edited copy. START FRESH rebuilds it from your logs and lets you change the dates.</p>}
    {copy && <>
      <p className="tool-label">{name.toUpperCase()} · {dayWords(ymdDate(copy.from))} to {dayWords(ymdDate(copy.to))}</p>
      {copy.sections.map((s) => <section key={s.id} className="doctor-page__section" aria-label={s.title}>
        <p className="tool-label">{s.title}</p>
        {s.lines.map((l, i) => <div key={l.id} className="doctor-page__line">
          <textarea className="input" rows={Math.max(2, Math.ceil(l.text.length / 26))} maxLength={1000} aria-label={`${s.title}, line ${i + 1}`} value={l.text} onChange={(e) => setLine(s.id, l.id, e.target.value)} />
          <button type="button" className="chip" aria-label={`Remove ${s.title}, line ${i + 1}`} onClick={() => setLine(s.id, l.id, null)}>REMOVE</button>
        </div>)}
        {s.lines.length === 0 && <p className="meta">Nothing here.</p>}
      </section>)}
      <label className="field">Questions for my prescriber
        <textarea className="input" rows={4} maxLength={4000} value={copy.questions} onChange={(e) => change({ ...copy, questions: e.target.value })} />
      </label>
      <label className="field">Footer
        <input className="input" type="text" maxLength={400} value={copy.footer} onChange={(e) => change({ ...copy, footer: e.target.value })} />
      </label>
      <div className="shot-log__actions">
        <button type="button" className="btn-primary" onClick={() => void share()}>SHARE</button>
        <button type="button" className="btn-secondary" onClick={print}>PRINT</button>
        <button type="button" className="btn-secondary" onClick={startFresh}>START FRESH</button>
      </div>
      <pre className="doctor-page__print" aria-hidden="true">{doctorPageText(copy, title)}</pre>
    </>}
    {!copy && !error && <p className="meta">Building from your logs…</p>}
    {error && <p className="meta" role="alert">{error}</p>}
    {status && <p className="meta" role="status">{status}</p>}
  </div>;
}

export function DoctorPageSheet({ open, name, onClose }: { open: boolean; name: string; onClose: () => void }) {
  const [round, setRound] = useState(0);
  useEffect(() => { if (open) setRound((r) => r + 1); }, [open]);
  return <LogSheet open={open} title="DOCTOR PAGE" onClose={onClose}>
    {open && <DoctorPage key={round} name={name} />}
  </LogSheet>;
}
