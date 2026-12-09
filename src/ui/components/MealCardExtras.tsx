import { useId, useState } from "react";
import type { AlfredProposal, MealLine } from "../../application/alfred/alfredActions";
import { switchMatch, withLines, withServings } from "../../application/alfred/mealLookupCards";

type MealProposal = Extract<AlfredProposal, { kind: "log_meal" }>;

/** Opens the meal sheet's NEW MEAL form prefilled from a card (default 4's EDIT). Handled in App. */
export const EDIT_MEAL_EVENT = "beyond:edit-meal";
export type EditMealDraft = { name: string; calories: number; proteinG: number; carbsG: number; fatG: number };
export function editMeal(draft: EditMealDraft) { window.dispatchEvent(new CustomEvent<EditMealDraft>(EDIT_MEAL_EVENT, { detail: draft })); }

const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * GRAYSON-MEAL-LOOKUP-001 (L1) defaults 4 and 10: tap to fix, on a pending meal card. A looked-up food's amount is
 * editable in place and OTHER MATCHES lists the next two; EDIT opens the meal form prefilled. An estimate lists each
 * food Delta counted with the amount it assumed; each line can be changed or removed and the totals follow. LOG
 * stays the card's one red action (FIELD-AUTHORITY-001): nothing here is red.
 */
export function MealCardExtras({ proposal, busy, onChange }: { proposal: MealProposal; busy: boolean; onChange: (next: MealProposal) => void }) {
  const id = useId();
  const [othersOpen, setOthersOpen] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const p = proposal;
  const lookedUp = !!p.per && (p.source === "usda" || p.source === "off" || (p.source === "saved" && !!p.serving));
  return <div className="meal-card-extras">
    {lookedUp && <label className="field meal-card-extras__amount" htmlFor={`${id}-amount`}>
      Amount{p.serving ? ` (servings of ${p.serving})` : ""}
      <input id={`${id}-amount`} className="input" type="number" inputMode="decimal" min="0.1" max="20" step="any" disabled={busy}
        defaultValue={p.servings ?? 1} key={`${p.source}-${p.source_id ?? p.saved_meal_id}`}
        onChange={(e) => { const v = Number(e.target.value); if (v > 0 && v <= 20) onChange(withServings(p, v)); }} />
    </label>}
    {p.items && p.items.length > 0 && <ul className="meal-card-extras__lines" aria-label="Foods Delta counted">
      {p.items.map((line, n) => <li key={n} className="meal-card-extras__line">
        {editing === n
          ? <LineEditor line={line} busy={busy} onDone={(next) => { const items = [...p.items!]; items[n] = next; onChange(withLines(p, items)); setEditing(null); }} onCancel={() => setEditing(null)} />
          : <>
            <p className="meta"><b>{line.name}</b>{line.amount ? ` · ${line.amount}` : ""}{line.assumed || line.cooking_fat ? ", assumed" : ""} · {Math.round(line.calories)} kcal · {r1(line.protein_g)} g protein</p>
            <div className="alfred-card__row">
              <button type="button" className="btn-secondary" disabled={busy} aria-label={`Change ${line.name}`} onClick={() => setEditing(n)}>CHANGE</button>
              <button type="button" className="btn-secondary" disabled={busy || p.items!.length < 2} aria-label={`Remove ${line.name}`}
                onClick={() => onChange(withLines(p, p.items!.filter((_, i) => i !== n)))}>REMOVE</button>
            </div>
          </>}
      </li>)}
    </ul>}
    <div className="alfred-card__row">
      {p.others && p.others.length > 0 && <button type="button" className="btn-secondary" disabled={busy} aria-expanded={othersOpen} onClick={() => setOthersOpen((o) => !o)}>OTHER MATCHES</button>}
      <button type="button" className="btn-secondary" disabled={busy} aria-label={`Edit ${p.name} in the meal form`}
        onClick={() => editMeal({ name: p.name, calories: Math.round(p.calories), proteinG: r1(p.protein_g), carbsG: r1(p.carbs_g ?? 0), fatG: r1(p.fat_g ?? 0) })}>EDIT</button>
    </div>
    {othersOpen && p.others && <ul className="meal-card-extras__others" aria-label="Other matches">
      {p.others.map((o) => <li key={`${o.source}-${o.source_id}`}>
        <button type="button" className="btn-secondary meal-card-extras__other" disabled={busy}
          onClick={() => { onChange(switchMatch(p, o)); setOthersOpen(false); }}>
          {o.name} · {o.serving} · {Math.round(o.per.calories)} kcal
        </button>
      </li>)}
    </ul>}
  </div>;
}

function LineEditor({ line, busy, onDone, onCancel }: { line: MealLine; busy: boolean; onDone: (line: MealLine) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState({ amount: line.amount, calories: String(line.calories), protein_g: String(line.protein_g), carbs_g: String(line.carbs_g), fat_g: String(line.fat_g) });
  const nums = ["calories", "protein_g", "carbs_g", "fat_g"] as const;
  const LABEL = { calories: "Calories", protein_g: "Protein (g)", carbs_g: "Carbs (g)", fat_g: "Fat (g)" } as const;
  const ok = nums.every((k) => draft[k].trim() !== "" && Number(draft[k]) >= 0);
  return <div className="meal-card-extras__editor" role="group" aria-label={`Change ${line.name}`}>
    <label className="field">Amount<input className="input" aria-label={`${line.name} amount`} value={draft.amount} disabled={busy} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} /></label>
    {nums.map((k) => <label key={k} className="field">{LABEL[k]}<input className="input" aria-label={`${line.name} ${LABEL[k]}`} type="number" min="0" step="any" value={draft[k]} disabled={busy} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} /></label>)}
    <div className="alfred-card__row">
      <button type="button" className="btn-secondary" disabled={busy || !ok}
        onClick={() => onDone({ ...line, amount: draft.amount.trim(), calories: Number(draft.calories), protein_g: Number(draft.protein_g), carbs_g: Number(draft.carbs_g), fat_g: Number(draft.fat_g), assumed: false })}>DONE</button>
      <button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>CANCEL</button>
    </div>
  </div>;
}
