import { useEffect, useRef, useState } from "react";
import {
  askAgainTeachOffer, getTeachDefaultsSettings, getTeachOffers, neverTeachOffer, notNowTeachOffer, setTeachDefaultsOn, takeTeachOffer,
  TEACH_FIXES_NEEDED, TEACH_WINDOW_DAYS, type TeachOffer,
} from "../../../application/teachDefaults";
import { yourNumberDef, yourNumberWords, type YourNumberId } from "../../../application/yourNumbers";

/**
 * GRAYSON-TEACH-DEFAULTS-001: "Delta suggests", the top of MORE › Your numbers. After the same fix three times, one
 * offer per number, with the dated fixes: CHANGE TO (with UNDO), NOT NOW, DON'T ASK ABOUT THIS. Nothing changes
 * without his tap, nothing shows on TODAY, and nothing alerts. One switch turns it off.
 */
const UNDO_MS = 8000;
export function DeltaSuggests({ onChanged }: { onChanged: () => void }) {
  const [offers, setOffers] = useState<TeachOffer[] | null>(null);
  const [settings, setSettings] = useState(getTeachDefaultsSettings);
  const [reads, setReads] = useState(0);
  const [undo, setUndo] = useState<{ line: string; run: () => boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);
  useEffect(() => {
    let live = true;
    getTeachOffers().then((o) => { if (live) setOffers(o); }, () => { if (live) setOffers([]); });
    return () => { live = false; };
  }, [reads]);
  const again = () => { setSettings(getTeachDefaultsSettings()); setReads((n) => n + 1); };
  const saved = (ok: boolean) => { setError(ok ? null : "That didn't save. Try again."); again(); };
  const take = (offer: TeachOffer) => {
    const run = takeTeachOffer(offer);
    if (!run) { setError("That didn't save. The number may have changed; nothing else did."); again(); onChanged(); return; }
    setError(null);
    if (timer.current !== null) window.clearTimeout(timer.current);
    const label = yourNumberDef(offer.numberId).label;
    setUndo({ line: `${label}: now ${yourNumberWords(offer.numberId, offer.to)}.`, run });
    timer.current = window.setTimeout(() => setUndo(null), UNDO_MS);
    again(); onChanged();
  };
  const never = settings.never;
  return <section aria-label="Delta suggests" data-delta-suggests>
    <h3 className="tool-label">DELTA SUGGESTS</h3>
    {!settings.on ? <p className="meta">Off. Delta won't suggest changes to your numbers.</p>
      : offers === null ? <p className="meta" role="status">Reading your fixes…</p>
      : offers.length === 0 ? <p className="meta">Nothing to suggest. Delta asks after {TEACH_FIXES_NEEDED} of the same fix in {TEACH_WINDOW_DAYS} days.</p>
      : offers.map((o) => <div key={o.numberId} className="your-number delta-suggests__offer" data-teach-offer={o.numberId}>
          <p>{o.sentence}</p>
          <div className="button-row delta-suggests__buttons">
            <button type="button" className="btn-secondary" onClick={() => take(o)}>CHANGE TO {yourNumberWords(o.numberId, o.to).toUpperCase()}</button>
            <button type="button" className="btn-secondary" onClick={() => saved(notNowTeachOffer(o))}>NOT NOW</button>
            <button type="button" className="btn-secondary" onClick={() => saved(neverTeachOffer(o.numberId))}>DON'T ASK ABOUT THIS</button>
          </div>
        </div>)}
    {undo && <p role="status" className="your-numbers-undo">{undo.line} <button type="button" className="chip" onClick={() => { const ok = undo.run(); setUndo(null); setError(ok ? null : "UNDO didn't save. Try again."); again(); onChanged(); }}>UNDO</button></p>}
    {error && <p role="alert">{error}</p>}
    {never.length > 0 && <>
      <p className="meta">Delta won't suggest:</p>
      <ul className="your-numbers-list">
        {never.map((id: YourNumberId) => <li key={id}><span>{yourNumberDef(id).label}</span>
          <button type="button" className="chip" aria-label={`Ask again about ${yourNumberDef(id).label}`} onClick={() => saved(askAgainTeachOffer(id))}>ASK AGAIN</button></li>)}
      </ul>
    </>}
    <label className="delta-suggests__switch">
      <input type="checkbox" checked={settings.on} onChange={(e) => saved(setTeachDefaultsOn(e.target.checked))} />
      Delta suggests changes after {TEACH_FIXES_NEEDED} of the same fix in {TEACH_WINDOW_DAYS} days
    </label>
  </section>;
}
