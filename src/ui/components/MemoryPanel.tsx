import { captureCommitFeedback } from "../feel/feedback";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { getMemoryWorkspace, recordMemory } from "../../application/memory";
import { CORRECTION_CHIP_LABELS, MEMORY_LABELS, MEMORY_VIA_LABELS, STANDING_ORDER_SCOPES, STANDING_ORDER_SCOPE_LABELS, WRITABLE_MEMORY_KINDS, isOrderKind, type MemoryFact, type MemoryKind, type MemoryAction, type StandingOrderScope } from "../../domain/memory";
import { livedDayYmd, orderDateWords, readOrderRule } from "../../application/standingOrders";
import { mostRecentBoundaryAtOrBefore } from "../../engine/dayRollover";
import { readNotRightOn, writeNotRightOn } from "../../application/corrections";
import { memoryReach, type MemoryReach } from "../../application/operatorContext";
import { groupOf, type KnowsGroup } from "../../application/deltaKnowsQueries";
import { LegacyMemoryReview } from "./LegacyMemoryReview";
import { MEMORY_TOPICS, type MemoryTopic } from "../../domain/alfred/types";
import { useSessionDraft } from "../sessionDrafts";
import { useUndoWindow } from "../hooks/useUndoWindow";
import { ConfirmBanner } from "./ConfirmBanner";
import { describeError } from "../errorMessage";
import "./memory.css";

type Scope = "ALL" | "PREP" | "RECOVERY" | "PERSONAL";
type Draft = { factId: string; previous: string | null; dayId: string | null; kind: MemoryKind; statement: string; topic: MemoryTopic; general?: boolean | undefined;
  /** GRAYSON-STANDING-ORDERS-001: a direction or constraint's nights and last day ("" for none). */
  scope: StandingOrderScope; until: string };
const starters: Record<MemoryKind, string> = {
  PERSONAL_FACT: "I prefer to keep family dates together.", PREP_FOOD: "Frozen meals are a good backup for me.", PREP_BOTTLE: "I prefer to fill my bottle before leaving for work.",
  PREP_OTHER: "Keeping my work essentials by the door helps me prepare.", RECOVERY: "I prefer quiet first after work.",
  DIRECTION: "I want more energy for life outside work.", CONSTRAINT: "Keep my first morning after nights quiet.",
  // GRAYSON-NOT-RIGHT-001: corrections are saved from a Why panel, never started here.
  CORRECTION: "",
};
const SURFACE_WORDS: Record<NonNullable<MemoryFact["about"]>["surface"], string> = {
  COACH: "a coach suggestion", DELTA_LINE: "Delta's line on TODAY", LEARNING: "something Delta learned", ADVISORY: "an advisory note", TRAIN_SUGGESTION: "a TRAIN suggestion",
};
/** E8: what a correction was about, in words: the panel, the rule he saw, and the fact he flagged. */
const aboutLine = (f: MemoryFact) => f.about
  ? `On ${SURFACE_WORDS[f.about.surface]}: "${f.about.rule}" · ${CORRECTION_CHIP_LABELS[f.about.chip]}${f.about.fact ? `: ${f.about.fact}` : ""}`
  : null;
const date = (value: string) => new Date(value).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** C6.7: where a memory came from, with its date; never a guessed source for facts saved before ONE-MEMORY-001. */
const source = (f: MemoryFact) => `${f.history[0]?.via ? MEMORY_VIA_LABELS[f.history[0].via] : "Saved in BEYOND"}, ${new Date(f.origin?.savedAt ?? f.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
/** GRAYSON-STANDING-ORDERS-001: what a standing order covers and whether tonight's plan draft can apply it. */
function orderLine(f: MemoryFact): string | null {
  if (!isOrderKind(f.kind)) return null;
  // A plain direction or constraint (no nights, no last day, no time rule) is shown as it always was.
  if (!readOrderRule(f.statement) && !f.until && (!f.scope || f.scope === "ALL")) return null;
  const today = livedDayYmd(new Date(), mostRecentBoundaryAtOrBefore);
  const ended = f.until !== undefined && f.until < today;
  const when = [STANDING_ORDER_SCOPE_LABELS[f.scope ?? "ALL"], f.until ? `${ended ? "ended" : "until"} ${orderDateWords(f.until)}` : ""].filter(Boolean).join(" · ");
  return `Standing order · ${when} · ${ended ? "no longer used for drafts or by Delta" : readOrderRule(f.statement) ? "tonight's plan draft follows it" : "the draft can't apply it"}`;
}
/** GRAYSON-DELTA-KNOWS-001: whether Delta reads a memory, in the same words as its context rules. */
const REACH_WORDS: Record<MemoryReach, string> = {
  READS: "Delta reads this", WITH_PERSONAL: "Delta reads this only when you turn personal on in Delta",
  KEPT_OUT: "What Delta reads keeps this out",
  BRIEFS_AND_PERSONAL: "Delta's automatic briefs read this; in a conversation, only when you turn personal on",
  BRIEFS_ONLY: "Delta's automatic briefs read this; What Delta reads keeps it out of conversations", ENDED: "Delta no longer reads this", STOPPED: "Delta doesn't read this",
};
const GROUP_HEADINGS: Record<KnowsGroup, string> = { ORDERS: "STANDING ORDERS", MEMORIES: "MEMORIES", CORRECTIONS: "CORRECTIONS" };
/** GRAYSON-DELTA-KNOWS-001: the one page's layout: groups in order, learnings after memories, a closed Dropped row. */
export interface MemoryGroups { learnings?: ReactNode; droppedLearnings?: ReactNode; droppedLearningCount?: number }
const includes = (scope: Scope, kind: MemoryKind) => scope === "ALL" || (scope === "RECOVERY" ? kind === "RECOVERY" : scope === "PERSONAL" ? kind === "DIRECTION" || kind === "CONSTRAINT" : kind.startsWith("PREP_"));

/** Shared operator editor and contextual hints. Opening a view never records a fact. */
export function MemoryPanel({ active = true, scope = "ALL", contextual = false, blocked = false, focusFactId = null, groups }: { active?: boolean; scope?: Scope; contextual?: boolean; blocked?: boolean; focusFactId?: string | null; groups?: MemoryGroups | undefined }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof getMemoryWorkspace>> | null>(null);
  const [error, setError] = useState<string | null>(null), [notice, setNotice] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0), [busy, setBusy] = useState(false), [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<"ACTIVE" | "IRRELEVANT">("ACTIVE"), [limit, setLimit] = useState(5);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notRightOn, setNotRightOn] = useState(() => readNotRightOn());
  const [undo, setUndo] = useUndoWindow<MemoryFact>();
  const writing = useRef(false), sequence = useRef(0), lifecycle = useRef(0);
  const uid = useId();
  const focused = useRef<string | null>(null);
  const [savedFocus, setSavedFocus] = useState<{ factId: string; revision: string } | null>(null);
  const requestedFocus = savedFocus?.factId ?? focusFactId;
  useEffect(() => { setSavedFocus(null); }, [focusFactId]);
  useEffect(() => {
    if (!active || !data || !requestedFocus || focused.current === requestedFocus) return;
    const fact = data.facts.find((f) => f.factId === requestedFocus);
    if (!fact || savedFocus && fact.id !== savedFocus.revision) return;
    setStatus(fact.status); setLimit(Math.max(5, data.facts.filter((f) => f.status === fact.status).findIndex((f) => f.factId === requestedFocus) + 1));
    const frame = requestAnimationFrame(() => {
      const article = [...document.querySelectorAll<HTMLElement>("[data-memory-id]")].find((el) => el.dataset.memoryId === requestedFocus && (el.getClientRects().length || el.closest("details.memory-dropped")));
      // GRAYSON-DELTA-KNOWS-001: a stopped memory sits in the closed Dropped row; open it first.
      const row = article?.closest("details.memory-dropped");
      if (row instanceof HTMLDetailsElement && !row.open) row.open = true;
      if (article) { article.focus(); focused.current = requestedFocus; }
    });
    return () => cancelAnimationFrame(frame);
  }, [active, data, requestedFocus, savedFocus, groups]);
  useSessionDraft(`memory-${uid}`, draft !== null && draft.statement.length > 0);
  useEffect(() => { lifecycle.current++; return () => { lifecycle.current++; }; }, [active, scope]);
  useEffect(() => {
    if (!active) return;
    const update = () => setRefresh((n) => n + 1);
    window.addEventListener("beyond:memory-changed", update); window.addEventListener("focus", update);
    return () => { window.removeEventListener("beyond:memory-changed", update); window.removeEventListener("focus", update); };
  }, [active]);
  useEffect(() => {
    const request = ++sequence.current; let alive = true;
    if (!active) return;
    setData(null); setLoading(true); setError(null);
    void getMemoryWorkspace().then((next) => { if (alive && sequence.current === request) setData(next); })
      .catch((cause: unknown) => { if (alive && sequence.current === request) setError(describeError(cause, "Memory could not be read.")); })
      .finally(() => { if (alive && sequence.current === request) setLoading(false); });
    return () => { alive = false; sequence.current++; };
  }, [active, refresh]);
  const disabled = busy || blocked || loading || !data;
  function edit(fact?: MemoryFact) {
    setNotice(null); setError(null);
    setDraft({ factId: fact?.factId ?? crypto.randomUUID(), previous: fact?.id ?? null, dayId: data?.dayId ?? null,
      general: fact ? fact.kind === "PERSONAL_FACT" : undefined, topic: fact?.topic ?? "OTHER", kind: fact?.kind ?? (scope === "RECOVERY" ? "RECOVERY" : scope === "PERSONAL" ? "DIRECTION" : scope === "ALL" ? "PERSONAL_FACT" : "PREP_FOOD"), statement: fact?.statement ?? "",
      scope: fact?.scope ?? "ALL", until: fact?.until ?? "" });
  }
  async function write(action: MemoryAction, fact?: MemoryFact) {
    if (writing.current || disabled) return;
    const subject = fact ?? draft;
    if (!subject) return;
    const dayId = fact ? data?.dayId : draft?.dayId;
    if (!dayId && subject.kind !== "PERSONAL_FACT") { setError("Start a day before saving memory. Your draft is kept."); return; }
    writing.current = true; setBusy(true); setError(null); setNotice(null);
    const request = lifecycle.current;
    const acknowledge = captureCommitFeedback(), receipt = { changed: false };
    try {
      const saved = await recordMemory({ action, dayId, factId: subject.factId,
        expectedPreviousId: fact?.id ?? draft!.previous,
        ...(fact ? {} : { kind: draft!.kind, statement: draft!.statement, ...(draft!.kind === "PERSONAL_FACT" ? { topic: draft!.topic } : {}), ...(draft!.previous === null ? { via: "MEMORY" as const } : {}),
          ...(isOrderKind(draft!.kind) ? { scope: draft!.scope === "ALL" ? null : draft!.scope, until: draft!.until || null } : {}) }) }, receipt);
      if (receipt.changed) acknowledge(action === "IRRELEVANT" ? "HEAVY" : "LIGHT");
      if (lifecycle.current !== request) return;
      if (!fact) { setDraft(null); focused.current = null; setSavedFocus({ factId: saved.factId, revision: saved.id }); }
      setUndo(action === "IRRELEVANT" ? saved : null);
      setNotice(action === "IRRELEVANT" ? "Marked no longer relevant. Kept in memory history." : action === "CONFIRMED" ? "Confirmed again." : action === "RESTORED" ? "Restored and confirmed." : "Memory saved.");
      window.dispatchEvent(new Event("beyond:memory-changed"));
    } catch (cause) { if (lifecycle.current === request) setError(describeError(cause, "Memory didn't save. Your draft is kept.")); }
    finally { writing.current = false; setBusy(false); }
  }
  if (!active) return null;
  const facts = data?.facts.filter((fact) => includes(scope, fact.kind) && fact.status === status) ?? [];
  const today = livedDayYmd(new Date(), mostRecentBoundaryAtOrBefore);
  const dropped = groups ? data?.facts.filter((fact) => fact.status === "IRRELEVANT") ?? [] : [];
  const card = (fact: MemoryFact) => <article className="memory-fact" key={fact.factId} tabIndex={-1} data-memory-id={fact.factId}>
        <p className="memory-statement">{fact.statement}</p>
        <p className="meta"><span className="memory-via" data-memory-via>{source(fact)}</span> · {MEMORY_LABELS[fact.kind]} · confirmed {date(fact.lastConfirmedAt)}</p>
        {fact.about && <p className="meta memory-about" data-memory-about>{aboutLine(fact)}</p>}
        {fact.status === "ACTIVE" && orderLine(fact) && <p className="meta memory-order" data-memory-order>{orderLine(fact)}</p>}
        {groups && <p className="meta memory-reach" data-memory-reach>{REACH_WORDS[memoryReach(fact, today)]}</p>}
        <details open={fact.factId === focusFactId || undefined}><summary>Inspect or fix this memory</summary>
          <p className="meta">Source: OPERATOR · created {date(fact.createdAt)} · {fact.status === "ACTIVE" ? "Active" : "No longer relevant"}</p>
          <div className="memory-actions">
            <button type="button" className="btn-secondary" disabled={disabled || draft !== null} onClick={() => edit(fact)}>CORRECT MEMORY</button>
            <button type="button" className="btn-secondary" disabled={disabled} onClick={() => void write(fact.status === "ACTIVE" ? "CONFIRMED" : "RESTORED", fact)}>{fact.status === "ACTIVE" ? "CONFIRM AGAIN" : "RESTORE & CONFIRM"}</button>
            {fact.status === "ACTIVE" && <button type="button" className="btn-secondary" disabled={disabled} onClick={() => void write("IRRELEVANT", fact)}>{fact.kind === "PERSONAL_FACT" ? "STOP USING" : fact.kind === "CORRECTION" ? "STOP" : "NO LONGER RELEVANT"}</button>}
          </div>
          <MemoryHistory fact={fact} />
        </details>
      </article>;
  /** GRAYSON-DELTA-KNOWS-001: one group of active memories, with its count; nothing when it's empty. */
  const grouped = (g: KnowsGroup) => {
    const inGroup = data?.facts.filter((fact) => fact.status === "ACTIVE" && groupOf(fact) === g) ?? [];
    return inGroup.length ? <section key={g} className="memory-group" aria-label={GROUP_HEADINGS[g]}><h3 className="tool-label">{GROUP_HEADINGS[g]} ({inGroup.length})</h3>{inGroup.map(card)}</section> : null;
  };
  return <section className="memory-panel" aria-label={contextual ? scope === "RECOVERY" ? "Your recovery memory" : "Your preparation memory" : "What BEYOND should remember"}>
    {!contextual && <>{!groups && <h2 className="tool-label">WHAT BEYOND SHOULD REMEMBER</h2>}<p className="meta">Your words. Inspect or change them when you choose.</p><details><summary>Sharing and retention</summary><p>Your words. Nothing here changes BEYOND’s advice; a standing order only shapes tonight's plan draft. Direction and constraints stay local until you share them with Delta. Prep and recovery also support Delta's briefs. Personal facts are available to Delta by default. Stop using removes them from active context while keeping correction history.</p></details></>}
    {loading && <p role="status" className="meta">Reading memory…</p>}
    {error && <div><p role="alert">{error} Unreadable memory is not empty memory.</p><button type="button" className="btn-secondary" disabled={busy} onClick={() => setRefresh((n) => n + 1)}>RELOAD MEMORY LIST</button></div>}
    {notice && !undo && <p role="status" className="meta confirm-banner">{notice}</p>}
    {undo && <ConfirmBanner message="Marked no longer relevant." actionLabel="RESTORE & CONFIRM" disabled={disabled} onAction={() => void write("RESTORED", undo)} />}
    {/* C6.7: the old Delta entries to review, on the full list only. */}
    {!contextual && scope === "ALL" && <LegacyMemoryReview active={active} />}
    {data && !loading && <>
      {!contextual && <details className="memory-management"><summary>MANAGE MEMORY</summary>{!groups && <div className="memory-actions" role="group" aria-label="Memory status">
        {(["ACTIVE", "IRRELEVANT"] as const).map((value) => <button type="button" className="btn-secondary" key={value} aria-pressed={status === value} onClick={() => { setStatus(value); setLimit(5); }}>{value === "ACTIVE" ? "ACTIVE" : "NO LONGER RELEVANT"}</button>)}
      </div>}
        {/* GRAYSON-NOT-RIGHT-001: one switch for THAT'S NOT RIGHT on every Why; on by default. */}
        {scope === "ALL" && <label className="memory-not-right"><input type="checkbox" checked={notRightOn}
          onChange={(event) => { writeNotRightOn(event.target.checked); setNotRightOn(event.target.checked); }} /> Show THAT'S NOT RIGHT on every Why</label>}
      </details>}
      {!groups && status === "IRRELEVANT" && facts.length > 0 && <p className="meta">HISTORY · NO LONGER RELEVANT</p>}
      {!groups && !facts.length && !contextual && <p className="meta">{status === "ACTIVE" ? "No active memories yet. Add only what you want BEYOND to remember." : "No memories marked irrelevant."}</p>}
      {!groups && facts.slice(0, limit).map(card)}
      {groups && <>
        {(["ORDERS", "MEMORIES"] as const).map((g) => grouped(g))}
        {groups.learnings}
        {grouped("CORRECTIONS")}
        {(dropped.length > 0 || (groups.droppedLearningCount ?? 0) > 0) && <details className="memory-dropped">
          <summary className="meta">Dropped ({dropped.length + (groups.droppedLearningCount ?? 0)})</summary>
          {dropped.map(card)}
          {groups.droppedLearnings}
        </details>}
      </>}
      {!groups && facts.length > limit && <button className="btn-secondary" type="button" onClick={() => setLimit((n) => n + 5)}>SHOW MORE MEMORIES</button>}
      {!draft && <button type="button" className="btn-secondary" disabled={disabled} onClick={() => edit()}>{contextual ? scope === "RECOVERY" ? "REMEMBER FOR RECOVERY" : "REMEMBER FOR PREPARATION" : "ADD MEMORY"}</button>}
      {!data.dayId && <p className="meta">Personal facts work without a day. Start a day to change preparation, recovery, direction or constraints.</p>}
    </>}
    {draft && <form className="memory-editor" aria-label="Memory editor" onSubmit={(event) => { event.preventDefault(); void write(draft.previous === null ? "CREATED" : "CORRECTED"); }}>
      <h3>{draft.previous === null ? "Add a memory" : "Correct your memory"}</h3>
      {draft.kind !== "CORRECTION" && <label htmlFor={`${uid}-kind`}>Applies to</label>}
      {draft.kind === "CORRECTION" ? <p className="meta" id={`${uid}-kind`}>{MEMORY_LABELS.CORRECTION}: only its words change.</p> : <select className="input" id={`${uid}-kind`} value={draft.kind} disabled={busy} onChange={(event) => setDraft({ ...draft, kind: event.target.value as MemoryKind })}>
        {WRITABLE_MEMORY_KINDS.filter((kind) => includes(scope, kind) && (draft.previous === null || (kind === "PERSONAL_FACT") === draft.general)).map((kind) => <option value={kind} key={kind}>{MEMORY_LABELS[kind]}</option>)}
      </select>}
      {draft.kind === "PERSONAL_FACT" && <label>About<select className="input" value={draft.topic} disabled={busy} onChange={(event) => setDraft({ ...draft, topic: event.target.value as MemoryTopic })}>{MEMORY_TOPICS.map((topic) => <option key={topic} value={topic}>{topic === "PERSON" ? "People" : topic === "MONEY" ? "Money and bills" : topic[0] + topic.slice(1).toLowerCase()}</option>)}</select></label>}
      {draft.previous === null && <button type="button" className="btn-secondary" disabled={busy || Boolean(draft.statement)} onClick={() => setDraft({ ...draft, statement: starters[draft.kind] })}>USE AN EDITABLE STARTER</button>}
      {/* GRAYSON-STANDING-ORDERS-001: a direction or constraint can cover some nights and end on a date. */}
      {isOrderKind(draft.kind) && <div className="memory-order-fields">
        <label>Nights<select className="input" value={draft.scope} disabled={busy} onChange={(event) => setDraft({ ...draft, scope: event.target.value as StandingOrderScope })}>{STANDING_ORDER_SCOPES.map((value) => <option key={value} value={value}>{STANDING_ORDER_SCOPE_LABELS[value]}</option>)}</select></label>
        <label>Last day (optional)<input className="input" type="date" value={draft.until} disabled={busy} onChange={(event) => setDraft({ ...draft, until: event.target.value })} /></label>
      </div>}
      <label htmlFor={`${uid}-statement`}>What should BEYOND remember?</label>
      <textarea className="input" id={`${uid}-statement`} maxLength={280} value={draft.statement} disabled={busy} onChange={(event) => setDraft({ ...draft, statement: event.target.value })} />
      <p className="meta">{draft.kind === "PERSONAL_FACT" ? "Available to Delta by default. Stop using excludes active context; history stays."
        : isOrderKind(draft.kind) ? (readOrderRule(draft.statement) ? "A standing order: tonight's plan draft follows it on the nights you chose. Nothing else changes." : "Tonight's plan draft follows a block and a clock time, like \"No lifting after 04:00\". Other words stay with Delta as context. Nothing else changes.")
        : "This does not change your plan or BEYOND’s advice. Existing purpose-specific sharing applies."}</p>
      <p className="meta">{draft.statement.length}/280 · Saving confirms these words. Closing keeps this draft in this session; reloading clears unsaved text.</p>
      <div className="memory-actions"><button className="btn-secondary" type="submit" disabled={disabled || !draft.statement.trim()}>SAVE & CONFIRM MEMORY</button>
        <button className="btn-secondary" type="button" disabled={busy} onClick={() => setDraft(null)}>DISCARD DRAFT</button></div>
      {data && draft.dayId !== data.dayId && <button type="button" className="btn-secondary" disabled={busy} onClick={() => setDraft({ ...draft, dayId: data.dayId })}>USE CURRENT DAY — KEEP MY WORDS</button>}
      {data && draft.previous && data.facts.find((fact) => fact.factId === draft.factId)?.id !== draft.previous && <button type="button" className="btn-secondary" disabled={busy} onClick={() => { const saved = data.facts.find((fact) => fact.factId === draft.factId); if (saved) edit(saved); }}>REPLACE DRAFT WITH SAVED VERSION</button>}
    </form>}
  </section>;
}
function MemoryHistory({ fact }: { fact: MemoryFact }) {
  const [limit, setLimit] = useState(5);
  return <details><summary>Memory history ({fact.history.length})</summary>
    {fact.origin && <div><p className="meta">Converted from legacy {fact.origin.id} · originally saved {date(fact.origin.savedAt)} · conversion confirmed {date(fact.createdAt)}. Original evidence retained locally.</p><p>{fact.origin.text}</p></div>}
    {[...fact.history].reverse().slice(0, limit).map((revision) => <div className="memory-history" key={revision.id}><p className="meta">{revision.action.toLowerCase()} · {date(revision.recordedAt)} · OPERATOR</p><p>{revision.statement}</p><p className="meta">{MEMORY_LABELS[revision.kind]} · {revision.status === "ACTIVE" ? "Active" : "No longer relevant"}</p></div>)}
    {fact.history.length > limit && <button type="button" className="btn-secondary" onClick={() => setLimit((n) => n + 5)}>SHOW MORE HISTORY</button>}
  </details>;
}
