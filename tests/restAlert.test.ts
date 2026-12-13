import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_REST_ALERT_PREFS, holdCuePayload, nextSetWords, readRestAlertPrefs, resetRestAlertPrefs, REST_ALERT_KEY, restAlertOn,
  restCuePayload, restEndLine, spokenSeconds, writeRestAlertPrefs, type RestAlertPrefs, type RestNextSet,
} from "../src/application/restAlert";
import { runCueUrl } from "../src/application/runCueBridge";
import { applySettingsBlock, parseSettingsBlock, readTravellingSettings, TRAVELLING_SETTINGS } from "../src/persistence/settingsTransfer";

/** GRAYSON-REST-ALERT-001 (L2): the rest timeline BEYOND hands Health Bridge, and his REST ALERT choices. */
afterEach(() => { localStorage.clear(); });

const bench: RestNextSet = { name: "Bench press", setNumber: 3, total: 4, weight: 185, reps: 8 };
const prefs = (p: Partial<RestAlertPrefs> = {}): RestAlertPrefs => ({ ...DEFAULT_REST_ALERT_PREFS, ...p });
const now = Date.parse("2026-12-13T08:00:00.000Z");
const endsAt = "2026-12-13T08:01:30.000Z";

describe("GRAYSON-REST-ALERT-001 the rest timeline", () => {
  it("a plain rest: one REST cue on the rest's own end, spoken and buzzed, with the next set as TRAIN would log it", () => {
    const p = restCuePayload("w-1", endsAt, bench, prefs(), now);
    expect(p.cues).toEqual([{ at: 90, kind: "REST", text: "Rest's up. Bench press, set 3 of 4, 185 for 8.", speak: true, buzz: true }]);
    expect(p.startedAt + 90_000).toBe(Date.parse(endsAt));
    expect(p.title).toBe("Rest · next Bench press set 3");
    expect(p.id).toBe(`w-1:rest:${endsAt}`);
    expect(p.v).toBe(1);
    expect(p.pausedMs).toBe(0);
  });

  it("a part second left is rounded up, and the cue still lands exactly on the end", () => {
    const p = restCuePayload("w-1", endsAt, bench, prefs(), now + 400);
    expect(p.cues[0]!.at).toBe(90);
    expect(p.startedAt + p.cues[0]!.at * 1000).toBe(Date.parse(endsAt));
  });

  it("a changed rest (± moves the end) is a new timeline with its own id", () => {
    const later = restCuePayload("w-1", "2026-12-13T08:01:45.000Z", bench, prefs(), now + 5_000);
    expect(later.id).not.toBe(restCuePayload("w-1", endsAt, bench, prefs(), now).id);
    expect(later.startedAt + later.cues[0]!.at * 1000).toBe(Date.parse("2026-12-13T08:01:45.000Z"));
  });

  it("a heads-up adds a SOON buzz before the end that never speaks; one longer than the rest is left out", () => {
    const p = restCuePayload("w-1", endsAt, bench, prefs({ headsUp: 10 }), now);
    expect(p.cues.map((c) => [c.at, c.kind, c.speak, c.buzz])).toEqual([[80, "SOON", false, true], [90, "REST", true, true]]);
    const short = restCuePayload("w-1", "2026-12-13T08:00:08.000Z", bench, prefs({ headsUp: 10 }), now);
    expect(short.cues.map((c) => c.kind)).toEqual(["REST"]);
  });

  it("what he hears: the full line, \"Rest's up\" only, or the buzz alone", () => {
    expect(restCuePayload("w-1", endsAt, bench, prefs({ voice: "SHORT" }), now).cues[0]).toMatchObject({ text: "Rest's up.", speak: true });
    expect(restCuePayload("w-1", endsAt, bench, prefs({ voice: "NONE" }), now).cues[0]).toMatchObject({ speak: false, buzz: true });
    expect(restEndLine(null, "FULL")).toBe("Rest's up.");
  });

  it("the voice line for a bodyweight set, a timed set, a weighted carry and a set with no reps yet", () => {
    expect(nextSetWords({ name: "Push-up", setNumber: 2, total: 3, weight: 0, reps: 12 })).toBe("Push-up, set 2 of 3, 12 reps.");
    expect(nextSetWords({ name: "Plank", setNumber: 2, total: 3, weight: 0, reps: 0, holdSec: 45 })).toBe("Plank, set 2 of 3, 45 seconds.");
    expect(nextSetWords({ name: "Farmer carry", setNumber: 1, total: 2, weight: 50, reps: 0, holdSec: 90 })).toBe("Farmer carry, set 1 of 2, 50 for 1 minute 30 seconds.");
    expect(nextSetWords({ name: "Row", setNumber: 1, total: 3, weight: 95, reps: 0 })).toBe("Row, set 1 of 3, 95 pounds.");
    expect(spokenSeconds(60)).toBe("1 minute");
    expect(spokenSeconds(121)).toBe("2 minutes 1 second");
  });

  it("a timed set says \"Time\" at its target", () => {
    const p = holdCuePayload("w-1", "Plank", 2, 45, now, prefs());
    expect(p.cues).toEqual([{ at: 45, kind: "REST", text: "Time. Plank done.", speak: true, buzz: true }]);
    expect(p.startedAt).toBe(now);
    expect(p.title).toBe("Plank · set 2");
    expect(holdCuePayload("w-1", "Plank", 2, 45, now, prefs({ voice: "SHORT" })).cues[0]!.text).toBe("Time.");
  });

  it("goes over the run cues' own link, well inside its size guard", () => {
    const url = runCueUrl("start", restCuePayload("w-1", endsAt, { ...bench, name: "A".repeat(80) }, prefs({ headsUp: 15 }), now));
    expect(url.startsWith("intent://run?op=start&p=")).toBe(true);
    expect(url.endsWith("#Intent;scheme=beyond-bridge;package=app.beyond.healthbridge;end")).toBe(true);
  });
});

describe("GRAYSON-REST-ALERT-001 REST ALERT choices", () => {
  it("bad stored values fall back to the defaults", () => {
    localStorage.setItem(REST_ALERT_KEY, "{not json");
    expect(readRestAlertPrefs()).toEqual(DEFAULT_REST_ALERT_PREFS);
    localStorage.setItem(REST_ALERT_KEY, JSON.stringify({ on: "yes", voice: "LOUD", headsUp: 7, timed: 1 }));
    expect(readRestAlertPrefs()).toEqual(DEFAULT_REST_ALERT_PREFS);
  });

  it("writes and reads back; RESET restores the defaults and keeps the switch", () => {
    writeRestAlertPrefs({ on: true, voice: "NONE", headsUp: 15, timed: false });
    expect(readRestAlertPrefs()).toEqual({ on: true, voice: "NONE", headsUp: 15, timed: false });
    expect(resetRestAlertPrefs(readRestAlertPrefs())).toEqual({ on: true, ...DEFAULT_REST_ALERT_PREFS });
    expect(readRestAlertPrefs()).toEqual({ on: true, ...DEFAULT_REST_ALERT_PREFS });
  });

  it("is on by default only once Health Bridge has sent data; his choice wins", () => {
    expect(restAlertOn(prefs(), false)).toBe(false);
    expect(restAlertOn(prefs(), true)).toBe(true);
    expect(restAlertOn(prefs({ on: false }), true)).toBe(false);
    expect(restAlertOn(prefs({ on: true }), false)).toBe(true);
  });

  it("travels with his settings and backup", () => {
    expect(TRAVELLING_SETTINGS[REST_ALERT_KEY]).toBe("Rest alert with the phone locked");
    writeRestAlertPrefs({ on: false, voice: "SHORT", headsUp: 5, timed: true });
    const block = readTravellingSettings();
    localStorage.clear();
    applySettingsBlock(parseSettingsBlock(JSON.parse(JSON.stringify(block)))!);
    expect(readRestAlertPrefs()).toEqual({ on: false, voice: "SHORT", headsUp: 5, timed: true });
  });
});
