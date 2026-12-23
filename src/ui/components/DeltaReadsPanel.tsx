import { useEffect, useRef, useState } from "react";
import { DELTA_READ_GROUPS, DELTA_READS, STATE_LABELS, type DeltaReadState } from "../../domain/deltaReads";
import { describeDeltaReads, setDeltaRead } from "../../application/deltaReadsSettings";
import "./deltaReadsPanel.css";

const UNDO_MS = 8000;

/**
 * GRAYSON-DELTA-READS-001 slice A: MORE · Memory › WHAT DELTA READS. One switch per kind of record Delta reads, with
 * today's behaviour as every default. A change applies at once and shows UNDO. Nothing here sends anything.
 */
export function DeltaReadsPanel({ onChanged }: { onChanged?: () => void }) {
  const [states, setStates] = useState(() => new Map(describeDeltaReads().map((r) => [r.id, r.state])));
  const [undo, setUndo] = useState<{ id: string; before: DeltaReadState; label: string } | null>(null);
  const [said, setSaid] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const refresh = () => { setStates(new Map(describeDeltaReads().map((r) => [r.id, r.state]))); onChanged?.(); };
  const choose = (id: string, state: DeltaReadState, label: string) => {
    if (states.get(id) === state) return;
    const before = setDeltaRead(id, state);
    refresh();
    setUndo({ id, before, label }); setSaid("");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setUndo(null), UNDO_MS);
  };
  const takeBack = () => {
    if (!undo) return;
    setDeltaRead(undo.id, undo.before);
    setSaid(`${undo.label}: back to ${STATE_LABELS[undo.before]}.`);
    setUndo(null); refresh();
  };
  return <details className="delta-reads" onToggle={(event) => { if (event.currentTarget.open) setStates(new Map(describeDeltaReads().map((r) => [r.id, r.state]))); }}>
    <summary>WHAT DELTA READS</summary>
    <p className="meta">Delta reads these when you talk to it. Nothing here leaves your phone unless you send a message.</p>
    <p className="meta">Always: every conversation and Delta's automatic brief. When I include personal: only when you turn on personal in the Delta sheet. Never: kept out everywhere, and Delta knows you kept it out.</p>
    <div className="delta-reads__undo" role="status">{undo ? <>{undo.label}: {STATE_LABELS[states.get(undo.id) ?? undo.before]}. <button type="button" className="btn-secondary" onClick={takeBack}>UNDO</button></> : said}</div>
    {DELTA_READ_GROUPS.map((group) => {
      const rows = DELTA_READS.filter((r) => r.group === group && !r.sensitive);
      if (!rows.length) return null;
      return <fieldset key={group} className="delta-reads__group">
        <legend className="section-label">{group.toUpperCase()}</legend>
        {rows.map((r) => <div key={r.id} className="delta-reads__row">
          <p className="delta-reads__label">{r.label}</p>
          <p className="meta">{r.sends}</p>
          <div className="delta-reads__chips" role="radiogroup" aria-label={`${r.label}: when Delta may read it`}>
            {r.states.map((state) => <button key={state} type="button" role="radio" aria-checked={states.get(r.id) === state}
              className={`chip${states.get(r.id) === state ? " chip--selected" : ""}`} onClick={() => choose(r.id, state, r.label)}>{STATE_LABELS[state]}</button>)}
          </div>
          {states.get(r.id) === "NEVER" && <p className="meta">Off by you.</p>}
        </div>)}
      </fieldset>;
    })}
  </details>;
}
