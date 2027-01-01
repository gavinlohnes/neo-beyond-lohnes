import { useEffect, useState } from "react";
import { CAFFEINE_CHANGED, getCaffeineDayView, logCaffeine, removeCaffeine, undoCaffeineRemoval, type CaffeineDayView } from "../../../application/caffeine";
import { ensureActiveDay, retimeLog } from "../../../application/commands";
import { getActiveDay } from "../../../application/queries";
import { describeError } from "../../errorMessage";
import { clock24 } from "../../formatTime";
import { CaffeineChips } from "../../components/CaffeineDrinks";
import "../../components/caffeineDrinks.css";

/**
 * GRAYSON-CAFFEINE-LOG-001 on ROUTE's caffeine card: tonight's drinks ("Coffee 22:15 · Energy shot 02:10"), LOG A DRINK,
 * and each drink's time fix and removal with UNDO. A drink after that night's cut-off says so in plain words, a fact
 * against his own setting, with no advice and no colour of alarm. The cut-off never changes from a log.
 */
export function CaffeineTonight() {
  const [dayId, setDayId] = useState<string | null>(null);
  const [view, setView] = useState<CaffeineDayView | null>(null);
  const [reads, setReads] = useState(0);
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState<{ eventId: string; hhmm: string } | null>(null);
  const [undo, setUndo] = useState<{ line: string; run: () => Promise<unknown> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void (async () => {
      const day = await getActiveDay();
      const next = day ? await getCaffeineDayView(day.id) : { drinks: [], cutoff: null };
      if (live) { setDayId(day?.id ?? null); setView(next); }
    })().catch(() => { if (live) setView({ drinks: [], cutoff: null }); });
    const again = () => setReads((n) => n + 1);
    window.addEventListener(CAFFEINE_CHANGED, again);
    return () => { live = false; window.removeEventListener(CAFFEINE_CHANGED, again); };
  }, [reads]);
  const run = async (fn: () => Promise<{ line: string; run: () => Promise<unknown> } | null>) => {
    if (busy) return;
    setBusy(true); setError(null);
    try { setUndo(await fn()); setReads((n) => n + 1); }
    catch (cause) { setError(describeError(cause, "That couldn't be saved. Nothing changed.")); }
    finally { setBusy(false); }
  };
  if (!view) return null;
  const cutoff = view.cutoff ? clock24(new Date(view.cutoff)) : null;
  return <div className="caffeine-tonight" data-caffeine-tonight style={{ marginTop: 8 }}>
    <p className="meta" style={{ margin: 0 }}>{view.drinks.length ? `Tonight: ${view.drinks.map((d) => `${d.drink} ${clock24(new Date(d.at))}`).join(" · ")}` : "No drinks logged tonight."}</p>
    {view.drinks.length > 0 && <ul className="caffeine-day" aria-label="Tonight's drinks">
      {view.drinks.map((d) => <li key={d.eventId}>
        {editing?.eventId === d.eventId
          ? <form onSubmit={(e) => { e.preventDefault(); const to = editing.hhmm; void run(async () => {
              const at = new Date(d.at); const [h, m] = to.split(":").map(Number); at.setHours(h!, m!, 0, 0);
              if (at.getTime() < Date.parse(d.at) - 12 * 3600_000) at.setDate(at.getDate() + 1);
              if (at.getTime() > Date.parse(d.at) + 12 * 3600_000) at.setDate(at.getDate() - 1);
              const from = d.at;
              await retimeLog(d.dayId, d.eventId, at.toISOString());
              setEditing(null);
              return { line: `${d.drink} moved to ${to}.`, run: () => retimeLog(d.dayId, d.eventId, from) };
            }); }} style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              <input className="input" type="time" aria-label={`New time for ${d.drink}`} value={editing.hhmm} onChange={(e) => setEditing({ eventId: d.eventId, hhmm: e.target.value })} style={{ width: "auto" }} />
              <button type="submit" className="btn-secondary" disabled={busy || !editing.hhmm}>SAVE</button>
              <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>CANCEL</button>
            </form>
          : <>
              <span>{d.drink} {clock24(new Date(d.at))}{d.afterCutoff && cutoff ? <span className="meta"> · after your {cutoff} cut-off</span> : null}</span>
              <button type="button" className="btn-secondary" aria-label={`Change the time of ${d.drink} at ${clock24(new Date(d.at))}`} disabled={busy} onClick={() => setEditing({ eventId: d.eventId, hhmm: clock24(new Date(d.at)) })}>TIME</button>
              <button type="button" className="btn-secondary" aria-label={`Remove ${d.drink} at ${clock24(new Date(d.at))}`} disabled={busy}
                onClick={() => void run(async () => { const voidId = await removeCaffeine(d.dayId, d.eventId); return { line: `${d.drink} removed.`, run: () => undoCaffeineRemoval(d.dayId, voidId) }; })}>REMOVE</button>
            </>}
      </li>)}
    </ul>}
    {picking
      ? <><CaffeineChips disabled={busy} onPick={(drink) => void run(async () => { const day = dayId ? { id: dayId } : await ensureActiveDay(); const id = await logCaffeine(day.id, drink); setPicking(false); return { line: `${drink} recorded.`, run: () => removeCaffeine(day.id, id) }; })} />
          <p className="meta" style={{ margin: 0 }}>Logs it now. For another time, use LOG › CAFFEINE.</p></>
      : <button type="button" className="btn-secondary" style={{ marginTop: 6 }} disabled={busy} onClick={() => setPicking(true)}>LOG A DRINK</button>}
    {error && <p role="alert" className="meta">{error}</p>}
    {undo && <div role="status" className="caffeine-edit__undo"><p className="meta" style={{ margin: 0 }}>{undo.line}</p>
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run(async () => { await undo.run(); return null; })}>UNDO</button></div>}
  </div>;
}
