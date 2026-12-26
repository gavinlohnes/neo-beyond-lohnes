import { getDaySummaries } from "../dayLedgerQueries";
import { getActiveDay } from "../queries";
import { getWeekAhead, getWeekTasks } from "../weekAheadQueries";
import { searchRecords } from "../alfred/alfredSearch";
import { getMemories } from "../alfred/alfredMemory";
import { getMonthSpend } from "../alfred/alfredSpend";
import { formatLocalDate } from "../../engine/scheduledContext";
import { livedDayStartOf } from "../reflect";
import { describeShiftRun, shiftRun } from "../shiftRun";
import { getConfirmedKinds } from "../scheduleExceptions";
import { describeTodayPicture, getTodayPicture } from "../todayPicture";
import { getSchedulePattern } from "../queries";
import { getEffectiveProteinTargetG } from "../nutritionTargetQueries";
import * as chrono from "chrono-node";
import { getMeasuredSnapshot } from "../measuredQueries";
import { getMostRecentBodyweight } from "../queries";

/**
 * FREE-HELPER-001: plain questions answered straight from his records, free and offline. Read-only.
 * Every answer says where its numbers come from and how many days stand behind them; a missing log
 * is said to be missing, never read as zero. Anything it doesn't recognise returns null, so the sheet
 * can offer Alfred instead. No advice, no judgments: the facts only.
 */

const hm = (min: number) => `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, "0")}m`;
const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const STOP = new Set(["what", "whats", "what's", "is", "my", "the", "a", "an", "of", "for", "when", "where", "who", "which", "do", "does", "did", "i", "me", "how", "size", "number", "are", "was", "s", "to", "in", "on", "it", "and"]);

async function today() {
  const [active, summaries] = await Promise.all([getActiveDay(), getDaySummaries()]);
  return active ? summaries.find((s) => s.beyondDayId === active.id) ?? null : null;
}

const ASSISTANT = String.raw`(?:delta|alfred|claude|ai)`;
const ASKS_ASSISTANT_COST = new RegExp(String.raw`\b${ASSISTANT}\b.*\bcost\b|\b(?:cost|spent|spend)\b.*\b(?:on|of|with) (?:the )?${ASSISTANT}\b|\b${ASSISTANT}(?:['’]s)? (?:spend|spending|bill|usage)\b`);

export async function answerQuestion(text: string, now = new Date()): Promise<string | null> {
  const q = text.toLowerCase().replace(/[?!.]+$/, "").trim();
  // Review of #366 (B2): only questions about his own logged totals. Advice ("should I…", "enough?"),
  // facts about a food ("calories in a banana"), rates and other days go to Alfred, not today's total.
  // FREE-HELPER-002: how far today's protein is from his own target. Facts only; a missing target is said.
  // OPERATOR-EXPERIENCE-001 slice 2: why TODAY shows its state and NEXT, from the same reading as TODAY's band.
  if (/\bwhy (does|is) today\b|\bwhy\b.*\b(work run|recovery|flip|operating state|says? next)\b|\bwhat('?s| is) next\b|\bwhat state am i\b/.test(q)) {
    const picture = await getTodayPicture(now);
    return picture ? describeTodayPicture(picture) : "No day is started yet.";
  }
  if (/\bprotein\b/.test(q) && /\b(left|remaining|to go|more|short)\b/.test(q) && !/\byesterday\b/.test(q)) {
    const [t, target] = await Promise.all([today(), getEffectiveProteinTargetG()]);
    if (!t) return "No day is started yet.";
    if (target === undefined) return `Protein today: ${t.proteinG !== undefined ? `${Math.round(t.proteinG)} g` : "nothing logged yet"}. No protein target is set.`;
    if (t.proteinG === undefined) return `No protein logged today yet. Target: ${Math.round(target)} g.`; // missing is not zero
    const have = t.proteinG, left = Math.round(target - have);
    return left > 0 ? `${left} g to go: ${Math.round(have)} of ${Math.round(target)} g today.` : `Target reached: ${Math.round(have)} of ${Math.round(target)} g today.`;
  }
  const advice = /\b(should|why|need|enough|better|advice|recommend|healthy|normal|average person|per)\b|\bin (a|an|one|my|the|this|that|\d+)\b/.test(q);
  const mine = /\b(today|so far|tonight|this shift|have i|did i|i've|i have|i had|my)\b/.test(q);
  const otherDay = /\b(mon|tues|wednes|thurs|fri|satur|sun)day\b|\blast (week|month)\b|\bthis (week|month)\b|\bon the\b/.test(q);
  const intake = !advice && !otherDay && mine && !/\byesterday\b/.test(q);

  if (intake && /\b(water|hydrat)/.test(q)) {
    const t = await today();
    if (!t) return "No day is started yet, so there's no water to count.";
    return t.waterOz ? `Water today: ${Math.round(t.waterOz)} oz.` : "No water logged today yet.";
  }
  if (intake && /\bprotein\b/.test(q)) {
    const t = await today();
    if (!t) return "No day is started yet.";
    return t.proteinG !== undefined ? `Protein today: ${Math.round(t.proteinG)} g.` : "No food logged today yet.";
  }
  if (intake && /\b(calories|kcal|cals)\b/.test(q)) {
    const t = await today();
    if (!t) return "No day is started yet.";
    return t.kcal !== undefined ? `Calories today: ${Math.round(t.kcal)} kcal.` : "No food logged today yet.";
  }
  // SUPERCHARGE-001 item 5: more answered free from his records — steps, resting heart rate, weight, this week vs last.
  if (!advice && /\bsteps?\b/.test(q) && !/\byesterday\b/.test(q)) {
    const snap = await getMeasuredSnapshot(now.getTime());
    // The series starts with a 0 anchor; one point means no hours imported yet — missing, never 0.
    const total = snap.stepsToday.length > 1 ? snap.stepsToday.at(-1)!.total : undefined;
    return total !== undefined ? `Steps so far today: ${Math.round(total).toLocaleString("en-US")} (Garmin).` : "No Garmin steps for today yet.";
  }
  if (!advice && /\b(resting (heart rate|hr|pulse)|rhr)\b/.test(q)) {
    const snap = await getMeasuredSnapshot(now.getTime());
    const last = [...snap.resting].reverse().find((p) => p.value !== null);
    return last ? `Resting heart rate: ${Math.round(last.value!)} bpm (${day(new Date(last.from).toISOString())}, Garmin).` : "No Garmin resting heart rate yet.";
  }
  // Body weight only: "what weight did I squat" is a lift question and keeps its own route.
  if (!advice && /\b(my weight|body ?weight|how much do i weigh|what do i weigh|latest weigh-?in)\b/.test(q) && !/\b(goal|squat|bench|deadlift|press|lift|row|curl|reps?)\b/.test(q)) {
    const w = await getMostRecentBodyweight();
    return w !== undefined ? `Latest weight logged: ${w} lb.` : "No weight logged yet.";
  }
  if (!advice && /\b(this week (vs|versus|compared (to|with)|against) last( week)?|week over week|compare (this|my) week)\b/.test(q)) {
    const days = [...(await getDaySummaries())].sort((a, b) => b.livedDayStart.localeCompare(a.livedDayStart));
    const start = livedDayStartOf(now);
    const inWeek = (back: number) => days.filter((d) => { const t = Date.parse(d.livedDayStart); return t <= start.getTime() - back * 7 * 86_400_000 && t > start.getTime() - (back + 1) * 7 * 86_400_000; });
    const describe = (list: typeof days) => {
      const sleep = list.flatMap((d) => (d.sleep.primaryMinutes === undefined ? [] : [d.sleep.primaryMinutes]));
      const protein = list.flatMap((d) => (d.proteinG === undefined ? [] : [d.proteinG]));
      const workouts = list.reduce((n, d) => n + d.workouts.length, 0);
      return `sleep ${sleep.length ? `${hm(sleep.reduce((a, b) => a + b, 0) / sleep.length)} avg (${sleep.length} days)` : "not logged"}, protein ${protein.length ? `${Math.round(protein.reduce((a, b) => a + b, 0) / protein.length)} g avg (${protein.length} days)` : "not logged"}, ${workouts} ${workouts === 1 ? "workout" : "workouts"}`;
    };
    const now7 = inWeek(0), last7 = inWeek(1);
    if (!now7.length && !last7.length) return "No days recorded in the last two weeks.";
    return `Last 7 lived days: ${describe(now7)}.\nThe 7 before: ${describe(last7)}.`;
  }
  if (!advice && /\byesterday\b/.test(q) && /\b(eat|ate|food|calories|protein)\b/.test(q)) {
    // The lived day before the one he's in now (16:30 to 16:30), not just the second-newest record.
    const start = livedDayStartOf(now); start.setDate(start.getDate() - 1);
    const y = (await getDaySummaries()).find((s) => { const t = new Date(s.livedDayStart); return t >= start && t.getTime() < start.getTime() + 24 * 3600_000; });
    if (!y) return "No day is recorded for yesterday.";
    return y.kcal !== undefined || y.proteinG !== undefined
      ? `${day(y.livedDayStart)}: ${y.kcal !== undefined ? `${Math.round(y.kcal)} kcal` : "calories not logged"}, ${y.proteinG !== undefined ? `${Math.round(y.proteinG)} g protein` : "protein not logged"}.`
      : `${day(y.livedDayStart)}: no food logged.`;
  }
  if (!advice && /\b(sleep|slept)\b/.test(q)) {
    const days = [...(await getDaySummaries())].sort((a, b) => b.livedDayStart.localeCompare(a.livedDayStart));
    if (/\blast night\b|\blast sleep\b/.test(q)) {
      const d = days.find((s) => s.sleep.primaryMinutes !== undefined);
      return d ? `Last main sleep logged: ${hm(d.sleep.primaryMinutes!)} (${day(d.livedDayStart)}).` : "No main sleep logged yet.";
    }
    const week = days.slice(0, 7), logged = week.filter((s) => s.sleep.primaryMinutes !== undefined);
    if (!logged.length) return "No main sleep logged in the last 7 days.";
    const avg = logged.reduce((n, s) => n + s.sleep.primaryMinutes!, 0) / logged.length;
    return `Main sleep, last 7 days: average ${hm(avg)}, from ${logged.length} of ${week.length} days logged.`;
  }
  // SHIFT-RUN-001: where today sits in the saved rotation.
  if (/\b(next day off|days? off|when am i off|how many (nights|shifts) left|when am i back on|back on shift|back at work|next night off)\b/.test(q)) {
    const run = shiftRun(now, await getSchedulePattern(), 21, await getConfirmedKinds());
    return run ? `From your saved schedule${run.confirmed ? " and confirmed changes" : ""}: ${describeShiftRun(run)}.` : "There's no saved schedule to read that from. Set it in YOU → Plan → Work schedule.";
  }
  if (/\b(next shift|when do i work|am i working)\b/.test(q)) {
    const w = await getWeekAhead(now);
    // CONTEXT-INTEGRATION-001: say where it came from, and never read a shift into a day that isn't known.
    if (w.days.every((d) => d.basis === "UNKNOWN")) return "There's no saved schedule to read that from. Set it in YOU → Plan → Work schedule.";
    const next = w.days.find((d) => d.basis !== "UNKNOWN" && d.work === "WORK" && (d.date > formatLocalDate(now) || now.getHours() < (d.shiftStartHour ?? 24)));
    const at = next?.shiftStartHour === null || next?.shiftStartHour === undefined ? " (start time not saved)" : `, ${String(next.shiftStartHour).padStart(2, "0")}:00`;
    return next ? `Next shift: ${day(next.date)}${at}. ${next.basis === "RECORDED" ? "Recorded for that day." : next.basis === "CONFIRMED" ? "A schedule change you confirmed." : "From your saved schedule (a forecast)."}` : "No shift on your schedule in the next 7 days.";
  }
  if (/\b(due|planned|on for)\b/.test(q)) {
    const week = await getWeekTasks(now);
    const d = chrono.parse(q, now, { forwardDate: true })[0];
    const date = /\btoday\b/.test(q) ? formatLocalDate(now) : d && !/\bweek\b/.test(q) ? formatLocalDate(d.start.date()) : null;
    const days = date ? week.filter((x) => x.date === date) : week;
    const lines = days.flatMap((x) => [...x.planned.map((o) => `${day(x.date)}: ${o.title} (planned)`), ...x.due.map((o) => `${day(x.date)}: ${o.title} (due)`)]);
    if (date && !week.some((x) => x.date === date)) return null;
    return lines.length ? lines.join("\n") : date ? `Nothing planned or due on ${day(date)}.` : "Nothing planned or due in the next 7 days.";
  }
  // The assistant shows as Delta everywhere now (#969, #972), so "what has Delta cost me" counts too; "alfred" stays for old
  // habits. Delta is also an airline and a plain word, so the question has to be about the assistant's own cost: "Delta …
  // cost", "spent on Delta" or "Delta's spend", and never a flight or a ticket.
  if (ASKS_ASSISTANT_COST.test(q) && !/\b(flights?|airlines?|tickets?|trips?|miles|seats?|bags?)\b/.test(q)) {
    return `Delta this month: about $${getMonthSpend(now).toFixed(2)} (BEYOND's estimate; the Anthropic console has the real bill).`;
  }
  const last = q.match(/^when did i last (.+)$/);
  if (last) {
    const term = last[1]!.replace(/^(log|have|do|eat|go|train|hit)\s+/, "").replace(/\b(a|an|the|my)\b/g, " ").trim();
    if (!term) return null;
    const found = await searchRecords(term, 1);
    if (found.startsWith("No records match")) return `No record mentions "${term}".`;
    const first = found.split("\n")[1];
    return first ? `Newest record mentioning "${term}": ${first}` : null;
  }
  // Lookups in what he asked Alfred to remember ("filter size?", "Sam's birthday?", "locker number?").
  const words = q.replace(/'s\b/g, "").split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w));
  if (words.length && words.length <= 4) {
    const memories = await getMemories();
    const hits = memories.filter((m) => words.every((w) => m.text.toLowerCase().includes(w.endsWith("s") ? w.slice(0, -1) : w)));
    if (hits.length) return hits.slice(0, 3).map((m) => `${m.text} (saved ${day(m.savedAt)})`).join("\n");
  }
  return null;
}
