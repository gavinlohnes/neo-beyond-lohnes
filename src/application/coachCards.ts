import { getActiveDay, hasActivePlannedWork } from "./queries";
import { getActiveWorkoutSession, getLastAdvancingTemplate, getProgressionSuggestion, getUndoneSetIds } from "./trainQueries";
import { getProgrammeView } from "./trainingProgrammeQueries";
import { getBlockView } from "./trainingBlock";
import { resolveTemplateExercises } from "./customTemplateQueries";
import { getWorkoutPlan } from "./workoutChanges";
import { suggestNextTemplate } from "../engine/trainSuggestion";
import { getExperiments } from "./tryExperiment";
import { getWeeklySummary } from "./weeklyQueries";
import { getReasoningKnowledge } from "./learningQueries";
import { db } from "../persistence/db";
import type { PerformedSet } from "../domain/workout/types";
import { countsTowardBest } from "../domain/workout/types";
import type { WhyTrace } from "../domain/intelligence/types";
import { readYourNumbers, YOUR_NUMBER_DEFAULTS, type YourNumberId, type YourNumbers } from "./yourNumbers";
import { getEffectiveWorkoutSessions, shiftMovedSets } from "./effectiveSessions";

export type CoachDestination = "TRAIN" | "JOURNAL" | "WEEKLY" | "DELTA";
/** GRAYSON C6.4: every card carries why it exists (its rule and the dated facts it read). */
export interface CoachCard { id: string; key: string; title: string; evidence: string; destination: CoachDestination; why: WhyTrace }
const pct = (x: number) => `${Math.round(x * 100)}%`;
const shortDate = (iso: string | Date) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
/**
 * The rule each TRAIN card names. GRAYSON-YOUR-NUMBERS-001: built from his numbers; a number he changed says
 * "your number" (with the defaults, the words are exactly today's).
 */
export function trainRule(values: Readonly<YourNumbers> = YOUR_NUMBER_DEFAULTS): Record<string, string> {
  const mine = (id: YourNumberId) => (values[id] !== YOUR_NUMBER_DEFAULTS[id] ? ", your number" : "");
  const share = (id: "reEntryPercent" | "deloadPercent") => `${pct(values[id] / 100)}${mine(id) ? " (your number)" : ""}`;
  const reEntry = share("reEntryPercent");
  return {
    REDUCE: "Progression (locked): every required set came in under the rep range, so the next increment down.",
    RE_ENTRY: `Re-entry: ${values.reEntryDays} or more days since this lift${mine("reEntryDays")}, so about ${reEntry} of the last load.`,
    EASE_BACK: `Ease back: you chose EASE BACK for your rough week, so about ${reEntry} of the last load on the first session back.`,
    DELOAD: `Deload: ${values.stallSessions} sessions in a row without a record${mine("stallSessions")}, so about ${share("deloadPercent")} of the stalled load, once.`,
  };
}
/** The defaults' words (today's). */
export const TRAIN_RULE: Record<string, string> = trainRule();
const key = (kind: string, evidence: unknown) => JSON.stringify([kind, evidence]);

/** Approved 4.0-b order; reads only. Existing feature screens own confirmation and writes. */
export async function getCoachCards(now = new Date(), suggestedVariant: "STANDARD" | "REDUCED" | "RESET" = "STANDARD"): Promise<CoachCard[]> {
  const cards: CoachCard[] = [];
  const rules = trainRule(readYourNumbers());
  const [day, active, programme] = await Promise.all([getActiveDay(), getActiveWorkoutSession(), getProgrammeView(now)]);
  const declared = day ? await hasActivePlannedWork(day.id) : false;
  const template = active?.templateId ?? programme.planned.templateId ?? (declared ? suggestNextTemplate(await getLastAdvancingTemplate()) : null);
  if (template && active?.sessionType !== "RECOVERY" && (active || suggestedVariant !== "RESET")) {
    const variant = active ? (active.sessionType === "REDUCED" ? "REDUCED" : "STANDARD") : suggestedVariant === "REDUCED" ? "REDUCED" : "STANDARD";
    const [exercises, undone, sessions] = await Promise.all([active ? getWorkoutPlan(active).then((plan) => plan.today) : resolveTemplateExercises(template, variant), getUndoneSetIds(), getEffectiveWorkoutSessions()]);
    const finished = new Set(sessions.filter((s) => s.status === "COMPLETED" || s.status === "PARTIAL").map((s) => s.id));
    for (const ex of exercises) {
      const advice = await getProgressionSuggestion(template, variant, ex.exerciseId, now);
      if (!["DELOAD", "RE_ENTRY", "REDUCE"].includes(advice.recommendation)) continue;
      // GRAYSON-OLD-RECORDS-001 L9b: a moved workout's sets show its new day.
      const sets = (await shiftMovedSets(await db.performedSets.where("exerciseId").equals(ex.exerciseId).toArray() as unknown as PerformedSet[]))
        .filter((s) => finished.has(s.sessionId) && !undone.has(s.id) && countsTowardBest(s) && !s.substitutedName && s.reps > 0)
        .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt) || a.id.localeCompare(b.id));
      const last = sets.slice(-3).reverse();
      cards.push({ id: `TRAIN:${template}:${variant}:${ex.exerciseId}`, key: key("TRAIN", [template, variant, ex.exerciseId, advice, sets.slice(-16).map((s) => [s.id, s.weight, s.reps])]), title: ex.name, evidence: advice.reason, destination: "TRAIN",
        // L12: EASE BACK after a rough week is its own reason, not a 14-day gap.
        why: { rule: advice.reason.startsWith("Easing back after your rough week") ? rules.EASE_BACK! : rules[advice.recommendation] ?? advice.reason, facts: [
          { label: "Lift", value: `${ex.name} · ${variant === "REDUCED" ? "reduced" : "standard"} session` },
          ...(last.length ? [{ label: "Last sets", value: last.map((s) => `${s.weight} lb × ${s.reps} (${shortDate(s.recordedAt)})`).join(", ") }] : []),
        ] } });
    }
  }
  const experiments = await getExperiments();
  for (const experiment of experiments.filter((e) => e.entry.status === "OPEN" && now >= e.to).sort((a, b) => a.to.getTime() - b.to.getTime() || a.entry.id.localeCompare(b.entry.id))) {
    cards.push({ id: `JOURNAL:${experiment.entry.id}`, key: key("JOURNAL", experiment.entry), title: `Review your test: ${experiment.what}`, evidence: `Your ${experiment.days}-day test ended ${experiment.to.toLocaleDateString()}. Review the recorded results and choose your verdict in Journal.`, destination: "JOURNAL",
      why: { rule: "A test you started has reached its end date; only you give the verdict.", facts: [{ label: "Test", value: experiment.what }, { label: "Ran", value: `${shortDate(experiment.from)} – ${shortDate(new Date(experiment.to.getTime() - 86_400_000))} (${experiment.days} days)` }] } });
  }
  const weekly = await getWeeklySummary(now);
  if (weekly.calorieProposal.kind === "PROPOSAL") {
    const p = weekly.calorieProposal;
    cards.push({ id: "WEEKLY:calories", key: key("WEEKLY", p), title: `Review ${p.kcal} kcal a day`, evidence: `Your existing weekly proposal uses a burn estimate of ${p.maintenance.lowKcal}–${p.maintenance.highKcal} kcal and your goal of ${p.goalWeightLbs} lb. Review its evidence and limits before saving.`, destination: "WEEKLY",
      why: { rule: "Weekly calorie proposal: your burn estimate and your goal weight, saved only if you choose.", facts: [{ label: "Proposal", value: `${p.kcal} kcal a day` }, ...(p.kcal !== p.aimKcal ? [{ label: "Aim", value: `${p.aimKcal} kcal a day; this week's step is capped` }] : []), { label: "Burn estimate", value: `${p.maintenance.lowKcal}–${p.maintenance.highKcal} kcal` }, ...(p.weight ? [{ label: "Weight", value: `${p.weight.lbs} lb (${p.weight.basis === "WEEK_AVERAGE" ? "week average" : "latest"})` }] : []), { label: "Goal", value: `${p.goalWeightLbs} lb` }] } });
  }
  // C6.1: never offer a test on a tag he dropped or disputed. #639 review: if his answers can't be read, only the
  // DELTA card is withheld; the other cards still show.
  const delta = await getReasoningKnowledge(now).catch(() => null);
  if (delta?.suggestion) {
    const s = delta.suggestion;
    cards.push({ id: `DELTA:${s.tag}`, key: key("DELTA", s), title: s.what, evidence: `After ${s.withDays} noted days with #${s.tag}, next-day sleep was ${s.minutesLess} minutes shorter than after ${s.withoutDays} other noted days. A pattern, not proof of a cause. Review the ${s.days}-day test before starting.`, destination: "DELTA",
      why: { rule: "A tag pattern in your notes and next-day sleep. A pattern, not proof of a cause.", facts: [{ label: "Tag", value: `#${s.tag}` }, { label: "Days with it", value: `${s.withDays} noted days` }, { label: "Other days", value: `${s.withoutDays} noted days` }, { label: "Next-day sleep", value: `${s.minutesLess} minutes shorter with it` }] } });
  }
  // GRAYSON-BLOCK-CYCLE-001: on the block's last day, one card offers its review. It opens TRAIN; nothing is applied.
  const block = await getBlockView(now).catch(() => null);
  if (block?.block && block.reviewReady && block.week !== null) {
    cards.push({ id: `BLOCK:${block.block.startDate}`, key: key("BLOCK", [block.block.startDate, block.block.weeks]), title: "Your block ends today. Review it?",
      evidence: `${block.block.weeks} weeks from ${shortDate(`${block.block.startDate}T12:00:00`)}. The review shows what happened, your pace, and up to three changes you accept, edit or keep.`, destination: "TRAIN",
      why: { rule: "Block review (GRAYSON-BLOCK-CYCLE-001): offered on a block's last day; nothing changes unless you accept.", facts: [{ label: "Block", value: block.line ?? "" }] } });
  }
  return cards;
}

const SKIPS = "beyond.coach.skips.v1";
function readDismissals(): Record<string, string> {
  const value: unknown = JSON.parse(localStorage.getItem(SKIPS) ?? "{}");
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.values(value).some((v) => typeof v !== "string")) throw new Error("Coach skips could not be read.");
  return value as Record<string, string>;
}
export function readCoachSkips(): string[] { return Object.values(readDismissals()); }
export function skipCoachCard(card: CoachCard): void {
  // One fingerprint per stable feature identity. Temporarily ineligible advice
  // keeps its dismissal; newer evidence for the same identity replaces it.
  const next = { ...readDismissals(), [card.id]: card.key };
  localStorage.setItem(SKIPS, JSON.stringify(next));
}
