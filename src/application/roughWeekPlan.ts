import { getHomeTwinView } from "./homeTwin";
import { getRepeatTemplate, getRoughWeekToday, type RoughWeekToday } from "./roughWeekQueries";

/**
 * GRAYSON-COMEBACK-001 Part B (L12): what TRAIN plans today, and what TODAY's existing workout row names, while a rough
 * week covers today or its come-back is due. Same weights throughout; only the form and the routine move.
 */
export interface RoughWeekPlan {
  /** The rough week to show (covering today, or the next one planned). */
  today: RoughWeekToday | null;
  /** REST: no workout planned today. */
  rest: boolean;
  /** SHORT: the routine's REDUCED form. */
  variant: "REDUCED" | null;
  /** HOME: his home form of the routine; REPEAT LAST WEEK: last full week's next routine. Null keeps TRAIN's pick. */
  templateId: string | null;
  /** HOME without a home form yet: say so (he can build one in Home workouts). */
  noHomeForm: boolean;
  /** AROUND IT: the sore area's muscle groups his workout leaves out. */
  leaveOut: string[];
}

export async function getRoughWeekPlan(nextTemplateId: string | null, now = new Date()): Promise<RoughWeekPlan> {
  const today = await getRoughWeekToday(now);
  const plan = today?.plan ?? null;
  const base: RoughWeekPlan = { today, rest: false, variant: null, templateId: null, noHomeForm: false, leaveOut: [] };
  if (!plan) {
    // Not covered today: REPEAT LAST WEEK's routine, when its come-back is due.
    const repeat = await getRepeatTemplate(now);
    return { ...base, templateId: repeat };
  }
  if (plan.keep === "REST") return { ...base, rest: true };
  if (plan.keep === "SHORT") return { ...base, variant: "REDUCED" };
  if (plan.keep === "AROUND") return { ...base, leaveOut: plan.areas };
  // HOME: the home form of the routine TRAIN would pick.
  const twin = nextTemplateId ? (await getHomeTwinView(nextTemplateId).catch(() => null))?.twin ?? null : null;
  return { ...base, templateId: twin?.templateId ?? null, noHomeForm: !twin };
}
