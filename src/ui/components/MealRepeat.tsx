import { useEffect, useRef, useState } from "react";
import {
  describeRepeatAsk,
  describeRepeatGroup,
  getRepeatAsk,
  getRepeatGroups,
  keepOneMeal,
  markRepeatsRight,
  undoKeepOne,
  type RepeatAsk,
  type RepeatGroup,
} from "../../application/mealRepeat";
import { FIX_UNDO_MS, useUndoWindow } from "../hooks/useUndoWindow";
import "./mealRepeat.css";

/**
 * GRAYSON-SAVED-MEALS-001 L18b. `useRepeatAsk` puts one question in front of a second log of a saved meal inside his
 * window: nothing logs until LOG AGAIN, and FIX THAT ONE opens the earlier log's fix sheet instead. A failed read
 * never blocks the log. `pendingFor(key)` tells a row whether its question is showing.
 */
export function useRepeatAsk() {
  const [pending, setPending] = useState<{ key: string; ask: RepeatAsk; run: () => unknown } | null>(null);
  // A second tap while the first is still checking is ignored, so it can't raise an ask about the log it just made.
  const checking = useRef(false);
  // L18c (L18b re-review note 1): dismiss starts a new round. A check whose round ended while it read (servings, WHEN,
  // the day or the page changed under it) neither asks nor logs, so nothing runs on inputs he has since changed.
  const round = useRef(0);
  /** Log through `run` unless `savedMealId` was logged on `beyondDayId` within the window before `at`. */
  async function guard(key: string, beyondDayId: string | null, savedMealId: string, run: () => unknown, at?: Date): Promise<void> {
    if (checking.current) return;
    checking.current = true;
    const mine = round.current;
    try {
      const ask = beyondDayId ? await getRepeatAsk(beyondDayId, savedMealId, at).catch(() => null) : null;
      if (round.current !== mine) return;
      if (ask) { setPending({ key, ask, run }); return; }
      setPending(null);
      await run();
    } finally {
      checking.current = false;
    }
  }
  async function logAgain() {
    const next = pending;
    setPending(null);
    await next?.run();
  }
  return { pending, guard, logAgain, dismiss: () => { round.current += 1; setPending(null); }, pendingFor: (key: string) => (pending?.key === key ? pending.ask : null) };
}

/** "Logged at 7:42 PM, 6 minutes ago. Log it again?" with LOG AGAIN and FIX THAT ONE. */
export function RepeatAskLine({ ask, busy, onLogAgain, onFix }: { ask: RepeatAsk; busy: boolean; onLogAgain: () => void; onFix: (ask: RepeatAsk) => void }) {
  return <div className="meal-repeat" role="group" aria-label={`${ask.name} logged already`} data-meal-repeat-ask>
    <p className="meta" role="status">{describeRepeatAsk(ask)}</p>
    <div className="meal-repeat__actions">
      <button type="button" className="btn-secondary" disabled={busy} onClick={onLogAgain}>LOG AGAIN</button>
      <button type="button" className="btn-secondary" disabled={busy} aria-haspopup="dialog" onClick={() => onFix(ask)}>FIX THAT ONE</button>
    </div>
  </div>;
}

/**
 * KEEP ONE: a quiet line over Today's meals (or a past day in Food history) for each meal logged two or more times
 * within the window of each other. KEEP ONE removes all but the first, with one UNDO for all of them; THEY'RE RIGHT
 * hides the line for that meal on that day, on this phone. `refreshKey` re-reads after any log or fix.
 */
export function RepeatGroupLines({ beyondDayId, refreshKey, busy, onChanged }: { beyondDayId: string | null; refreshKey: unknown; busy: boolean; onChanged: () => unknown }) {
  const [groups, setGroups] = useState<RepeatGroup[]>([]);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useUndoWindow<{ name: string; removed: string[] }>(FIX_UNDO_MS);
  const [reread, setReread] = useState(0);
  useEffect(() => {
    if (!beyondDayId) { setGroups([]); return; }
    let live = true;
    void getRepeatGroups(beyondDayId).then((next) => { if (live) setGroups(next); }, () => { if (live) setGroups([]); });
    return () => { live = false; };
  }, [beyondDayId, refreshKey, reread]);
  async function act(work: () => Promise<void>) {
    if (working || busy) return;
    setWorking(true);
    setError(null);
    try { await work(); } catch { setError("That didn't save. Nothing changed; try again."); } finally {
      setWorking(false);
      setReread((n) => n + 1);
      await onChanged();
    }
  }
  if (!beyondDayId || (!groups.length && !undo && !error)) return null;
  return <div className="meal-repeat-lines" data-meal-repeat-groups>
    {groups.map((group) => <div className="meal-repeat" role="group" aria-label={`${group.name} logged ${group.rootEventIds.length} times`} key={group.key}>
      <p className="meta">{describeRepeatGroup(group)}</p>
      <div className="meal-repeat__actions">
        <button type="button" className="btn-secondary" disabled={busy || working} onClick={() => void act(async () => {
          const removed = await keepOneMeal(beyondDayId, group);
          // Nothing left to remove (the extras went elsewhere): no "removed 0" and no UNDO that does nothing.
          if (removed.length) setUndo({ name: group.name, removed });
        })}>KEEP ONE</button>
        <button type="button" className="btn-secondary" disabled={busy || working} onClick={() => { markRepeatsRight(beyondDayId, group); setReread((n) => n + 1); }}>THEY'RE RIGHT</button>
      </div>
    </div>)}
    {undo && <p className="meta meal-repeat__done" role="status">
      Kept one {undo.name}; removed {undo.removed.length}.{" "}
      <button type="button" className="text-button" aria-label={`Undo keep one ${undo.name}`} disabled={working} onClick={() => void act(async () => {
        await undoKeepOne(undo.removed);
        setUndo(null);
      })}>UNDO</button>
    </p>}
    {error && <p className="meta" role="alert">{error}</p>}
  </div>;
}
