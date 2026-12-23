import { getRecordedHealthDay } from "../../application/healthRecordQueries";
import { checkLogTime } from "../../application/logTimes";
import { HoldButton } from "./HoldButton";
import { useEffect, useRef, useState } from "react";
import { correctLogEntry, getDayLogEntry, moveLogEntry, removeLogEntry, type DayLogEntry } from "../../application/logEntries";
import { entrySourceLabel } from "../../application/mealSourceCopy";
import { LogSheet } from "./LogSheet";
import { LogTimeEditor } from "./LogTimeEditor";
import { describeError } from "../errorMessage";
import { captureCommitFeedback } from "../feel/feedback";
import { putBackLogEntry } from "../../application/logVoidCommands";
import { FIX_UNDO_MS, useUndoWindow } from "../hooks/useUndoWindow";
import { archiveSavedMeal, bringBackSavedMeal, createSavedMeal } from "../../application/nutritionCommands";
import { getPutAwaySavedMeals, getSavedMeals } from "../../application/nutritionQueries";
import "./logEntrySheet.css";

/**
 * TIMELINE-EDIT-001 (Gavin, 2026-11-15: "Approved."): one logged meal, water or protein entry, opened from TODAY's
 * timeline or the food diary, with the fixes the app already had: CHANGE TIME, EDIT AMOUNT and REMOVE. Each writes the
 * existing append-only fact, so HISTORY keeps the original beside the change.
 * GRAYSON-FIX-UNDO-001 (Gavin, 2026-11-24 02:02 CT): REMOVE acts on one tap, with no "Remove …?" step, and a removal
 * or an amount fix shows UNDO for FIX_UNDO_MS. UNDO after a removal puts the entry back (LOG_VOID_UNDONE); UNDO after
 * a fix saves the amount from before it as one more correction in the same chain.
 */
export interface LogEntryTarget { beyondDayId: string; rootEventId: string; dayCreatedAt?: string | undefined }
const r = (n: number | undefined) => Math.round((n ?? 0) * 10) / 10;

function describeAmount(e: DayLogEntry): string {
  if (e.kind === "WATER") return `${r(e.oz)} oz`;
  if (e.kind === "PROTEIN") return `${r(e.grams)} g protein`;
  return `${Math.round(e.calories ?? 0).toLocaleString("en-US")} kcal · ${r(e.proteinG)} g protein · ${r(e.carbsG)} g carbs · ${r(e.fatG)} g fat`;
}
/** P-FUEL FP-M1 (his pick): one tap scales the whole meal, as first logged. ½ is "Ate half", 2 is "Double". */
const SERVINGS = [[0.5, "Ate half", "Ate half, ½ serving"], [1, "1", "1 serving"], [1.5, "1½", "1½ servings"], [2, "Double", "Double, 2 servings"]] as const;
const MACROS = ["calories", "proteinG", "carbsG", "fatG"] as const;
function scaled(original: NonNullable<DayLogEntry["original"]>, factor: number): Record<(typeof MACROS)[number], number> {
  return { calories: r(original.calories * factor), proteinG: r(original.proteinG * factor), carbsG: r(original.carbsG * factor), fatG: r(original.fatG * factor) };
}
const FIELDS = { MEAL: [["calories", "Calories (kcal)"], ["proteinG", "Protein (g)"], ["carbsG", "Carbs (g)"], ["fatG", "Fat (g)"]], WATER: [["oz", "Water (oz)"]], PROTEIN: [["grams", "Protein (g)"]] } as const;
type Field = (typeof FIELDS)[keyof typeof FIELDS][number][0];

export function LogEntrySheet({ target, onClose, onChanged, pastDay = false, holdRemove = pastDay, onBusyChange, returnFocusTo }: {
  target: LogEntryTarget | null; onClose: () => void; onChanged: () => void | Promise<void>;
  pastDay?: boolean; holdRemove?: boolean; onBusyChange?: ((busy: boolean) => void) | undefined; returnFocusTo?: () => HTMLElement | null;
}) {
  const [entry, setEntry] = useState<DayLogEntry | null | "MISSING" | "ERROR">(null);
  const [mode, setMode] = useState<"VIEW" | "AMOUNT" | "NAME" | "REMOVED">("VIEW");
  const [undo, setUndo] = useUndoWindow<{ kind: "REMOVED" } | { kind: "FIXED"; before: Record<string, number>; afterHead?: string | undefined } | { kind: "TIME"; before: string; after: string } | { kind: "RENAMED"; before: string; afterHead?: string | undefined } | { kind: "SAVED_MEAL"; savedMealId: string }>(FIX_UNDO_MS);
  // P-FUEL FP-M10: a one-off meal (quick add, search, voice) can be kept for next time from here. null while unknown.
  const [inSavedMeals, setInSavedMeals] = useState<boolean | null>(null);
  // GRAYSON-MEAL-LOOKUP-001 default 12: a logged meal's name can be changed after the fact.
  const [name, setName] = useState("");
  const [values, setValues] = useState<Partial<Record<Field, string>>>({});
  const [busy, setBusyState] = useState(false);
  function setBusy(next: boolean) {
    onBusyChange?.(next);
    setBusyState(next);
  }
  // The REMOVE button leaves with the entry, so keyboard focus moves to UNDO rather than falling to the page.
  const undoRef = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [timeUnavailable, setTimeUnavailable] = useState(false);
  const [timeBusy, setTimeBusy] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const load = async (t: LogEntryTarget) => {
    try { setEntry((await getDayLogEntry(t.beyondDayId, t.rootEventId)) ?? "MISSING"); } catch { setEntry("ERROR"); }
  };
  useEffect(() => {
    setEntry(null); setTimeUnavailable(false); setMode("VIEW"); setError(null); setSaved(null); setUndo(null);
    if (target) void load(target);
  }, [target?.beyondDayId, target?.rootEventId]);

  const e = entry && entry !== "MISSING" && entry !== "ERROR" ? entry : null;
  const oneOffName = e?.kind === "MEAL" && !e.savedMealId ? e.name : null;
  useEffect(() => {
    if (!oneOffName) { setInSavedMeals(null); return; }
    let live = true;
    void getSavedMeals().then((meals) => { if (live) setInSavedMeals(meals.some((m) => m.name.trim().toLowerCase() === oneOffName.trim().toLowerCase())); },
      () => { if (live) setInSavedMeals(null); });
    return () => { live = false; };
  }, [oneOffName]);
  const saveForNextTime = async () => {
    if (!e || e.kind !== "MEAL" || e.savedMealId || busy || timeBusy) return;
    const acknowledge = captureCommitFeedback();
    setBusy(true); setError(null); setSaved(null);
    try {
      const amounts = { calories: r(e.calories), proteinG: r(e.proteinG), carbsG: r(e.carbsG), fatG: r(e.fatG) };
      // #910 review note 2: save → UNDO → save brings the put-away copy back rather than making a second of one name.
      const away = (await getPutAwaySavedMeals()).find((m) => m.name.trim().toLowerCase() === e.name.trim().toLowerCase()
        && m.calories === amounts.calories && m.proteinG === amounts.proteinG && m.carbsG === amounts.carbsG && m.fatG === amounts.fatG);
      // #910 review note 1 (MEAL-LOOKUP-001 item 7): unchanged numbers keep their source and record id; numbers he
      // changed are his own, so the saved meal has no source.
      const edited = !!e.original && (["calories", "proteinG", "carbsG", "fatG"] as const).some((k) => r(e.original![k]) !== amounts[k]);
      const meal = away && await bringBackSavedMeal(away.id) ? away
        : await createSavedMeal({ name: e.name, ...amounts, ...(e.source && !edited ? { source: e.source, ...(e.sourceId ? { sourceId: e.sourceId } : {}) } : {}) });
      acknowledge("LIGHT"); setInSavedMeals(true);
      setUndo({ kind: "SAVED_MEAL", savedMealId: meal.id });
      await changed(`Saved for next time as ${meal.name}, with these amounts. It's in My meals.`);
    }
    catch (err) { setError(describeError(err, "It wasn't saved. Nothing changed.")); }
    finally { setBusy(false); }
  };
  const changed = async (message: string) => { setSaved(message); if (target) await load(target); await onChanged(); };
  const startAmount = () => {
    if (!e) return;
    setValues(Object.fromEntries(FIELDS[e.kind].map(([k]) => [k, String(r(e[k as keyof DayLogEntry] as number | undefined))])));
    setError(null); setSaved(null); setMode("AMOUNT");
  };
  const saveAmount = async () => {
    if (!e || busy || timeBusy) return;
    // FP-M3: `Number("")` is 0, so an emptied box would save 0. A blank box is missing, not zero.
    const raw = FIELDS[e.kind].map(([k]) => [k, (values[k as Field] ?? "").trim()] as const);
    if (raw.some(([, text]) => text === "")) {
      setError(e.kind === "MEAL" ? "Fill in every box. Use 0 for none." : "Enter an amount above 0. To take it out, use REMOVE."); return;
    }
    const parsed = Object.fromEntries(raw.map(([k, text]) => [k, Number(text)]));
    if (Object.values(parsed).some((n) => !Number.isFinite(n) || n < 0) || (e.kind !== "MEAL" && Object.values(parsed).some((n) => n <= 0))) {
      setError(e.kind === "MEAL" ? "Enter numbers of 0 or more." : "Enter an amount above 0. To take it out, use REMOVE."); return;
    }
    const acknowledge = captureCommitFeedback();
    setBusy(true); setError(null);
    const before = Object.fromEntries(FIELDS[e.kind].map(([k]) => [k, e[k as keyof DayLogEntry] as number]));
    try {
      const current = pastDay ? await getDayLogEntry(e.beyondDayId, e.rootEventId) : e;
      if (!current || current.headEventId !== e.headEventId) throw new Error("This amount changed. Reopen the entry to see the latest value.");
      await correctLogEntry(current, parsed); acknowledge("LIGHT"); setMode("VIEW");
      const afterHead = pastDay ? (await getDayLogEntry(e.beyondDayId, e.rootEventId))?.headEventId : undefined;
      setUndo({ kind: "FIXED", before, afterHead });
      await changed("Amount corrected. The original stays in HISTORY.");
    }
    catch (err) { setError(describeError(err, "The amount was not changed.")); }
    finally { setBusy(false); }
  };
  const saveServings = async (factor: number, word: string) => {
    if (!e || e.kind !== "MEAL" || !e.original || busy || timeBusy) return;
    const next = scaled(e.original, factor);
    if (MACROS.every((k) => r(e[k]) === r(next[k]))) return;
    const acknowledge = captureCommitFeedback();
    setBusy(true); setError(null); setSaved(null);
    const before = Object.fromEntries(MACROS.map((k) => [k, e[k] as number]));
    try {
      const current = pastDay ? await getDayLogEntry(e.beyondDayId, e.rootEventId) : e;
      if (!current || current.headEventId !== e.headEventId) throw new Error("This amount changed. Reopen the entry to see the latest value.");
      await correctLogEntry(current, next); acknowledge("LIGHT");
      const afterHead = pastDay ? (await getDayLogEntry(e.beyondDayId, e.rootEventId))?.headEventId : undefined;
      setUndo({ kind: "FIXED", before, afterHead });
      await changed(`${word}: ${Math.round(next.calories).toLocaleString("en-US")} kcal, ${next.proteinG} g protein. The original stays in HISTORY.`);
    }
    catch (err) { setError(describeError(err, "The amount was not changed.")); }
    finally { setBusy(false); }
  };
  const startName = () => { if (!e) return; setName(e.name); setError(null); setSaved(null); setMode("NAME"); };
  const saveName = async () => {
    if (!e || busy || timeBusy) return;
    const next = name.trim();
    if (!next) { setError("Give the meal a name."); return; }
    if (next === e.name) { setMode("VIEW"); return; }
    const acknowledge = captureCommitFeedback();
    setBusy(true); setError(null);
    try {
      // Like an amount fix (L9a): on a past day, re-read first and refuse a meal changed since the sheet opened.
      const current = pastDay ? await getDayLogEntry(e.beyondDayId, e.rootEventId) : e;
      if (!current || current.headEventId !== e.headEventId) throw new Error("This meal changed. Reopen the entry to see the latest.");
      await correctLogEntry(current, { name: next }); acknowledge("LIGHT"); setMode("VIEW");
      const afterHead = pastDay ? (await getDayLogEntry(e.beyondDayId, e.rootEventId))?.headEventId : undefined;
      setUndo({ kind: "RENAMED", before: e.name, afterHead });
      await changed("Renamed. The saved meal keeps its own name; the original stays in HISTORY.");
    }
    catch (err) { setError(describeError(err, "The name was not changed.")); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!e || busy || timeBusy) return;
    const acknowledge = captureCommitFeedback();
    setBusy(true); setError(null);
    try {
      const removed = await removeLogEntry(e);
      if (pastDay && !removed) throw new Error("This entry was already removed.");
      acknowledge("HEAVY"); setMode("REMOVED"); setUndo({ kind: "REMOVED" }); await onChanged(); }
    catch (err) { setError(describeError(err, "It was not removed.")); }
    finally { setBusy(false); }
  };

  async function retimePast(at: string) {
    if (!e) return false;
    // The canonical command cannot restore an original time outside its day. Keep those records editable
    // for amount and removal while avoiding a time change we could not undo.
    setTimeBusy(true);
    try {
      const day = await getRecordedHealthDay(e.beyondDayId);
      if (!day) throw new Error("This recorded day is unavailable.");
      try { checkLogTime(day.startedAt, e.at, day.createdAt); }
      catch { setTimeUnavailable(true); throw new Error("This time is outside its recorded day, so it can't be changed with Undo."); }
      const current = await getDayLogEntry(e.beyondDayId, e.rootEventId);
      if (!current || Date.parse(current.at) !== Date.parse(e.at)) throw new Error("This time changed. Reopen the entry to see the latest time.");
      const moved = await moveLogEntry(current, at);
      if (moved) {
        setUndo({ kind: "TIME", before: e.at, after: at });
        await changed("Time changed. The original stays in HISTORY.");
      }
      return moved;
    } finally { setTimeBusy(false); }
  }
  const undoLast = async () => {
    if (!undo || busy || timeBusy || !target) return;
    const acknowledge = captureCommitFeedback();
    setBusy(true); setError(null);
    try {
      if (undo.kind === "SAVED_MEAL") {
        // L18c's one way to take a saved meal off the list: put away (BRING BACK is in My meals).
        await archiveSavedMeal(undo.savedMealId);
        setUndo(null); setInSavedMeals(false); acknowledge("LIGHT");
        await changed("Not saved. It's put away; BRING BACK is in My meals.");
      } else if (undo.kind === "REMOVED") {
        await putBackLogEntry(target.rootEventId);
        setMode("VIEW"); setUndo(null); acknowledge("LIGHT");
        await changed("Put back. HISTORY shows the removal and the put-back.");
      } else {
        const current = await getDayLogEntry(target.beyondDayId, target.rootEventId);
        if (!current) throw new Error("LOG_NOT_FOUND: this entry was removed or can't be found.");
        if (undo.kind === "TIME") {
          if (Date.parse(current.at) !== Date.parse(undo.after)) throw new Error("This time has changed again.");
          await moveLogEntry(current, undo.before);
        } else if (undo.kind === "RENAMED") {
          if (pastDay && current.headEventId !== undo.afterHead) throw new Error("This name changed again.");
          await correctLogEntry(current, { name: undo.before });
        } else {
          if (pastDay && current.headEventId !== undo.afterHead) throw new Error("This amount changed again.");
          await correctLogEntry(current, undo.before);
        }
        setUndo(null); acknowledge("LIGHT");
        await changed(undo.kind === "TIME" ? "Back to the time before the fix." : undo.kind === "RENAMED" ? "Back to its earlier name. HISTORY shows both." : "Back to the amount before the fix. HISTORY shows both.");
      }
    } catch (err) { setError(describeError(err, "Nothing was undone.")); }
    finally { setBusy(false); }
  };
  useEffect(() => { if (mode === "REMOVED" && !busy) undoRef.current?.focus(); }, [mode, busy]);
  const undoButton = undo ? <button ref={undoRef} type="button" className="btn-secondary" disabled={busy || timeBusy} onClick={() => void undoLast()}
    aria-label={undo.kind === "REMOVED" ? "Undo the removal" : undo.kind === "TIME" ? "Undo the time change" : undo.kind === "RENAMED" ? "Undo the rename" : undo.kind === "SAVED_MEAL" ? "Undo saving it for next time" : "Undo the amount fix"}>UNDO</button> : null;

  return <LogSheet open={target !== null} title={e ? e.name.toUpperCase() : "ENTRY"} onClose={onClose} {...(pastDay || onBusyChange ? { canClose: () => !busy && !timeBusy } : {})} {...(returnFocusTo ? { returnFocusTo } : {})}>
    {target === null ? null : entry === null ? <p role="status" className="meta">Reading…</p>
      : entry === "ERROR" ? <p role="alert" className="meta">Couldn't read this entry. Your records are unchanged.</p>
      : mode === "REMOVED" ? <div className="log-entry"><p role="status">Removed. It stays in HISTORY as removed.</p>
        <div className="log-entry__actions">{undo?.kind === "REMOVED" && undoButton}<button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>DONE</button></div>
        {error && <p role="alert" className="meta meta--error">{error}</p>}</div>
      : entry === "MISSING" ? <p role="status" className="meta">This entry was removed or can't be found.</p>
      : <div className="log-entry" data-log-entry={entry.kind}>
        {pastDay && <p className="meta">{new Date(entry.dayStartedAt).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" })} · Recorded day</p>}
        <p className="log-entry__amount">{describeAmount(entry)}</p>
        {entry.kind === "MEAL" && entrySourceLabel(entry.source) && <p className="meta" data-meal-source>{entrySourceLabel(entry.source)}</p>}
        <p className="meta">Logged at {timeUnavailable ? new Date(entry.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : <LogTimeEditor dayId={entry.beyondDayId} dayStartedAt={entry.dayStartedAt} rootEventId={entry.rootEventId} at={entry.at} label={entry.name}
          {...(pastDay ? { retime: retimePast, dayCreatedAt: target.dayCreatedAt, primarySave: true } : {})}
          disabled={(pastDay || !!onBusyChange) && (busy || mode === "AMOUNT" || mode === "NAME")}
          onBusyChange={onBusyChange ? (next) => { onBusyChange(next); setTimeBusy(next); } : undefined}
          onSaved={() => !pastDay ? void (async () => {
            // FP-T8: a time fix today gets UNDO too, like every other fix.
            const before = entry.at;
            const after = (await getDayLogEntry(entry.beyondDayId, entry.rootEventId))?.at;
            if (after && Date.parse(after) !== Date.parse(before)) setUndo({ kind: "TIME", before, after });
            await changed("Time changed. The original stays in HISTORY.");
          })() : undefined} />}
          {timeUnavailable && <span> · This time is outside its recorded day, so it can't be changed with Undo.</span>}</p>
        {mode === "NAME" ? <div className="log-entry__amounts" role="group" aria-label="Rename the meal">
          <label className="meta">Meal name<input className="input" aria-label="Meal name" value={name} maxLength={80} disabled={busy} onChange={(ev) => setName(ev.target.value)} /></label>
          <div className="log-entry__actions">
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => void saveName()}>SAVE NAME</button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => { setMode("VIEW"); setError(null); }}>CANCEL</button>
          </div>
        </div> : mode === "AMOUNT" ? <div className="log-entry__amounts" role="group" aria-label="Correct the amount">
          {FIELDS[entry.kind].map(([k, label]) => <label key={k} className="meta">{label}
            <input className="input" type="number" inputMode="decimal" min="0" step="any" aria-label={label} value={values[k as Field] ?? ""} disabled={busy}
              onFocus={(ev) => ev.currentTarget.select()} onChange={(ev) => setValues((v) => ({ ...v, [k]: ev.target.value }))} /></label>)}
          <div className="log-entry__actions">
            <button type="button" className="btn-primary" disabled={busy} onClick={() => void saveAmount()}>SAVE AMOUNT</button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => { setMode("VIEW"); setError(null); }}>CANCEL</button>
          </div>
        </div> : <>
          {/* #896 review: a caption says what "1" means; a meal logged with all-zero numbers has nothing to scale, so no row. */}
          {entry.kind === "MEAL" && entry.original && MACROS.some((k) => r(entry.original![k]) > 0) && <><p className="meta log-entry__servings-caption" aria-hidden="true">Servings · 1 is the meal as first logged</p>
          <div className="log-entry__servings" role="group" aria-label="Servings, as first logged">
            {SERVINGS.map(([factor, word, label]) => {
              const now = MACROS.every((k) => r(entry[k]) === r(scaled(entry.original!, factor)[k]));
              return <button key={factor} type="button" className="btn-secondary" aria-label={label} aria-pressed={now} disabled={busy || timeBusy}
                onClick={() => void saveServings(factor, factor === 1 ? "Back to 1 serving" : factor === 1.5 ? "1½ servings" : word)}>{word}</button>;
            })}
          </div></>}
          <div className="log-entry__actions">
          <button type="button" className="btn-secondary" disabled={busy || timeBusy} onClick={startAmount}>EDIT AMOUNT</button>
          {entry.kind === "MEAL" && <button type="button" className="btn-secondary" disabled={busy || timeBusy} onClick={startName}>RENAME</button>}
          {entry.kind === "MEAL" && !entry.savedMealId && inSavedMeals === false && <button type="button" className="btn-secondary" disabled={busy || timeBusy} onClick={() => void saveForNextTime()}>SAVE FOR NEXT TIME</button>}
          {holdRemove ? <HoldButton className="btn-secondary" disabled={busy || timeBusy} hint="Hold to remove this entry."
            onConfirm={() => { setSaved(null); void remove(); }}>REMOVE</HoldButton>
            : <button type="button" className="btn-secondary" disabled={busy} onClick={() => { setSaved(null); void remove(); }}>REMOVE</button>}
        </div></>}
        {error && <p role="alert" className="meta meta--error">{error}</p>}
        {saved && <div className="log-entry__actions"><p role="status" className="meta">{saved}</p>{undo && undo.kind !== "REMOVED" && undoButton}</div>}
        <p className="meta">Every change is kept in HISTORY; nothing is erased.</p>
      </div>}
  </LogSheet>;
}
