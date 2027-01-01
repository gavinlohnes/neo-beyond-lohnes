import { TimeBox } from "../../components/TimeBox";
import { useEffect, useRef, useState } from "react";
import { closeHeadsUp, getHeadsUp } from "../../../application/headsUpQueries";
import type { HeadsUp } from "../../../application/headsUp";
import { clearNightPlan, clockOnLivedDay, commitNightPlan, draftNightPlan, getNightAnchors, getNightPlan, nextNightBlock, onOfferedNightPlan, takeOfferedNightPlan, undoNightPlan, type NightAnchors, type NightDraft } from "../../../application/nightPlan";
import { placeWords } from "../../../application/nightHistory";
import { livedDayDate } from "../../livedDay";
import { newId } from "../../../application/commands";
import {
  blockEndMs, blockStartMs, BLOCK_MAX_MINUTES, BLOCK_MIN_MINUTES, BLOCK_NAME_MAX, FLEXIBLE_BLOCK_KINDS, nightPlanProblem, nightRoom, sortBlocks,
  type NightBlock, type NightBlockKind, type NightPlan,
} from "../../../domain/nightPlan";
import { LogSheet } from "../../components/LogSheet";
import { captureCommitFeedback } from "../../feel/feedback";
import { describeError } from "../../errorMessage";
import { getPlanForItNow } from "../../../application/planForIt";
import "./tonightPlan.css";

/** GRAYSON-STANDING-ORDERS-001: each ended order is said once on this device. */
const ENDED_SAID_KEY = "beyond.standingOrders.endedSaid";
function unsaidEnded(ended: readonly { factId: string; until: string; line: string }[]): string[] {
  let said: string[] = [];
  try { said = JSON.parse(localStorage.getItem(ENDED_SAID_KEY) ?? "[]") as string[]; } catch { /* unreadable: say them again */ }
  const fresh = ended.filter((e) => !said.includes(`${e.factId}:${e.until}`));
  if (fresh.length) try { localStorage.setItem(ENDED_SAID_KEY, JSON.stringify([...said, ...fresh.map((e) => `${e.factId}:${e.until}`)].slice(-50))); } catch { /* private mode: said this time */ }
  return fresh.map((e) => e.line);
}

/**
 * GRAYSON-NIGHTPLAN-001 L7a, the 16:30 briefing (Night Loop piece 1; Gavin, 2026-12-28 "Build the Night Loop"). One
 * quiet line below NEXT: PLAN TONIGHT › opens a draft built from his own data; he changes any time, length or name,
 * adds or removes blocks, and ADD TO MY NIGHT stores it (UNDO for 10 s). Once added, the line is tonight's blocks with
 * the next one named and EDIT ›. No red on TODAY: the sheet's ADD TO MY NIGHT is its one filled action.
 */

export const NIGHT_PLAN_UNDO_MS = 10_000;
let pendingUndo: { dayId: string; eventId: string; words: string; until: number } | null = null;
const hhmm = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
// #1094 N7: "Last caffeine 00:00" read oddly; midnight says what it means.
const clockWords = (iso: string) => { const t = hhmm(Date.parse(iso)); return t === "00:00" ? "midnight" : t; };
const KIND_LABEL: Record<NightBlockKind, string> = { SHIFT: "Shift", TRAVEL: "Travel", GET_READY: "Get ready", SLEEP: "Sleep", NAP: "Nap", MEAL: "Meal", WORKOUT: "Workout", TASK: "Task", OTHER: "Other" };
const DEFAULT_MINUTES: Partial<Record<NightBlockKind, number>> = { MEAL: 30, WORKOUT: 60, NAP: 25, TASK: 30, OTHER: 15 };

/** "16:45" on the lived day that started at `dayStart` (review of #1102 (4): one reader, the application's). */
export const timeOnLivedDay = clockOnLivedDay;

export function TonightPlan({ dayId, now, refreshKey, busy, onChanged }: { dayId: string; now: Date; refreshKey: string | number; busy: boolean; onChanged?: () => void }) {
  const [plan, setPlan] = useState<NightPlan | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  // L7a part 2: Delta's card opens the sheet with its blocks (taken once; a stale offer is checked on save).
  const [offered, setOffered] = useState<NightPlan | null>(null);
  useEffect(() => {
    const take = () => { const p = takeOfferedNightPlan(); if (p && p.beyondDayId === dayId) { setOffered(p); setOpen(true); } };
    take();
    return onOfferedNightPlan(take);
  }, [dayId]);
  // Kept outside the component: TODAY may re-mount this line while it refreshes after the save.
  const [undo, setUndoState] = useState<{ eventId: string; words: string } | null>(() => (pendingUndo && pendingUndo.dayId === dayId && pendingUndo.until > Date.now() ? pendingUndo : null));
  const setUndo = (next: { eventId: string; words: string } | null) => { pendingUndo = next ? { ...next, dayId, until: Date.now() + NIGHT_PLAN_UNDO_MS } : null; setUndoState(next); };
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    void getNightPlan(dayId).then((s) => { if (live) setPlan(s.plan); }).catch(() => { if (live) setPlan(null); });
    return () => { live = false; };
  }, [dayId, refreshKey, tick]);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), Math.max(0, (pendingUndo?.until ?? Date.now() + NIGHT_PLAN_UNDO_MS) - Date.now()));
    return () => clearTimeout(t);
  }, [undo]);
  const changed = (next?: { eventId: string; words: string }) => { setUndo(next ?? null); setTick((n) => n + 1); onChanged?.(); };
  const takeBack = async () => {
    if (!undo) return;
    const acknowledge = captureCommitFeedback();
    if (await undoNightPlan(dayId, undo.eventId).catch(() => false)) acknowledge("LIGHT");
    changed();
  };
  if (plan === undefined) return null;
  const next = plan ? nextNightBlock(plan, now) : null;
  return <div className="tonight-plan" data-tonight-plan>
    <HeadsUpLine now={now} refreshKey={refreshKey} />
    <PlannedForIt now={now} />
    {plan ? <>
      <p className="cc-lbl tonight-plan__label">TONIGHT</p>
      {next && <p className="tonight-plan__next">Next: <strong>{next.name}</strong> at {hhmm(blockStartMs(next))}</p>}
      <ol className="tonight-plan__list" aria-label="Tonight's plan">
        {sortBlocks(plan.blocks).filter((b) => blockEndMs(b) > now.getTime() || b.kind === "SHIFT").map((b) =>
          <li key={b.id} className={`tonight-plan__row${b === next ? " tonight-plan__row--next" : ""}${b.fixed ? " tonight-plan__row--fixed" : ""}`}>
            <span className="tonight-plan__time">{hhmm(blockStartMs(b))}</span> <span>{b.name}</span>
          </li>)}
      </ol>
      <button type="button" className="btn-secondary tonight-plan__open" disabled={busy} onClick={() => setOpen(true)}>EDIT TONIGHT ›</button>
    </> : <button type="button" className="btn-secondary tonight-plan__open" disabled={busy} onClick={() => setOpen(true)}>PLAN TONIGHT ›</button>}
    {undo && <p role="status" className="tonight-plan__undo"><span>{undo.words}</span> <button type="button" className="btn-secondary" onClick={() => void takeBack()}>UNDO</button></p>}
    <NightPlanSheet open={open} saved={plan} offered={offered} onClose={() => { setOpen(false); setOffered(null); }} onSaved={(eventId, words) => { setOpen(false); setOffered(null); changed({ eventId, words }); }} />
  </div>;
}

/**
 * GRAYSON-HEADS-UP-001 (DN-4): at most one line of facts above tonight's plan, the nearest of three cases in the next 7
 * days, with the records behind it a tap away. GOT IT closes that item only. Amber, never red; nothing written.
 */
export function HeadsUpLine({ now, refreshKey }: { now: Date; refreshKey: string | number }) {
  const [item, setItem] = useState<HeadsUp | null>(null);
  useEffect(() => {
    let live = true;
    void getHeadsUp(now).then((h) => { if (live) setItem(h); }).catch(() => { if (live) setItem(null); });
    return () => { live = false; };
    // Once per minute is enough; `now` ticks every second on TODAY.
  }, [Math.floor(now.getTime() / 60_000), refreshKey]);
  if (!item) return null;
  return <div className="heads-up" data-heads-up={item.kind} role="note" aria-label="Heads-up">
    <details className="heads-up__records">
      <summary className="heads-up__line">{item.line}</summary>
      <ul className="meta">{item.records.map((r) => <li key={r}>{r}</li>)}</ul>
    </details>
    <button type="button" className="btn-secondary heads-up__got-it" onClick={() => { closeHeadsUp(item.key); setItem(null); }}>GOT IT</button>
  </div>;
}

interface Row extends NightBlock { /** The text in the time box while he types. */ timeText: string }
const toRow = (b: NightBlock): Row => ({ ...b, timeText: hhmm(blockStartMs(b)) });

/** GRAYSON-WEEKLY-REVIEW-V2-001 slice B: the notices he chose PLAN FOR IT on, word for word, this week only. */
function PlannedForIt({ now }: { now: Date }) {
  const items = getPlanForItNow(now);
  if (items.length === 0) return null;
  return <div className="planned-for-it" data-planned-for-it role="note" aria-label="You planned for it">
    <p className="cc-lbl">YOU PLANNED FOR IT · FROM LAST WEEK'S REVIEW</p>
    <ul>{items.map((p) => <li key={p.id}>{p.line}</li>)}</ul>
  </div>;
}

export function NightPlanSheet({ open, saved, offered = null, onClose, onSaved }: { open: boolean; saved: NightPlan | null; offered?: NightPlan | null; onClose: () => void; onSaved: (eventId: string, words: string) => void }) {
  const [anchors, setAnchors] = useState<NightAnchors | null | "ERROR">(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [contextKey, setContextKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [adding, setAdding] = useState<{ kind: NightBlockKind; name: string; time: string; minutes: string } | null>(null);
  /** GRAYSON-STANDING-ORDERS-001: what his orders did to this draft, in plain lines. */
  const [orderLines, setOrderLines] = useState<string[]>([]);
  /** GRAYSON-NIGHT-HISTORY-001: where the draft came from, and the like nights it used. */
  const [history, setHistory] = useState<NightDraft["history"] | null>(null);
  const opened = useRef(0);
  useEffect(() => {
    if (!open) return;
    const ticket = ++opened.current;
    setAnchors(null); setError(null); setClearing(false); setAdding(null); setOrderLines([]); setHistory(null);
    void (async () => {
      try {
        const a = await getNightAnchors();
        if (ticket !== opened.current) return;
        if (!a) { setAnchors("ERROR"); return; }
        // Delta's offer keeps the context it was made in, so a shift or sleep change since then reads as stale.
        if (offered) { setRows(sortBlocks(offered.blocks).map(toRow)); setContextKey(offered.contextKey); }
        else if (saved) { setRows(sortBlocks(saved.blocks).map(toRow)); setContextKey(a.contextKey); }
        else {
          const draft = await draftNightPlan(); if (ticket !== opened.current) return;
          setRows((draft?.plan.blocks ?? []).map(toRow)); setContextKey(a.contextKey);
          setOrderLines([...(draft?.leftOff ?? []), ...unsaidEnded(draft?.ended ?? [])]);
          setHistory(draft?.history ?? null);
        }
        setAnchors(a);
      } catch { if (ticket === opened.current) setAnchors("ERROR"); }
    })();
    // Opened once per open: a TODAY refresh (or coming back to the app) never resets his unsaved edits.
  }, [open]);

  const a = anchors && anchors !== "ERROR" ? anchors : null;
  const blocks = rows.map(({ timeText: _t, ...b }) => b);
  const plan: NightPlan | null = a ? { beyondDayId: a.beyondDayId, blocks, contextKey } : null;
  const problem = plan ? nightPlanProblem(plan) : null;
  const room = plan ? nightRoom(plan, new Date()) : null;
  // Travel and get ready stay against the shift on the card, as the save places them.
  const butt = (all: Row[]): Row[] => {
    const shift = all.find((r) => r.kind === "SHIFT");
    if (!shift) return all;
    const travel = all.find((r) => r.kind === "TRAVEL"), ready = all.find((r) => r.kind === "GET_READY");
    const travelStart = blockStartMs(shift) - (travel?.minutes ?? 0) * 60_000;
    return all.map((r) => {
      const start = r === travel ? travelStart : r === ready ? travelStart - r.minutes * 60_000 : null;
      return start === null ? r : { ...r, start: new Date(start).toISOString(), timeText: hhmm(start) };
    });
  };
  const edit = (id: string, change: Partial<Row>) => setRows((all) => butt(all.map((r) => (r.id === id ? { ...r, ...change, byHand: true, source: "your edit" } : r))));
  const setTime = (r: Row, text: string) => {
    const at = a ? timeOnLivedDay(text, a.dayStartedAt) : null;
    setRows((all) => all.map((x) => (x.id === r.id ? { ...x, timeText: text, ...(at ? { start: at, byHand: true as const, source: "your edit" } : {}) } : x)));
  };
  const setMinutes = (r: Row, text: string) => { const n = Number(text); if (Number.isInteger(n) && n >= BLOCK_MIN_MINUTES && n <= BLOCK_MAX_MINUTES) edit(r.id, { minutes: n }); };

  const save = async () => {
    if (!plan || problem || busy) return;
    const acknowledge = captureCommitFeedback();
    setBusy(true); setError(null);
    try {
      const { eventId } = await commitNightPlan(plan);
      acknowledge("HEAVY");
      onSaved(eventId, saved ? "Tonight's plan changed." : "Added to your night.");
    } catch (err) { setError(describeError(err, "Tonight's plan wasn't saved.")); }
    finally { setBusy(false); }
  };
  const clear = async () => {
    if (!a || busy) return;
    setBusy(true); setError(null);
    try { const done = await clearNightPlan(a.beyondDayId); if (done) onSaved(done.eventId, "Tonight's plan cleared."); else onClose(); }
    catch (err) { setError(describeError(err, "Tonight's plan wasn't cleared.")); }
    finally { setBusy(false); }
  };
  const add = () => {
    if (!adding || !a) return;
    const minutes = Number(adding.minutes), name = adding.name.trim();
    const start = timeOnLivedDay(adding.time, a.dayStartedAt);
    if (!start || !name || !Number.isInteger(minutes) || minutes < BLOCK_MIN_MINUTES || minutes > BLOCK_MAX_MINUTES) { setError(`Give it a name, a time and ${BLOCK_MIN_MINUTES} or more minutes.`); return; }
    setError(null);
    setRows((all) => sortBlocks([...all, { id: newId(), kind: adding.kind, name: name.slice(0, BLOCK_NAME_MAX), start, minutes, fixed: false, source: "your edit", byHand: true }]).map((b) => ({ ...b, timeText: hhmm(blockStartMs(b)) })));
    setAdding(null);
  };

  return <LogSheet open={open} title="TONIGHT'S PLAN" onClose={onClose} canClose={() => !busy}>
    {!open ? null : anchors === null ? <p role="status" className="meta">Reading tonight…</p>
      : anchors === "ERROR" || !a ? <p role="alert" className="meta">Start your day first; tonight's plan belongs to it.</p>
      : <div className="night-plan" data-night-plan>
        <p className="meta night-plan__intro">{offered ? "From what you told Delta, with your shift and sleep around it. Change anything, then add it to your night." : saved ? "Tonight as you added it. Change anything, then save." : "Drafted from your shift, your usual sleep and today's training. Change anything, then add it to your night."}</p>
        {history && (history.nights.length
          ? <details className="night-plan__history" data-night-history><summary className="meta">{history.line}</summary>
            <ul className="meta">{history.nights.map((n) => <li key={n.start}>{livedDayDate(n.start)} · {placeWords(n.position)} {history.work ? "night" : "night off"}</li>)}</ul></details>
          : <p className="meta night-plan__history" data-night-history>{history.line}</p>)}
        {a.caffeineAt && <p className="meta">Last caffeine {clockWords(a.caffeineAt)} (your sleep plan).</p>}
        {orderLines.map((line) => <p key={line} className="meta night-plan__order-line" data-order-line>{line}</p>)}
        <ol className="night-plan__blocks" aria-label="Blocks">
          {rows.map((r) => {
            const label = `${r.name}, ${KIND_LABEL[r.kind].toLowerCase()}`;
            const timeEditable = r.kind !== "SHIFT" && r.kind !== "TRAVEL" && r.kind !== "GET_READY";
            const lengthEditable = r.kind !== "SHIFT";
            return <li key={r.id} className={`night-plan__block night-plan__block--${r.kind.toLowerCase()}`} data-block={r.kind}>
              <div className="night-plan__head">
                <span className="night-plan__when">{hhmm(blockStartMs(r))}–{hhmm(blockEndMs(r))}</span>
                {r.fixed ? <span className="night-plan__name">{r.name}</span>
                  : <input className="night-plan__name-input" aria-label={`Name: ${label}`} value={r.name} maxLength={BLOCK_NAME_MAX} onChange={(e) => edit(r.id, { name: e.target.value })} />}
              </div>
              <p className={`meta night-plan__source${r.source.startsWith("per your order") ? " night-plan__source--order" : ""}`}>{KIND_LABEL[r.kind]}{r.kind === "SLEEP" ? " · locked: nothing is planned inside it" : ""} · {r.source}</p>
              <div className="night-plan__edit">
                {timeEditable && <label className="night-plan__field">Starts <TimeBox aria-label={`Start: ${label}`} value={r.timeText} onChange={(hhmm) => { if (hhmm) setTime(r, hhmm); }} /></label>}
                {lengthEditable && <label className="night-plan__field">Minutes <input type="number" inputMode="numeric" min={BLOCK_MIN_MINUTES} max={BLOCK_MAX_MINUTES} step={5} aria-label={`Minutes: ${label}`} defaultValue={r.minutes} onChange={(e) => setMinutes(r, e.target.value)} onBlur={(e) => { if (Number(e.target.value) !== r.minutes) e.target.value = String(r.minutes); }} /></label>}
                {!r.fixed && <button type="button" className="btn-secondary night-plan__remove" aria-label={`Remove ${r.name}`} onClick={() => setRows((all) => all.filter((x) => x.id !== r.id))}>REMOVE</button>}
              </div>
            </li>;
          })}
        </ol>
        {adding ? <div className="night-plan__add" role="group" aria-label="Add a block">
          <label className="night-plan__field">Kind <select value={adding.kind} onChange={(e) => { const kind = e.target.value as NightBlockKind; setAdding({ ...adding, kind, name: adding.name || KIND_LABEL[kind], minutes: String(DEFAULT_MINUTES[kind] ?? 30) }); }}>
            {FLEXIBLE_BLOCK_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </select></label>
          <label className="night-plan__field">Name <input value={adding.name} maxLength={BLOCK_NAME_MAX} onChange={(e) => setAdding({ ...adding, name: e.target.value })} /></label>
          <label className="night-plan__field">Starts <TimeBox value={adding.time} onChange={(hhmm) => setAdding({ ...adding, time: hhmm })} /></label>
          <label className="night-plan__field">Minutes <input type="number" inputMode="numeric" min={BLOCK_MIN_MINUTES} max={BLOCK_MAX_MINUTES} step={5} value={adding.minutes} onChange={(e) => setAdding({ ...adding, minutes: e.target.value })} /></label>
          <div className="night-plan__actions">
            <button type="button" className="btn-secondary" onClick={add}>ADD BLOCK</button>
            <button type="button" className="btn-secondary" onClick={() => setAdding(null)}>CANCEL</button>
          </div>
        </div> : <button type="button" className="btn-secondary night-plan__add-open" onClick={() => setAdding({ kind: "TASK", name: "", time: hhmm(Math.ceil(Date.now() / 300_000) * 300_000), minutes: "30" })}>+ ADD A BLOCK</button>}
        {problem && <p role="alert" className="meta meta--error">{problem}</p>}
        {!problem && room && room.overMinutes > 0 && <p className="night-plan__room" data-night-room>This is about {room.overMinutes} minutes more than tonight has before you leave. Remove or shorten a block, or add it as it is.</p>}
        {error && <p role="alert" className="meta meta--error">{error}</p>}
        {clearing ? <div className="night-plan__actions" role="group" aria-label="Clear tonight's plan">
          <p className="meta">Clear tonight's plan? Your shift and records stay as they are.</p>
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => void clear()}>CLEAR IT</button>
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => setClearing(false)}>KEEP IT</button>
        </div> : <div className="night-plan__actions">
          <button type="button" className="btn-primary" disabled={busy || !!problem} onClick={() => void save()}>{saved ? "SAVE CHANGES" : "ADD TO MY NIGHT"}</button>
          {saved && <button type="button" className="btn-secondary" disabled={busy} onClick={() => setClearing(true)}>CLEAR TONIGHT'S PLAN</button>}
        </div>}
        <p className="meta">Advice for tonight, nothing more: it never moves your shift, your sleep or your records, and nothing changes without your tap.</p>
      </div>}
  </LogSheet>;
}
