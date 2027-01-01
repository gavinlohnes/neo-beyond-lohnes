import { getStandingOrderIds, usedLine } from "../../application/deltaKnowsQueries";
import { readDeltaDateContext, setCalendarTomorrow, usesCalendarTomorrow } from "../../application/alfred/deltaDateContext";
import { TimeBox } from "./TimeBox";
import { resolveDeltaDate } from "../../domain/deltaDates";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { useDictation } from "../speech/useDictation";
import { operatorContextVersion } from "../../application/operatorContext";
import { LogSheet } from "./LogSheet";
import { buildPlanningContext, personalContextVersion, type PlanningContext, type ContextSource } from "../../application/alfred/personalContext";
import { confirmContextProposal } from "../../application/alfred/contextActions";
import { AlfredContextPanel } from "./AlfredContextPanel";
// The Claude SDK loads only when Alfred is first used, so it stays out of BEYOND's start-up bundle.
import type { AlfredDepth, AlfredSession, AlfredTurn } from "../../application/alfred/alfredClient";
const loadClient = () => import("../../application/alfred/alfredClient");
import { ReminderAlertLine } from "./ReminderAlertLine";
import { confirmLabel, describeConfirmError, describeProposal, describeProposalNote, undoSavedLog } from "../../application/alfred/alfredActions";
import { foodQuery, interpret, isQuestion } from "../../application/helper/freeHelper";
import { readHelperContext } from "../../application/helper/helperContext";
import { answerQuestion } from "../../application/helper/freeAnswers";
import { deltaAnswer } from "./DeltaViews";
import { addSpend, automaticAlfredOn, capReached, getMonthlyCap, getMonthSpend, setAutomaticAlfred, setMonthlyCap } from "../../application/alfred/alfredSpend";
import { captureCommitFeedback } from "../feel/feedback";
import { heldNotes, helperSummary, planAct, pauseWindow, resumeWindow, runImmediate, undoAct, undoOpen, ACT_UNDO_MS, OVER_CAP_NOTE, type UndoWindow } from "../../application/alfred/alfredAct";
import type { ProposalSource } from "../../application/alfred/alfredTools";
import type { ProposalContext } from "../../application/alfred/contextActions";
import type { AlfredProposal } from "../../application/alfred/alfredActions";
import { MealCardExtras } from "./MealCardExtras";
import { lookupFood, readFoodLookupSettings } from "../../application/foodLookup";
import { cardFromMatch } from "../../application/alfred/mealLookupCards";
import "./alfred.css";

/**
 * ALFRED-001 (owner ruling RULES-2026-10-31): the man in the chair. Say or type anything; Alfred
 * answers from BEYOND's records and proposes records as cards. SAVE runs BEYOND's own command; SKIP
 * leaves nothing. The Claude key is the owner's, kept on this phone (never in backups or the code).
 */
const KEY = "beyond.alfredKey";
/** ALFRED-004 #11 "Ask about this": any screen opens Alfred with a question ready to send. */
export const ASK_ALFRED_EVENT = "beyond:ask-alfred";
/** COMMAND-BAR-001: open the sheet and send these words now (the free helper answers first). */
export const DO_IN_BEYOND_EVENT = "beyond:do";
export function doInBeyond(text: string) { window.dispatchEvent(new CustomEvent<string>(DO_IN_BEYOND_EVENT, { detail: text })); }
/** FREE-HELPER-002: open MEAL's free food search for this food. */
export const FIND_FOOD_EVENT = "beyond:find-food";
export function findFood(query: string) { window.dispatchEvent(new CustomEvent<string>(FIND_FOOD_EVENT, { detail: query })); }
export function askAlfred(question: string) { window.dispatchEvent(new CustomEvent<string>(ASK_ALFRED_EVENT, { detail: question })); }

export function readAlfredKey(): string | null { try { return localStorage.getItem(KEY); } catch { return null; } }
function writeAlfredKey(value: string | null) { try { if (value) localStorage.setItem(KEY, value); else localStorage.removeItem(KEY); } catch { /* not kept */ } }

/** WEEK-PLAN-001: the one question Alfred is asked; each placement comes back as a card to SAVE or SKIP. */
export const PLAN_MY_WEEK_ASK = "Plan my next 7 days. Use my shifts and sleep, my open tasks and project steps, birthdays and home jobs that are due. Offer each placement as a card for a specific day; I'll save the ones I want. Keep work nights light, never plan over sleep, and treat unknown time as unknown, not free. Say what you left unplanned and why.";
/** DAY-OFF-PLAN-001 (APPS-PICKS-002 pick 33, after Motion/Reclaim): one day off, drafted as cards to SAVE or SKIP. */
export const PLAN_MY_DAY_OFF_ASK = "Plan my next day off. Use my sleep and recovery, open tasks and project steps, routines, people's dates, home jobs that are due, my calendar and recent daily notes if I've shared them. Leave room to rest after nights. Offer each item as a card for a specific time of that day; I'll save the ones I want. Treat unknown time as unknown, not free, and say what you left out and why.";
/** ALFRED-COACH-001: three bounded jobs, grounded in existing BEYOND authority and records. */
export const COACH_NOW_ASK = "Explain today's situation from BEYOND's current records and existing Engine recommendation. Separate what is recorded, what BEYOND already recommends, and what is still unknown. Tell me what is already handled and what choice is actually mine. Do not create or rank a new recommendation.";
export const COACH_REVIEW_ASK = "Review my last 7 lived days against the 7 before. Use get_days, cite the recorded numbers and sample sizes, name uncertainty, and distinguish observation from interpretation. Do not create a new BEYOND recommendation.";
export const PLAN_MY_NIGHT_FILL = "Plan my night. Tonight I want to ";
// LIFE-HUB-001: grouped Plan · Remember · Review so the message box stays in view.
type StarterGroup = "Plan" | "Remember" | "Review";
const STARTER_GROUPS: StarterGroup[] = ["Plan", "Remember", "Review"];
// ALFRED-004: the starters are the ideas the owner asked for; each is one question Alfred already knows how to answer.
const STARTERS: { label: string; group: StarterGroup; ask?: string; fill?: string }[] = [
  { label: "Plan my next day off", group: "Plan", ask: PLAN_MY_DAY_OFF_ASK },
  { label: "Plan my week", group: "Plan", ask: PLAN_MY_WEEK_ASK },
  { label: "Help me get something done", group: "Plan", fill: "Help me get this done: " },
  // UX-POLISH-001: one tap into each personal-OS area; each fills the sentence for him to finish.
  { label: "Write a routine", group: "Plan", fill: "My routine before shift is: " },
  { label: "Remember a birthday", group: "Remember", fill: "Remember a birthday: " },
  { label: "Add a house job", group: "Remember", fill: "House job: " },
  { label: "How am I doing?", group: "Review" },
  // ASK-RECORDS-001 (APPS-PICKS-003 pick 34, after Rewind): Alfred already searches your history; this makes it findable.
  { label: "Ask my records", group: "Review", fill: "From my records, when did I last " },
  { label: "What am I forgetting?", group: "Review" },
  { label: "Weekly review", group: "Review", ask: "Give me my weekly review: my last 7 lived days against the 7 before (sleep against shifts, protein, water, training, urges and clean days). What slipped, and one thing to try this week." },
  { label: "Plan my flip", group: "Plan", ask: "Plan my next flip between nights and days from my schedule: when to sleep, when to stop caffeine, when to eat and when to get light. Offer reminders for the parts I want." },
  { label: "Meal plan + grocery list", group: "Plan", ask: "Plan my meals for the next 3 days around my shifts from my saved meals and protein target (pre-shift, mid-shift, after I wake), then a grocery list I can save as a note." },
  { label: "When did I last…?", group: "Remember", fill: "When did I last " },
];
const SPEAK = "beyond.alfredSpeak";
const usd = (v: number) => (v > 0 && v < 0.01 ? v.toFixed(3) : v.toFixed(2));
const plain = (text: string) => text.replace(/\*\*/g, "").replace(/^#+\s*/gm, "").replace(/^\s*[-*•]\s+/gm, "");

/** ALFRED-VOICE-001: the message box speaks like Alfred, not like a sample log. One line per lived day. */
export const ALFRED_PROMPTS = [
  "Report in, sir. Water, meals, sleep or what's next.",
  "What's the mission tonight?",
  "Tell me what's done, what's due or what to remember.",
  "Log it, plan it or ask. I'm listening.",
  "Shall I take a note, sir?",
  "Back from the night? Tell me how it went.",
] as const;
export function placeholderFor(now: Date): string {
  const lived = new Date(now.getTime() - (16 * 60 + 30) * 60_000); // the 16:30 lived-day boundary
  const n = Math.floor(Date.UTC(lived.getFullYear(), lived.getMonth(), lived.getDate()) / 86_400_000);
  return ALFRED_PROMPTS[((n % ALFRED_PROMPTS.length) + ALFRED_PROMPTS.length) % ALFRED_PROMPTS.length]!;
}

/** GRAYSON-ONE-MEMORY-001: MORE · Memory is the one memory list; the sheet opens it (at one fact when it has one). */
const memorySource = (id?: string): ContextSource => id
  ? { key: `PERSONAL_FACT:${id}`, kind: "PERSONAL_FACT", id, revision: "", title: "Memory", text: "", classification: "Operator statement", lifecycle: "ACTIVE", freshness: "" }
  : { key: "ALFRED_MEMORY:all", kind: "ALFRED_MEMORY", id: "", revision: "", title: "Memory", text: "", classification: "Operator statement", lifecycle: "ACTIVE", freshness: "" };
export function AlfredSheet({ open, onClose, onSaved, onOpenTrain, onOpenTonight, onOpenRecord, draft }: { open: boolean; onClose: () => void; onSaved: () => void; onOpenTrain?: () => void; onOpenTonight?: () => void; onOpenRecord?: ((source: ContextSource) => void) | undefined; draft?: { key: number; text: string; send?: boolean } | undefined }) {
  // GRAYSON-DELTA-KNOWS-001: which memories are standing orders, for the Used line.
  const [orderIds, setOrderIds] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    if (!open) return;
    let alive = true;
    const read = () => void getStandingOrderIds().then((ids) => { if (alive) setOrderIds(ids); }).catch(() => undefined);
    read();
    window.addEventListener("beyond:memory-changed", read);
    return () => { alive = false; window.removeEventListener("beyond:memory-changed", read); };
  }, [open]);
  const [key, setKey] = useState<string | null>(() => readAlfredKey());
  const [draftKey, setDraftKey] = useState("");
  const [included, setIncluded] = useState(false);
  const [snapshot, setSnapshot] = useState<PlanningContext | null>(null);
  const [selectedSource, setSelectedSource] = useState<ContextSource | null>(null);
  const [contextNotice, setContextNotice] = useState<string | null>(null);
  const lastContext = useRef<PlanningContext | null>(null), working = useRef(false);
  const [turns, setTurns] = useState<AlfredTurn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [spent, setSpent] = useState(0);
  const [monthSpent, setMonthSpent] = useState(() => getMonthSpend());
  const dictation = useDictation(); // GRAYSON-DICTATE-001: the shared Web Speech hook
  const listening = dictation.listening;
  // ALFRED-004 talk mode: Alfred reads his answers aloud, and a spoken message sends itself.
  const [speak, setSpeak] = useState(() => { try { return localStorage.getItem(SPEAK) === "1"; } catch { return false; } });
  const [calendarTomorrow, setCalendarTomorrowState] = useState(usesCalendarTomorrow);
  const [editingReminder, setEditingReminder] = useState<string | null>(null);
  const [limitsOpen, setLimitsOpen] = useState(false);
  const [cap, setCap] = useState<number | null>(() => getMonthlyCap());
  const [capDraft, setCapDraft] = useState("");
  const [auto, setAuto] = useState(() => automaticAlfredOn());
  const dictationRun = useRef(0);
  const session = useRef<AlfredSession | null>(null);
  const recordsRefreshed = useRef(false);
  const end = useRef<HTMLDivElement>(null);

  // A fresh conversation (and a fresh read of the records) each time the sheet opens.
  useEffect(() => { if (open) { session.current = null; recordsRefreshed.current = false; setEditingReminder(null); setTurns([]); setError(null); setSpent(0); setMonthSpent(getMonthSpend()); setIncluded(false); setSnapshot(null); setSelectedSource(null); lastContext.current = null; setContextNotice(null); } }, [open]);
  useEffect(() => {
    if (!open || !draft) return;
    // COMMAND-BAR-001: DO IT from search sends straight through the usual route: free helper first.
    if (draft.send) void ask(draft.text, "everyday", true); else setText(draft.text);
  }, [open, draft?.key]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [turns, busy]);

  /**
   * FREE-HELPER-001: everyday messages try BEYOND's free helper first. If it understands all of it, it
   * answers or makes the cards itself, free and offline. Anything it isn't sure of goes to Alfred as
   * before; if Alfred can't be reached (no key, no signal, at the monthly limit) the helper does what
   * it can and says what's left. THINK HARDER and the planning starters always go to Alfred.
   */
  async function ask(question: string, depth: AlfredDepth = "everyday", freeOnly = false) {
    const q = question.trim();
    if (!q || busy || working.current) return;
    if (depth === "deep") return sendToAlfred(q, depth);
    const alfredReady = !!key && navigator.onLine && !capReached();
    working.current = true; setBusy(true); setError(null);
    let route: "alfred" | "done" = "done";
    try {
      if (isQuestion(q)) {
        const answer = (await deltaAnswer(q).catch(() => null)) ?? await answerQuestion(q);
        if (answer) { setText(""); setTurns((all) => [...all, { role: "user", text: q }, { role: "alfred", free: true, text: answer }]); return; }
        // Not something the helper answers: Alfred's path reports plainly if he can't be reached.
        route = "alfred"; return;
      }
      const result = interpret(q, await readHelperContext());
      // FREE-HELPER-002: food it doesn't know is looked up free in MEAL's food search first; Alfred's
      // paid estimate is one tap away instead of automatic.
      const foods = result.unknown.map(foodQuery);
      const onlyFood = result.unknown.length > 0 && foods.every((f) => f !== null);
      // Anything else unsure goes to Alfred whole. Nothing understood at all also goes there, so an offline,
      // keyless or capped Alfred says why and keeps the words in the box, as before.
      if (!onlyFood && ((result.unknown.length && alfredReady) || result.cards.length === 0)) { route = "alfred"; return; }
      const ctx = result.cards.length ? await buildPlanningContext(included) : null;
      const left = onlyFood ? " I don't know that food yet. Find it free below, or ask Delta to estimate it." : result.unknown.length ? ` I couldn't do “${result.unknown.join("”, “")}”. ${whyNoAlfred()}` : "";
      const cards = result.cards.map((proposal, n) => ({ id: `free-${Date.now()}-${n}`, proposal }));
      const context = ctx ? { recordVersion: ctx.recordVersion, personalVersion: ctx.personalVersion, actionVersion: ctx.actionVersion, taskVersions: ctx.taskVersions, routineVersions: ctx.routineVersions } : undefined;
      // ALFRED-ACT-001: clear low-risk logs run now with UNDO; the rest stay cards. Only a fully understood message.
      const acted = context ? await act(cards, context, "helper", result.unknown.length === 0) : null;
      const ran = acted?.result ? Object.keys(acted.result.done).length : 0;
      setText("");
      setTurns((all) => [...all, { role: "user", text: q }, {
        role: "alfred", free: true,
        // ALFRED-MULTI-001: one line for the whole message; each card says its own state (and why, if one didn't save).
        text: (acted?.unchecked ? acted.unchecked : helperSummary(cards.length, ran, !!acted?.result?.stopped, !!acted?.overCap)) + left,
        ...(onlyFood ? { foods: foods as string[], estimate: q } : {}),
        ...(acted?.result ? { context: acted.result.context } : context ? { context } : {}),
        proposals: cards.map((c) => withAct(c, acted)),
      }]);
    } catch {
      setText(q); setError("The free helper couldn't read your records. Nothing changed. Try again.");
    } finally {
      working.current = false; setBusy(false);
      // COMMAND-BAR-001: words sent from search stay free; anything that needs Alfred waits for SEND.
      if (route === "alfred" && freeOnly) { setText(q); setError("That needs Delta. Tap SEND to ask Delta, or change the words."); }
      else if (route === "alfred") void sendToAlfred(q, depth);
    }
  }

  function whyNoAlfred(): string {
    if (!key) return "Delta needs a Claude key (Connect Delta, above).";
    if (!navigator.onLine) return "Delta needs a signal; try again when you have one.";
    if (capReached()) return "Delta is at this month's limit (Limits, below).";
    return "";
  }

  async function sendToAlfred(question: string, depth: AlfredDepth = "everyday") {
    const q = question.trim();
    if (!q || busy || working.current) return;
    if (!key) { setText(q); setError("Delta needs a Claude key. Add it under Connect Delta, above. The free helper works without one."); return; }
    working.current = true;
    setBusy(true); setError(null); setText("");
    // An undone card counts as not saved; ALFRED-ACT-001: one BEYOND saved at once is "logged", not "confirmed".
    const decisions = Object.fromEntries(turns.flatMap((t) => t.proposals ?? []).map((p) => [p.id, p.immediate && p.state === "saved" ? "logged" as const : p.state]));
    const userTurn: AlfredTurn = { role: "user", text: q, ...(depth === "deep" ? { deep: true } : {}) };
    setTurns((all) => [...all.filter((turn) => !(turn.failed && turn.text === q && !!turn.deep === !!userTurn.deep)), userTurn]);
    let meteredSession: AlfredSession | null = null, usageBefore = 0;
    function chargeUsage() {
      if (!meteredSession) return;
      const charged = meteredSession.usageUsd - usageBefore;
      usageBefore = meteredSession.usageUsd;
      if (charged > 0) { setSpent((s) => s + charged); setMonthSpent(addSpend(charged)); }
    }
    function resetForPersonalChange() {
      session.current = null;
      lastContext.current = null;
      recordsRefreshed.current = false;
      setTurns([userTurn]);
      setSelectedSource(null);
      setSnapshot(null);
      setContextNotice("Personal context changed. This request starts a fresh model conversation. Earlier requests cannot be recalled.");
    }
    async function readContext() {
      return buildPlanningContext(included).catch(() => { throw new Error("CONTEXT_UNAVAILABLE"); });
    }
    async function send(next: PlanningContext) {
      if (lastContext.current && lastContext.current.personalVersion !== next.personalVersion) resetForPersonalChange();
      if (lastContext.current && lastContext.current.recordVersion !== next.recordVersion) recordsRefreshed.current = true;
      const policy = { includePersonal: included, assertFresh: async () => {
        if (await personalContextVersion(included) !== next.personalVersion || await operatorContextVersion(included) !== next.recordVersion) throw new Error("CONTEXT_CHANGED");
      } };
      if (!session.current) {
        const { AlfredSession } = await loadClient();
        session.current = new AlfredSession(key!, next.text, policy);
      } else session.current.updateContext(next.text, policy);
      lastContext.current = next;
      setSnapshot(next);
      meteredSession = session.current;
      usageBefore = meteredSession.usageUsd;
      const clock = new Date(next.readAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
      const message = recordsRefreshed.current
        ? `[BEYOND: records refreshed at ${clock}. Numbers quoted in earlier turns may be out of date; use the BEYOND RECORDS above.]\n${q}`
        : q;
      return session.current.send(message, decisions, depth);
    }
    try {
      if (!navigator.onLine) throw new Error("ALFRED_OFFLINE");
      let next = await readContext();
      let reply;
      try {
        reply = await send(next);
      } catch (error) {
        if (!(error instanceof Error && error.message === "CONTEXT_CHANGED")) throw error;
        chargeUsage();
        const fresh = await readContext();
        if (fresh.personalVersion !== next.personalVersion) { resetForPersonalChange(); throw error; }
        if (fresh.recordVersion === next.recordVersion) throw error;
        next = fresh;
        reply = await send(next);
      }
      recordsRefreshed.current = false;
      const context: ProposalContext = { recordVersion: next.recordVersion, personalVersion: next.personalVersion, actionVersion: next.actionVersion, taskVersions: next.taskVersions, routineVersions: next.routineVersions };
      // ALFRED-ACT-001: his clear low-risk logs run now with UNDO, through the same guarded confirm as SAVE.
      const acted = reply.proposals.length ? await act(reply.proposals, context, "alfred", true) : null;
      const notice = acted?.unchecked ?? (acted?.overCap ? OVER_CAP_NOTE : undefined);
      setTurns((all) => [...all, { role: "alfred", text: reply.text, ...(notice ? { notice } : {}), sources: [...new Map([...next.sources, ...(reply.sources ?? [])].map((s) => [s.key, s])).values()], context: acted?.result?.context ?? context, proposals: reply.proposals.map((p) => withAct(p, acted)) }]);
      if (speak && reply.text && typeof speechSynthesis !== "undefined") { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(plain(reply.text))); }
    } catch (e) {
      if (e instanceof Error && e.message === "CONTEXT_CHANGED" && lastContext.current) {
        const personalVersion = await personalContextVersion(included).catch(() => null);
        if (personalVersion !== null && personalVersion !== lastContext.current.personalVersion) resetForPersonalChange();
      }
      const reason = e instanceof Error && e.message === "ALFRED_OFFLINE"
        ? "Delta needs a connection. Your local records and draft are still here."
        : await loadClient().then(({ describeAlfredError }) => describeAlfredError(e), () => "Delta could not load. Your draft is still here.");
      const fresh = e instanceof Error && e.message === "CONTEXT_TOO_LARGE";
      setTurns((all) => all.map((turn) => turn === userTurn ? { ...turn, failed: { reason, fresh } } : turn));
      setText(q);
    } finally {
      chargeUsage();
      working.current = false; setBusy(false);
    }
  }

  /**
   * ALFRED-ACT-001: run a message's clear low-risk logs now. Any that can't run (the records moved, the command refused)
   * simply stay cards. His own writes advance this conversation's context, as a SAVE does.
   * ALFRED-MULTI-001: in the order he said them, at most MAX_AT_ONCE per message (more: none at once, and he is told);
   * one that didn't save says why on its card, and the ones after it say they wait for SAVE. Never silent.
   */
  async function act(cards: { id: string; proposal: AlfredProposal }[], context: ProposalContext, source: ProposalSource, understoodAll: boolean) {
    let acted: Awaited<ReturnType<typeof runImmediate>>, ids: Set<string>;
    try {
      const plan = await planAct(cards, source, { understoodAll });
      if (!plan.ids.size) return plan.overCap ? { overCap: true } : null;
      ids = plan.ids;
      acted = await runImmediate(cards, ids, context, included);
    } catch { return { unchecked: "BEYOND couldn't check these just now, so nothing was saved at once. SAVE the ones you want." }; }
    if (Object.keys(acted.done).length) {
      if (lastContext.current && lastContext.current.recordVersion === context.recordVersion && lastContext.current.personalVersion === context.personalVersion) {
        lastContext.current = { ...lastContext.current, personalVersion: acted.context.personalVersion, recordVersion: acted.context.recordVersion ?? lastContext.current.recordVersion };
      }
      // Written is written: a failing refresh or haptic must not turn saved entries back into SAVE cards (a second write).
      try { captureCommitFeedback()("LIGHT"); } catch { /* feedback is best-effort */ }
      try { onSaved(); } catch { /* the entries are saved; TODAY refreshes on its next load */ }
    }
    return { result: acted, notes: heldNotes(cards, ids, acted, describeConfirmError) };
  }
  type Acted = { result?: Awaited<ReturnType<typeof runImmediate>>; notes?: Record<string, string>; overCap?: boolean; unchecked?: string } | null;
  const withAct = <C extends { id: string; proposal: AlfredProposal }>(c: C, acted: Acted) => {
    const done = acted?.result?.done[c.id], held = acted?.notes?.[c.id];
    return done ? { id: c.id, proposal: c.proposal, state: "saved" as const, immediate: true, ...(done.undo ? { undo: done.undo, auto: done.window } : {}) } : { id: c.id, proposal: c.proposal, state: "pending" as const, ...(held ? { held } : {}) };
  };
  /** ALFRED-ACT-001: hold the UNDO window open while he hovers or focuses it; close it when it runs out. */
  function setWindow(turnIndex: number, id: string, change: (w: UndoWindow) => UndoWindow | undefined) {
    setTurns((all) => all.map((t, i) => i !== turnIndex || !t.proposals ? t : { ...t, proposals: t.proposals.map((p) => {
      if (p.id !== id || !p.auto) return p;
      const next = change(p.auto);
      if (next) return { ...p, auto: next };
      const { auto: _auto, undo: _undo, ...rest } = p;
      return rest;
    }) }));
  }

  async function decide(turnIndex: number, id: string, save: boolean, remember = false) {
    const turn = turns[turnIndex]; const card = turn?.proposals?.find((p) => p.id === id);
    if (!turn || !card || card.state !== "pending" || working.current) return;
    working.current = true; setBusy(true);
    const acknowledge = captureCommitFeedback();
    try {
      if (save && !turn.context) throw new Error("CONTEXT_CHANGED");
      const proposal = remember && card.proposal.kind === "log_meal" ? { ...card.proposal, remember: true } : card.proposal;
      if (save && proposal.kind === "add_reminder" && proposal.due_date && proposal.due_date < resolveDeltaDate("today", await readDeltaDateContext())!) {
        setError("That date has passed. Change the date before saving.");
        return;
      }
      const confirmed = save ? await confirmContextProposal(proposal, turn.context!, included) : null;
      const result = confirmed?.result ?? {};
      if (save) { acknowledge("LIGHT"); if (["remember", "standing_order", "forget", "memory_retire", "memory_restore", "person_date", "home_item"].includes(card.proposal.kind)) window.dispatchEvent(new Event("beyond:memory-changed")); if (card.proposal.kind === "routine_tick" || card.proposal.kind === "routine_edit") window.dispatchEvent(new Event("beyond:routines-changed")); onSaved(); }
      // The operator's own save (a "remember" card) is not an outside change: carry the new version
      // forward for this conversation's other cards and its next question, nothing else.
      const before = turn.context!.personalVersion, after = confirmed?.personalVersion;
      const advance = (c: AlfredTurn["context"]) => (c && after && c.personalVersion === before && c.recordVersion === turn.context?.recordVersion ? { ...c, personalVersion: after, ...(confirmed?.recordVersion ? { recordVersion: confirmed.recordVersion } : {}) } : c);
      if (after && lastContext.current?.personalVersion === before && lastContext.current.recordVersion === turn.context?.recordVersion) lastContext.current = { ...lastContext.current, personalVersion: after, recordVersion: confirmed?.recordVersion ?? lastContext.current.recordVersion };
      setTurns((all) => all.map((t, i) => {
        const context = advance(t.context);
        const next = context === t.context ? t : { ...t, ...(context ? { context } : {}) };
        return i !== turnIndex ? next : { ...next, proposals: next.proposals!.map((p) => p.id === id ? { ...p, ...(save ? { proposal } : {}), state: save ? "saved" : "skipped", ...(result.undo ? { undo: result.undo } : {}), ...(result.memoryFactId ? { memoryFactId: result.memoryFactId } : {}) } : p) };
      }));
      if (result.open === "TRAIN" && onOpenTrain) { onClose(); onOpenTrain(); }
      if (result.open === "TONIGHT" && onOpenTonight) { onClose(); onOpenTonight(); }
    } catch (e) {
      setError(e instanceof Error && e.message === "CONTEXT_CHANGED" ? "Your context changed. Ask again before saving this proposal. Nothing changed." : describeConfirmError(e));
    } finally { working.current = false; setBusy(false); }
  }

  // CARD-UNDO-001: a saved log card can be taken back once, with the same void the LOG sheet's UNDO uses.
  /**
   * GRAYSON-MEAL-LOOKUP-001 default 6: FIND "x" FREE looks it up inline (saved meals, USDA, Open Food Facts) and shows
   * the top match as a card, with no Alfred call and no cost; the full search sheet stays one tap away (SEARCH ALL
   * FOODS). With inline lookup off in FOOD LOOKUP, it opens the search sheet as before.
   */
  async function findFree(turnIndex: number, food: string) {
    if (!readFoodLookupSettings().helperInline) { findFood(food); return; }
    if (busy || working.current) return;
    working.current = true; setBusy(true); setError(null);
    try {
      const found = await lookupFood(food);
      const top = found.matches[0];
      if (!top) { setTurns((all) => all.map((t, i) => i !== turnIndex ? t : { ...t, notice: `No match for “${food}”. SEARCH ALL FOODS, or ask Delta to estimate it.` })); return; }
      const ctx = await buildPlanningContext(included);
      const context = { recordVersion: ctx.recordVersion, personalVersion: ctx.personalVersion, actionVersion: ctx.actionVersion, taskVersions: ctx.taskVersions, routineVersions: ctx.routineVersions };
      const card = { id: `find-${Date.now()}`, proposal: cardFromMatch(top, { name: food, amountGuessed: true }) as AlfredProposal, state: "pending" as const };
      setTurns((all) => all.map((t, i) => i !== turnIndex ? t : { ...t, context: t.context ?? context, foods: t.foods!.filter((f) => f !== food), proposals: [...(t.proposals ?? []), card] }));
    } catch {
      setError("The food lookup couldn't finish. Nothing changed. Try again, or SEARCH ALL FOODS.");
    } finally { working.current = false; setBusy(false); }
  }
  /** GRAYSON-MEAL-LOOKUP-001: a pending card fixed in place (amount, another match, an estimate's lines). */
  function updateCard(turnIndex: number, id: string, proposal: AlfredProposal) {
    setTurns((all) => all.map((t, i) => i !== turnIndex || !t.proposals ? t : { ...t, proposals: t.proposals.map((c) => c.id === id && c.state === "pending" ? { ...c, proposal } : c) }));
  }
  async function undoCard(turnIndex: number, id: string) {
    const card = turns[turnIndex]?.proposals?.find((p) => p.id === id);
    if (!card?.undo || card.state !== "saved" || working.current) return;
    // ALFRED-ACT-001: a log saved at once can be undone only while its window is open.
    if (card.immediate && !undoOpen(card.auto)) { setWindow(turnIndex, id, () => undefined); return; }
    working.current = true; setBusy(true); setError(null);
    try {
      if (card.immediate) { if (await undoAct(card.undo, card.auto!) !== "UNDONE") throw new Error("UNDO_FAILED"); }
      // Review of #1125: a fix UNDO that finds the entry changed since (or already put back) undoes nothing; say so.
      else if (!(await undoSavedLog(card.undo))) throw new Error("UNDO_FAILED");
      onSaved();
      // Review of #385: his own UNDO is not an outside change; carry the record version forward like a SAVE.
      const before = turns[turnIndex]!.context?.recordVersion;
      const after = before !== undefined ? await operatorContextVersion(included) : undefined;
      setTurns((all) => all.map((t, i) => {
        const context = t.context && before !== undefined && after && t.context.recordVersion === before ? { ...t.context, recordVersion: after } : t.context;
        const next = context === t.context ? t : { ...t, ...(context ? { context } : {}) };
        return i !== turnIndex ? next : { ...next, proposals: next.proposals!.map((p) => { if (p.id !== id) return p; const { auto: _auto, ...rest } = p; return { ...rest, state: "undone" as const }; }) };
      }));
      if (after && lastContext.current && lastContext.current.recordVersion === before) lastContext.current = { ...lastContext.current, recordVersion: after };
    } catch { setError("That couldn't be undone. Change it from LOG or the day's history."); }
    finally { working.current = false; setBusy(false); }
  }

  function talk(lead = "") {
    if (!dictation.supported) { setError("Voice isn't available in this browser. Type instead."); return; }
    if (listening) { dictation.stop(); return; }
    const run = ++dictationRun.current;
    dictation.start({
      interim: true,
      onWords: (words) => { if (dictationRun.current === run) setText(lead + words); },
      // A shift debrief is a conversation, so it goes straight to Alfred; plain talk tries the free helper first.
      onDone: (words) => {
        if (dictationRun.current === run && (speak || lead) && words.trim()) void (lead ? sendToAlfred(lead + words) : ask(words));
      },
    });
  }

  function startFresh(resetMeter = true) {
    dictationRun.current++;
    dictation.abort();
    setText("");
    session.current = null;
    lastContext.current = null;
    recordsRefreshed.current = false;
    setTurns([]); setSnapshot(null); setSelectedSource(null); setError(null); setEditingReminder(null);
    if (resetMeter) setSpent(0);
    setContextNotice("Fresh conversation. Earlier requests sent to Claude cannot be recalled.");
  }

  function chooseContext(value: boolean) {
    startFresh(false);
    setIncluded(value);
  }

  function editReminder(turnIndex: number, id: string, values: { due_date?: string | undefined; when_note?: string | undefined }) {
    setTurns((all) => all.map((turn, i) => i === turnIndex ? {
      ...turn,
      proposals: turn.proposals?.map((card) => card.id === id && card.state === "pending" && card.proposal.kind === "add_reminder"
        ? { ...card, proposal: { ...card.proposal, ...values } } : card),
    } as AlfredTurn : turn));
  }

  function toggleSpeak() {
    const next = !speak; setSpeak(next);
    try { localStorage.setItem(SPEAK, next ? "1" : "0"); } catch { /* not kept */ }
    if (!next && typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }

  return <LogSheet open={open} title="DELTA" onClose={onClose} canClose={() => !busy}>
    <AlfredContextPanel included={included} onIncluded={chooseContext} busy={busy} snapshot={snapshot} selected={selectedSource} onSelected={setSelectedSource} onOpenRecord={onOpenRecord} />
    {contextNotice && <p role="status" className="meta">{contextNotice}</p>}
    {!key && <details className="alfred-setup">
      <summary className="disclosure-row">Connect Delta (optional)</summary>
      <p>Delta answers from your records and logs things for you; you confirm every record.</p>
      <p className="meta">Delta runs on Claude. Paste your key from console.anthropic.com → API Keys. It stays on this phone and is sent only to Anthropic.</p>
      <label className="field">Claude API key<input className="input" type="password" autoComplete="off" aria-label="Claude API key" value={draftKey} onChange={(e) => setDraftKey(e.target.value)} /></label>
      <button type="button" className="btn-primary" disabled={!draftKey.trim().startsWith("sk-")} onClick={() => { writeAlfredKey(draftKey.trim()); setKey(draftKey.trim()); setDraftKey(""); }}>SAVE KEY</button>
    </details>}
    {!key && <p className="meta">The free helper works without a key: log water, meals, sleep, weight, reminders and more, or ask about your records.</p>}
    <>
      <div className="alfred-log" aria-live="polite">
        {turns.length === 0 && <div className="alfred-starters">
          <section className="alfred-coach" aria-labelledby="alfred-coach-title">
            <div className="alfred-coach__lead">
              <p className="alfred-turn__who">DELTA / COACH</p>
              <h3 id="alfred-coach-title">Understand. Plan. Decide.</h3>
              <p>Grounded in your BEYOND records. Delta explains and drafts; BEYOND keeps recommendation authority, and you approve every change.</p>
            </div>
            <div className="alfred-coach__grid">
              <button type="button" disabled={busy} onClick={() => void sendToAlfred(COACH_NOW_ASK)}><span>01 / NOW</span><strong>Explain today</strong><small>Facts, existing guidance and the choice that remains.</small></button>
              <button type="button" disabled={busy} onClick={() => void sendToAlfred(PLAN_MY_WEEK_ASK)}><span>02 / NEXT 7</span><strong>Draft my week</strong><small>Shifts, sleep and commitments. Save only what fits.</small></button>
              <button type="button" disabled={busy} onClick={() => void sendToAlfred(COACH_REVIEW_ASK)}><span>03 / REVIEW</span><strong>Read the pattern</strong><small>Two recorded weeks, sample sizes and uncertainty.</small></button>
            </div>
            <div className="alfred-coach__actions">
              {/* GRAYSON-NIGHTPLAN-001: he says what he wants tonight; Delta offers one card with his shift and sleep around it. */}
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => setText(PLAN_MY_NIGHT_FILL)}>PLAN MY NIGHT</button>
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => talk("Shift debrief: ")}>DEBRIEF MY SHIFT</button>
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => setText("Help me adjust the draft because: ")}>ADJUST A PLAN</button>
            </div>
          </section>
          <p className="meta">Or say or type anything: what happened, what you need, or what BEYOND should remember.</p>
          <details className="alfred-coach__more">
            <summary>MORE THINGS DELTA CAN DO</summary>
            {STARTER_GROUPS.map((g) => <div key={g} className="alfred-starter-group" role="group" aria-label={g}>
              <p className="alfred-turn__who">{g.toUpperCase()}</p>
              <div className="alfred-starter-grid">{STARTERS.filter((q) => q.group === g).map((q) => <button type="button" key={q.label} className="btn-secondary" disabled={busy} onClick={() => (q.fill ? setText(q.fill) : void sendToAlfred(q.ask ?? q.label))}>{q.label}</button>)}</div>
            </div>)}
          </details>
        </div>}
        {turns.map((t, i) => <div key={i} className={`alfred-turn alfred-turn--${t.role}`}>
          <p className="alfred-turn__who">{t.role === "user" ? (t.deep ? "YOU · THINK HARDER" : "YOU") : t.free ? "BEYOND · FREE" : "DELTA"}</p>
          {t.text && <AlfredText text={t.text} sources={t.sources} onSource={setSelectedSource} />}
          {/* GRAYSON-DELTA-KNOWS-001: which of his memories, orders and learnings the answer cited, by name. */}
          {t.role === "alfred" && t.text && t.sources && <UsedLine text={t.text} sources={t.sources} orderIds={orderIds} onOpen={onOpenRecord} />}
          {t.failed && <div className="alfred-card__row">
            <p role="alert">Didn't send. {t.failed.reason}</p>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => t.failed!.fresh ? startFresh() : void sendToAlfred(t.text, t.deep ? "deep" : "everyday")}>
              {t.failed.fresh ? "START FRESH" : "RETRY"}
            </button>
          </div>}
          {t.notice && <p className="meta">{t.notice}</p>}
          {t.foods && <div className="alfred-card__row alfred-find">
            {t.foods.map((f) => <button key={f} type="button" className="btn-secondary" disabled={busy || !navigator.onLine} onClick={() => void findFree(i, f)}>FIND “{f}” FREE</button>)}
            {readFoodLookupSettings().helperInline && (() => {
              const looked = [...(t.proposals ?? [])].reverse().find((c) => c.proposal.kind === "log_meal" && c.id.startsWith("find-"));
              const q = t.foods[0] ?? (looked?.proposal.kind === "log_meal" ? looked.proposal.name : undefined);
              return q ? <button type="button" className="btn-secondary" disabled={busy || !navigator.onLine} onClick={() => findFood(q)}>SEARCH ALL FOODS</button> : null;
            })()}
            {t.estimate && key && <button type="button" className="btn-secondary" disabled={busy || capReached()} onClick={() => void sendToAlfred(t.estimate!, "everyday")}>ASK DELTA TO ESTIMATE</button>}
          </div>}
          {t.proposals?.map((p) => <div key={p.id} className="alfred-card" role="group" aria-label={describeProposal(p.proposal)}>
            <p>{describeProposal(p.proposal)}</p>
            {p.state === "pending" && describeProposalNote(p.proposal) && <p className="meta">{describeProposalNote(p.proposal)}</p>}
            {p.state === "pending" && p.held && <p className="meta">{p.held}</p>}
            {p.state === "pending" && p.proposal.kind === "log_meal" && (p.proposal.per || p.proposal.items?.length || p.proposal.source) && <MealCardExtras proposal={p.proposal} busy={busy}
              onChange={(next) => updateCard(i, p.id, next)} />}
            {p.state === "pending" && p.proposal.kind === "add_reminder" && p.proposal.due_date && p.proposal.when_note && <ReminderAlertLine dueAt={p.proposal.due_date} remindAt={p.proposal.when_note} title={p.proposal.title} />}
            {["remember", "person_date", "home_item"].includes(p.proposal.kind) && <p className="meta">Personal facts are available to Delta by default. Corrections keep history. Stop using removes them from active context; it does not erase them. New exports require this build or newer.</p>}
            {p.state === "pending" && p.proposal.kind === "add_reminder" && <>
              <button type="button" className="btn-secondary alfred-reminder-change" disabled={busy} aria-expanded={editingReminder === p.id}
                onClick={() => setEditingReminder(editingReminder === p.id ? null : p.id)}>CHANGE</button>
              {editingReminder === p.id && <div className="alfred-reminder-fields">
                <label className="field">Reminder date<input className="input" type="date" value={p.proposal.due_date ?? ""} disabled={busy}
                  onChange={(e) => editReminder(i, p.id, e.target.value
                    ? { due_date: e.target.value } : { due_date: undefined, when_note: undefined })} /></label>
                <label className="field">Reminder time (optional)<TimeBox disabled={busy || !p.proposal.due_date}
                  value={/^\d{2}:\d{2}$/.test(p.proposal.when_note ?? "") ? p.proposal.when_note ?? "" : ""}
                  onChange={(hhmm) => editReminder(i, p.id, { when_note: hhmm || undefined })} /></label>
              </div>}
            </>}
            {p.state === "pending" ? <div className="alfred-card__row">
              <button type="button" className="btn-primary" disabled={busy} onClick={() => void decide(i, p.id, true)}>{confirmLabel(p.proposal)}</button>
              {p.proposal.kind === "log_meal" && !p.proposal.saved_meal_id && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void decide(i, p.id, true, true)}>SAVE + REMEMBER MEAL</button>}
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => void decide(i, p.id, false)}>SKIP</button>
            </div> : p.state === "saved" && p.auto && p.undo ? <ActUndo window={p.auto} label={describeProposal(p.proposal)} busy={busy}
                onUndo={() => void undoCard(i, p.id)} onPause={() => setWindow(i, p.id, (w) => pauseWindow(w))} onResume={() => setWindow(i, p.id, (w) => resumeWindow(w))} onExpire={() => setWindow(i, p.id, () => undefined)} />
            : <div className="alfred-card__row"><p className="meta">{p.state === "saved" ? (p.proposal.kind === "open_training" || p.proposal.kind === "rough_week" ? "Opened." : p.immediate ? "Logged. To change it, use LOG or HISTORY." : p.memoryFactId ? "Remembered." : "Saved.") : p.state === "undone" ? (p.proposal.kind === "log_meal" && p.proposal.remember ? "Undone. The saved meal stays in MY MEALS." : "Undone. Nothing of it is counted.") : "Skipped."}</p>
              {p.state === "saved" && p.memoryFactId && onOpenRecord && <button type="button" className="btn-secondary" disabled={busy} aria-label={`Open in Memory: ${describeProposal(p.proposal)}`} onClick={() => onOpenRecord(memorySource(p.memoryFactId))}>OPEN</button>}
              {p.state === "saved" && p.undo && !p.immediate && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void undoCard(i, p.id)} aria-label={`Undo: ${describeProposal(p.proposal)}`}>UNDO</button>}</div>}
          </div>)}
        </div>)}
        {busy && <p className="meta" role="status">Delta is reading your records…</p>}
        <div ref={end} />
      </div>
      {error && <p role="alert">{error}</p>}
      <form className="alfred-input" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
        <textarea className="input" rows={2} aria-label="Message Delta" placeholder={placeholderFor(new Date())} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="alfred-input__row">
          <button type="button" className="btn-secondary" aria-pressed={listening} onClick={() => talk()}>{listening ? "STOP" : "TALK"}</button>
          {/* ALFRED-003: everyday answers are quick and cheap; this one question goes to the deeper model. */}
          <button type="button" className="btn-secondary" disabled={busy || !text.trim()} onClick={() => void ask(text, "deep")}>THINK HARDER</button>
          <button type="submit" className="btn-primary" disabled={busy || !text.trim()}>SEND</button>
        </div>
      </form>
      <p className="meta alfred-foot"><button type="button" className="alfred-link" aria-pressed={speak} onClick={toggleSpeak}>{speak ? "Speaking answers" : "Speak answers"}</button>{onOpenRecord && <>{" · "}<button type="button" className="alfred-link" onClick={() => onOpenRecord(memorySource())}>Memory</button></>}{" · "}<button type="button" className="alfred-link" aria-expanded={limitsOpen} onClick={() => { setLimitsOpen(!limitsOpen); setCapDraft(cap ? cap.toFixed(2) : ""); }}>Limits</button>{key && <>{" · "}<button type="button" className="alfred-link" onClick={() => { writeAlfredKey(null); setKey(null); }}>Remove key</button></>}</p>
      {limitsOpen && <div className="alfred-limits" role="group" aria-label="Delta limits">
        <p className="meta">BEYOND's estimate of this month: ${usd(monthSpent)}{cap ? ` of your $${cap.toFixed(2)} limit` : ", no limit set"}. At the limit Delta stops until next month; everything else keeps working. For a hard ceiling, also set a spend limit in the Anthropic console.</p>
        <label className="field">After midnight, 'tomorrow' means
          <select className="input" aria-label="After midnight, 'tomorrow' means" value={calendarTomorrow ? "calendar" : "sleep"} onChange={(e) => {
            const calendar = e.target.value === "calendar";
            setCalendarTomorrow(calendar);
            setCalendarTomorrowState(calendar);
          }}>
            <option value="sleep">the day after I sleep</option>
            <option value="calendar">the next calendar day</option>
          </select>
        </label>
        <form className="alfred-limits__row" onSubmit={(e) => { e.preventDefault(); const v = Number(capDraft); if (Number.isFinite(v) && v > 0) { setMonthlyCap(v); setCap(getMonthlyCap()); } }}>
          <label className="field">Monthly limit ($)<input className="input" type="number" inputMode="decimal" min={0.01} step="0.01" value={capDraft} onChange={(e) => setCapDraft(e.target.value)} /></label>
          <button type="submit" className="btn-secondary" disabled={!(Number(capDraft) > 0)}>SET LIMIT</button>
          {cap !== null && <button type="button" className="btn-secondary" onClick={() => { setMonthlyCap(null); setCap(null); setCapDraft(""); }}>NO LIMIT</button>}
        </form>
        <label style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 44 }}>
          <input type="checkbox" className="beyond-check" checked={auto} onChange={(e) => { setAutomaticAlfred(e.target.checked); setAuto(e.target.checked); }} />
          <span>Automatic Delta: write TODAY's brief and the weekly review on its own</span>
        </label>
        <p className="meta">{auto ? "On. These run without you asking (Haiku, the cheap model)." : "Off. Delta only speaks when you open it and ask."}</p>
      </div>}
      <button type="button" className="btn-secondary alfred-new" disabled={busy} onClick={() => startFresh()}>NEW CONVERSATION</button>
      <p className="meta alfred-cost">This conversation ≈ ${usd(spent)} · this month ≈ ${usd(monthSpent)}{cap ? ` of $${cap.toFixed(2)}` : ""}</p>
    </>
  </LogSheet>;
}

/**
 * ALFRED-ACT-001: the confirmation of a log BEYOND saved at once. UNDO is a real button, never focused for him; the
 * countdown is visual only (screen readers hear "Logged" once, not every second), and it holds while he hovers or
 * focuses the confirmation (WCAG 2.2.1), so a keyboard or screen-reader user is never raced. When it runs out the
 * entry stays, editable from LOG or HISTORY.
 */
function ActUndo({ window: w, label, busy, onUndo, onPause, onResume, onExpire }: { window: UndoWindow; label: string; busy: boolean; onUndo: () => void; onPause: () => void; onResume: () => void; onExpire: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const held = w.pausedLeft !== undefined;
  useEffect(() => {
    if (held) return;
    const tick = () => { const t = Date.now(); setNow(t); if (t > w.until) onExpire(); };
    const timer = setInterval(tick, 250);
    tick();
    return () => clearInterval(timer);
  }, [w.until, held]);
  const left = Math.max(0, Math.ceil((held ? w.pausedLeft! : w.until - now) / 1000));
  return <div className="alfred-card__row alfred-act" onMouseEnter={onPause} onMouseLeave={onResume} onFocus={onPause}
    onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onResume(); }}>
    <p className="meta">Logged.</p>
    <button type="button" className="btn-secondary" disabled={busy} onClick={onUndo} aria-label={`Undo: ${label}`}>UNDO</button>
    <span className="meta alfred-act__left" aria-hidden="true">{held ? "held" : `${Math.min(left, ACT_UNDO_MS / 1000)}s`}</span>
  </div>;
}

/**
 * ALFRED-001: Alfred writes light Markdown (bold, "- " lists, short headings). Rendered as React
 * elements, never as HTML, so nothing he writes can inject markup.
 */
function inline(line: string, sources?: ContextSource[], onSource?: (source: ContextSource) => void) {
  return line.split(/(\[\[[^\]]+\]\]|\*\*[^*]+\*\*)/g).map((part, i) => {
    if (part.startsWith("[[")) {
      const source = sources?.find((s) => s.key === part.slice(2, -2));
      return source && onSource ? <button key={i} type="button" className="alfred-link" onClick={() => onSource(source)}>Source: {source.title}</button> : <span key={i}>[Source unavailable]</span>;
    }
    return part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : part; });
}
/** GRAYSON-DELTA-KNOWS-001: "Used: your order "…", 1 memory." under an answer; each name opens its line in YOU › MEMORY. */
export function UsedLine({ text, sources, orderIds, onOpen }: { text: string; sources: ContextSource[]; orderIds: ReadonlySet<string>; onOpen?: ((source: ContextSource) => void) | undefined }) {
  const used = usedLine(text, sources, orderIds);
  if (!used) return null;
  return <p className="meta alfred-used" data-alfred-used>Used:{" "}{used.parts.map((p, i) => <span key={p.source.key}>{i ? ", " : ""}{onOpen
    ? <button type="button" className="alfred-link" onClick={() => onOpen(p.source)}>{p.label}</button> : p.label}</span>)}.</p>;
}
export function AlfredText({ text, sources, onSource }: { text: string; sources?: ContextSource[] | undefined; onSource?: ((source: ContextSource) => void) | undefined }) {
  const blocks: ReactElement[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) { blocks.push(<ul key={blocks.length}>{list.map((item, i) => <li key={i}>{inline(item, sources, onSource)}</li>)}</ul>); list = []; } };
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    const item = /^\s*(?:[-*•]|\d+\.)\s+(.*)$/.exec(line);
    if (item) { list.push(item[1]!); continue; }
    flush();
    if (!line.trim()) continue;
    const heading = /^#{1,4}\s+(.*)$/.exec(line);
    blocks.push(heading ? <p key={blocks.length} className="alfred-turn__head">{inline(heading[1]!, sources, onSource)}</p> : <p key={blocks.length}>{inline(line, sources, onSource)}</p>);
  }
  flush();
  return <div className="alfred-turn__text">{blocks}</div>;
}
