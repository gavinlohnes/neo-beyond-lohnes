import type {
  Capacity,
  DecisionTrace,
  Recommendation,
  StateCheckIn,
} from "../domain/common/types";
import { deriveCapacity } from "./capacity";
import { countWord, lastMainSleeps } from "../domain/yourNumbers";

// FIELD ALPHA Phase 4 truth-hygiene fix: exported so MoreScreen's SYSTEM
// diagnostics can display the real value the Engine actually stamps onto
// every Recommendation.engineVersion, instead of a second, independently
// hardcoded literal that could silently drift from this one.
export const ENGINE_VERSION = "0.2.0";

export interface EvaluateInput {
  beyondDayId: string;
  checkIn: StateCheckIn | null;
  /**
   * PLANNED-WORK-001 (direct owner ruling, 2026-09-20): true only when the
   * operator explicitly declared planned work for today
   * (application/queries.ts's hasActivePlannedWork, reading a
   * PLANNED_WORK_SET event) — never inferred from capacity, schedule, or
   * TRAIN's own rotation state (which always has a "next" template and so
   * can't itself signal "planned"). This module never imports the event
   * type or any TRAIN concept; it only ever sees this one pre-computed
   * boolean, same pattern as hasUnresolvedPostShift/
   * hasEligibleObligationDueOrOverdue below.
   */
  hasPlannedWork: boolean;
  /**
   * Drop 02b: true when the active WORK BeyondDay has an unresolved
   * WORK_PERIOD_ENDED fact (application/queries.ts's hasUnresolvedPostShift
   * — derived from event history, not recomputed here). The Engine stays
   * pure and time-blind; the application layer decides whether this is
   * currently true and passes it in, same as hasPlannedWork.
   */
  hasUnresolvedPostShift: boolean;
  /**
   * INTENT-ARBITRATION-001 (direct owner ruling, 2026-09-15): true when
   * at least one currently-eligible unresolved Obligation classifies as
   * OVERDUE or DUE_TODAY (application/commands.ts computes this via
   * engine/obligationRelevance.ts's hasObligationRequiringArbitration).
   * This module (evaluate.ts) never imports obligationRelevance.ts or sees
   * an Obligation record itself — it has no knowledge of which obligation,
   * its title, or its mission, only this one pre-computed boolean. The
   * application layer decides current eligibility and today's date, same
   * pattern as hasPlannedWork/hasUnresolvedPostShift.
   */
  hasEligibleObligationDueOrOverdue: boolean;
  /**
   * SLEEP-ENGINE-001 (owner approval 2026-10-27): the application layer's
   * deriveShortSleepStreak result — two most recent main sleeps both below
   * the operator's own usual range. It never changes capacity, the rule
   * order or the recommendation kind; under GREEN with planned work it
   * suggests the reduced session. `evidence` is the nights it judged, kept in
   * the trace so "Why this?" can show them. Absent means false.
   */
  shortSleep?: {
    streak: boolean; evidence: string;
    /** GRAYSON-YOUR-NUMBERS-001: how many nights his streak needs (`shortSleepNights`); 2, today's count, when left out. */
    nights?: number | undefined;
  };
}

/** SLEEP-ENGINE-001: read back from a stored trace; older recommendations have no entry and read false. */
export function traceShortSleepStreak(trace: DecisionTrace | undefined): boolean {
  return trace?.inputs.some((input) => input.key === "shortSleepStreak" && input.value === true) ?? false;
}

/**
 * The Engine is the sole source of domain truth for recommendations.
 * It must remain pure: same inputs -> same output, always, with a full trace.
 * UI and persistence never encode this logic themselves.
 */
export function evaluate(input: EvaluateInput): Recommendation {
  const hasCheckIn = input.checkIn !== null;
  const capacityResult = input.checkIn ? deriveCapacity(input.checkIn) : null;
  const capacity: Capacity | null = capacityResult ? capacityResult.capacity : null;
  const reasonCodes = capacityResult ? capacityResult.reasonCodes : [];

  // RED still wins regardless of an unresolved post-shift fact (Decision
  // Register: "On the next check-in, RED capacity still wins; otherwise
  // unresolved post-shift context recommends SHIFT DOWN before generic
  // recovery or execution.").
  const postShiftApplies = capacity !== "RED" && input.hasUnresolvedPostShift;
  const shortSleep = input.shortSleep?.streak === true;

  const matchedRules: DecisionTrace["matchedRules"] = [
    {
      ruleId: "STABILIZE",
      result: capacity === "RED",
      reason: capacity === "RED" ? "RED capacity" : `${capacity ?? "unknown"} capacity`,
    },
    {
      ruleId: "POST_SHIFT_TRANSITION",
      result: postShiftApplies,
      reason: postShiftApplies
        ? "unresolved WORK_PERIOD_ENDED fact"
        : input.hasUnresolvedPostShift
          ? "RED capacity outranks it"
          : "no unresolved WORK_PERIOD_ENDED fact",
    },
    {
      ruleId: "RECOVER",
      result: capacity === "YELLOW" && !postShiftApplies,
      reason: capacity === "YELLOW" ? "YELLOW capacity" : `${capacity ?? "unknown"} capacity`,
    },
    {
      ruleId: "EXECUTE_PLANNED_WORK",
      result: capacity === "GREEN" && input.hasPlannedWork && !postShiftApplies,
      reason:
        capacity === "GREEN" && input.hasPlannedWork && !postShiftApplies
          ? "GREEN capacity with planned work"
          : postShiftApplies
            ? "unresolved post-shift transition outranks planned work"
            : capacity !== "GREEN"
              ? `${capacity ?? "unknown"} capacity, not GREEN`
              : "GREEN capacity with no planned work",
    },
    {
      ruleId: "OBLIGATION_DUE",
      result:
        !(capacity === "RED") &&
        !postShiftApplies &&
        capacity !== "YELLOW" &&
        !(capacity === "GREEN" && input.hasPlannedWork) &&
        input.hasEligibleObligationDueOrOverdue,
      reason: input.hasEligibleObligationDueOrOverdue
        ? capacity === "RED" || postShiftApplies || capacity === "YELLOW" || (capacity === "GREEN" && input.hasPlannedWork)
          ? "a higher-priority rule outranks an OVERDUE/DUE_TODAY obligation"
          : "an OVERDUE or DUE_TODAY obligation is eligible and nothing higher-priority matched"
        : "no OVERDUE or DUE_TODAY obligation is eligible",
    },
  ];

  const trace = (
    kind: Recommendation["kind"],
    selectionReason: string,
  ): DecisionTrace => ({
    engineVersion: ENGINE_VERSION,
    evaluatedAt: new Date().toISOString(),
    inputs: [
      { key: "hasCheckIn", value: hasCheckIn },
      { key: "hasPlannedWork", value: input.hasPlannedWork },
      { key: "hasUnresolvedPostShift", value: input.hasUnresolvedPostShift },
      { key: "hasEligibleObligationDueOrOverdue", value: input.hasEligibleObligationDueOrOverdue },
      { key: "shortSleepStreak", value: shortSleep },
      ...(input.shortSleep?.evidence ? [{ key: "shortSleepEvidence", value: input.shortSleep.evidence }] : []),
    ],
    derived: capacity
      ? [
          { key: "capacity", value: capacity },
          { key: "reasonCodes", value: reasonCodes.join(", ") },
        ]
      : [],
    matchedRules,
    selectedRecommendation: kind,
    selectionReason,
  });

  const base = {
    id: crypto.randomUUID(),
    beyondDayId: input.beyondDayId,
    issuedAt: new Date().toISOString(),
  };

  if (capacity === "RED") {
    return {
      ...base,
      kind: "STABILIZE",
      priority: 1,
      title: "Stabilize first",
      rationale: "Capacity is low. Protect the basics before anything else.",
      suggestedCommand: "START_SHIFT_DOWN",
      trace: trace("STABILIZE", "STABILIZE matched on RED capacity."),
      statusAtIssue: "ACTION",
    };
  }

  if (postShiftApplies) {
    return {
      ...base,
      kind: "POST_SHIFT_TRANSITION",
      priority: 2,
      title: "Shift down after work",
      rationale: "Your shift ended and hasn't been shifted down from yet.",
      suggestedCommand: "START_SHIFT_DOWN",
      trace: trace(
        "POST_SHIFT_TRANSITION",
        "POST_SHIFT_TRANSITION matched after STABILIZE did not — an unresolved work-ended fact outranks RECOVER/EXECUTE_PLANNED_WORK.",
      ),
      statusAtIssue: "ACTION",
    };
  }

  if (capacity === "YELLOW") {
    return {
      ...base,
      kind: "RECOVER",
      priority: 3,
      title: "Protect recovery",
      rationale: "Capacity is constrained.",
      suggestedCommand: "RECOVERY_SESSION",
      trace: trace("RECOVER", "RECOVER matched after STABILIZE and POST_SHIFT_TRANSITION did not."),
      statusAtIssue: "ACTION",
    };
  }

  if (capacity === "GREEN" && input.hasPlannedWork) {
    // GRAYSON-YOUR-NUMBERS-001: the words count the nights his number judged (two by default, today's words).
    const nights = input.shortSleep?.nights ?? 2;
    return {
      ...base,
      kind: "EXECUTE_PLANNED_WORK",
      priority: 4,
      title: shortSleep ? "Proceed with planned work — reduced session" : "Proceed with planned work",
      rationale: shortSleep
        ? `Capacity is good and there is planned work for today. ${lastMainSleeps(nights)} below your usual range, so the reduced session is suggested.`
        : "Capacity is good and there is planned work for today.",
      suggestedCommand: "START_WORKOUT",
      trace: trace(
        "EXECUTE_PLANNED_WORK",
        shortSleep
          ? `EXECUTE_PLANNED_WORK matched after STABILIZE, POST_SHIFT_TRANSITION, and RECOVER did not; ${nights === 1 ? "a short main sleep suggests" : `${countWord(nights)} short main sleeps suggest`} the reduced session.`
          : "EXECUTE_PLANNED_WORK matched after STABILIZE, POST_SHIFT_TRANSITION, and RECOVER did not.",
      ),
      statusAtIssue: "ACTION",
    };
  }

  if (input.hasEligibleObligationDueOrOverdue) {
    return {
      ...base,
      kind: "OBLIGATION_DUE",
      priority: 5,
      title: "An obligation needs attention",
      rationale: "An obligation is overdue or due today.",
      suggestedCommand: "REVIEW_OBLIGATIONS",
      trace: trace(
        "OBLIGATION_DUE",
        "OBLIGATION_DUE matched after STABILIZE, POST_SHIFT_TRANSITION, RECOVER, and EXECUTE_PLANNED_WORK did not — bottom-of-stack per direct owner ruling (2026-09-15).",
      ),
      statusAtIssue: "ACTION",
    };
  }

  return {
    ...base,
    kind: "NO_ACTION_REQUIRED",
    priority: 6,
    title: "No action required",
    rationale: "No rule requires attention right now.",
    suggestedCommand: null,
    trace: trace("NO_ACTION_REQUIRED", "No higher-priority rule matched."),
    statusAtIssue: "NO_ACTION_REQUIRED",
  };
}
