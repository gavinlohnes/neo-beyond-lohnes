import { useEffect, useState } from "react";
import { CAFFEINE_CHANGED, changeCaffeineDrinks, getCaffeineDrinks, restoreCaffeineDrinks } from "../../application/caffeine";
import { CAFFEINE_DRINK_MAX, drinksInOrder, type CaffeineDrinks } from "../../domain/caffeine";
import { describeError } from "../errorMessage";
import "./caffeineDrinks.css";

/** His drinks list, read again whenever any screen changes it. */
export function useCaffeineDrinks(): CaffeineDrinks {
  const [list, setList] = useState(getCaffeineDrinks);
  useEffect(() => {
    const read = () => setList(getCaffeineDrinks());
    window.addEventListener(CAFFEINE_CHANGED, read);
    return () => window.removeEventListener(CAFFEINE_CHANGED, read);
  }, []);
  return list;
}

/** GRAYSON-CAFFEINE-LOG-001: one chip per drink, the one logged last first. A tap logs it. */
export function CaffeineChips({ onPick, disabled }: { onPick: (drink: string) => void; disabled?: boolean }) {
  const list = useCaffeineDrinks();
  const drinks = drinksInOrder(list);
  if (!drinks.length) return <p className="meta">No drinks on your list. Add one under YOUR DRINKS.</p>;
  return <div className="caffeine-chips" role="group" aria-label="Log a caffeine drink">
    {drinks.map((d) => <button type="button" key={d} className="today-sheet__option caffeine-chip" disabled={disabled} onClick={() => onPick(d)}>{d}</button>)}
  </div>;
}

/**
 * Every drink is his to change: add (1 to 40 characters), rename, move, remove with UNDO, and whether CAFFEINE shows in
 * the LOG sheet. No amounts, milligrams or sizes.
 */
export function CaffeineDrinksEditor({ titled = true }: { titled?: boolean }) {
  const list = useCaffeineDrinks();
  const [adding, setAdding] = useState("");
  const [renaming, setRenaming] = useState<{ from: string; to: string } | null>(null);
  const [undo, setUndo] = useState<{ line: string; before: CaffeineDrinks } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = (line: string, change: Parameters<typeof changeCaffeineDrinks>[0]) => {
    setError(null);
    try { const before = changeCaffeineDrinks(change); setUndo({ line, before }); return true; }
    catch (cause) { setError(describeError(cause, "That couldn't be changed.")); return false; }
  };
  return <div className="caffeine-edit" data-caffeine-editor>
    {titled && <h4 className="caffeine-edit__title">YOUR DRINKS</h4>}
    <ul className="caffeine-edit__list">
      {list.drinks.map((d, i) => <li key={d} className="caffeine-edit__row">
        {renaming?.from === d
          ? <form className="caffeine-edit__rename" onSubmit={(e) => { e.preventDefault(); if (run(`Renamed ${d}.`, { rename: d, to: renaming.to })) setRenaming(null); }}>
              <input className="input" aria-label={`New name for ${d}`} maxLength={CAFFEINE_DRINK_MAX} value={renaming.to} onChange={(e) => setRenaming({ from: d, to: e.target.value })} />
              <button type="submit" className="btn-secondary">SAVE</button>
              <button type="button" className="btn-secondary" onClick={() => setRenaming(null)}>CANCEL</button>
            </form>
          : <>
              <span className="caffeine-edit__name">{d}</span>
              <button type="button" className="btn-secondary" aria-label={`Move ${d} up`} disabled={i === 0} onClick={() => run(`Moved ${d}.`, { move: d, by: -1 })}>↑</button>
              <button type="button" className="btn-secondary" aria-label={`Move ${d} down`} disabled={i === list.drinks.length - 1} onClick={() => run(`Moved ${d}.`, { move: d, by: 1 })}>↓</button>
              <button type="button" className="btn-secondary" aria-label={`Rename ${d}`} onClick={() => setRenaming({ from: d, to: d })}>RENAME</button>
              <button type="button" className="btn-secondary" aria-label={`Remove ${d}`} onClick={() => run(`Removed ${d} from your list. Drinks you logged stay.`, { remove: d })}>REMOVE</button>
            </>}
      </li>)}
    </ul>
    <form className="caffeine-edit__add" onSubmit={(e) => { e.preventDefault(); if (run(`Added ${adding.trim()}.`, { add: adding })) setAdding(""); }}>
      <input className="input" aria-label="New drink" placeholder="Cold brew" maxLength={CAFFEINE_DRINK_MAX} value={adding} onChange={(e) => setAdding(e.target.value)} />
      <button type="submit" className="btn-secondary" disabled={!adding.trim()}>ADD A DRINK</button>
    </form>
    <label className="caffeine-edit__switch">
      <input type="checkbox" checked={list.showInLog} onChange={(e) => run(e.target.checked ? "CAFFEINE shows in LOG." : "CAFFEINE is hidden from LOG. Log drinks from ROUTE's caffeine card.", { showInLog: e.target.checked })} />
      Show CAFFEINE in LOG
    </label>
    {error && <p role="alert" className="meta">{error}</p>}
    {undo && <div role="status" className="caffeine-edit__undo"><p className="meta">{undo.line}</p>
      <button type="button" className="btn-secondary" onClick={() => { restoreCaffeineDrinks(undo.before); setUndo(null); }}>UNDO</button></div>}
  </div>;
}
