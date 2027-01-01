import type { CountsFrom } from "../../application/homeRepeat";
import "./showEarly.css";

/** GRAYSON-HOME-FROM-DONE-001: what a home job's next date counts from, on the form and on EDIT. */
export function CountsFromPick({ value, disabled, onChange }: { value: CountsFrom; disabled?: boolean; onChange: (next: CountsFrom) => void }) {
  return <fieldset className="show-early">
    <legend>Next one counts from</legend>
    <div className="show-early__chips">
      <button type="button" className="chip" disabled={disabled} aria-pressed={value === "DUE"} onClick={() => onChange("DUE")}>DUE DATE</button>
      <button type="button" className="chip" disabled={disabled} aria-pressed={value === "DONE"} onClick={() => onChange("DONE")}>WHEN I DO IT</button>
    </div>
    <p className="meta">{value === "DONE" ? "Done late or early, the next one is a full repeat from the day you did it." : "Done late or early, the next one keeps to its dates."}</p>
  </fieldset>;
}
