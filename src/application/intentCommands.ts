import { db } from "../persistence/db";
import { newId, nextSeq, resolveCaptureItem } from "./commands";
import { INTENT_WRITE_TABLES, writeAtomically } from "./atomicWrite";
import type { DomainEvent } from "../domain/common/types";
import type { Mission, Obligation } from "../domain/intent/types";
import { deriveNextOccurrenceDate } from "../engine/recurrence";
import { formatLocalDate } from "../engine/scheduledContext";
import { nextFromDone } from "./homeRepeat";
import { freshSteps } from "../domain/intent/homeSteps";
import {
  missionInputSchema,
  missionModifyInputSchema,
  obligationInputSchema,
  obligationModifyInputSchema,
  parseObligation,
  type MissionInput,
  type MissionModifyInput,
  type ObligationInput,
  type ObligationModifyInput,
} from "../persistence/intentValidation";

/**
 * Intent & Commitment Spine — Drop 01 (approved 2026-08-22). Mission and
 * Obligation canonical records are directly mutated (current state,
 * same treatment as BeyondDay's own fields) while every meaningful
 * lifecycle change also produces a real historical DomainEvent — never
 * both a mutation AND silence, never an event with no matching canonical
 * update. UI components must go through these commands, never write to
 * db.missions/db.obligations directly (Drop 01 section 10) — this is
 * also the one seam a future TODAY/Search/COMMAND/LINK surface can share
 * without inventing a second mutation path.
 *
 * Mirrors application/commands.ts's logEvent exactly, except scoped by
 * missionId/obligationId instead of a required beyondDayId — Mission and
 * Obligation are BEYOND's first records that outlive any single day (same
 * reasoning CaptureItem's own doc comment gives for being day-independent
 * — see domain/common/types.ts's DomainEvent.beyondDayId doc comment).
 */
export async function logIntentEvent(
  type: DomainEvent["type"],
  payload: unknown,
  source: DomainEvent["source"],
  correlationId: string,
  scope: { missionId?: string; obligationId?: string },
  causationId?: string,
): Promise<string> {
  const timestamp = new Date().toISOString();
  const event: DomainEvent = {
    id: newId(),
    type,
    occurredAt: timestamp,
    recordedAt: timestamp,
    payload,
    source,
    correlationId,
    seq: await nextSeq(),
    ...(scope.missionId ? { missionId: scope.missionId } : {}),
    ...(scope.obligationId ? { obligationId: scope.obligationId } : {}),
    ...(causationId ? { causationId } : {}),
  };
  await db.events.add(event);
  return event.id;
}

export function notFound(kind: "MISSION" | "OBLIGATION" | "PROJECT", id: string): Error {
  return new Error(`${kind}_NOT_FOUND: no ${kind.toLowerCase()} with id ${id}`);
}

/**
 * Intent Lifecycle Integrity — owner-approved correction (2026-08-23, see
 * docs/UX_DECISIONS.md). Write-side half of the fix: creating or newly
 * linking an Obligation to an already-ARCHIVED Mission is rejected
 * outright, rather than silently accepted and later excluded by
 * intentQueries.ts's getCurrentlyEligibleUnresolvedObligations. Existing
 * historical links predating this Drop are untouched by this check — it
 * only ever runs when a caller explicitly supplies a new missionId.
 */
export function assertMissionActive(mission: Mission): asserts mission is Mission & { status: "ACTIVE" } {
  if (mission.status === "ARCHIVED") {
    throw new Error(`MISSION_ARCHIVED: cannot link an obligation to archived mission ${mission.id}.`);
  }
}

/** PROJECTS-001: new steps may join only an open (ACTIVE or PAUSED) Project. Existing links are never touched. */
export async function assertProjectOpen(projectId: string): Promise<void> {
  const project = await db.projects.get(projectId);
  if (!project) throw notFound("PROJECT", projectId);
  if (project.status === "COMPLETED" || project.status === "CLOSED") {
    throw new Error(`PROJECT_FINISHED: this project is ${project.status.toLowerCase()}. Reopen it before adding steps.`);
  }
}

/** Explicit operator action only (locked doctrine: "the operator retains authority over their creation"). Always source USER — Drop 01 never creates one automatically. */
export async function createMission(input: MissionInput): Promise<Mission> {
  return writeAtomically(INTENT_WRITE_TABLES, async () => {
    const parsed = missionInputSchema.parse(input);
    const now = new Date().toISOString();
    const mission: Mission = {
      id: newId(),
      title: parsed.title,
      ...(parsed.description ? { description: parsed.description } : {}),
      status: "ACTIVE",
      source: "USER",
      seq: await nextSeq(),
      createdAt: now,
      updatedAt: now,
    };
    await db.missions.add(mission);
    const correlationId = newId();
    await logIntentEvent(
      "MISSION_CREATED",
      { commandId: correlationId, missionId: mission.id, title: mission.title },
      "USER",
      correlationId,
      { missionId: mission.id },
    );
    return mission;
  });
}

export async function modifyMission(missionId: string, changes: MissionModifyInput): Promise<Mission> {
  return writeAtomically(INTENT_WRITE_TABLES, async () => {
    const parsed = missionModifyInputSchema.parse(changes);
    const existing = await db.missions.get(missionId);
    if (!existing) throw notFound("MISSION", missionId);
    const updated: Mission = {
      ...existing,
      ...(parsed.title !== undefined ? { title: parsed.title } : {}),
      ...(parsed.description !== undefined ? { description: parsed.description } : {}),
      updatedAt: new Date().toISOString(),
    };
    await db.missions.put(updated);
    const correlationId = newId();
    await logIntentEvent(
      "MISSION_MODIFIED",
      { commandId: correlationId, missionId, changes: parsed },
      "USER",
      correlationId,
      { missionId },
    );
    return updated;
  });
}

/**
 * Smallest semantics consistent with the approved Mission model (Drop 01
 * section 4): archiving is a one-way "no longer active" flag, not a
 * delete — obligations already linked to it keep their missionId
 * unchanged and remain fully queryable.
 */
export async function archiveMission(missionId: string): Promise<boolean> {
  return writeAtomically(INTENT_WRITE_TABLES, async () => {
    const existing = await db.missions.get(missionId);
    if (!existing) throw notFound("MISSION", missionId);
    if (existing.status === "ARCHIVED") return false; // idempotent, matching markWorkEnded's precedent for a fact that's either already true or isn't
    await db.missions.update(missionId, { status: "ARCHIVED", updatedAt: new Date().toISOString() });
    const correlationId = newId();
    await logIntentEvent("MISSION_ARCHIVED", { commandId: correlationId, missionId }, "USER", correlationId, {
      missionId,
    });
    return true;
  });
}

/**
 * Explicit operator action only — same authority doctrine as createMission.
 * An Obligation may exist without a Mission (Drop 01 section 6).
 *
 * `options.sourceCaptureId` (Slice 3, Capture Processing): event-level
 * provenance only, passed through untouched into the OBLIGATION_CREATED
 * payload — see that type's doc comment. Every other field/behavior here
 * is unchanged; this is additive, not a new creation path.
 */
export async function createObligation(
  input: ObligationInput,
  options?: { sourceCaptureId?: string },
): Promise<Obligation> {
  return writeAtomically(INTENT_WRITE_TABLES, async () => {
    const parsed = obligationInputSchema.parse(input);
    if (parsed.missionId) {
      const mission = await db.missions.get(parsed.missionId);
      if (!mission) throw notFound("MISSION", parsed.missionId);
      assertMissionActive(mission);
    }
    if (parsed.projectId) await assertProjectOpen(parsed.projectId);
    const now = new Date().toISOString();
    const obligation: Obligation = {
      id: newId(),
      title: parsed.title,
      ...(parsed.description ? { description: parsed.description } : {}),
      status: "OPEN",
      ...(parsed.missionId ? { missionId: parsed.missionId } : {}),
      ...(parsed.dueAt ? { dueAt: parsed.dueAt } : {}),
      ...(parsed.plannedAt ? { plannedAt: parsed.plannedAt } : {}),
      ...(parsed.remindAt ? { remindAt: parsed.remindAt } : {}),
      ...(parsed.estimateMinutes !== undefined ? { estimateMinutes: parsed.estimateMinutes } : {}),
      ...(parsed.leadDays !== undefined ? { leadDays: parsed.leadDays } : {}),
      ...(parsed.steps?.length ? { steps: parsed.steps } : {}),
      ...(parsed.recurrence ? { recurrence: parsed.recurrence } : {}),
      ...(parsed.projectId ? { projectId: parsed.projectId } : {}),
      source: "USER",
      seq: await nextSeq(),
      createdAt: now,
      updatedAt: now,
    };
    await db.obligations.add(obligation);
    const correlationId = newId();
    await logIntentEvent(
      "OBLIGATION_CREATED",
      {
        commandId: correlationId,
        obligationId: obligation.id,
        title: obligation.title,
        ...(obligation.missionId ? { missionId: obligation.missionId } : {}),
        ...(obligation.projectId ? { projectId: obligation.projectId } : {}),
        ...(options?.sourceCaptureId ? { sourceCaptureId: options.sourceCaptureId } : {}),
      },
      "USER",
      correlationId,
      { obligationId: obligation.id },
    );
    return obligation;
  });
}

/**
 * Capture Processing, Slice 3 (Post-FIELD Capability Acceleration
 * Campaign) — the smallest explicit handoff from an existing CaptureItem
 * into a real Obligation. "CAPTURE FIRST -> ORGANIZE LATER" stays intact:
 * this is never automatic, never triggered by anything but the operator's
 * own explicit choice, and never infers urgency/due date/Mission linkage
 * — `input` carries only what the operator actually typed, same as
 * IntentScreen's own manual create form.
 *
 * createObligation still runs FIRST, so a validation failure (bad title,
 * archived Mission) leaves the CaptureItem untouched and still OPEN.
 * COMMAND-ATOMICITY-002 (#225): the capture check, the new Obligation, its
 * OBLIGATION_CREATED event and the capture's resolution now share one
 * transaction, so a storage failure while resolving the capture can no
 * longer leave a new Obligation beside a still-OPEN capture that invites
 * converting it a second time.
 */
export async function convertCaptureToObligation(
  captureId: string,
  input: ObligationInput,
): Promise<Obligation> {
  return writeAtomically(INTENT_WRITE_TABLES, async () => {
    const capture = await db.captureItems.get(captureId);
    if (!capture) throw new Error(`CAPTURE_NOT_FOUND: no capture item with id ${captureId}`);
    if (capture.status !== "OPEN") {
      throw new Error(`CAPTURE_NOT_OPEN: capture ${captureId} is already ${capture.status}.`);
    }
    const obligation = await createObligation(input, { sourceCaptureId: captureId });
    await resolveCaptureItem(captureId);
    return obligation;
  });
}

export async function modifyObligation(obligationId: string, changes: ObligationModifyInput): Promise<Obligation> {
  return writeAtomically(INTENT_WRITE_TABLES, async () => {
    const parsed = obligationModifyInputSchema.parse(changes);
    const existing = await db.obligations.get(obligationId);
    if (!existing) throw notFound("OBLIGATION", obligationId);
    if (parsed.missionId) {
      const mission = await db.missions.get(parsed.missionId);
      if (!mission) throw notFound("MISSION", parsed.missionId);
      assertMissionActive(mission);
    }
    // TIMEBOX-001: a resolved task's estimate is history; it is never quietly rewritten.
    if (parsed.estimateMinutes !== undefined && (existing.status === "SATISFIED" || existing.status === "RELEASED")) {
      throw new Error(`OBLIGATION_ALREADY_RESOLVED: obligation is already ${existing.status}; its estimate can't change.`);
    }
    // GRAYSON-COMING-UP-001: a resolved item's lead time is history too.
    if (parsed.leadDays !== undefined && (existing.status === "SATISFIED" || existing.status === "RELEASED")) {
      throw new Error(`OBLIGATION_ALREADY_RESOLVED: obligation is already ${existing.status}; how early it shows can't change.`);
    }
    // GRAYSON-HOME-STEPS-001: and a done job keeps its steps and ticks as they were.
    if (parsed.steps !== undefined && (existing.status === "SATISFIED" || existing.status === "RELEASED")) {
      throw new Error(`OBLIGATION_ALREADY_RESOLVED: obligation is already ${existing.status}; its steps can't change.`);
    }
    const { remindAt: _previousTime, estimateMinutes: _previousEstimate, plannedAt: _previousPlanned, leadDays: _previousLead, steps: _previousSteps, ...rest } = existing;
    // GRAYSON-CARRY-001: null clears the planned day, the same "null removes" pattern as remindAt and estimateMinutes.
    const plannedAt = parsed.plannedAt === null ? undefined : (parsed.plannedAt ?? existing.plannedAt);
    const remindAt = parsed.remindAt === null ? undefined : (parsed.remindAt ?? existing.remindAt);
    const estimateMinutes = parsed.estimateMinutes === null ? undefined : (parsed.estimateMinutes ?? existing.estimateMinutes);
    const leadDays = parsed.leadDays === null ? undefined : (parsed.leadDays ?? existing.leadDays);
    const steps = parsed.steps === null ? undefined : (parsed.steps ?? existing.steps);
    const updated: Obligation = {
      ...rest,
      ...(remindAt ? { remindAt } : {}),
      ...(estimateMinutes !== undefined ? { estimateMinutes } : {}),
      ...(leadDays !== undefined ? { leadDays } : {}),
      ...(steps?.length ? { steps } : {}),
      ...(parsed.title !== undefined ? { title: parsed.title } : {}),
      ...(parsed.description !== undefined ? { description: parsed.description } : {}),
      ...(parsed.missionId !== undefined ? { missionId: parsed.missionId } : {}),
      ...(parsed.dueAt !== undefined ? { dueAt: parsed.dueAt } : {}),
      ...(plannedAt !== undefined ? { plannedAt } : {}),
      ...(parsed.recurrence !== undefined ? { recurrence: parsed.recurrence } : {}),
      updatedAt: new Date().toISOString(),
    };
    // REMIND-AT-001: a reminder time only means something on a due date.
    if (updated.remindAt && !updated.dueAt) throw new Error("REMIND_AT_NEEDS_DUE: a reminder time needs a due date.");
    await db.obligations.put(updated);
    const correlationId = newId();
    await logIntentEvent(
      "OBLIGATION_MODIFIED",
      { commandId: correlationId, obligationId, changes: parsed },
      "USER",
      correlationId,
      { obligationId },
    );
    return updated;
  });
}

function assertObligationExists(existing: Obligation | undefined, obligationId: string): asserts existing is Obligation {
  if (!existing) throw notFound("OBLIGATION", obligationId);
}

/** OPEN -> WAITING only (Drop 01 section 4: "transition OPEN <-> WAITING where valid"). Throws on any other current status, matching markWorkEnded's precedent of surfacing an invalid transition immediately rather than silently no-opping. */
export async function markObligationWaiting(obligationId: string): Promise<boolean> {
  return writeAtomically(INTENT_WRITE_TABLES, async () => {
    const existing = await db.obligations.get(obligationId);
    assertObligationExists(existing, obligationId);
    if (existing.status === "WAITING") return false; // idempotent no-op for the already-true case
    if (existing.status !== "OPEN") {
      throw new Error(`INVALID_OBLIGATION_TRANSITION: cannot mark ${existing.status} obligation as WAITING (must be OPEN).`);
    }
    await db.obligations.update(obligationId, { status: "WAITING", updatedAt: new Date().toISOString() });
    const correlationId = newId();
    await logIntentEvent("OBLIGATION_MARKED_WAITING", { commandId: correlationId, obligationId }, "USER", correlationId, {
      obligationId,
    });
    return true;
  });
}

/** WAITING -> OPEN only. Throws on any other current status. */
export async function markObligationOpen(obligationId: string): Promise<boolean> {
  return writeAtomically(INTENT_WRITE_TABLES, async () => {
    const existing = await db.obligations.get(obligationId);
    assertObligationExists(existing, obligationId);
    if (existing.status === "OPEN") return false; // idempotent no-op for the already-true case
    if (existing.status !== "WAITING") {
      throw new Error(`INVALID_OBLIGATION_TRANSITION: cannot mark ${existing.status} obligation as OPEN (must be WAITING).`);
    }
    await db.obligations.update(obligationId, { status: "OPEN", updatedAt: new Date().toISOString() });
    const correlationId = newId();
    await logIntentEvent("OBLIGATION_MARKED_OPEN", { commandId: correlationId, obligationId }, "USER", correlationId, {
      obligationId,
    });
    return true;
  });
}

/**
 * INTENT-002: a recurring Obligation (one with a `recurrence` rule) does
 * not reopen itself — satisfying it is permanent, same as any other
 * Obligation (Drop 01: "there is no reopen action"). Instead, the next
 * occurrence is created as its own new Obligation, carrying the same
 * title/description/missionId/recurrence forward. This is not a new
 * creation-authority event requiring its own separate confirmation: the
 * operator already authorized the standing schedule the moment they set
 * the recurrence rule, and satisfying an instance is simply carrying out
 * what they already asked for — the same reasoning `source: "USER"`
 * already applies to non-recurring creates. If the rule has no further
 * occurrences (a bounded rule that has run its course), nothing is
 * created — never invented, never a guess.
 *
 * COMMAND-ATOMICITY-002 (#225): runs inside satisfyObligation's
 * transaction, so the satisfied instance and its next occurrence commit
 * together. A next occurrence under an archived Mission (which
 * createObligation rejects) therefore now rolls the whole satisfy back,
 * with an error that says nothing was saved; before, the instance stayed
 * SATISFIED with no next occurrence beside a "cannot link" error. RELEASE
 * (no next occurrence) remains available. Owner decision D1 on #225's PR.
 *
 * GRAYSON-HOME-FROM-DONE-001: a repeat set to count from when he does it takes its next date from the
 * day of `doneAt`; every other repeat counts from its due date, as it always has.
 */
async function materializeNextOccurrence(existing: Obligation, doneAt: Date): Promise<void> {
  if (!existing.recurrence) return;
  const after = existing.dueAt ?? formatLocalDate(new Date());
  const fromDone = nextFromDone(existing.recurrence, doneAt);
  const nextDueAt = fromDone?.dueAt ?? deriveNextOccurrenceDate(existing.recurrence.rrule, after);
  if (!nextDueAt) return;
  if (existing.missionId && (await db.missions.get(existing.missionId))?.status === "ARCHIVED") {
    throw new Error(
      "RECURRING_MISSION_ARCHIVED: Nothing was saved. This repeats under an archived mission, so its next occurrence can't be created. Release it instead.",
    );
  }
  // PROJECTS-001: the next occurrence stays in its Project while that Project is open; a
  // completed or closed Project takes no new steps, so the occurrence stands on its own.
  const project = existing.projectId ? await db.projects.get(existing.projectId) : undefined;
  const keepProject = project && (project.status === "ACTIVE" || project.status === "PAUSED");
  // GRAYSON-HOME-STEPS-001: `existing` is the stored row as it is; read its steps the checked way, so damaged ones can't stop DONE.
  const steps = parseObligation(existing)?.steps;
  await createObligation({
    title: existing.title,
    ...(existing.description ? { description: existing.description } : {}),
    ...(existing.missionId ? { missionId: existing.missionId } : {}),
    ...(keepProject ? { projectId: project.id } : {}),
    dueAt: nextDueAt,
    // REMIND-AT-001: the next occurrence keeps its reminder time, on its own due date.
    ...(existing.remindAt ? { remindAt: existing.remindAt } : {}),
    // TIMEBOX-001: and his estimate.
    ...(existing.estimateMinutes !== undefined ? { estimateMinutes: existing.estimateMinutes } : {}),
    // GRAYSON-COMING-UP-001: and how early it shows.
    ...(existing.leadDays !== undefined ? { leadDays: existing.leadDays } : {}),
    // GRAYSON-HOME-STEPS-001: and the same steps, none ticked.
    ...(steps?.length ? { steps: freshSteps(steps) } : {}),
    recurrence: fromDone?.recurrence ?? existing.recurrence,
  });
}

/** Valid from OPEN or WAITING only — an already-resolved (SATISFIED/RELEASED) obligation cannot be satisfied again; re-open is not a Drop 01 operation. */
export async function satisfyObligation(obligationId: string, resolutionNote?: string): Promise<boolean> {
  return writeAtomically(INTENT_WRITE_TABLES, async () => {
    const existing = await db.obligations.get(obligationId);
    assertObligationExists(existing, obligationId);
    if (existing.status === "SATISFIED" || existing.status === "RELEASED") {
      throw new Error(`OBLIGATION_ALREADY_RESOLVED: obligation is already ${existing.status}.`);
    }
    const resolvedAt = new Date().toISOString();
    await db.obligations.update(obligationId, {
      status: "SATISFIED",
      resolvedAt,
      ...(resolutionNote ? { resolutionNote } : {}),
      updatedAt: resolvedAt,
    });
    const correlationId = newId();
    await logIntentEvent(
      "OBLIGATION_SATISFIED",
      { commandId: correlationId, obligationId, ...(resolutionNote ? { resolutionNote } : {}) },
      "USER",
      correlationId,
      { obligationId },
    );
    await materializeNextOccurrence(existing, new Date(resolvedAt));
    return true;
  });
}

/** Valid from OPEN or WAITING only — "no longer required," distinct from SATISFIED. Same one-way-from-unresolved rule as satisfyObligation. */
export async function releaseObligation(obligationId: string, resolutionNote?: string): Promise<boolean> {
  return writeAtomically(INTENT_WRITE_TABLES, async () => {
    const existing = await db.obligations.get(obligationId);
    assertObligationExists(existing, obligationId);
    if (existing.status === "SATISFIED" || existing.status === "RELEASED") {
      throw new Error(`OBLIGATION_ALREADY_RESOLVED: obligation is already ${existing.status}.`);
    }
    const resolvedAt = new Date().toISOString();
    await db.obligations.update(obligationId, {
      status: "RELEASED",
      resolvedAt,
      ...(resolutionNote ? { resolutionNote } : {}),
      updatedAt: resolvedAt,
    });
    const correlationId = newId();
    await logIntentEvent(
      "OBLIGATION_RELEASED",
      { commandId: correlationId, obligationId, ...(resolutionNote ? { resolutionNote } : {}) },
      "USER",
      correlationId,
      { obligationId },
    );
    return true;
  });
}

/** GRAYSON-HOME-PEOPLE-EDIT-001: the release notes Home and People write; only these releases can be reopened. */
export const REOPENABLE_RELEASE_NOTES = ["Removed in Home", "Removed in People"] as const;
export interface ObligationReopenedPayload { commandId: string; obligationId: string; releasedEventId: string }

/**
 * GRAYSON-HOME-PEOPLE-EDIT-001: UNDO after REMOVE on Home or People. Puts a released reminder back to OPEN with its old
 * due date, alert time and repeat, and writes OBLIGATION_REOPENED naming the release, so its trail shows both. Narrow
 * on purpose, so "there is no reopen action" still holds everywhere else: only a release one of those pages made (its
 * note), and only while that release is the reminder's latest change. Release makes no next occurrence, so there is
 * nothing to take back.
 */
export async function reopenReleasedObligation(obligationId: string): Promise<boolean> {
  return writeAtomically(INTENT_WRITE_TABLES, async () => {
    const existing = await db.obligations.get(obligationId);
    assertObligationExists(existing, obligationId);
    if (existing.status !== "RELEASED") throw new Error(`INVALID_OBLIGATION_TRANSITION: only a removed reminder can be put back (this one is ${existing.status}).`);
    if (!(REOPENABLE_RELEASE_NOTES as readonly string[]).includes(existing.resolutionNote ?? "")) {
      throw new Error("REOPEN_NOT_ALLOWED: only a reminder removed in Home or People can be put back.");
    }
    const trail = (await db.events.where("obligationId").equals(obligationId).toArray()).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0) || a.occurredAt.localeCompare(b.occurredAt));
    const latest = trail.at(-1);
    if (!latest || latest.type !== "OBLIGATION_RELEASED") throw new Error("REOPEN_NOT_ALLOWED: it changed again since it was removed, so it can't be put back.");
    const { resolvedAt: _resolvedAt, resolutionNote: _note, ...rest } = existing;
    await db.obligations.put({ ...rest, status: "OPEN", updatedAt: new Date().toISOString() });
    const correlationId = newId();
    const payload: ObligationReopenedPayload = { commandId: correlationId, obligationId, releasedEventId: latest.id };
    await logIntentEvent("OBLIGATION_REOPENED", payload, "USER", correlationId, { obligationId }, latest.id);
    return true;
  });
}
