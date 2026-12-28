import type { ExternalWorkout } from "../domain/health/workoutImport";
import Dexie, { type Table } from "dexie";
import type {
  BeyondDay,
  CaptureItem,
  DomainEvent,
  NutritionTargets,
  QuitHabit,
  Outcome,
  RunningSession,
  PerformedSetRaw,
  Recommendation,
  SavedMeal,
  SchedulePattern,
  StateCheckIn,
  WorkoutSession,
} from "../domain/common/types";
import type { Mission, Obligation, Project } from "../domain/intent/types";
import type { Routine } from "../domain/routines";
import type { SavedInboxItem } from "../domain/saved/types";
import type { DecisionJournalEntry } from "../domain/journal/types";
import type { CustomExercise } from "../domain/workout/customExercise";
import type { CustomWorkoutTemplate } from "../domain/workout/customTemplate";
import type { ProgressPhoto } from "../domain/body/types";
import type { ExercisePhoto } from "../domain/workout/exercisePhoto";
import type { AlfredMemory, AlfredReview } from "../domain/alfred/types";
import { DEFAULT_SCHEDULE_PATTERN } from "../engine/scheduledContext";
import { DEFAULT_NUTRITION_TARGETS } from "../engine/nutritionTargets";

import type { ExternalSleepRecord, ExternalSleepRevision, HealthImportReceipt } from "../domain/health/sleepImport";
import type { ExternalActivityHour, ExternalRestingHeartRate } from "../domain/health/activityImport";
import type { LogTemplate, TextSnippet } from "../domain/snippets/types";
import type { Habit } from "../domain/habits";
import type { DailyNote } from "../domain/dailyNotes";
import type { Collection, CollectionItem } from "../domain/collections";
import type { Highlight } from "../domain/highlights";
import type { ScheduleException } from "../domain/scheduleExceptions";
import type { WorkRecord } from "../domain/workRecords";
import type { InsideEntry, InsideSession, SessionNote, ToolCard } from "../domain/inside";

export class BeyondDB extends Dexie {
  externalSleepRecords!: Table<ExternalSleepRecord, string>;
  externalSleepRevisions!: Table<ExternalSleepRevision, string>;
  healthImportReceipts!: Table<HealthImportReceipt, string>;
  externalWorkouts!: Table<ExternalWorkout, string>;
  insideEntries!: Table<InsideEntry, string>;
  toolCards!: Table<ToolCard, string>;
  sessionNotes!: Table<SessionNote, string>;
  insideSessions!: Table<InsideSession, string>;
  externalActivityHours!: Table<ExternalActivityHour, string>;
  externalRestingHeartRates!: Table<ExternalRestingHeartRate, string>;
  beyondDays!: Table<BeyondDay, string>;
  events!: Table<DomainEvent, string>;
  checkIns!: Table<StateCheckIn, string>;
  recommendations!: Table<Recommendation, string>;
  outcomes!: Table<Outcome, string>;
  workoutSessions!: Table<WorkoutSession, string>;
  performedSets!: Table<PerformedSetRaw, string>;
  schedulePatterns!: Table<SchedulePattern, string>;
  captureItems!: Table<CaptureItem, string>;
  missions!: Table<Mission, string>;
  obligations!: Table<Obligation, string>;
  savedMeals!: Table<SavedMeal, string>;
  decisionJournalEntries!: Table<DecisionJournalEntry, string>;
  customExercises!: Table<CustomExercise, string>;
  customWorkoutTemplates!: Table<CustomWorkoutTemplate, string>;
  nutritionTargets!: Table<NutritionTargets, string>;
  quitHabits!: Table<QuitHabit, string>;
  progressPhotos!: Table<ProgressPhoto, string>;
  exercisePhotos!: Table<ExercisePhoto, string>;
  alfredMemories!: Table<AlfredMemory, string>;
  alfredReviews!: Table<AlfredReview, string>;
  projects!: Table<Project, string>;
  routines!: Table<Routine, string>;
  habits!: Table<Habit, string>;
  textSnippets!: Table<TextSnippet, string>;
  logTemplates!: Table<LogTemplate, string>;
  savedInboxItems!: Table<SavedInboxItem, string>;
  dailyNotes!: Table<DailyNote, string>;
  collections!: Table<Collection, string>;
  collectionItems!: Table<CollectionItem, string>;
  highlights!: Table<Highlight, string>;
  scheduleExceptions!: Table<ScheduleException, string>;
  runningSessions!: Table<RunningSession, string>;
  workRecords!: Table<WorkRecord, string>;

  /**
   * RESTORE-DRILL-001: the name is "beyond", his database, unless the restore drill opens its scratch copy under its
   * own name with the same versions and upgrades.
   */
  constructor(name = "beyond") {
    super(name);
    this.version(1).stores({
      beyondDays: "id, status, startedAt",
      events: "id, beyondDayId, type, occurredAt",
      checkIns: "id, beyondDayId, recordedAt",
      recommendations: "id, beyondDayId, issuedAt",
    });
    // v2: adds outcomes/workoutSessions/performedSets tables. Not driven by
    // new app functionality (TRAIN remains deferred) — required to
    // faithfully reconstruct the real historical BEYOND_BACKUP fixtures,
    // which include these record types. Existing v1 tables/data untouched.
    this.version(2).stores({
      beyondDays: "id, status, startedAt",
      events: "id, beyondDayId, type, occurredAt",
      checkIns: "id, beyondDayId, recordedAt",
      recommendations: "id, beyondDayId, issuedAt",
      outcomes: "id, beyondDayId, recommendationId, commandExecutionId, recordedAt",
      workoutSessions: "id, beyondDayId, templateId, status, startedAt",
      performedSets: "id, beyondDayId",
    });
    // v3: adds sessionId/exerciseId indexes to performedSets, now that
    // TRAIN (this checkpoint) gives it a real, confirmed shape instead of
    // the previously opaque placeholder. Existing v1/v2 tables/data
    // untouched.
    this.version(3).stores({
      beyondDays: "id, status, startedAt",
      events: "id, beyondDayId, type, occurredAt",
      checkIns: "id, beyondDayId, recordedAt",
      recommendations: "id, beyondDayId, issuedAt",
      outcomes: "id, beyondDayId, recommendationId, commandExecutionId, recordedAt",
      workoutSessions: "id, beyondDayId, templateId, status, startedAt",
      performedSets: "id, beyondDayId, sessionId, exerciseId",
    });
    // v4 (Drop 02a, Daily Intelligence / Context — first slice): adds
    // schedulePatterns, a single-row table holding the work-rotation
    // config that engine/scheduledContext.ts used to hardcode as source
    // constants. Seeded on upgrade with DEFAULT_SCHEDULE_PATTERN — the
    // exact values those constants held — so an upgrading install's
    // schedule predictions are unchanged immediately before and after
    // this migration (proven by tests/persistence/schemaMigration.test.ts).
    // A fresh v4 install also gets the row via this same upgrade callback,
    // since Dexie runs every version's upgrade function in order on first
    // open. Existing v1-v3 tables/data untouched.
    this.version(4)
      .stores({
        beyondDays: "id, status, startedAt",
        events: "id, beyondDayId, type, occurredAt",
        checkIns: "id, beyondDayId, recordedAt",
        recommendations: "id, beyondDayId, issuedAt",
        outcomes: "id, beyondDayId, recommendationId, commandExecutionId, recordedAt",
        workoutSessions: "id, beyondDayId, templateId, status, startedAt",
        performedSets: "id, beyondDayId, sessionId, exerciseId",
        schedulePatterns: "id",
      })
      .upgrade(async (tx) => {
        await tx.table("schedulePatterns").put(DEFAULT_SCHEDULE_PATTERN);
      });
    // v5 (Overdrive Phase 10, first connective capability): adds
    // captureItems — raw, timestamped, unclassified capture ("capture
    // first, organize second"). Purely additive; no upgrade callback
    // needed since there's no equivalent prior data to seed or migrate.
    // Existing v1-v4 tables/data untouched.
    this.version(5).stores({
      beyondDays: "id, status, startedAt",
      events: "id, beyondDayId, type, occurredAt",
      checkIns: "id, beyondDayId, recordedAt",
      recommendations: "id, beyondDayId, issuedAt",
      outcomes: "id, beyondDayId, recommendationId, commandExecutionId, recordedAt",
      workoutSessions: "id, beyondDayId, templateId, status, startedAt",
      performedSets: "id, beyondDayId, sessionId, exerciseId",
      schedulePatterns: "id",
      captureItems: "id, status, capturedAt",
    });
    // v6 (Intent & Commitment Spine, Drop 01, 2026-08-22): adds missions
    // and obligations — the first BEYOND records that are not day-scoped
    // but still require real historical DomainEvent truth (see
    // DomainEvent.missionId/obligationId in domain/common/types.ts).
    // `events` gains two new optional indexes (missionId, obligationId)
    // so Mission/Obligation history can be queried directly, same
    // treatment v2->v3 already gave performedSets when it needed new
    // indexes on an existing table — no upgrade() callback required
    // either time, since existing rows simply have no value for a new
    // index until written the new way. Purely additive: v1-v5 tables/data
    // untouched, and no upgrade callback for missions/obligations
    // themselves since (like captureItems at v5) there is no equivalent
    // prior data to seed or migrate.
    this.version(6).stores({
      beyondDays: "id, status, startedAt",
      events: "id, beyondDayId, type, occurredAt, missionId, obligationId",
      checkIns: "id, beyondDayId, recordedAt",
      recommendations: "id, beyondDayId, issuedAt",
      outcomes: "id, beyondDayId, recommendationId, commandExecutionId, recordedAt",
      workoutSessions: "id, beyondDayId, templateId, status, startedAt",
      performedSets: "id, beyondDayId, sessionId, exerciseId",
      schedulePatterns: "id",
      captureItems: "id, status, capturedAt",
      missions: "id, status, createdAt",
      obligations: "id, status, missionId, dueAt, createdAt",
    });
    // v7 (NUTRITION-001, Meal Memory, High-Risk Drop): adds savedMeals — a
    // small, directly-mutable reusable meal preset (see SavedMeal's own
    // doc comment in domain/common/types.ts). Purely additive, same
    // treatment v5/v6 already gave captureItems/missions/obligations: no
    // upgrade() callback, since there is no equivalent prior data to seed
    // or migrate. Meal history itself is NOT a new table — it's
    // MEAL_LOGGED/MEAL_LOG_CORRECTED DomainEvents in the existing `events`
    // table, same hydration-style correction-chain pattern as every other
    // BODY log. v1-v6 tables/data untouched.
    this.version(7).stores({
      beyondDays: "id, status, startedAt",
      events: "id, beyondDayId, type, occurredAt, missionId, obligationId",
      checkIns: "id, beyondDayId, recordedAt",
      recommendations: "id, beyondDayId, issuedAt",
      outcomes: "id, beyondDayId, recommendationId, commandExecutionId, recordedAt",
      workoutSessions: "id, beyondDayId, templateId, status, startedAt",
      performedSets: "id, beyondDayId, sessionId, exerciseId",
      schedulePatterns: "id",
      captureItems: "id, status, capturedAt",
      missions: "id, status, createdAt",
      obligations: "id, status, missionId, dueAt, createdAt",
      savedMeals: "id, archivedAt, createdAt",
    });
    // v8 (Decision Journal, approved under the Whole-Life Capability North
    // Star / DEC-007): adds decisionJournalEntries — a general-purpose
    // reflective journal, directly-mutable current-state records (same
    // treatment as missions/obligations), plus a decisionJournalEntryId
    // index on `events` for its historical DomainEvent trail, mirroring
    // the missionId/obligationId indexes v6 added. Purely additive; no
    // upgrade() callback, since there is no equivalent prior data to seed
    // or migrate (same reasoning v5/v6/v7 already gave). v1-v7 tables/
    // data untouched.
    this.version(8).stores({
      beyondDays: "id, status, startedAt",
      events: "id, beyondDayId, type, occurredAt, missionId, obligationId, decisionJournalEntryId",
      checkIns: "id, beyondDayId, recordedAt",
      recommendations: "id, beyondDayId, issuedAt",
      outcomes: "id, beyondDayId, recommendationId, commandExecutionId, recordedAt",
      workoutSessions: "id, beyondDayId, templateId, status, startedAt",
      performedSets: "id, beyondDayId, sessionId, exerciseId",
      schedulePatterns: "id",
      captureItems: "id, status, capturedAt",
      missions: "id, status, createdAt",
      obligations: "id, status, missionId, dueAt, createdAt",
      savedMeals: "id, archivedAt, createdAt",
      decisionJournalEntries: "id, status, createdAt",
    });
    // v9 (TRAIN-CREATE-001, Personal Exercise Library, High-Risk Drop):
    // adds customExercises — a small, directly-mutable personal exercise
    // definition (see CustomExercise's own doc comment in
    // domain/workout/customExercise.ts), same treatment as savedMeals at
    // v7. Purely additive; no upgrade() callback, since there is no prior
    // equivalent data to seed or migrate. Deliberately independent of the
    // fixed A/B/C workoutSessions/performedSets tables and Engine
    // progression — this table is not read by any Engine file. v1-v8
    // tables/data untouched.
    this.version(9).stores({
      beyondDays: "id, status, startedAt",
      events: "id, beyondDayId, type, occurredAt, missionId, obligationId, decisionJournalEntryId",
      checkIns: "id, beyondDayId, recordedAt",
      recommendations: "id, beyondDayId, issuedAt",
      outcomes: "id, beyondDayId, recommendationId, commandExecutionId, recordedAt",
      workoutSessions: "id, beyondDayId, templateId, status, startedAt",
      performedSets: "id, beyondDayId, sessionId, exerciseId",
      schedulePatterns: "id",
      captureItems: "id, status, capturedAt",
      missions: "id, status, createdAt",
      obligations: "id, status, missionId, dueAt, createdAt",
      savedMeals: "id, archivedAt, createdAt",
      decisionJournalEntries: "id, status, createdAt",
      customExercises: "id, archivedAt, createdAt",
    });
    // v10 (TRAIN-CREATE-002, Custom Workout Templates, High-Risk Drop):
    // adds customWorkoutTemplates — a small, directly-mutable user-created
    // workout template (see CustomWorkoutTemplate's own doc comment in
    // domain/workout/customTemplate.ts), same treatment as customExercises
    // at v9. Purely additive; no upgrade() callback, since there is no
    // prior equivalent data to seed or migrate. Does not touch
    // workoutSessions' existing templateId index — a custom template's id
    // is stored there exactly like a built-in "A"/"B"/"C" id always has
    // been (that field was already a plain string, never schema-
    // constrained to the fixed three). v1-v9 tables/data untouched.
    this.version(10).stores({
      beyondDays: "id, status, startedAt",
      events: "id, beyondDayId, type, occurredAt, missionId, obligationId, decisionJournalEntryId",
      checkIns: "id, beyondDayId, recordedAt",
      recommendations: "id, beyondDayId, issuedAt",
      outcomes: "id, beyondDayId, recommendationId, commandExecutionId, recordedAt",
      workoutSessions: "id, beyondDayId, templateId, status, startedAt",
      performedSets: "id, beyondDayId, sessionId, exerciseId",
      schedulePatterns: "id",
      captureItems: "id, status, capturedAt",
      missions: "id, status, createdAt",
      obligations: "id, status, missionId, dueAt, createdAt",
      savedMeals: "id, archivedAt, createdAt",
      decisionJournalEntries: "id, status, createdAt",
      customExercises: "id, archivedAt, createdAt",
      customWorkoutTemplates: "id, archivedAt, createdAt",
    });
    // v11 (NUTRITION-003, Calorie + Protein Targets, High-Risk Drop,
    // direct owner ruling): adds nutritionTargets — a single mutable
    // settings row (see NutritionTargets' own doc comment in
    // domain/common/types.ts), same treatment as schedulePatterns at v4.
    // Seeded with DEFAULT_NUTRITION_TARGETS on upgrade so an upgrading
    // install always has a real row to read (no calorie target set yet,
    // protein multiplier defaulted to 1.0 g/lb) rather than needing every
    // read site to handle "table exists but is empty" as a separate case.
    // v1-v10 tables/data untouched.
    this.version(11)
      .stores({
        beyondDays: "id, status, startedAt",
        events: "id, beyondDayId, type, occurredAt, missionId, obligationId, decisionJournalEntryId",
        checkIns: "id, beyondDayId, recordedAt",
        recommendations: "id, beyondDayId, issuedAt",
        outcomes: "id, beyondDayId, recommendationId, commandExecutionId, recordedAt",
        workoutSessions: "id, beyondDayId, templateId, status, startedAt",
        performedSets: "id, beyondDayId, sessionId, exerciseId",
        schedulePatterns: "id",
        captureItems: "id, status, capturedAt",
        missions: "id, status, createdAt",
        obligations: "id, status, missionId, dueAt, createdAt",
        savedMeals: "id, archivedAt, createdAt",
        decisionJournalEntries: "id, status, createdAt",
        customExercises: "id, archivedAt, createdAt",
        customWorkoutTemplates: "id, archivedAt, createdAt",
        nutritionTargets: "id",
      })
      .upgrade(async (tx) => {
        await tx.table("nutritionTargets").put(DEFAULT_NUTRITION_TARGETS);
      });
    // v12 (Drop 6, quit tracker, owner approval 2026-09-30): adds quitHabits
    // — a single mutable settings row, same treatment as nutritionTargets at
    // v11, but deliberately NOT seeded: "no habit set up yet" is the honest
    // default, and the tracker says so instead of inventing one. Clean days
    // and urges live in the existing events table. v1-v11 tables/data untouched.
    this.version(12).stores({
      beyondDays: "id, status, startedAt",
      events: "id, beyondDayId, type, occurredAt, missionId, obligationId, decisionJournalEntryId",
      checkIns: "id, beyondDayId, recordedAt",
      recommendations: "id, beyondDayId, issuedAt",
      outcomes: "id, beyondDayId, recommendationId, commandExecutionId, recordedAt",
      workoutSessions: "id, beyondDayId, templateId, status, startedAt",
      performedSets: "id, beyondDayId, sessionId, exerciseId",
      schedulePatterns: "id",
      captureItems: "id, status, capturedAt",
      missions: "id, status, createdAt",
      obligations: "id, status, missionId, dueAt, createdAt",
      savedMeals: "id, archivedAt, createdAt",
      decisionJournalEntries: "id, status, createdAt",
      customExercises: "id, archivedAt, createdAt",
      customWorkoutTemplates: "id, archivedAt, createdAt",
      nutritionTargets: "id",
      quitHabits: "id",
    });
    // v13 (REVIEW-001 Phase 1a, owner-approved plan 2026-10-14; photo
    // backup ruling 2026-10-17): adds progressPhotos — a re-encoded image
    // Blob plus its pose and date (see ProgressPhoto in domain/body/types.ts).
    // Purely additive; no upgrade() callback, since there is no prior data to
    // seed or migrate. Body measurements need no table: they are events in
    // the existing events table. A backup from v12 or earlier restores as-is
    // (persistence/backup.ts accepts older versions), leaving this table
    // empty. v1-v12 tables/data untouched.
    this.version(13).stores({
      beyondDays: "id, status, startedAt",
      events: "id, beyondDayId, type, occurredAt, missionId, obligationId, decisionJournalEntryId",
      checkIns: "id, beyondDayId, recordedAt",
      recommendations: "id, beyondDayId, issuedAt",
      outcomes: "id, beyondDayId, recommendationId, commandExecutionId, recordedAt",
      workoutSessions: "id, beyondDayId, templateId, status, startedAt",
      performedSets: "id, beyondDayId, sessionId, exerciseId",
      schedulePatterns: "id",
      captureItems: "id, status, capturedAt",
      missions: "id, status, createdAt",
      obligations: "id, status, missionId, dueAt, createdAt",
      savedMeals: "id, archivedAt, createdAt",
      decisionJournalEntries: "id, status, createdAt",
      customExercises: "id, archivedAt, createdAt",
      customWorkoutTemplates: "id, archivedAt, createdAt",
      nutritionTargets: "id",
      quitHabits: "id",
      progressPhotos: "id, takenOn, pose",
    });
    // GARMIN-001: owner-approved additive evidence stores. Canonical tables are untouched.
    this.version(14).stores({
      externalSleepRecords: "id, revisionId, startTime",
      externalSleepRevisions: "id, recordKey, receiptId",
      healthImportReceipts: "id, importedAt",
    });
    // GARMIN-002: owner-approved additive measured steps/heart-rate evidence. Nothing else changes.
    this.version(15).stores({
      externalActivityHours: "id, startTime",
      externalRestingHeartRates: "key, time",
    });
    // ALFRED-004: owner-approved additive table for facts the owner asks Alfred to keep. Nothing else changes.
    this.version(16).stores({
      alfredMemories: "id, savedAt",
    });
    // ALFRED-006: owner-approved additive table for the weekly reviews Alfred writes. Nothing else changes.
    this.version(17).stores({
      alfredReviews: "id, weekStart",
    });
    // PROJECTS-001: owner-approved additive table for finite efforts (2026-10-31). Obligations gain
    // an optional, unindexed projectId field; no existing row or index changes. Nothing else changes.
    this.version(18).stores({
      projects: "id, status, createdAt",
    });
    // ROUTINES-001: owner-approved additive table for operator-written routines (2026-10-31).
    // Ticks are events in the existing events table. Nothing else changes.
    this.version(19).stores({
      routines: "id, status, moment, createdAt",
    });
    // SNIPPETS-001: operator-authored text expansions and named sets of existing helper cards.
    // Additive configuration only; no prior data exists to migrate. Native Dexie backups include both.
    this.version(20).stores({
      textSnippets: "id, &trigger, updatedAt",
      logTemplates: "id, &name, updatedAt",
    });
    // SHARE-INBOX-001: owner-approved additive inbox for text and links explicitly shared to BEYOND.
    this.version(21).stores({
      savedInboxItems: "id, createdAt, source, *tags",
    });
    // HABITS-001: owner-approved additive definitions. Completion/correction history uses events.
    this.version(22).stores({
      habits: "id, status, createdAt",
    });
    // DAILY-NOTE-001: one explicit-save note per lived day. Drafts remain session-local.
    this.version(23).stores({
      dailyNotes: "dayId, updatedAt",
    });
    // COLLECTIONS-001: operator-defined list schemas and their typed rows. Additive only.
    this.version(24).stores({
      collections: "id, &name, status, createdAt",
      collectionItems: "id, collectionId, archivedAt, createdAt",
    });
    // HIGHLIGHTS-001: selected passages with preserved source provenance.
    this.version(25).stores({ highlights: "id, createdAt, sourceSavedItemId, *tags" });
    // SCHEDULE-EXCEPTIONS-001 (owner-approved Protected persistence, 2026-11-13): confirmed future changes to the
    // standing rotation. Additive only; nothing prior to migrate. Native Dexie backups include it; older backups
    // simply restore with none.
    this.version(26).stores({ scheduleExceptions: "id, date, status, swapId, createdAt" });
    // GRAYSON-TRAIN-RUN-001 (Gavin, 2026-11-24, Protected persistence): running sessions. Additive only; nothing prior
    // to migrate. Native Dexie backups include it; older backups simply restore with no running history.
    this.version(27).stores({ runningSessions: "id, beyondDayId, status, startedAt" });
    // GRAYSON-WORK-RECORD-001 (Gavin, 2026-11-24, Protected persistence): his work record (training hours,
    // certifications, work dates, milestones). Additive only; nothing prior to migrate. Native Dexie backups include
    // it; older backups simply restore with an empty work record. Version race with ASKS-COUNT-001 (#694): whichever
    // merges second takes the next number.
    this.version(28).stores({ workRecords: "id, kind, date, status, updatedAt" });
    this.version(29).stores({ externalWorkouts: "id" });
    // INSIDE-001 (owner approval 2026-12-22/23, Protected persistence): optional self-report rows in their own table,
    // apart from check-ins, so nothing that reads check-ins sees them. Additive only; nothing prior to migrate. Older
    // backups restore with none.
    this.version(30).stores({ insideEntries: "id, beyondDayId, recordedAt, moment" });
    // INSIDE-002 (same approval): his own tool cards. Additive only; nothing prior to migrate. Older backups restore
    // with none.
    this.version(31).stores({ toolCards: "id, updatedAt" });
    // INSIDE-005 (same approval): his notes between sessions, with optional re-encoded photos. Additive only; nothing
    // prior to migrate. Older backups restore with none.
    this.version(32).stores({ sessionNotes: "id, sessionOn, updatedAt" });
    // GRAYSON-EXERCISE-PHOTO-001 (Gavin, 2026-12-25: yes to his own photos and the new photo table): one re-encoded
    // photo of his own per exercise, keyed by the exercise (a library id or an open id). Additive only, no upgrade
    // callback, as v13 did for progressPhotos; nothing prior to migrate. Older backups restore with none.
    this.version(33).stores({ exercisePhotos: "id, addedAt" });
    // GRAYSON-LABEL-SCAN-001 slice B (approved with the brief; written as v30, which INSIDE-001 took, so the next free
    // version, as the build order's row says): a barcode index on saved meals, so a scan finds his own copy first.
    // Index only, no upgrade callback: no existing row is touched; a meal with no barcode is simply not in the index.
    this.version(34).stores({ savedMeals: "id, archivedAt, createdAt, barcode" });
    // INSIDE-012 (Gavin, 2026-12-25, "Go with your picks"): the dates of the sessions he records with SESSION DONE.
    // Additive only, no upgrade callback; nothing prior to migrate. Older backups restore with none.
    this.version(35).stores({ insideSessions: "id, on, createdAt" });
  }
}

export const db = new BeyondDB();

