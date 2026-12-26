import { useEffect, useState } from "react";
import {
  getDayMarks, getEatingWindowView, liftOffToday, markEatingWindow, moveToday, presetLabel, resumeEatingWindow, saveMoveAsPlan, setDayMark, skipEatingWindowToday,
  undoDayMark, undoPauseChange, undoPlanChange, voidEatingWindowEvent, widenToday, windowFuelLine, TYPICAL_LABEL, WINDOW_KIND_LABEL, type EatingWindowView,
  type MealPrompt, type PastMarkUndo, type PauseUndo, type PlanUndo,
} from "../../../application/eatingWindow";
import { oneLength, opensFor } from "../../../domain/body/eatingPlan";
import { describeError } from "../../errorMessage";
import { TimeBox } from "../../components/TimeBox";
import { timeInLivedDay } from "../../../domain/body/drinks";
import { handPlanToPhone } from "../../bridgeHandoff";
import { BRIDGE_TAPS_EVENT, bridgeTapsNotice, clearBridgeTapsNotice } from "../../bridgeTaps";
import { getProteinFloor, type ProteinFloorView } from "../../../application/proteinFloor";
import { getFitsNow } from "../../../application/fitsNowQueries";
import type { FitsNow } from "../../../engine/fitsNow";

const clockOf = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
/** C4.8b: offers he waved off, on this device only (a convenience; losing it only means the offer comes back). */
const DISMISSED = "beyond.eating.dismissed.v1";
function readDismissed(): Set<string> {
  try { const raw = JSON.parse(localStorage.getItem(DISMISSED) ?? "[]") as unknown; return new Set(Array.isArray(raw) ? raw.filter((k): k is string => typeof k === "string") : []); } catch { return new Set(); }
}
function dismiss(prompt: MealPrompt) {
  try { localStorage.setItem(DISMISSED, JSON.stringify([...readDismissed(), `${prompt.kind}:${prompt.mealId}`].slice(-50))); } catch { /* offered again */ }
}
// FP-T9: a length, not a clock time ("16 h 05 m", never "16:05").
export const span = (minutes: number) => `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} m`;

/**
 * GRAYSON C4.8a: the Eating Window on TODAY, shown only once he has turned it on. Neutral: END FAST never asks why,
 * SKIP TODAY needs no excuse, every tap has UNDO, and the context line is labelled typical, not measured in him.
 */
/** FP-T10: what a refused fast time says, in his words. */
function markError(e: unknown): string {
  const msg = e instanceof Error ? e.message : "";
  if (msg.startsWith("EATING_MARK_STALE")) return "That time changed while you were here. Nothing changed; tap change again.";
  if (msg.startsWith("EATING_MARK_ORDER")) return "That's before the fast's last mark on this card, so it wouldn't change the fast. Nothing changed; pick a later time.";
  if (msg.startsWith("EATING_MARK_AHEAD")) return "That's later than now. Tonight's lived day runs 16:30 to 16:30, so a time before 16:30 counts as tomorrow morning; for an earlier day use YOU › Daily checks.";
  return describeError(e, "That didn't save. Nothing changed; try again.");
}

export function EatingWindowCard({ active, refreshKey, busy, onChanged }: { active: boolean; refreshKey: number; busy: boolean; onChanged?: (() => void) | undefined }) {
  const [view, setView] = useState<EatingWindowView | null>(null);
  const [reload, setReload] = useState(0);
  // Each of the card's own saves bumps reload; TODAY's WHAT'S NEXT TONIGHT re-reads the window's times on it.
  useEffect(() => { if (reload > 0) onChanged?.(); }, [reload]);
  const [undo, setUndo] = useState<{ id: string; label: string } | { pause: PauseUndo; label: string } | { plan: PlanUndo; label: string } | { mark: PastMarkUndo; label: string } | null>(null);
  // FP-T10: setting a fast's start or end by time. EARLIER (no mark replaced) or CHANGE (the shown mark replaced).
  const [timing, setTiming] = useState<{ boundary: "CLOSED" | "OPENED"; time: string; replaces: string | null } | null>(null);
  // FP-T10: the marks on today's lived day, so CHANGE is offered only for a time it can change here.
  const [todayMarks, setTodayMarks] = useState<ReadonlySet<string>>(new Set());
  // L16d · MOVE TODAY: the time he's picking, or null when closed.
  const [moving, setMoving] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // L16e: protein before and in the window, the meals that fit, and PROTEIN FIRST (this card only, not saved).
  const [floor, setFloor] = useState<ProteinFloorView | null>(null);
  const [fits, setFits] = useState<FitsNow | null>(null);
  const [proteinFirst, setProteinFirst] = useState(false);
  // L16f: what came in from Health Bridge's lock screen timer this visit, until his next tap here.
  // #827 review N6: taken from session storage as it's shown, so it isn't said again later in the same tab.
  const [tapsLine, setTapsLine] = useState<string | null>(() => { const line = bridgeTapsNotice(); clearBridgeTapsNotice(); return line; });
  useEffect(() => {
    const onTaps = () => { setTapsLine(bridgeTapsNotice()); clearBridgeTapsNotice(); setReload((n) => n + 1); };
    window.addEventListener(BRIDGE_TAPS_EVENT, onTaps);
    return () => window.removeEventListener(BRIDGE_TAPS_EVENT, onTaps);
  }, []);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const now = new Date();
    void getEatingWindowView(now, readDismissed()).then(async (v) => {
      if (cancelled) return;
      setView(v);
      const marks = v ? await getDayMarks(v.dayId).catch(() => []) : [];
      if (!cancelled) setTodayMarks(new Set(marks.map((m) => m.id)));
      const f = v ? await getProteinFloor(now, v).catch(() => null) : null;
      const meals = f && (f.phase === "BEFORE" || f.short) ? await getFitsNow(now, { beforeOpeningMinutes: f.leadIn, proteinFirst }).catch(() => null) : null;
      if (!cancelled) { setFloor(f); setFits(meals); }
    }, () => { if (!cancelled) { setView(null); setFloor(null); setFits(null); } });
    return () => { cancelled = true; };
  }, [active, refreshKey, reload, proteinFirst]);
  if (!view) return null;

  const act = async (run: () => Promise<string | void>, label: string | null) => {
    if (saving) return;
    setSaving(true); setError(null);
    if (tapsLine) setTapsLine(null);
    try { const id = await run(); setUndo(label && typeof id === "string" ? { id, label } : null); setReload((n) => n + 1); void handPlanToPhone(undefined, { onlyIfSentBefore: true }); }
    catch (e) { setError(describeError(e, "That didn't save. Nothing changed; try again.")); }
    finally { setSaving(false); }
  };
  const undoLast = async () => {
    if (!undo || saving) return;
    setSaving(true); setError(null);
    try {
      if ("id" in undo) await voidEatingWindowEvent(undo.id);
      else if ("mark" in undo) await undoDayMark(undo.mark);
      else if (!("plan" in undo ? await undoPlanChange(undo.plan) : await undoPauseChange(undo.pause))) throw new Error("It changed again since, so nothing was undone.");
      setUndo(null); setReload((n) => n + 1); void handPlanToPhone(undefined, { onlyIfSentBefore: true });
    } catch (e) { setError(describeError(e, "That didn't undo. Try again.")); }
    finally { setSaving(false); }
  };
  const { state, settings, prompt, fuel } = view;
  const fuelLine = fuel ? windowFuelLine(fuel, state) : null;
  const length = oneLength(settings);
  const plan = length !== null ? `${presetLabel(length)} PLAN` : "YOUR PLAN";
  const today = view.plan;
  const hoursWord = (h: number) => Number.isInteger(h) ? `${h}` : h.toFixed(1);
  const word = (b: "CLOSED" | "OPENED") => (b === "CLOSED" ? "Fast started" : "Fast ended");
  // FP-T10: "Started 21:30 · change". CHANGE moves that time; it's offered when the mark is on today's lived day.
  const sinceLine = (lead: string, since: string, boundary: "CLOSED" | "OPENED", markId: string) => <p className="bf-meta today-eating__since">
    {lead} {clockOf(since)}{todayMarks.has(markId) && timing === null && <>{" · "}<button type="button" className="today-eating__not today-eating__change"
      aria-label={`Change when the ${boundary === "CLOSED" ? "fast started" : "fast ended"}`} disabled={busy || saving}
      onClick={() => setTiming({ boundary, time: clockOf(since), replaces: markId })}>change</button></>}</p>;
  return (
    <section className="bf today-eating" aria-label="Eating window">
      <div className="today-eating__head">
        <h2 className="today-eating__label">EATING WINDOW</h2>
        <span className="bf-src">{plan}</span>
      </div>
      {state.kind === "FASTING" && <>
        <p className="today-eating__state">FAST IN PROGRESS <b>{span(state.elapsedMinutes)}</b></p>
        {sinceLine("Started", state.since, "CLOSED", state.markId)}
        <p className="bf-meta">{state.opensAt ? `Eating planned to open at ${state.opensAt}.` : "Your planned opening for today has passed."}</p>
        <p className="today-eating__context">{state.context} <em>{TYPICAL_LABEL}</em></p>
      </>}
      {state.kind === "OPEN" && <>
        <p className="today-eating__state">OPEN <b>{span(state.leftMinutes)} LEFT</b></p>
        {sinceLine("Fast ended", state.since, "OPENED", state.markId)}
        <p className="bf-meta">{state.leftMinutes > 0 ? `Window planned to close at ${state.closesAt}.` : `The planned ${hoursWord(today.hours)} hours are up. Close it when you're done.`}</p>
      </>}
      {fuelLine && <p className="bf-meta today-eating__fuel">{fuelLine}</p>}
      {/* L16e: the protein still to go before the window opens, and the floor rule's plain fact with its offers. */}
      {floor && (floor.opensLine || floor.short) && <div className="today-eating__protein" role="group" aria-label="Protein for today's window">
        {floor.opensLine && <p className="bf-meta">{floor.opensLine}</p>}
        {floor.short && <p className="bf-meta today-eating__floor">{floor.short.line}</p>}
        {fits?.kind === "LIST" && <ul className="today-eating__meals" aria-label={proteinFirst ? "Meals that fit, most protein first" : "Meals that fit"}>
          {fits.rows.map((row) => <li key={row.meal.id}><b>{row.meal.name}</b> <span className="bf-meta">{Math.round(row.meal.calories)} kcal · {Math.round(row.meal.proteinG)} g protein</span></li>)}
        </ul>}
        {floor.short && <div className="today-eating__acts">
          {floor.short.widen.map(({ extra, hours }) => <button key={extra} type="button" className="btn-secondary" disabled={busy || saving}
            onClick={() => void act(() => widenToday(extra), `Today's window is ${hours} hours now. Only today.`)}>WIDEN TODAY +{extra} H</button>)}
          {fits?.kind === "LIST" && fits.rows.length > 1 && <button type="button" className="btn-secondary" aria-pressed={proteinFirst} disabled={saving}
            onClick={() => setProteinFirst((on) => !on)}>{proteinFirst ? "USUAL ORDER" : "PROTEIN FIRST"}</button>}
        </div>}
      </div>}
      {/* C4.8b: what he logged, offered as a boundary; he decides. */}
      {prompt && <div className="today-eating__offer" role="group" aria-label="From your meal log">
        <p className="bf-meta">{prompt.kind === "END_AT" ? `You logged ${prompt.name} at ${clockOf(prompt.at)}, during this fast.` : `Last meal logged: ${prompt.name} at ${clockOf(prompt.at)}.`}</p>
        <div className="today-eating__acts">
          <button type="button" className="btn-secondary" disabled={busy || saving}
            onClick={() => void act(() => markEatingWindow(prompt.kind === "END_AT" ? "OPENED" : "CLOSED", prompt.at), prompt.kind === "END_AT" ? `Fast ended at ${clockOf(prompt.at)}.` : `Fast started at ${clockOf(prompt.at)}.`)}>
            {prompt.kind === "END_AT" ? `END FAST AT ${clockOf(prompt.at)}` : `FAST FROM ${clockOf(prompt.at)}`}</button>
          <button type="button" className="today-eating__not" disabled={saving} onClick={() => { dismiss(prompt); setReload((n) => n + 1); }}>NOT NOW</button>
        </div>
      </div>}
      {state.kind === "PLANNED" && <p className="bf-meta" title={WINDOW_KIND_LABEL[view.kind]}>Today's plan: eat {state.opensAt}–{state.closesAt}.</p>}
      {state.kind === "SKIPPED" && <p className="bf-meta">Skipped for today. Back tomorrow.</p>}
      {state.kind === "PAUSED" && <p className="bf-meta">{state.line} No timer and no window alerts. Your plan is kept as it is.</p>}
      {/* L16d: a lift day opens around the workout; he can turn it off for today. */}
      {state.kind !== "PAUSED" && today.liftLine && <p className="bf-meta today-eating__lift">{today.liftLine}
        {today.liftApplied && <>{" "}<button type="button" className="today-eating__not" disabled={busy || saving}
          onClick={() => void act(liftOffToday, "Lift day rule off for today.")}>NOT TODAY</button></>}</p>}
      {/* L16d: MOVE TODAY moves only today's window; SAVE AS MY PLAN keeps it for this kind of day. No guilt wording. */}
      {state.kind !== "PAUSED" && state.kind !== "SKIPPED" && today.source === "MOVED" && today.opensAt !== opensFor(settings, view.kind) && <p className="bf-meta today-eating__moved">Moved for today: opens {today.opensAt}.{" "}
        <button type="button" className="btn-secondary" disabled={busy || saving}
          onClick={() => void (async () => {
            if (saving) return;
            setSaving(true); setError(null);
            try { const plan = await saveMoveAsPlan(view.kind, today.opensAt); setUndo({ plan, label: `Saved to your plan: ${WINDOW_KIND_LABEL[view.kind]} opens at ${today.opensAt}.` }); setReload((n) => n + 1); }
            catch (e) { setError(describeError(e, "That didn't save. Nothing changed; try again.")); }
            finally { setSaving(false); }
          })()}>SAVE AS MY PLAN</button>{" "}
        <button type="button" className="today-eating__not" disabled={busy || saving}
          onClick={() => void act(async () => { for (const id of today.adjustmentIds) await voidEatingWindowEvent(id); }, null)}>BACK TO PLAN</button></p>}
      {moving !== null && <div className="today-eating__move" role="group" aria-label="Move today's window">
        <label className="today-eating__field">Today it opens at
          {/* P-TIME FP-T1: the shared 24-hour box he types four digits into, as on YOU's shot and weigh-in times. */}
          <TimeBox className="" value={moving} onChange={setMoving} /></label>
        <p className="bf-meta">Only today moves. Your plan stays as it is.</p>
        <div className="today-eating__acts">
          <button type="button" className="btn-secondary" disabled={busy || saving || !moving}
            onClick={() => void act(async () => { const id = await moveToday(moving); setMoving(null); return id; }, `Today's window opens at ${moving}.`)}>MOVE TODAY</button>
          <button type="button" className="today-eating__not" onClick={() => setMoving(null)}>CANCEL</button>
        </div>
      </div>}
      {timing !== null && <div className="today-eating__move" role="group" aria-label={timing.replaces ? `Change when the ${timing.boundary === "CLOSED" ? "fast started" : "fast ended"}` : timing.boundary === "CLOSED" ? "Start fast earlier" : "End fast earlier"}>
        <label className="today-eating__field">{word(timing.boundary)} at
          <TimeBox className="" value={timing.time} onChange={(hhmm) => setTiming({ ...timing, time: hhmm })} /></label>
        <p className="bf-meta">Placed in tonight's lived day (16:30 to 16:30), never later than now.</p>
        <div className="today-eating__acts">
          <button type="button" className="btn-secondary" disabled={busy || saving || !timing.time}
            onClick={() => void (async () => {
              if (saving) return;
              setSaving(true); setError(null);
              if (tapsLine) setTapsLine(null);
              try {
                // #869 review: a Health Bridge tap can change the shown mark while the form is open; don't void the wrong one.
                if (timing.replaces && !((state.kind === "FASTING" || state.kind === "OPEN") && state.markId === timing.replaces)) {
                  setTiming(null); throw new Error("EATING_MARK_STALE");
                }
                // #869 review: the time has to land after the day's last other mark, or the card wouldn't show it (a fast
                // "ended" before it started). Checked before writing, as instants: the time is placed in the lived day as
                // setDayMark places it, and a day opened early can hold marks from before 16:30.
                const before = (await getDayMarks(view.dayId)).filter((m) => m.id !== timing.replaces);
                const last = before[before.length - 1];
                const placed = timeInLivedDay(view.date, timing.time);
                if (last && placed && placed.getTime() < Date.parse(last.at)) throw new Error("EATING_MARK_ORDER");
                const mark = await setDayMark(view.dayId, timing.boundary, timing.time, timing.replaces);
                // Backstop: if it still isn't the newest (a mark placed differently), put the day back, close the form and
                // reload so a retry starts from what's saved.
                const after = await getDayMarks(view.dayId);
                if (after.length > 0 && after[after.length - 1]?.id !== mark.addedId) {
                  await undoDayMark(mark); setTiming(null); setReload((n) => n + 1); throw new Error("EATING_MARK_ORDER");
                }
                setUndo({ mark, label: `${word(timing.boundary)} at ${timing.time}.` }); setTiming(null); setReload((n) => n + 1);
                void handPlanToPhone(undefined, { onlyIfSentBefore: true });
              } catch (e) { setError(markError(e)); }
              finally { setSaving(false); }
            })()}>SAVE TIME</button>
          <button type="button" className="today-eating__not" onClick={() => setTiming(null)}>CANCEL</button>
        </div>
      </div>}
      <div className="today-eating__acts">
        {/* FP-T11: one name for the fast button (START FAST, open window or not), and it is the main button, on its own
            line above MOVE TODAY and SKIP TODAY. Not red: TODAY keeps one red. */}
        {state.kind === "FASTING" && <button type="button" className="btn-secondary today-eating__main" disabled={busy || saving} onClick={() => void act(() => markEatingWindow("OPENED"), "Fast ended.")}>END FAST</button>}
        {(state.kind === "OPEN" || state.kind === "PLANNED") && <button type="button" className="btn-secondary today-eating__main" disabled={busy || saving} onClick={() => void act(() => markEatingWindow("CLOSED"), "Fast started.")}>START FAST</button>}
        {/* FP-T10: EARLIER, for a fast that started or ended before he got to the phone. */}
        {(state.kind === "FASTING" || state.kind === "OPEN" || state.kind === "PLANNED") && timing === null && <button type="button" className="btn-secondary" disabled={busy || saving}
          aria-label={state.kind === "FASTING" ? "End fast earlier" : "Start fast earlier"}
          onClick={() => setTiming({ boundary: state.kind === "FASTING" ? "OPENED" : "CLOSED", time: "", replaces: null })}>EARLIER</button>}
        {(state.kind === "PLANNED" || state.kind === "FASTING") && moving === null && <button type="button" className="btn-secondary" disabled={busy || saving} onClick={() => setMoving(today.opensAt)}>MOVE TODAY</button>}
        {state.kind !== "SKIPPED" && state.kind !== "PAUSED" && <button type="button" className="btn-secondary" disabled={busy || saving} onClick={() => void act(skipEatingWindowToday, "Skipped for today.")}>SKIP TODAY</button>}
        {state.kind === "SKIPPED" && <button type="button" className="btn-secondary" disabled={busy || saving} onClick={() => void act(() => voidEatingWindowEvent(state.skipId), null)}>UNDO SKIP</button>}
        {state.kind === "PAUSED" && <button type="button" className="btn-secondary" disabled={busy || saving}
          onClick={() => void (async () => { setSaving(true); setError(null); try { const pause = await resumeEatingWindow(); setUndo({ pause, label: "Resumed. Your plan is back exactly as it was." }); setReload((n) => n + 1); } catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); } finally { setSaving(false); } })()}>RESUME</button>}
      </div>
      {undo && undo.label && <p className="today-eating__undo" role="status">{undo.label} <button type="button" className="btn-secondary" disabled={saving} onClick={() => void undoLast()}>UNDO</button></p>}
      {tapsLine && <p className="meta today-eating__taps" role="status">{tapsLine}</p>}
      {error && <p className="meta" role="alert">{error}</p>}
    </section>
  );
}
