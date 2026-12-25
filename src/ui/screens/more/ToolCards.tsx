import { useEffect, useRef, useState } from "react";
import { archiveToolCard, getToolCards, markToolUsed, restoreToolCard, saveToolCard, setToolCardPinned } from "../../../application/toolCardCommands";
import { TOOL_CARD_KINDS, TOOL_ITEMS_MAX, TOOL_LINE_MAX, TOOL_NAME_MAX, cleanToolCard, type ToolCard, type ToolCardKind } from "../../../domain/inside";
import "./toolCards.css";

const clock = (iso: string) => new Date(iso).toLocaleString("en-US", { weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
type Draft = { id?: string | undefined; kind: ToolCardKind; name: string; when: string; items: string };
const blank = (): Draft => ({ kind: "STEPS", name: "", when: "", items: "" });
const fromCard = (c: ToolCard): Draft => ({ id: c.id, kind: c.kind, name: c.name, when: c.when ?? "", items: c.items.join("\n") });

/**
 * INSIDE-002: MY TOOLS on YOU · INSIDE. Cards he writes in his own words; BEYOND ships none and never writes, rates or
 * interprets one. Opening a card shows it in large type. USED is one tap and keeps only the time. Nothing here asks
 * how it went.
 */
export function ToolCards({ active }: { active: boolean }) {
  const [cards, setCards] = useState<ToolCard[] | null>(null);
  const [away, setAway] = useState<ToolCard[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [undoAway, setUndoAway] = useState<string | null>(null);
  const busy = useRef(false);
  const nameRef = useRef<HTMLHeadingElement>(null);
  const newRef = useRef<HTMLButtonElement>(null);
  const [focusList, setFocusList] = useState(false);
  // INSIDE-008: NEW CARD and EDIT move focus into the form's Name field.
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [focusForm, setFocusForm] = useState(false);
  useEffect(() => { if (focusForm && draft) { nameInputRef.current?.focus(); setFocusForm(false); } }, [focusForm, draft]);
  useEffect(() => { if (open && !draft) nameRef.current?.focus(); }, [open, draft]);
  useEffect(() => { if (focusList && !open && !draft) { newRef.current?.focus(); setFocusList(false); } }, [focusList, open, draft]);
  const load = async () => { try { setCards(await getToolCards()); setAway(await getToolCards(true)); } catch { setError("Your cards couldn't be read. Try again."); } };
  useEffect(() => { if (active) void load(); }, [active]);
  const run = async (fn: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try { await fn(); setError(null); await load(); }
    catch (e) { setError(e instanceof Error && e.message.startsWith("TOOL_CARD_INVALID: ") ? e.message.slice(19) : "That didn't save. Try again."); }
    finally { busy.current = false; }
  };
  const save = () => { if (!draft) return; void run(async () => {
    const card = await saveToolCard({ kind: draft.kind, name: draft.name, when: draft.when, items: draft.items.split("\n") }, draft.id);
    setDraft(null); setOpen(card.id); setSaid(`Saved ${card.name}.`);
  }); };
  const shown = cards?.find((c) => c.id === open);
  const preview = draft ? cleanToolCard({ kind: draft.kind, name: draft.name, when: draft.when, items: draft.items.split("\n") }) : null;

  return <section className="tool-cards" aria-labelledby="tool-cards-heading">
    <h2 id="tool-cards-heading" className="section-label">MY TOOLS</h2>
    <p className="meta">Your own cards, in your words. BEYOND never writes, changes or rates what's on them, and Delta never reads them.</p>
    <div role="status" className="meta">{said}{undoAway && <> <button type="button" className="btn-secondary" onClick={() => void run(async () => { await restoreToolCard(undoAway); setUndoAway(null); setSaid("Brought back."); })}>UNDO</button></>}</div>
    {error && <p role="alert" className="meta">{error}</p>}

    {shown && !draft && <article className="tool-card" aria-labelledby="tool-card-name">
      <h3 id="tool-card-name" className="tool-card__name" tabIndex={-1} ref={nameRef}>{shown.name}</h3>
      {shown.when && <p className="tool-card__when">{shown.when}</p>}
      {shown.kind === "STEPS"
        ? <ol className="tool-card__body">{shown.items.map((line, i) => <li key={i}>{line}</li>)}</ol>
        : <ul className="tool-card__body">{shown.items.map((line, i) => <li key={i}>{line}</li>)}</ul>}
      <div className="tool-card__acts">
        <button type="button" className="btn-secondary" onClick={() => void run(async () => { const at = await markToolUsed(shown.id); setSaid(`Used, ${clock(at)}.`); })}>USED</button>
        <button type="button" className="btn-secondary" onClick={() => { setDraft(fromCard(shown)); setSaid(""); setFocusForm(true); }}>EDIT</button>
        <button type="button" className="btn-secondary" onClick={() => void run(() => setToolCardPinned(shown.id, !shown.pinned))}>{shown.pinned ? "UNPIN" : "PIN TO TOP"}</button>
        <button type="button" className="btn-secondary" onClick={() => void run(async () => { await archiveToolCard(shown.id); setOpen(null); setFocusList(true); setUndoAway(shown.id); setSaid(`${shown.name} put away.`); })}>PUT AWAY</button>
        <button type="button" className="btn-secondary" onClick={() => { setOpen(null); setFocusList(true); }}>CLOSE</button>
      </div>
      {shown.lastUsedAt && <p className="meta">Last used {clock(shown.lastUsedAt)}.</p>}
    </article>}

    {!draft && !shown && <>
      {cards?.length === 0 && <p className="meta">No cards yet. Write one from words you already use: steps you follow, questions you ask yourself, or a short list.</p>}
      <ul className="tool-cards__list">
        {cards?.map((c) => <li key={c.id}><button type="button" className="tool-cards__open" onClick={() => { setOpen(c.id); setSaid(""); setUndoAway(null); }}>
          {c.name}{c.pinned ? <span className="meta"> · pinned</span> : null}
        </button></li>)}
      </ul>
      <button type="button" className="btn-secondary" ref={newRef} onClick={() => { setDraft(blank()); setSaid(""); setUndoAway(null); setFocusForm(true); }}>NEW CARD</button>
      {away.length > 0 && <details><summary>Put away ({away.length})</summary>
        {away.map((c) => <p key={c.id}>{c.name} <button type="button" className="btn-secondary" aria-label={`Bring back ${c.name}`} onClick={() => void run(async () => { await restoreToolCard(c.id); setSaid(`${c.name} brought back.`); })}>BRING BACK</button></p>)}
      </details>}
    </>}

    {draft && <form className="tool-cards__form" aria-label={draft.id ? "Edit card" : "New card"} onSubmit={(e) => { e.preventDefault(); save(); }}>
      <div role="radiogroup" aria-label="Kind of card" className="tool-cards__kinds">
        {(Object.keys(TOOL_CARD_KINDS) as ToolCardKind[]).map((k) => <button key={k} type="button" role="radio" aria-checked={draft.kind === k}
          className={`chip${draft.kind === k ? " chip--selected" : ""}`} onClick={() => setDraft({ ...draft, kind: k })}>{TOOL_CARD_KINDS[k].label}</button>)}
      </div>
      <p className="meta">{TOOL_CARD_KINDS[draft.kind].hint}</p>
      <label>Name<input ref={nameInputRef} className="input" maxLength={TOOL_NAME_MAX} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
      <label>When I use this (optional)<input className="input" maxLength={TOOL_LINE_MAX} value={draft.when} onChange={(e) => setDraft({ ...draft, when: e.target.value })} /></label>
      <label>{draft.kind === "STEPS" ? "Steps" : draft.kind === "PROMPTS" ? "Questions" : "Lines"}, one per line (up to {TOOL_ITEMS_MAX})
        <textarea className="input" rows={6} value={draft.items} onChange={(e) => setDraft({ ...draft, items: e.target.value })} /></label>
      {preview && !preview.ok && (draft.name || draft.items) && <p className="meta">{preview.reason}</p>}
      {draft.items.split("\n").filter((l) => l.trim()).length > TOOL_ITEMS_MAX && <p className="meta">Only the first {TOOL_ITEMS_MAX} lines are kept.</p>}
      {draft.items.split("\n").some((l) => l.trim().length > TOOL_LINE_MAX) && <p className="meta">A line longer than {TOOL_LINE_MAX} characters is cut at {TOOL_LINE_MAX}.</p>}
      <div className="tool-card__acts">
        <button type="submit" className="btn-primary">SAVE CARD</button>
        <button type="button" className="btn-secondary" onClick={() => { setDraft(null); if (!open) setFocusList(true); }}>CANCEL</button>
      </div>
    </form>}
  </section>;
}
