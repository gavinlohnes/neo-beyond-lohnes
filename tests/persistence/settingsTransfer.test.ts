import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import "dexie-export-import";
import { db } from "../../src/persistence/db";
import { exportNativeBackup } from "../../src/persistence/backup";
import { applyAnyRestore, previewAnyRestore } from "../../src/persistence/restore";
import { applySettingsBlock, parseSettingsBlock, TRAVELLING_SETTINGS } from "../../src/persistence/settingsTransfer";
import { logBodyweight, startDay } from "../../src/application/commands";
import { readDictationSettings } from "../../src/ui/speech/dictationSettings";

/**
 * GRAYSON C8.1 (Q6): the non-secret preferences on the allowlist travel with every native backup and come back on
 * restore; keys, sign-ins, screen privacy and device bookkeeping never leave the phone.
 */
const PREFS: Record<string, string> = {
  "beyond.alfredCap": "15",
  "beyond.alfredAuto": "on",
  "beyond.alfredSpeak": "1",
  "beyond.delta.voice.v1": "DROID",
  "beyond:checkInReminderPreference": JSON.stringify({ enabled: true, reminderHour: 20 }),
  "beyond:autoBackupPreference": "on",
  "beyond:restSecondsByExercise": JSON.stringify({ "ex-1": 120 }),
  "beyond.hiddenFeatures": JSON.stringify({ foodLookup: true }),
  "beyond.vision": "NIGHT",
  "beyond.more.favorites.v1": JSON.stringify(["LIFE"]),
  "beyond.close.prompts.v1": JSON.stringify(["WIN"]),
  // L17b: the goal step size travels inside the weight trend preference.
  "beyond:weightTrendPreference": JSON.stringify({ show: true, windowDays: 7, waterLine: true, waterBand: 2, stepLbs: 2 }),
};
const STAYS: Record<string, string> = {
  "beyond.alfredKey": "sk-ant-secret",
  "beyond.ifttt.config": JSON.stringify({ key: "ifttt-secret" }),
  "beyond.googleCalendar": JSON.stringify({ token: "gcal-secret" }),
  "beyond:driveBackupState": JSON.stringify({ on: true, folderId: "f1" }),
  "beyond:stealth": "1",
  "beyond:lastBackupAt": "2026-11-01T00:00:00.000Z",
};
const setAll = (entries: Record<string, string>) => { for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); };
const asFile = (text: string) => new File([text], "backup.json", { type: "application/json" });

beforeEach(async () => { localStorage.clear(); await db.open(); });
afterEach(() => { localStorage.clear(); db.close(); });

describe("C8.1 settings travel with the backup", () => {
  it("every allowlisted preference round-trips; nothing secret or device-only is exported or overwritten", async () => {
    const day = await startDay(); await logBodyweight(day.id, 201);
    setAll(PREFS); setAll(STAYS);
    const text = await (await exportNativeBackup(true)).text();
    const json = JSON.parse(text) as { formatName: string; beyondSettings: { version: number; values: Record<string, string> } };
    expect(json.formatName).toBe("dexie");
    expect(json.beyondSettings).toEqual({ version: 1, values: PREFS });
    for (const secret of ["sk-ant-secret", "ifttt-secret", "gcal-secret", "folderId", "beyond:stealth", "lastBackupAt"]) expect(text).not.toContain(secret);

    // A new phone: other preferences and its own secrets.
    localStorage.clear();
    setAll({ "beyond.vision": "THERMAL", "beyond.alfredCap": "99", "beyond.alfredKey": "sk-new-phone", "beyond:stealth": "0" });
    const preview = await previewAnyRestore(asFile(text));
    expect(preview.format === "NATIVE" && preview.settingsCount).toBe(Object.keys(PREFS).length);
    await db.events.clear();
    await applyAnyRestore(asFile(text));
    for (const [k, v] of Object.entries(PREFS)) expect(localStorage.getItem(k), k).toBe(v);
    expect(localStorage.getItem("beyond.alfredKey")).toBe("sk-new-phone");
    expect(localStorage.getItem("beyond:stealth")).toBe("0");
    expect(localStorage.getItem("beyond.ifttt.config")).toBeNull();
    expect(await db.events.count()).toBeGreaterThan(0); // the data restored as before
  });

  it("GRAYSON-TODAY-CALM-001: TODAY's quiet-line settings travel; the day's \"N MORE\" opened state stays on the phone", async () => {
    const quiet = JSON.stringify({ max: 3, order: ["ROUTINE", "LOG_NUDGE"], off: ["EXPERIMENT"], oneAfterShift: false });
    setAll({ "beyond.todayQuiet.v1": quiet, "beyond.todayQuiet.opened.v1": "2026-11-23" });
    const text = await (await exportNativeBackup(false)).text();
    expect(text).not.toContain("todayQuiet.opened");
    localStorage.clear();
    await applyAnyRestore(asFile(text));
    expect(localStorage.getItem("beyond.todayQuiet.v1")).toBe(quiet);
    expect(localStorage.getItem("beyond.todayQuiet.opened.v1")).toBeNull();
  });

  it("GRAYSON-PLAN-FRESH-001: the phone-alert switches travel; what was last sent to the phone stays on the phone", async () => {
    const settings = JSON.stringify({ updateOnSave: false, showBehind: true });
    setAll({ "beyond.bridgePlan.settings.v1": settings, "beyond.bridgePlan.sent.v1": JSON.stringify({ hash: "abc", at: 1, moments: [], brief: "" }), "beyond.bridgePlan.lineDay.v1": "2026-11-23" });
    const text = await (await exportNativeBackup(false)).text();
    expect(text).not.toContain("bridgePlan.sent");
    expect(text).not.toContain("bridgePlan.lineDay");
    localStorage.clear();
    await applyAnyRestore(asFile(text));
    expect(localStorage.getItem("beyond.bridgePlan.settings.v1")).toBe(settings);
    expect(localStorage.getItem("beyond.bridgePlan.sent.v1")).toBeNull();
    expect(localStorage.getItem("beyond.bridgePlan.lineDay.v1")).toBeNull();
  });

  it("GRAYSON-DICTATE-001: the voice switches travel; a bad value falls back to the defaults", async () => {
    const voice = JSON.stringify({ talk: false, sort: true });
    setAll({ "beyond.dictation.v1": voice, "beyond.dictation.privacySeen.v1": "1" });
    const text = await (await exportNativeBackup(false)).text();
    expect(text).not.toContain("dictation.privacySeen");
    localStorage.clear();
    await applyAnyRestore(asFile(text));
    expect(localStorage.getItem("beyond.dictation.v1")).toBe(voice);
    expect(readDictationSettings()).toEqual({ talk: false, sort: true });
    localStorage.setItem("beyond.dictation.v1", JSON.stringify({ talk: "yes", sort: 0 }));
    expect(readDictationSettings()).toEqual({ talk: true, sort: true });
    localStorage.setItem("beyond.dictation.v1", "{broken");
    expect(readDictationSettings()).toEqual({ talk: true, sort: true });
  });

  it("is replace-only for the allowlist: a preference the backup lacks returns to its default", async () => {
    setAll({ "beyond.vision": "NIGHT" });
    const text = await (await exportNativeBackup(false)).text();
    setAll({ "beyond.vision": "THERMAL", "beyond.alfredCap": "40" });
    await applyAnyRestore(asFile(text));
    expect(localStorage.getItem("beyond.vision")).toBe("NIGHT");
    expect(localStorage.getItem("beyond.alfredCap")).toBeNull();
  });

  it("a backup from before C8.1 restores its data and leaves this phone's preferences alone", async () => {
    await startDay();
    const old = await (await db.export({ prettyJson: true })).text();
    setAll(PREFS);
    const preview = await previewAnyRestore(asFile(old));
    expect(preview.format === "NATIVE" && preview.settingsCount).toBeNull();
    await db.events.clear();
    await applyAnyRestore(asFile(old));
    for (const [k, v] of Object.entries(PREFS)) expect(localStorage.getItem(k), k).toBe(v);
    expect(await db.events.count()).toBeGreaterThan(0);
  });

  it("ignores anything outside the allowlist, non-strings, oversized values and unknown block versions", () => {
    expect(parseSettingsBlock({ version: 2, values: { "beyond.vision": "NIGHT" } })).toBeNull();
    expect(parseSettingsBlock({ version: 1, values: ["x"] })).toBeNull();
    expect(parseSettingsBlock(null)).toBeNull();
    // Parsed from JSON, as a real backup file is: "__proto__" arrives as an own key, not a prototype.
    const hostile = JSON.parse('{"version":1,"values":{"beyond.alfredKey":"sk-x","beyond.vision":3,"beyond.delta.voice.v1":"DELTA","__proto__":{"beyond.vision":"NIGHT"},"constructor":"x"}}') as unknown;
    const block = parseSettingsBlock(hostile);
    expect(block).toEqual({ version: 1, values: { "beyond.delta.voice.v1": "DELTA" } });
    expect(Object.getPrototypeOf(block!.values)).toBe(Object.prototype);
    localStorage.setItem("beyond.alfredKey", "keep");
    applySettingsBlock(block);
    expect(localStorage.getItem("beyond.alfredKey")).toBe("keep");
    expect(localStorage.getItem("beyond.delta.voice.v1")).toBe("DELTA");
  });

  it("an oversized value is skipped on both sides: the target keeps its own instead of resetting", async () => {
    localStorage.setItem("beyond:restSecondsByExercise", "x".repeat(20_000)); localStorage.setItem("beyond.vision", "NIGHT");
    const text = await (await exportNativeBackup(false)).text();
    expect(JSON.parse(text).beyondSettings).toEqual({ version: 1, values: { "beyond.vision": "NIGHT" }, oversized: ["beyond:restSecondsByExercise"] });
    localStorage.clear(); localStorage.setItem("beyond:restSecondsByExercise", "{\"ex-1\":90}");
    await applyAnyRestore(asFile(text));
    expect(localStorage.getItem("beyond:restSecondsByExercise")).toBe("{\"ex-1\":90}");
    expect(localStorage.getItem("beyond.vision")).toBe("NIGHT");
    // A hand-made backup with an oversized value: skipped the same way.
    localStorage.setItem("beyond.alfredCap", "20");
    applySettingsBlock(parseSettingsBlock({ version: 1, values: { "beyond.alfredCap": "9".repeat(20_000) } }));
    expect(localStorage.getItem("beyond.alfredCap")).toBe("20");
  });

  it("every allowlisted key is a key the app really reads (no drift)", () => {
    const files: string[] = [];
    const walk = (dir: string) => { for (const name of readdirSync(dir)) { const p = join(dir, name); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(p) && !p.endsWith("settingsTransfer.ts")) files.push(p); } };
    walk("src");
    const source = files.map((f) => readFileSync(f, "utf8")).join("\n");
    for (const key of Object.keys(TRAVELLING_SETTINGS)) expect(source.includes(`"${key}"`), key).toBe(true);
  });

  /**
   * #633 review: a new preference must not silently stay behind. Every beyond-prefixed string in src is either on the
   * allowlist, deliberately kept on the phone, or not a storage key at all (a window event name). Adding a key
   * without classifying it here fails this test.
   */
  it("every storage key in the app is classified: travels, or stays on the phone for a stated reason", () => {
    const STAYS_ON_PHONE: Record<string, string> = {
      "beyond.mealRepeatOk.v1": "THEY'RE RIGHT marks: one day's answer about one meal on this phone (GRAYSON-SAVED-MEALS-001 L18b)",
      "beyond.standingOrders.endedSaid": "seen: each ended standing order is said once per phone (GRAYSON-STANDING-ORDERS-001)",
      "beyond.labelScan.sent": "seen: the label photo's first-use line, once per phone (GRAYSON-LABEL-SCAN-001)",
      "beyond:garminWorkoutSync": "incremental cursor for the paired Health Bridge on this phone",
      "beyond.alfredKey": "secret", "beyond.ifttt.config": "secret (webhook key)", "beyond.googleCalendar": "sign-in",
      "beyond.googleCalendar.events": "cache", "beyond.googleCalendar.family": "cache", "beyond:driveBackupState": "Drive link",
      "beyond.garminBridgeTrusted": "device trust", "beyond:stealth": "screen privacy (SUIT-001)",
      "beyond.alfredSpend": "counter", "beyond.ifttt.sends": "counter", "beyond.alfredBrief": "cache",
      "beyond.alfredReviewSeen": "seen", "beyond.bootShownFor": "seen", "beyond.reportSeen": "seen", "beyond:deltaSeen": "seen",
      "beyond.orientation.v1": "seen", "beyond.todayQuiet.opened.v1": "seen", "beyond.dayOffShape.today.v1": "seen", "beyond.shiftChange": "seen", "beyond.today.lastLook.v1": "seen",
      "beyond.more.recents.v1": "history", "beyond.catchup.done.v1": "done flag", "beyond.close.done.v1": "done flag",
      "beyond.coach.skips.v1": "dismissal", "beyond.eating.dismissed.v1": "dismissal", "beyond.logNudge.dismissed.v1": "dismissal", "beyond.workRunRedraft.dismissed.v1": "dismissal",
      "beyond.weeklyReviewLater": "snooze", "beyond.workoutCallLater.": "snooze", "beyond.shiftSleepPlan.skip.": "dismissal",
      "beyond:sleepDraftDismissedDay": "dismissal", "beyond:outcomeDismissed:": "dismissal", "beyond:shiftHandoffSkipped:": "dismissal", "beyond:runDebriefSkipped:": "dismissal",
      "beyond:modePin:": "temporary pin", "beyond:autoBackupSnoozedUntil": "snooze", "beyond:lastBackupAt": "clock", "beyond:lastInnerBackupAt": "clock",
      "beyond:lastRestoreCheckAt": "clock", "beyond:checkInReminderLastSentDate": "clock", "beyond.garminSyncRequestedAt": "clock",
      "beyond.bridgePlan.sent.v1": "device state (what this phone handed Health Bridge)", "beyond.bridgePlan.lineDay.v1": "seen",
      "beyond.bridgePlan.outdated": "this visit only (session)", "beyond.dictation.privacySeen.v1": "seen",
      "beyond.daily-note.draft.": "draft", "beyond:gym-draft:": "draft", "beyond:decrypt:": "animation state",
      // GRAYSON-WORKOUT-CHANGES-001: which exercises' rest he moved in the live workout; cleared when it ends.
      "beyond:rest-adjusted:": "live workout state",
      // GRAYSON-POLISH-001 FP-T5: an unsaved LOG A PAST WORKOUT form, kept until SAVE or THROW AWAY.
      "beyond:past-workout-draft.v1": "draft",
      // GRAYSON-TRAIN-BODYMAP-001: the map's equipment chips, a view setting on this phone (the brief: doesn't travel).
      "beyond.bodyMap.v1": "view setting",
      // GRAYSON-GYM-EQUIPMENT-001: equipment his gym doesn't have, a view setting on this phone (the brief: doesn't travel).
      "beyond.gymEquipment.v1": "view setting",
      // GRAYSON-EASY-ON-001: joints to go easy on in SWAP, a view setting on this phone (doesn't travel).
      "beyond.easyOn.v1": "view setting",
      // GRAYSON-FLIP-PLAN-001: TODAY's flip line asks ROUTE to open at the card (this visit only).
      "beyond.flipPlan.focus.v1": "this visit only (session)",
      // GRAYSON-SHIFTDOWN-TAPS-001: tonight's "first at home" pick, one lived day's state (the brief: doesn't travel).
      "beyond.shiftDownHomeFirst.v1": "one lived day's state",
      // GRAYSON-WEEKLY-REVIEW-V2-001 slice B: PLAN FOR IT lines, one week's briefings on this phone.
      "beyond.planForIt.v1": "one week's state",
      // GRAYSON-SHOT-LOG-001 L15b: his edited doctor page, kept on this phone until START FRESH (the brief).
      "beyond:doctorPage": "health notes kept on this phone",
      // GRAYSON-HOME-STRETCH-001: the stretch routine playing in the open recovery session, cleared when it's saved.
      "beyond.stretchPlay.v1": "live workout state",
      // GRAYSON-LIGHTER-NIGHT-001: NOT TONIGHT and what each part's UNDO needs, one lived day's state (like LATER).
      "beyond.lighterNight.day.": "one lived day's state",
      // GRAYSON-TAP-FIXES-001: the welcome was seen on this phone (per device, not in backup); a restore's reload skips it.
      "beyond.welcomeSeen": "seen", "beyond.welcomeSkipThisLoad": "this visit only (session)",
      // GRAYSON-WHATS-NEW-001: the newest What's new entry closed on this phone.
      "beyond.whatsNew.seen.v1": "seen",
      // GRAYSON-DAILY-CHECKS-001 L16f: what came in from Health Bridge's lock screen, said on TODAY's card this visit.
      "beyond.bridgeTaps.line": "this visit only (session)", "beyond.bridgeTaps.handled.v1": "device state (taps this phone's Health Bridge sent)",
      // GRAYSON-WORK-BOUNDARY-001: the end of the last shift the on-shift note was seen on (per device, not in backup).
      "beyond.workBoundarySeen": "seen",
      // GRAYSON-POLISH-001 P-LOG b: the +LOG hold was used once on this phone, so the LOG sheet drops its foot line.
      "beyond.logHoldSeen": "seen",
      // GRAYSON-SHIFT-TIMELINE-001: tonight's STAYING LATE hold and the "Ended at 06:00?" KEEP, one lived day each.
      "beyond.shift.stayingLate": "tonight",
      "beyond.shift.endedChecked": "seen",
      // GRAYSON-HEADS-UP-001: the heads-ups he closed with GOT IT on this phone.
      "beyond.headsUp.closed": "seen",
    };
    const EVENTS = new Set(["beyond:ask-alfred", "beyond:do", "beyond:drive-home", "beyond:open-inside", "beyond:edit-meal", "beyond:find-food", "beyond:hidden-features",
      "beyond:friction-changed", "beyond:home-first-changed", "beyond:open-friction", "beyond:memory-changed", "beyond:open-record", "beyond:routines-changed", "beyond:snippets-changed", "beyond:weekly-review-saved",
      "beyond:bridge-taps", "beyond:backup-recorded", "beyond:not-right-changed", "beyond:bridge-plan-changed", "beyond:caffeine-changed"]);
    const files: string[] = [];
    const walk = (dir: string) => { for (const name of readdirSync(dir)) { const p = join(dir, name); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(p)) files.push(p); } };
    walk("src");
    const found = new Set<string>();
    for (const f of files) for (const m of readFileSync(f, "utf8").matchAll(/["'`](beyond[.:][A-Za-z0-9._:-]*)/g)) found.add(m[1]!);
    const unclassified = [...found].filter((k) => !Object.hasOwn(TRAVELLING_SETTINGS, k) && !Object.hasOwn(STAYS_ON_PHONE, k) && !EVENTS.has(k));
    expect(unclassified).toEqual([]);
    for (const k of Object.keys(TRAVELLING_SETTINGS)) expect(Object.hasOwn(STAYS_ON_PHONE, k), k).toBe(false);
  });
});
