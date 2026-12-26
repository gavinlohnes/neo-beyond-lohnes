import { DAY_WORDS, resolveDeltaDate, type DeltaDateContext } from "../../domain/deltaDates";
import * as chrono from "chrono-node";
import { formatLocalDate } from "../../engine/scheduledContext";
import type { AlfredProposal } from "../alfred/alfredActions";
import { cleanValues, placeTime, type FixSnapshot } from "../alfred/fixEntryRules";
import type { StateCheckIn, UrgeTrigger } from "../../domain/common/types";

/**
 * FREE-HELPER-001 (owner go 2026-11-01): BEYOND's free helper. It turns plain, common phrasings into
 * the SAME confirm cards Alfred makes, with no AI, no network and no cost. It is deliberately
 * narrow: a clause it isn't sure about is returned as `unknown`, never guessed, so the operator can
 * hand just that part to Alfred. Pure: reads nothing, writes nothing; the caller supplies context.
 */

export interface HelperContext {
  now: Date;
  dates?: DeltaDateContext;
  savedMeals: { id: string; name: string; calories: number; proteinG: number }[];
  openTasks: { id: string; title: string }[];
  openProjects: { id: string; title: string }[];
  routines: { id: string; title: string; steps: { id: string; text: string }[] }[];
  habits?: { id: string; name: string }[];
  logTemplates?: { id: string; name: string; cards: AlfredProposal[] }[];
  collections?: { id: string; name: string; firstFieldId: string; firstFieldLabel: string }[];
  /** GYM-SETS-001: the workout in progress, when there is one; sets can only be logged into it. */
  workout?: { sessionId: string; exercises: { id: string; name: string }[] } | null;
  /** CORRECTIONS-001: today's latest water, sleep and weight logs, the only ones a plain correction can change. */
  lastLogs?: { water?: { id: string; value: number }; sleep?: { id: string; value: number }; weight?: { id: string; value: number } };
  /** ALFRED-FIX-001: the current and previous lived day's meal, water and protein entries, as they stand. */
  entries?: { id: string; dayStartedAt: string; snapshot: FixSnapshot }[];
  /** SHIFT-CORRECT-001: today's effective work marks, the only ones a plain "still working" or "got off at" can fix. */
  workMarks?: { dayId: string; dayStartedAt: string; workDay: boolean; started?: { eventId: string; at: string }; ended?: { eventId: string; at: string } } | null;
}

export interface HelperResult { cards: AlfredProposal[]; unknown: string[] }

const QUESTION = /^(how|what|whats|what's|when|where|who|which|is|are|did|do|does|have|has|am|was|were|show|tell|list)\b/i;
export const isQuestion = (text: string) => text.trim().endsWith("?") || QUESTION.test(text.trim());

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const singular = (s: string) => s.split(" ").map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w)).join(" ");
const key = (s: string) => singular(norm(s).replace(/^(the|my|a|an) /, ""));

/** One unambiguous match: exact name first, else a single item whose name contains (or is contained by) it. */
export function matchOne<T extends { title?: string; name?: string; text?: string }>(items: T[], wanted: string): T | null {
  const w = key(wanted);
  if (!w) return null;
  const name = (t: T) => key(t.title ?? t.name ?? t.text ?? "");
  const exact = items.filter((t) => name(t) === w);
  if (exact.length === 1) return exact[0]!;
  if (exact.length > 1) return null;
  // Review of #366 (B1): never the other way round ("skipped the chicken bowl" contains a meal's name).
  // Every wanted word must be in the name, and cover at least half of the name's real words.
  const words = (s: string) => s.split(" ").filter((x) => x && !FILLER.has(x));
  const want = words(w);
  const loose = items.filter((t) => {
    const have = words(name(t));
    if (!(want.length > 0 && have.length > 0 && want.every((x) => have.includes(x)))) return false;
    // FREE-HELPER-002 (#366 N1): cover more than half the name, or exactly half with distinctive words
    // only (5+ letters). "garage" finds "Clear the garage"; "car" no longer guesses "Pay car", nor "bowl" "Chicken bowl".
    return want.length * 2 > have.length || (want.length * 2 === have.length && want.every((x) => x.length >= 5));
  });
  return loose.length === 1 ? loose[0]! : null;
}

const FILLER = new Set(["the", "a", "an", "my", "of", "to", "for", "and"]);
/** Review of #366: a clause with a negation or a "skip" is never turned into a card. */
const NEGATION = /\b(not|no|never|without|skip|skipped|skipping|didnt|dont|wont|cant|isnt|wasnt|havent|hasnt|didn't|don't|won't|can't|isn't|wasn't|haven't|hasn't)\b|n't\b/i;

const NUMBER_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, half: 0.5, "half a": 0.5 };
const WEEKDAYS: Record<string, string> = { monday: "MO", tuesday: "TU", wednesday: "WE", thursday: "TH", friday: "FR", saturday: "SA", sunday: "SU" };

/** A single forward date chrono is sure about, and the text it matched. */
function oneDate(text: string, now: Date, context: DeltaDateContext = { now }, use24HourClock = false): { date: string; matched: string; hour?: number; minute?: number; ambiguousTime?: true } | null {
  const results = chrono.parse(text, now, { forwardDate: true });
  const dayWord = text.match(DAY_WORDS)?.[0];
  if (results.length === 0 && dayWord) {
    const date = resolveDeltaDate(dayWord, context);
    return date ? { date, matched: dayWord } : null;
  }
  if (results.length !== 1) return null;
  const r = results[0]!;
  if (use24HourClock && r.end) return null;
  const d = r.start.date();
  // Review of #366 (M3): "at 5" doesn't say morning or evening; only am/pm or a 24-hour time is certain.
  const timeSaid = r.start.isCertain("hour");
  const meridiemKnown = r.start.isCertain("meridiem") || /\b\d{1,2}\s*(am|pm|a\.m\.|p\.m\.)\b/i.test(r.text) || d.getHours() >= 13 || /\b(noon|midnight)\b/i.test(r.text) || (use24HourClock ? /\b(?:[01]\d|2[0-3]):[0-5]\d\b/ : /\b(?:0\d|1[3-9]|2[0-3]):[0-5]\d\b/).test(r.text);
  const clock = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const relativeDay = dayWord && !(r.start.isCertain("weekday") && r.start.isCertain("month") && /(?:sun|mon|tues|wednes|thurs|fri|satur)day$/i.test(dayWord));
  const date = relativeDay ? resolveDeltaDate(dayWord, context) : timeSaid && !r.start.isCertain("day") && meridiemKnown ? resolveDeltaDate(clock, context) : null;
  return { date: date ?? formatLocalDate(d), matched: r.text, ...(timeSaid ? (meridiemKnown ? { hour: d.getHours(), minute: d.getMinutes() } : { ambiguousTime: true }) : {}) };
}

const strip = (text: string, part: string) => text.replace(part, " ").replace(/\b(on|by|for|at|this|next)\s*$/i, "").replace(/\s+/g, " ").trim();

function water(c: string): AlfredProposal | null {
  const m = c.match(/^(drank|had|drink|log(?:ged)?)?\s*(\d+(?:\.\d+)?)\s*(oz|ounces?|ml|millilit(?:er|re)s?|l|lit(?:er|re)s?)(\s+(?:of\s+)?water)?$/);
  // Review of #366: "16 oz" alone could be anything; it needs "water" or a drink verb.
  if (!m || (!m[1] && !m[4])) return null;
  m.splice(1, 1);
  const n = Number(m[1]), unit = m[2]!;
  const oz = unit.startsWith("o") ? n : unit.startsWith("m") ? n / 29.5735 : n * 33.814;
  return oz > 0 && oz <= 200 ? { kind: "log_water", oz: Math.round(oz) } : null;
}

function weight(c: string): AlfredProposal | null {
  const m = c.match(/^(?:weigh(?:ed)?(?:\s+in)?(?:\s+at)?|weight(?:\s+is)?|bw)\s*(\d{2,3}(?:\.\d)?)\s*(?:lbs?|pounds)?$/) ?? c.match(/^(\d{2,3}(?:\.\d)?)\s*(?:lbs?|pounds)$/);
  if (!m) return null;
  const lbs = Number(m[1]);
  return lbs >= 50 && lbs <= 700 ? { kind: "log_weight", lbs } : null;
}

function sleep(c: string): AlfredProposal | null {
  const m = c.match(/^(slept|sleep|nap(?:ped)?)\s+(?:for\s+)?(?:(\d+(?:\.\d+)?)\s*(?:h|hrs?|hours?))?\s*(?:and\s+)?(?:(\d+)\s*(?:m|mins?|minutes)?)?$/);
  if (!m || (!m[2] && !m[3])) return null;
  const minutes = Math.round(Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0));
  if (minutes < 5 || minutes > 1440) return null;
  // "slept 30" alone is ambiguous (minutes? hours?); a bare number needs a unit or an hour part.
  if (!m[2] && !/\d+\s*(m|mins?|minutes)$/.test(c)) return null;
  return { kind: "log_sleep", minutes, nap: m[1]!.startsWith("nap") };
}

const WORK_START = /^(at work|clocked in|clock in|started (?:work|my shift|shift)|on shift|on the clock|shift started)$/;
const WORK_END = /^(off work|clocked out|clock out|done (?:with )?(?:work|my shift|shift)|off shift|shift (?:over|done|ended)|finished (?:work|my shift|shift))$/;

function urge(c: string): AlfredProposal | null {
  const m = c.match(/^(?:had an? |log an? |logged an? )?urge(?:\s*(?:[,:\-–]|from|because of|after)?\s*(.*))?$/);
  if (!m) return null;
  const why = (m[1] ?? "").trim();
  // Review of #366 (M2): only a known reason; "urge to quit my job" or "urge 4" isn't a quit-tracker urge.
  const trigger: UrgeTrigger | null = !why ? "OTHER"
    : /^(?:after )?(?:shift|work)$/.test(why) ? "AFTER_SHIFT" : /^stress(?:ed)?$/.test(why) ? "STRESS" : /^(?:tired|exhausted)$/.test(why) ? "TIRED"
    : /^(?:social|friends?|a party|party)$/.test(why) ? "SOCIAL" : /^bored(?:om)?$/.test(why) ? "BORED" : null;
  return trigger ? { kind: "log_urge", trigger } : null;
}

function checkIn(c: string): AlfredProposal | null | "unclear" {
  const found: Record<string, number> = {};
  for (const m of c.matchAll(/\b(energy|stress|mood|soreness|sore|urge|craving)\s*(?:is|at|of|:)?\s*(\d)\b/g)) found[m[1] === "sore" ? "soreness" : m[1] === "craving" ? "urge" : m[1]!] = Number(m[2]);
  const keys = Object.keys(found);
  if (keys.length === 0) return /\bcheck ?-?in\b/.test(c) ? "unclear" : null;
  const { energy, stress, mood, soreness, urge: u } = found;
  const scale = (v: number | undefined) => v !== undefined && v >= 1 && v <= 5;
  const zero = (v: number | undefined) => v !== undefined && v >= 0 && v <= 5;
  // INSIDE-015: mood may be left out; one that is said must be 1–5.
  if (scale(energy) && scale(stress) && (mood === undefined || scale(mood)) && zero(soreness) && zero(u)) {
    return { kind: "check_in", energy: energy as 1, stress: stress as 1, ...(mood !== undefined ? { mood: mood as 1 } : {}), soreness: soreness as 0, alcohol_urge: u as 0 };
  }
  return keys.length >= 2 ? "unclear" : null;
}

/**
 * GRAYSON-DICTATE-001: the check-in reader above, for the check-in sheet's TALK. Fills only the fields he said:
 * energy, stress and mood 1 to 5; soreness and urge 0 to 5 ("sore" means soreness, "craving" means urge). Numbers may
 * be words ("three"). A number out of range is ignored. `interpret` is unchanged.
 */
export type CheckInWords = Partial<Pick<StateCheckIn, "energy" | "stress" | "mood" | "soreness" | "alcoholUrge">>;
const SPOKEN_DIGITS: Record<string, number> = { zero: 0, none: 0, one: 1, two: 2, three: 3, four: 4, five: 5 };
export function readCheckInWords(text: string): CheckInWords {
  const out: CheckInWords = {};
  for (const m of text.toLowerCase().matchAll(/\b(energy|stress|mood|soreness|sore|urge|craving)\s*(?:is|at|of|:)?\s*(\d+|zero|none|one|two|three|four|five)\b/g)) {
    const field = m[1] === "sore" || m[1] === "soreness" ? "soreness" : m[1] === "craving" || m[1] === "urge" ? "alcoholUrge" : m[1] as "energy" | "stress" | "mood";
    const n = /^\d+$/.test(m[2]!) ? Number(m[2]) : SPOKEN_DIGITS[m[2]!]!;
    const ok = field === "soreness" || field === "alcoholUrge" ? n >= 0 && n <= 5 : n >= 1 && n <= 5;
    if (ok) (out as Record<string, number>)[field] = n;
  }
  return out;
}

function meal(c: string, ctx: HelperContext): AlfredProposal | null | "unclear" {
  const manual = c.match(/^(?:ate|had|eat|log(?:ged)?)?\s*(.+?)\s+(\d{2,4})\s*(?:cal|cals|kcal|calories)\b[\s,]*(?:and\s+)?(?:(\d{1,3})\s*g?\s*(?:protein|p)\b)?$/);
  if (manual) {
    if (!manual[3]) return "unclear"; // a card needs protein; don't make it up
    return { kind: "log_meal", name: manual[1]!.trim(), calories: Number(manual[2]), protein_g: Number(manual[3]) };
  }
  const lead = c.match(/^(?:ate|had|eat|log(?:ged)?)\s+(.+)$/);
  const body = (lead ? lead[1]! : c).trim();
  const q = body.match(/^(\d+(?:\.\d+)?|a|an|one|two|three|four|half a|half)\s+(?:x\s+)?(?:servings? of\s+|bowls? of\s+)?(.+)$/);
  const servings = q ? (NUMBER_WORDS[q[1]!] ?? Number(q[1])) : 1;
  const name = q ? q[2]! : body;
  const saved = matchOne(ctx.savedMeals, name);
  if (saved && servings > 0 && servings <= 6) {
    return { kind: "log_meal", saved_meal_id: saved.id, name: saved.name, servings, calories: Math.round(saved.calories * servings), protein_g: Math.round(saved.proteinG * servings) };
  }
  return lead ? "unclear" : null; // "ate X" for an unknown food needs Alfred's estimate
}

const APPOINTMENT_PLACE = new RegExp(String.raw`\s+in ([\p{L}][\p{L} .'-]*?)(?=\s+(?:on\b|at\b|for\b|${DAY_WORDS.source})|$)`, "iu");

function remind(raw: string, ctx: HelperContext): AlfredProposal | null {
  const appointment = raw.match(/^(?:add|put) (.+?) (?:to|on) my calendar[.!]?$/i)
    ?? raw.match(/^(?:I have (?:an? )?)?((?:.+? )?appointment .+)$/i);
  const m = raw.match(/^remind me (?:to |about |that )?(.+)$/i) ?? appointment;
  if (!m) return null;
  let rest = m[1]!.trim();
  const place = appointment ? rest.match(APPOINTMENT_PLACE) : null;
  if (place) rest = rest.replace(place[0], "").trim();
  rest = rest.replace(/\b(at|for) ([01]\d|2[0-3])([0-5]\d)\b/gi, "$1 $2:$3");
  let rrule: string | undefined, due: string | undefined, when: string | undefined;
  const rep = rest.match(/\bevery\s+(day|week|month|(monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?|(\d{1,2})(?:st|nd|rd|th)?(?:\s+of\s+(?:the|each|every)\s+month)?)\b/i);
  if (rep) {
    const what = rep[1]!.toLowerCase();
    const wd = Object.keys(WEEKDAYS).find((d) => what.startsWith(d));
    if (what === "day") rrule = "FREQ=DAILY";
    else if (what === "week") rrule = "FREQ=WEEKLY";
    else if (what === "month") rrule = "FREQ=MONTHLY";
    else if (wd) { rrule = `FREQ=WEEKLY;BYDAY=${WEEKDAYS[wd]}`; due = oneDate(wd, ctx.now, ctx.dates)?.date; }
    else if (rep[3]) {
      const day = Number(rep[3]);
      if (day < 1 || day > 28) return null; // 29th–31st skip short months; let Alfred talk it through
      rrule = `FREQ=MONTHLY;BYMONTHDAY=${day}`;
      const d = new Date(ctx.now.getFullYear(), ctx.now.getMonth(), day, 12);
      if (formatLocalDate(d) < formatLocalDate(ctx.now)) d.setMonth(d.getMonth() + 1);
      due = formatLocalDate(d);
    }
    rest = strip(rest, rep[0]);
  }
  const date = oneDate(rest, ctx.now, ctx.dates, !!appointment);
  if (date?.ambiguousTime) return null;
  if (date) {
    due = due ?? date.date;
    if (date.hour !== undefined) when = `${String(date.hour).padStart(2, "0")}:${String(date.minute ?? 0).padStart(2, "0")}`;
    rest = strip(rest, date.matched);
  }
  const title = rest.replace(/[.!]+$/, "").replace(/^(to|about|that)\s+/i, "").trim();
  if (!title || /^(to|about|that)$/i.test(title) || title.length > 120) return null;
  const today = resolveDeltaDate("today", ctx.dates ?? { now: ctx.now });
  if ((!due && !rrule) || (due && today && due < today)) return null;
  return { kind: "add_reminder", title: title[0]!.toUpperCase() + title.slice(1), due_date: due, repeat_rrule: rrule, when_note: when, ...(place ? { note: place[1]!.trim() } : {}) };
}

function taskAction(c: string, ctx: HelperContext): AlfredProposal | null | "unclear" {
  let m = c.match(/^(?:move|push|reschedule)\s+(.+?)\s+to\s+(.+)$/);
  if (m) {
    const task = matchOne(ctx.openTasks, m[1]!), d = oneDate(m[2]!, ctx.now, ctx.dates);
    if (d && (d.hour !== undefined || d.ambiguousTime)) return "unclear"; // a task has a date, not a time
    return task && d ? { kind: "task_new_date", task_id: task.id, title: task.title, due_date: d.date } : "unclear";
  }
  m = c.match(/^plan\s+(.+)$/);
  if (m) {
    const d = oneDate(m[1]!, ctx.now, ctx.dates);
    if (d && (d.hour !== undefined || d.ambiguousTime)) return "unclear";
    const task = d ? matchOne(ctx.openTasks, strip(m[1]!, d.matched).replace(/\s+(for|on)$/, "")) : null;
    return task && d ? { kind: "task_plan", task_id: task.id, title: task.title, planned_date: d.date } : "unclear";
  }
  const stepForm = c.match(/^add (?:a )?step to (?:the )?(.+?)\s*(?:project)?\s*[:\-–]\s*(.+)$/);
  const toForm = c.match(/^add (.+?) to (?:the )?(.+?) project$/);
  const step = stepForm ? { project: stepForm[1]!, title: stepForm[2]! } : toForm ? { project: toForm[2]!, title: toForm[1]! } : null;
  if (step) {
    const project = matchOne(ctx.openProjects, step.project);
    if (!project) return "unclear";
    const title = step.title.trim();
    return { kind: "add_reminder", title: title[0]!.toUpperCase() + title.slice(1), project_id: project.id, project_title: project.title };
  }
  const done = c.match(/^(?:done|did|finished|completed|complete|mark(?:ed)? done)\s*[:\-–]?\s+(.+)$/) ?? c.match(/^(.+?)\s+(?:is\s+)?done$/);
  const tick = c.match(/^(?:ticked|tick(?: off)?|checked off)\s+(.+)$/);
  const wanted = (tick ?? done)?.[1];
  if (!wanted) return null;
  if (!tick) {
    const habit = /^did\b/.test(c) ? matchOne(ctx.habits ?? [], wanted) : null;
    if (habit) return { kind: "habit_done", habit_id: habit.id, name: habit.name };
    const task = matchOne(ctx.openTasks, wanted);
    if (task) return { kind: "task_done", task_id: task.id, title: task.title };
  }
  const steps = ctx.routines.flatMap((r) => r.steps.map((s) => ({ text: s.text, routine: r, step: s })));
  const hit = matchOne(steps, wanted);
  if (hit) return { kind: "routine_tick", routine_id: hit.routine.id, step_id: hit.step.id, text: hit.step.text, routine_title: hit.routine.title };
  return "unclear";
}

/** Split a logging message into clauses. A reminder, note or step keeps its whole text. */
export function clauses(text: string): string[] {
  const t = text.trim();
  if (/^(remind me|note\b|add (?:a )?step\b|add to\b)/i.test(t)) return [t];
  // A reminder, note or step after other items keeps the rest of the message as one clause.
  const tail = t.search(/[,;]?\s*(?:\band\s+)?\b(remind me|note\s*[:\-–]|add (?:a )?step to)\b/i);
  if (tail > 0) {
    const rest = t.slice(tail).replace(/^[,;]?\s*(?:and\s+)?/i, "");
    return [...clauses(t.slice(0, tail)), rest];
  }
  // "urge, stress" is one thing: keep an urge's reason with it.
  return t.replace(/\burge\s*[,:]\s*/gi, "urge ").split(/\s*(?:,|;|\n|\.\s|\band then\b|\bthen\b|\bplus\b|\band\b)\s*/i).map((s) => s.trim()).filter(Boolean);
}

/** Cards for every clause it is sure about; everything else is `unknown`, word for word. */
export function interpret(text: string, ctx: HelperContext): HelperResult {
  const cards: AlfredProposal[] = [], unknown: string[] = [];
  const template = ctx.logTemplates?.find((item) => norm(item.name) === norm(text));
  if (template) return { cards: structuredClone(template.cards), unknown: [] };
  // Review of #366 (B1, M1): any negation outside a note's own words makes the whole message unclear,
  // so "don't remind me…" or "didn't eat the bowl" is never turned into a card.
  const beforeNote = text.split(/\bnote\s*[:\-–]/i)[0]!;
  // CORRECTIONS-001: "…12 oz, not 16" is a correction, the one "not" that names a number. Only a correction then.
  // Review of #388: only a one-clause message; with anything else in it, nothing is dropped: it goes whole.
  if (/\bnot\s+\d/i.test(beforeNote)) {
    if (clauses(text.replace(/,\s*not\b/gi, " not")).length !== 1) return { cards, unknown: [text.trim()] };
    const fix = correction(text.toLowerCase().replace(/[,;!?]/g, " ").replace(/\s+/g, " ").trim(), ctx);
    return fix && fix !== "unclear" ? { cards: [fix], unknown: [] } : { cards, unknown: [text.trim()] };
  }
  // SHIFT-CORRECT-001: a message about a recorded shift mark is read whole, before the negation check, so "I haven't
  // clocked out" reopens rather than being refused; a clear one is the only card.
  const shift = shiftFix(beforeNote, ctx);
  if (shift === "unclear") return { cards, unknown: [text.trim()] };
  if (shift) return { cards: [shift], unknown: [] };
  if (NEGATION.test(beforeNote.replace(/[’]/g, "'"))) return { cards, unknown: [text.trim()] };
  // ALFRED-FIX-001: a fix names a logged entry whole, before the message is split ("Butter Chicken and Rice").
  const wholeFix = entryFix(text.toLowerCase().trim().replace(/[.!]+$/, "").replace(/^(i |just |also |please )+/, "").replace(/\s+/g, " "), ctx);
  if (wholeFix && wholeFix !== "unclear") return { cards: [wholeFix], unknown: [] };
  for (const raw of clauses(text)) {
    const c = norm(raw.replace(/^(i |just |also |and )+/i, "")).replace(/\boz\b/g, "oz");
    const lower = raw.toLowerCase().trim().replace(/[.!]+$/, "").replace(/^(i |just |also )+/, "");
    let card: AlfredProposal | null | "unclear" = null;
    const note = raw.trim().match(/^note\s*[:\-–]?\s+(.+)$/i);
    if (note) card = { kind: "capture_note", text: note[1]!.trim() };
    else if (/^add to\b/i.test(raw.trim())) {
      const match = raw.trim().match(/^add to\s+(.+?)\s*[:\-–]\s*(.+)$/i);
      const collection = match ? matchOne(ctx.collections ?? [], match[1]!) : null;
      card = collection && match?.[2]?.trim() ? { kind: "collection_add", collection_id: collection.id, collection_name: collection.name, field_id: collection.firstFieldId, field_label: collection.firstFieldLabel, value: match[2].trim() } : "unclear";
    }
    else if (/^remind me\b|^(?:add|put) .+ my calendar[.!]?$|\bappointment\b/i.test(raw.trim())) card = remind(raw.trim(), ctx);
    else if (WORK_START.test(c)) card = { kind: "work_started" };
    else if (WORK_END.test(c)) card = { kind: "work_ended" };
    else if (/^(clean day|today was clean|log clean(?: day)?|clean today)$/.test(c)) card = { kind: "clean_day" };
    else card = entryFix(lower, ctx) ?? correction(lower, ctx) ?? gymSet(lower, ctx) ?? water(lower) ?? weight(lower) ?? sleep(lower) ?? urge(c) ?? checkIn(c) ?? taskAction(lower, ctx)
      ?? (/(^|\s)-\s*\d/.test(lower) ? "unclear" : meal(lower.replace(/[^a-z0-9 .]+/g, " ").replace(/\s+/g, " "), ctx)); // a negative amount is a typo, not a log
    if (card && card !== "unclear") cards.push(card);
    else unknown.push(raw.trim());
  }
  return { cards, unknown };
}

/**
 * FREE-HELPER-002: the food a clause the helper couldn't log talks about, for the free food search.
 * "for dinner I just ate 2 pieces of pepperoni pizza from Little Caesars" → "pepperoni pizza little caesars".
 * Only clauses that say they ate or had something; anything else returns null.
 */
export function foodQuery(clause: string): string | null {
  const c = clause.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
  // Review of #379: "ate" is about food; "had/got/grabbed" only with a meal cue ("had a bad day at work" is not food).
  const m = c.match(/\b(?:ate|eaten|eat|eating)\b\s+(.+)$/)
    ?? (/\b(breakfast|lunch|dinner|supper|snack|slices?|pieces?|servings?|bowl|plate|order)\b/.test(c) ? c.match(/\b(?:had|having|grabbed|got)\b\s+(.+)$/) : null);
  if (!m || /\b(no|not|never|didn't|didnt|skipped|without)\b/.test(c)) return null;
  const words = m[1]!
    .replace(/\b(will you|can you|could you|please|log|my|meal|and protein|protein intake|intake|for (breakfast|lunch|dinner|supper)|just|a|an|the|some|of|from|at|with|piece|pieces|slice|slices|serving|servings|bowl|plate|order|\d+(\.\d+)?|one|two|three|four|half)\b/g, " ")
    .replace(/\s+/g, " ").trim();
  return words.length >= 3 ? words.slice(0, 60) : null;
}

/**
 * GYM-SETS-001: "bench 135 x 8", "squat 225 for 5", "lat pulldown 120 lbs x 10 reps", "pushups 0 x 15".
 * Only during a workout in progress, only for an exercise in it, and never a guessed weight or rep count.
 */
function gymSet(c: string, ctx: HelperContext): AlfredProposal | null | "unclear" {
  if (!ctx.workout) return null;
  const m = c.match(/^(?:did |logged? )?(.+?)\s+(\d{1,4}(?:\.\d)?)\s*(?:lbs?|pounds|lb)?\s*(?:x|×|for|by|times)\s*(\d{1,3})(?:\s*reps?)?$/);
  if (!m) return null;
  const ex = matchOne(ctx.workout.exercises, m[1]!);
  if (!ex) return "unclear";
  const weight = Number(m[2]), reps = Number(m[3]);
  if (!(reps >= 1 && reps <= 100 && weight >= 0 && weight <= 1500)) return "unclear";
  return { kind: "log_set", session_id: ctx.workout.sessionId, exercise_id: ex.id, exercise_name: ex.name, weight, reps };
}

/**
 * CORRECTIONS-001: "that was 12 oz not 16", "make that 12 oz", "sleep was 7 hours not 6", "weight was 210".
 * Changes only today's latest log of that kind, through its correction chain (history kept). When he
 * names the old value it must match, so a correction never lands on the wrong log.
 */
function correction(c: string, ctx: HelperContext): AlfredProposal | null | "unclear" {
  // "actually drank 24 oz" is a new drink, not a correction: "actually" needs "not", "make that" or "should".
  if (!/\b(that was|make that|make it|should be|should have been|was|correct|change|fix)\b/.test(c) || !/\b(not|instead|make (that|it)|should|correct|change|fix)\b/.test(c)) return null;
  const num = (s: string | undefined) => (s === undefined ? undefined : Number(s));
  const logs = ctx.lastLogs ?? {};
  const oz = c.match(/(\d+(?:\.\d+)?)\s*(?:oz|ounces?)\b(?:.*?\bnot\s+(\d+(?:\.\d+)?))?/);
  if (oz && (/\b(water|that|it|drink)\b/.test(c))) {
    const t = logs.water; if (!t) return "unclear";
    const to = num(oz[1])!, from = num(oz[2]);
    if (from !== undefined && Math.round(from) !== Math.round(t.value)) return "unclear";
    return to > 0 && to <= 200 && to !== t.value ? { kind: "correct_log", metric: "water", target_id: t.id, from: t.value, to } : "unclear";
  }
  const hrs = c.match(/\bsleep\b.*?(\d+(?:\.\d+)?)\s*(?:h|hours?|hrs?)\b(?:\s*(\d{1,2})\s*(?:m|min|minutes?)?)?(?:.*?\bnot\s+(\d+(?:\.\d+)?))?/);
  if (hrs) {
    const t = logs.sleep; if (!t) return "unclear";
    const to = Math.round(Number(hrs[1]) * 60 + (num(hrs[2]) ?? 0)), from = num(hrs[3]);
    if (from !== undefined && Math.abs(from * 60 - t.value) > 30) return "unclear";
    return to > 0 && to <= 24 * 60 && to !== t.value ? { kind: "correct_log", metric: "sleep", target_id: t.id, from: t.value, to } : "unclear";
  }
  const w = c.match(/\b(?:weight|weighed|weigh)\b.*?(\d{2,3}(?:\.\d)?)(?:\s*(?:lbs?|pounds))?(?:.*?\bnot\s+(\d{2,3}(?:\.\d)?))?/);
  if (w) {
    const t = logs.weight; if (!t) return "unclear";
    const to = Number(w[1]), from = num(w[2]);
    if (from !== undefined && Math.abs(from - t.value) > 0.05) return "unclear";
    return to >= 50 && to <= 700 && to !== t.value ? { kind: "correct_log", metric: "weight", target_id: t.id, from: t.value, to } : "unclear";
  }
  return null;
}

/**
 * QUICK-ADD-001 (APPS-PICKS-002 pick 1, after Todoist/Things): "dentist Tue 3pm" → a title, a date and an
 * optional time note, using the same offline reader as "remind me to…". Returns null when nothing
 * date-like was understood, or when the words repeat or are ambiguous, so the plain form stays in charge.
 */
export interface QuickAdd { title: string; date: string; time?: string }
export function parseQuickAdd(text: string, now = new Date()): QuickAdd | null {
  const words = text.trim();
  if (!words || /^remind me\b/i.test(words)) return null;
  const card = remind(`remind me to ${words}`, { now } as HelperContext);
  if (!card || card.kind !== "add_reminder" || !card.due_date || card.repeat_rrule) return null;
  return { title: card.title, date: card.due_date, ...(card.when_note ? { time: card.when_note } : {}) };
}

/**
 * A clock time he typed, as HH:MM: "23:00", "2300", "0600", "11pm", "7:30", "6 am". A bare "7" could be 07:00 or 19:00,
 * so it is refused rather than guessed (review of #541).
 */
export function clockOf(h: string, m: string | undefined, ap: string | undefined): string | null {
  let hour = Number(h), minute = Number(m ?? 0);
  if (h.length >= 3 && m === undefined) { hour = Math.floor(Number(h) / 100); minute = Number(h) % 100; }
  else if (m === undefined && !ap) return null;
  if (ap) { if (hour < 1 || hour > 12) return null; hour = (hour % 12) + (ap.startsWith("p") ? 12 : 0); }
  return hour >= 0 && hour < 24 && minute >= 0 && minute < 60 ? `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}` : null;
}
const CLOCK = "(\\d{1,4})(?::(\\d{2}))?\\s*(am|pm|a\\.m\\.|p\\.m\\.)?(?:\\s*hours?)?";
/** "0600" → "06:00"; null when it isn't one clear clock time. */
export function parseClock(text: string): string | null {
  const m = text.trim().toLowerCase().match(new RegExp(`^${CLOCK}$`));
  return m ? clockOf(m[1]!, m[2], m[3]) : null;
}

// SHIFT-CORRECT-001 (Gavin's screenshot, 2026-11-15: "Im still working till 0600. Fix my log").
const STILL_WORKING = /\b(still working(?=\s*(?:$|[.!,;?]|(?:till|til|until|thru|through|to)\s+\d|tonight|this morning|(?:my |a |the )?shift|here|at work))|still (?:at work|on shift|on the clock|clocked in|here at work)|(?:haven'?t|have not|didn'?t|did not|never) (?:clocked|clock|punched|punch) out(?: yet)?|not (?:off|done)(?: (?:work|with work|my shift))? yet|(?:my )?shift (?:isn'?t|is not|hasn'?t|has not) (?:over|ended|done|finished)|re-?open (?:my |the )?shift|un-?end (?:my |the )?shift|(?:i'?m|i am) not (?:off|done)(?: work)?)\b/;
const UNTIL = new RegExp(`\\b(?:till|til|until|to|thru|through)\\s+(?:about\\s+|around\\s+)?${CLOCK}`);
const SAID_END = new RegExp(`\\b(?:got off(?: work)?|clocked out|punched out|finished (?:work|my shift|shift)|left work|shift (?:ended|was over|finished)|off work|(?:i )?(?:was )?done (?:with )?(?:work|my shift))\\s+at\\s+${CLOCK}$|\\bshift end(?:ed)?(?: time)?\\s+(?:to|was|is|should be|should have been|at)\\s+${CLOCK}$`);
const SAID_START = new RegExp(`\\b(?:clocked in|punched in|started (?:work|my shift|shift)|got to work|shift started)\\s+at\\s+${CLOCK}$|\\bshift start(?:ed)?(?: time)?\\s+(?:to|was|is|should be|should have been|at)\\s+${CLOCK}$`);

/**
 * SHIFT-CORRECT-001: a whole message about a recorded shift mark, read before the negation check because "haven't
 * clocked out" is the point, not a negation. "still working (till 0600)" with an end recorded → Reopen shift;
 * "got off at 06:00" / "shift end was 0600" → move the end (a time not reached yet → reopen, since an end is never
 * later than now); "clocked in at 17:45" → move the start. Only today's effective marks; anything unclear → null/"unclear".
 */
function shiftFix(text: string, ctx: HelperContext): AlfredProposal | null | "unclear" {
  const w = ctx.workMarks;
  const c = text.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").trim();
  const reopen = (until?: string | null): AlfredProposal | "unclear" => {
    if (!w?.ended || !w.workDay) return "unclear";
    return { kind: "shift_fix", action: "reopen", day_id: w.dayId, mark_event_id: w.ended.eventId, from_at: w.ended.at, ...(until ? { until } : {}) };
  };
  const sentence = c.split(/[.!?;\n]\s*/).map((x) => x.replace(/^(i |i'm |im |also |just |please )+/, "").trim()).filter(Boolean);
  if (STILL_WORKING.test(c)) {
    if (!w?.ended) return null; // nothing to reopen: the shift is still running in BEYOND
    const u = c.match(UNTIL);
    return reopen(u ? clockOf(u[1]!, u[2], u[3]) : null);
  }
  for (const part of sentence) {
    const end = part.match(SAID_END), start = !end ? part.match(SAID_START) : null;
    const m = end ?? start;
    if (!m) continue;
    const g = m[1] !== undefined ? m.slice(1, 4) : m.slice(4, 7);
    const time = clockOf(g[0]!, g[1], g[2]);
    if (!time || !w) return "unclear";
    const at = placeTime(time, w.dayStartedAt, ctx.now);
    if (!at) return "unclear";
    if (end) {
      if (!w.ended) return "unclear"; // no end recorded: WORK ENDED records now, not a past time
      if (Date.parse(at) > ctx.now.getTime()) return reopen(time);
      if (Date.parse(at) === Date.parse(w.ended.at) || (w.started && Date.parse(at) <= Date.parse(w.started.at))) return "unclear";
      return { kind: "shift_fix", action: "move_end", day_id: w.dayId, mark_event_id: w.ended.eventId, from_at: w.ended.at, to_at: at };
    }
    if (!w.started || Date.parse(at) > ctx.now.getTime() || Date.parse(at) === Date.parse(w.started.at)) return "unclear";
    if (w.ended && Date.parse(at) >= Date.parse(w.ended.at)) return "unclear";
    return { kind: "shift_fix", action: "move_start", day_id: w.dayId, mark_event_id: w.started.eventId, from_at: w.started.at, to_at: at };
  }
  return null;
}

/**
 * ALFRED-FIX-001: "move the butter chicken to 23:00", "change the butter chicken to 11pm", "butter chicken was at 2300",
 * "butter chicken was 600 kcal", "remove the butter chicken". Only an entry in the current or previous lived day whose
 * name matches one way (the newest, when the same name was logged twice); anything else falls through to the other
 * readers, so "move the dentist to friday" is still a task.
 */
function entryFix(c: string, ctx: HelperContext): AlfredProposal | null | "unclear" {
  const entries = ctx.entries ?? [];
  if (!entries.length) return null;
  const find = (wanted: string) => {
    const w = key(wanted.replace(/\b(entry|log|i (just )?(logged|ate|had))\b/g, " "));
    if (!w) return null;
    // Review of #541: an open task, project or routine step that matches wins, so "delete the dinner reservation" is
    // never read as the meal "Dinner".
    const steps = ctx.routines.flatMap((r) => r.steps);
    if (matchOne(ctx.openTasks, wanted) || matchOne(ctx.openProjects, wanted) || matchOne(steps, wanted)) return null;
    const exact = entries.filter((e) => key(e.snapshot.name) === w);
    // Only shorter words for a longer name ("butter chicken" for "Butter Chicken and Rice"), never the reverse:
    // words longer than an entry's name are about something else (review of #541).
    const loose = exact.length ? exact : w.length >= 3 ? entries.filter((e) => key(e.snapshot.name).includes(w)) : [];
    const names = new Set(loose.map((e) => key(e.snapshot.name)));
    return names.size === 1 ? loose.sort((a, b) => a.snapshot.at.localeCompare(b.snapshot.at)).at(-1)! : null;
  };
  const t = CLOCK;
  const move = c.match(new RegExp(`^(?:move|change|set|put)\\s+(?:the time of\\s+)?(?:the |my )?(.+?)\\s+to\\s+(?:at\\s+)?${t}$`))
    ?? c.match(new RegExp(`^(?:the |my )?(.+?)\\s+was\\s+(?:at|eaten at|had at)\\s+${t}$`));
  if (move) {
    const entry = find(move[1]!);
    if (!entry) return null;
    const time = clockOf(move[2]!, move[3], move[4]);
    const to = time ? placeTime(time, entry.dayStartedAt, ctx.now) : null;
    return to && Date.parse(to) !== Date.parse(entry.snapshot.at) ? { kind: "fix_entry", action: "move", entry_id: entry.id, time: time!, entry: entry.snapshot, to_at: to } : "unclear";
  }
  const remove = c.match(/^(?:remove|delete|undo)\s+(?:the |my )?(.+)$/);
  if (remove) {
    const entry = find(remove[1]!);
    return entry ? { kind: "fix_entry", action: "remove", entry_id: entry.id, entry: entry.snapshot } : null;
  }
  const kcal = c.match(/^(?:the |my )?(.+?)\s+(?:was|should be|should have been|is)\s+(\d{1,5})\s*(?:kcal|calories|cals?)$/);
  if (kcal) {
    const entry = find(kcal[1]!);
    if (!entry || entry.snapshot.kind !== "MEAL") return null;
    const values = cleanValues("MEAL", { calories: Number(kcal[2]) }, entry.snapshot);
    return values ? { kind: "fix_entry", action: "correct", entry_id: entry.id, values, entry: entry.snapshot } : "unclear";
  }
  return null;
}
