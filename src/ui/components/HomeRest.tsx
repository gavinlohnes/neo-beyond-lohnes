import { useState } from "react";
import { restHomeItem, undoHomeItemEdit, type HomeJobUndo } from "../../application/homeCommands";
import { nextSeasonDate, SEASONS } from "../../application/homeSeasons";
import { formatLocalDate } from "../../engine/scheduledContext";
import { captureCommitFeedback } from "../feel/feedback";
import { describeError } from "../errorMessage";

const YEAR_MS = 365 * 86_400_000;
/** "Apr 1", with the year once it's a year or more away. */
const restDay = (date: string) => {
  const at = new Date(`${date}T12:00:00`);
  return at.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(at.getTime() - Date.now() >= YEAR_MS ? { year: "numeric" } : {}) });
};

/** GRAYSON-HOME-REST-001: REST UNTIL spring, fall or a day he picks. One tap saves, with UNDO on the list's own line. */
export function HomeRest({ jobId, name, disabled, onClose, onRested }: {
  jobId: string; name: string; disabled: boolean; onClose: () => void;
  onRested: (message: string, undo: () => Promise<void>) => void;
}) {
  const now = new Date();
  const tomorrow = formatLocalDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const [picking, setPicking] = useState(false);
  const [date, setDate] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const off = disabled || working;
  async function rest(until: string) {
    setWorking(true); setError(null);
    const acknowledge = captureCommitFeedback();
    try {
      const { undo, next }: { undo: HomeJobUndo; next: string } = await restHomeItem(jobId, until);
      acknowledge("LIGHT");
      onRested(`${name}: resting until ${restDay(until)}.${next === until ? "" : ` Next one ${restDay(next)}.`}`, () => undoHomeItemEdit(undo));
    } catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); }
    finally { setWorking(false); }
  }
  return <fieldset className="show-early" aria-label={`Rest ${name} until`}>
    <legend>Rest until</legend>
    <div className="show-early__chips">
      {SEASONS.map((season) => { const on = nextSeasonDate(season, tomorrow); return <button key={season} type="button" className="chip" disabled={off} onClick={() => void rest(on)}>{season} · {restDay(on)}</button>; })}
      <button type="button" className="chip" disabled={off} aria-pressed={picking} onClick={() => setPicking(!picking)}>PICK A DATE</button>
    </div>
    {picking && <>
      <label className="field">Not before<input className="input" type="date" min={tomorrow} value={date} disabled={off} onChange={(e) => setDate(e.target.value)} /></label>
      <div className="place-actions"><button type="button" className="btn-primary" disabled={off || !date} onClick={() => void rest(date)}>REST IT</button></div>
    </>}
    <p className="meta">Nothing comes up before then. The job keeps its repeat and its settings.</p>
    {error && <p role="alert">{error}</p>}
    <div className="place-actions"><button type="button" className="btn-secondary" disabled={off} onClick={onClose}>CANCEL</button></div>
  </fieldset>;
}
