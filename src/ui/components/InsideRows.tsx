import { INSIDE_UNSURE_LABEL, type InsideAnswer, type InsideRatings, type InsideRowSpec } from "../../domain/inside";
import "./insideRows.css";

/**
 * INSIDE-001: optional rows, each on its own. Every chip shows its word, nothing is prefilled, no colour means better
 * or worse, and tapping the chosen answer again clears it (skipping a row is a full answer).
 */
export function InsideRows({ rows, value, onChange, disabled = false }: {
  rows: readonly InsideRowSpec[]; value: InsideRatings; onChange: (next: InsideRatings) => void; disabled?: boolean;
}) {
  if (!rows.length) return null;
  const pick = (id: InsideRowSpec["id"], answer: InsideAnswer) => {
    const next = { ...value };
    if (next[id] === answer) delete next[id]; else next[id] = answer;
    onChange(next);
  };
  return <div className="inside-rows">
    {rows.map((row) => <section key={row.id} className="inside-row" aria-label={row.question}>
      <h3 className="inside-row__q">{row.question} <span className="inside-row__optional">optional</span></h3>
      <div className="inside-row__chips" role="radiogroup" aria-label={row.question}>
        {row.anchors.map((word, n) => <button key={word} type="button" role="radio" aria-checked={value[row.id] === n} disabled={disabled}
          className={`chip inside-chip${value[row.id] === n ? " chip--selected" : ""}`} onClick={() => pick(row.id, n as InsideAnswer)}>{word}</button>)}
        <button type="button" role="radio" aria-checked={value[row.id] === "UNSURE"} disabled={disabled}
          className={`chip inside-chip${value[row.id] === "UNSURE" ? " chip--selected" : ""}`} onClick={() => pick(row.id, "UNSURE")}>{INSIDE_UNSURE_LABEL}</button>
      </div>
    </section>)}
  </div>;
}
