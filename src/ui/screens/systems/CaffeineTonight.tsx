import { useEffect, useState } from "react";
import { CAFFEINE_CHANGED, getCaffeineDayView, logCaffeine, removeCaffeine, retimeCaffeine, undoCaffeineRemoval, type CaffeineDayView } from "../../../application/caffeine";
import { ensureActiveDay } from "../../../application/commands";
import { getLoggableDays, type LoggableDay } from "../../../application/loggableDays";
import { describeError } from "../../errorMessage";
import { clock24 } from "../../formatTime";
import { CaffeineChips, CaffeineDrinksEditor } from "../../components/CaffeineDrinks";
import { LogTimeEditor } from "../../components/LogTimeEditor";
import "../../components/caffeineDrinks.css";

type Undo = { line: string; run: () => Promise<unknown> };

/**
 * GRAYSON-CAFFEINE-LOG-001: a lived day's drinks ("Tonight: Coffee 22:15 · Energy shot 02:10"), any day of the last
 * week, each with the log-time editor and REMOVE, both with UNDO. A drink after that night's cut-off says so in plain
 * words, a fact against his own setting, with no advice and no colour of alarm. The cut-off never changes from a log.
 */
export function CaffeineDays() {
  const [days, setDays] = useState<LoggableDay[]>([]);
  const [dayId, setDayId] = useState<string | null>(null);
  const [view, setView] = useState<CaffeineDayView | null>(null);
  const [reads, setReads] = useState(0);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void (async () => {
      const list = await getLoggableDays(new Date());
      const chosen = dayId && list.some((d) => d.id === dayId) ? dayId : list.find((d) => d.isToday)?.id ?? list[0]?.id ?? null;
      const next = chosen ? await getCaffeineDayView(chosen) : { drinks: [], cutoff: null };
      if (live) { setDays(list); setDayId(chosen); setView(next); }
    })().catch(() => { if (live) setView({ drinks: [], cutoff: null }); });
    const again = () => setReads((n) => n + 1);
    window.addEventListener(CAFFEINE_CHANGED, again);
    return () => { live = false; window.removeEventListener(CAFFEINE_CHANGED, again); };
  }, [reads, dayId]);
  const run = async (fn: () => Promise<Undo | null>) => {
    if (busy) return;
    setBusy(true); setError(null);
    try { setUndo(await fn()); setReads((n) => n + 1); }
    catch (cause) { setError(describeError(cause, "That couldn't be saved. Nothing changed.")); }
    finally { setBusy(false); }
  };
  if (!view) return null;
  const day = days.find((d) => d.id === dayId) ?? null;
  const cutoff = view.cutoff ? clock24(new Date(view.cutoff)) : null;
  const name = day ? (day.isToday ? "Tonight" : day.label) : "Tonight";
  return <div className="caffeine-days" data-caffeine-days>
    {days.length > 1 && <label className="caffeine-days__pick meta">Night
      <select className="input" value={dayId ?? ""} onChange={(e) => { setUndo(null); setDayId(e.target.value); }}>
        {days.map((d) => <option key={d.id} value={d.id}>{d.isToday ? "Tonight" : d.label}</option>)}
      </select>
    </label>}
    <p className="meta" style={{ margin: 0 }}>{view.drinks.length ? `${name}: ${view.drinks.map((d) => `${d.drink} ${clock24(new Date(d.at))}`).join(" · ")}` : `No drinks logged ${day && !day.isToday ? (day.label === "Yesterday" ? "yesterday" : `on ${day.label}`) : "tonight"}.`}</p>
    {view.drinks.length > 0 && day && <ul className="caffeine-day" aria-label={`${name}'s drinks`}>
      {view.drinks.map((d) => <li key={d.eventId}>
        <span>{d.drink}{d.afterCutoff && cutoff ? <span className="meta"> · after your {cutoff} cut-off</span> : null}</span>
        <LogTimeEditor dayId={d.dayId} dayStartedAt={day.startedAt} dayCreatedAt={day.createdAt} rootEventId={d.eventId} at={d.at} label={d.drink} disabled={busy}
          retime={async (at) => { const from = d.at; const moved = await retimeCaffeine(d.dayId, d.eventId, at); if (moved) setUndo({ line: `${d.drink} moved to ${clock24(new Date(at))}.`, run: () => retimeCaffeine(d.dayId, d.eventId, from) }); return moved; }}
          onSaved={() => setReads((n) => n + 1)} />
        <button type="button" className="btn-secondary" aria-label={`Remove ${d.drink} at ${clock24(new Date(d.at))}`} disabled={busy}
          onClick={() => void run(async () => { const voidId = await removeCaffeine(d.dayId, d.eventId); return { line: `${d.drink} removed.`, run: () => undoCaffeineRemoval(d.dayId, voidId) }; })}>REMOVE</button>
      </li>)}
    </ul>}
    {error && <p role="alert" className="meta">{error}</p>}
    {undo && <div role="status" className="caffeine-edit__undo"><p className="meta" style={{ margin: 0 }}>{undo.line}</p>
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run(async () => { await undo.run(); return null; })}>UNDO</button></div>}
  </div>;
}

/** ROUTE's caffeine card: the night's drinks, LOG A DRINK (now), and his drinks list with the LOG switch. */
export function CaffeineTonight() {
  const [picking, setPicking] = useState(false);
  const [note, setNote] = useState<Undo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const log = async (drink: string) => {
    if (busy) return;
    setBusy(true); setError(null);
    try { const day = await ensureActiveDay(); const id = await logCaffeine(day.id, drink); setPicking(false); setNote({ line: `${drink} recorded.`, run: () => removeCaffeine(day.id, id) }); }
    catch (cause) { setError(describeError(cause, "That couldn't be saved. Nothing changed.")); }
    finally { setBusy(false); }
  };
  return <div className="caffeine-tonight" data-caffeine-tonight style={{ marginTop: 8 }}>
    <CaffeineDays />
    {picking
      ? <><CaffeineChips disabled={busy} onPick={(drink) => void log(drink)} />
          <p className="meta" style={{ margin: 0 }}>Logs it now. For another time, use LOG › CAFFEINE.</p></>
      : <button type="button" className="btn-secondary" style={{ marginTop: 6 }} disabled={busy} onClick={() => setPicking(true)}>LOG A DRINK</button>}
    {error && <p role="alert" className="meta">{error}</p>}
    {note && <div role="status" className="caffeine-edit__undo"><p className="meta" style={{ margin: 0 }}>{note.line}</p>
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => { void note.run().then(() => setNote(null), (cause) => setError(describeError(cause, "UNDO didn't save."))); }}>UNDO</button></div>}
    <details className="caffeine-tonight__drinks">
      <summary>YOUR DRINKS</summary>
      <CaffeineDrinksEditor titled={false} />
    </details>
  </div>;
}
