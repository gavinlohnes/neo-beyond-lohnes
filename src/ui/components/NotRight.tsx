import { useEffect, useId, useRef, useState } from "react";
import { CORRECTION_CHIPS, CORRECTION_CHIP_LABELS, MEMORY_MAX, type CorrectionChip, type CorrectionSurface, type MemoryFact } from "../../domain/memory";
import type { WhyTrace } from "../../domain/intelligence/types";
import { getCorrectionFor, NOT_RIGHT_CHANGED, readNotRightOn, saveCorrection } from "../../application/corrections";
import { openRecord } from "../openRecordEvent";
import { describeError } from "../errorMessage";

/** Where a Why sits and its stable key, so a correction comes back on the same one; and facts whose record opens. */
export interface WhyCorrectable {
  surface: CorrectionSurface;
  key: string;
  /** A fact's label to the action that opens its record, where the panel already has one (Delta's Sleep fact). */
  factRecords?: Record<string, () => void> | undefined;
}

const day = (at: string) => new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" });
/** "Doesn't fit me" reads "doesn't fit me" after "You said:"; his own words are quoted as he wrote them. */
const said = (fact: MemoryFact) => (Object.values(CORRECTION_CHIP_LABELS) as string[]).some((label) => fact.statement === label || fact.statement.startsWith(`${label}: `))
  ? fact.statement.charAt(0).toLowerCase() + fact.statement.slice(1)
  : `\u201c${fact.statement}\u201d`;

/**
 * GRAYSON-NOT-RIGHT-001 (E8): the end of every WHY THIS?. "You said …" when he has corrected this Why before, with
 * OPEN to the correction in MORE · Memory; then THAT'S NOT RIGHT, four chips, optional words and SAVE. Nothing is
 * saved until SAVE, and nothing is hidden, re-ranked or changed because of what he says.
 */
export function NotRight({ why, correct }: { why: WhyTrace; correct: WhyCorrectable }) {
  const uid = useId();
  const [on, setOn] = useState(() => readNotRightOn());
  const [saved, setSaved] = useState<MemoryFact | null>(null);
  const [open, setOpen] = useState(false);
  const [chip, setChip] = useState<CorrectionChip | null>(null);
  const [fact, setFact] = useState<string | null>(null);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const { surface, key } = correct;

  useEffect(() => {
    let live = true;
    const load = () => { void getCorrectionFor(surface, key).then((fact) => { if (live) setSaved(fact); }); };
    const toggled = () => setOn(readNotRightOn());
    load();
    window.addEventListener("beyond:memory-changed", load);
    window.addEventListener(NOT_RIGHT_CHANGED, toggled);
    return () => { live = false; window.removeEventListener("beyond:memory-changed", load); window.removeEventListener(NOT_RIGHT_CHANGED, toggled); };
  }, [surface, key]);

  const firstChip = useRef<HTMLButtonElement>(null);
  // Focus follows the form: into its first chip when it opens, back to THAT'S NOT RIGHT when it closes.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) firstChip.current?.focus();
    else if (wasOpen.current) opener.current?.focus();
    wasOpen.current = open;
  }, [open]);

  function close() {
    setOpen(false); setChip(null); setFact(null); setWords(""); setError(null);
  }

  async function save() {
    if (!chip || busy) return;
    setBusy(true); setError(null);
    try {
      const fact_ = chip === "FACT_WRONG" ? fact ?? undefined : undefined;
      setSaved(await saveCorrection({ surface, key, rule: why.rule, chip, fact: fact_, words }));
      setNotice("Kept in Memory.");
      close();
    } catch (e) {
      setError(describeError(e, "Couldn't keep that. Nothing was saved."));
    } finally {
      setBusy(false);
    }
  }

  // With the switch off and nothing said yet, nothing shows, not even the divider.
  if (!on && !saved && !notice) return null;
  return (
    <div className="not-right" data-not-right>
      {saved && (
        <p className="why-trace__said">
          <span>You said: {said(saved)} ({day(saved.createdAt)})</span>
          <button type="button" className="btn-secondary not-right__open" onClick={() => openRecord({ kind: "MEMORY", id: saved.factId })}
            aria-label={`Open your correction from ${day(saved.createdAt)} in Memory`}>OPEN</button>
        </p>
      )}
      {notice && <p className="meta" role="status">{notice}</p>}
      {on && !open && (
        <button ref={opener} type="button" className="btn-secondary not-right__start" onClick={() => { setOpen(true); setNotice(null); }}>
          THAT'S NOT RIGHT
        </button>
      )}
      {on && open && (
        <form className="not-right__form" aria-label="What isn't right" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <div className="not-right__chips" role="group" aria-label="Pick one">
            {CORRECTION_CHIPS.map((c) => (
              <button key={c} ref={c === CORRECTION_CHIPS[0] ? firstChip : undefined} type="button" className="chip not-right__chip" aria-pressed={chip === c} disabled={busy}
                onClick={() => { setChip(c); if (c !== "FACT_WRONG") setFact(null); }}>{CORRECTION_CHIP_LABELS[c]}</button>
            ))}
          </div>
          {chip === "FACT_WRONG" && (why.facts.length > 0 ? (
            <div className="not-right__facts" role="group" aria-label="Which fact is wrong">
              {why.facts.map((f) => {
                const record = correct.factRecords?.[f.label];
                return (
                  <button key={f.label} type="button" className="chip not-right__chip" aria-pressed={fact === f.label} disabled={busy}
                    onClick={() => { setFact(f.label); record?.(); }}>
                    {f.label}{record ? " · open to fix" : ""}
                  </button>
                );
              })}
            </div>
          ) : <p className="meta">This Why lists no facts; say what's wrong below.</p>)}
          <label className="not-right__label" htmlFor={`${uid}-words`}>In your words (optional)</label>
          <textarea id={`${uid}-words`} aria-describedby={`${uid}-count`} className="input not-right__words" maxLength={MEMORY_MAX} rows={2} value={words} disabled={busy}
            onChange={(e) => setWords(e.target.value)} />
          <p className="meta not-right__count" id={`${uid}-count`}>{words.length}/{MEMORY_MAX}. Kept in Memory as your correction; nothing here changes your plan.</p>
          {error && <p role="alert">{error}</p>}
          <div className="not-right__acts">
            {/* Secondary, like C6.5's SAVE TO JOURNAL: TODAY keeps its one filled red action. */}
            <button type="submit" className="btn-secondary" disabled={busy || !chip}>{busy ? "SAVING…" : "SAVE"}</button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={close}>CANCEL</button>
          </div>
        </form>
      )}
    </div>
  );
}
