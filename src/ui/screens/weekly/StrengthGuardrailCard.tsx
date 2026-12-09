import { useRef, useState } from "react";
import { saveStrengthGuardrailPace } from "../../../application/nutritionTargetCommands";
import type { StrengthGuardrail } from "../../../application/strengthGuardrailQueries";

export function StrengthGuardrailCard({ offer }: { offer: StrengthGuardrail }) {
  const [editing, setEditing] = useState(false);
  const [pace, setPace] = useState(String(offer.suggestedPace));
  const [outcome, setOutcome] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<(() => Promise<boolean>) | null>(null);
  const [busy, setBusy] = useState(false);
  const working = useRef(false);

  async function accept(next: number) {
    if (working.current || !Number.isFinite(next) || next < 0.1 || next > 5) return;
    working.current = true;
    setBusy(true); setError(null);
    try {
      const result = await saveStrengthGuardrailPace(next, offer.currentPace);
      setUndo(result ? () => result.undo : null);
      setOutcome(result ? `Saved. Your pace is ${next}% a week.` : `Kept your pace at ${next}% a week.`);
    } catch (error) {
      setError(error instanceof Error && error.message === "STALE_STRENGTH_OFFER"
        ? "Your settings changed. Reopen Weekly to read them again."
        : "Couldn't save your pace. Try again.");
    }
    finally { working.current = false; setBusy(false); }
  }

  async function undoPace() {
    if (!undo || working.current) return;
    working.current = true;
    setBusy(true); setError(null);
    try {
      if (await undo()) setOutcome("Undone. Your previous pace is back.");
      else setError("Your pace changed again. It stayed as you set it.");
      setUndo(null);
    } catch { setError("Couldn't undo your pace. Try again."); }
    finally { working.current = false; setBusy(false); }
  }

  return <div aria-label="Strength guardrail" role="group">
    <p style={{ color: "var(--warning)" }}>{offer.lift} fell on your last {offer.fallingSessions} sessions while you're losing faster than planned. Slowing the pace keeps the muscle.</p>
    <p className="meta">Trend down {offer.lossLbs.toFixed(1)} lb this week. {offer.currentPace === undefined ? "At 1% the pace would be" : "Your planned pace was"} {offer.plannedLbs.toFixed(1)} lb.
      {offer.earlyWater && " Some of the early drop is likely water."}</p>
    <p className="meta">Calories stay where they are this week.</p>
    {outcome ? <><p role="status">{outcome}</p>{undo && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void undoPace()}>UNDO</button>}</>
      : <>
        <p>{offer.currentPace === undefined ? "Set your pace to" : offer.suggestedPace === offer.currentPace ? "Keep your pace at" : "Slow your pace to"} {offer.suggestedPace}% a week.</p>
        <button type="button" className="btn-primary" disabled={busy} onClick={() => void accept(offer.suggestedPace)}>ACCEPT</button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => setOutcome("Kept last week's pace. Nothing changed.")}>KEEP LAST WEEK</button>
        <button type="button" className="btn-secondary" disabled={busy} aria-expanded={editing} onClick={() => setEditing(!editing)}>SET MY OWN</button>
        {editing && <form onSubmit={(event) => { event.preventDefault(); void accept(Number(pace)); }}>
          <label className="field">Pace (% of bodyweight a week)<input className="input" type="number" required value={pace} step="0.01" min="0.1" max="5" onChange={(event) => setPace(event.target.value)} /></label>
          <button type="submit" className="btn-secondary" disabled={busy}>SAVE PACE</button>
        </form>}
      </>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
