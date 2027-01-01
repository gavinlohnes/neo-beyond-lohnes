import { useState } from "react";
import { tickHomeStep } from "../../application/homeCommands";
import { stepLines, STEPS_MAX, stepsFromDetails, type ObligationStep } from "../../domain/intent/homeSteps";
import { captureCommitFeedback } from "../feel/feedback";
import { describeError } from "../errorMessage";

/** GRAYSON-HOME-STEPS-001: a home job's steps to tick as he goes. A second tap unticks. No count and no "unfinished". */
export function HomeSteps({ jobId, name, steps, disabled, onChanged }: {
  jobId: string; name: string; steps: readonly ObligationStep[]; disabled: boolean; onChanged: () => Promise<unknown> | void;
}) {
  const [saving, setSaving] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [error, setError] = useState<string | null>(null);
  // The box stays usable while it saves, so the keyboard keeps its place; his latest tap is what shows and what's kept.
  async function tick(id: string, done: boolean) {
    setSaving((all) => new Map(all).set(id, done)); setError(null);
    const acknowledge = captureCommitFeedback();
    try { await tickHomeStep(jobId, id, done); acknowledge("LIGHT"); await onChanged(); }
    catch (e) { setError(describeError(e, "That tick didn't save.")); }
    finally { setSaving((all) => { if (all.get(id) !== done) return all; const next = new Map(all); next.delete(id); return next; }); }
  }
  return <>
    <ul className="home-steps" aria-label={`Steps for ${name}`}>
      {steps.map((s) => { const done = saving.get(s.id) ?? !!s.done; return <li key={s.id}><label className="home-step">
        <input type="checkbox" className="beyond-check" checked={done} disabled={disabled} onChange={(e) => void tick(s.id, e.target.checked)} />
        <span className={done ? "home-step__done" : undefined}>{s.text}</span>
      </label></li>; })}
    </ul>
    {error && <p role="alert">{error}</p>}
  </>;
}

/** The Steps box, one per line. With `details`, MAKE THESE STEPS fills an empty box from them; nothing saves until SAVE. */
export function HomeStepsField({ value, details, disabled, onChange }: { value: string; details?: string; disabled: boolean; onChange: (next: string) => void }) {
  const fromDetails = details !== undefined && stepLines(value).length === 0 ? stepsFromDetails(details) : [];
  return <>
    <label className="field">Steps (optional), one per line<textarea className="input home-steps__box" value={value} disabled={disabled} placeholder={"Switch it off\nCheck the arrow"} onChange={(e) => onChange(e.target.value)} /></label>
    <p className="meta">Up to {STEPS_MAX}. They come back unticked each time the job does.</p>
    {fromDetails.length > 0 && <div className="place-actions"><button type="button" className="btn-secondary" disabled={disabled} onClick={() => onChange(fromDetails.join("\n"))}>MAKE THESE STEPS</button><p className="meta">Fills the box from the details above, for you to check.</p></div>}
  </>;
}
