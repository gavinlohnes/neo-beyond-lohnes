import { afterEach, describe, expect, it } from "vitest";
import { BRISK_PREFS_KEY, readBriskSettings, writeBriskSettings } from "../src/application/briskPrefs";
import { DEFAULT_BRISK_SETTINGS } from "../src/domain/health/briskMinutes";
import { applySettingsBlock, parseSettingsBlock, readTravellingSettings, TRAVELLING_SETTINGS } from "../src/persistence/settingsTransfer";

/** GRAYSON-BRISK-001: his brisk goal and pace, validated on read, back to the default on RESET, carried in backups. */
afterEach(() => { localStorage.clear(); });

describe("GRAYSON-BRISK-001 brisk goal and pace", () => {
  it("reads the defaults with nothing stored, and with anything it can't use", () => {
    expect(readBriskSettings()).toEqual(DEFAULT_BRISK_SETTINGS);
    for (const raw of ["{not json", "[1,2]", JSON.stringify({ goal: 3, cadence: 105 }), JSON.stringify({ goal: 61, cadence: "100" }), JSON.stringify({ goal: 12.5 })]) {
      localStorage.setItem(BRISK_PREFS_KEY, raw);
      expect(readBriskSettings(), raw).toEqual(DEFAULT_BRISK_SETTINGS);
    }
    localStorage.setItem(BRISK_PREFS_KEY, JSON.stringify({ goal: 25, cadence: 3 }));
    expect(readBriskSettings()).toEqual({ goal: 25, cadence: DEFAULT_BRISK_SETTINGS.cadence });
  });

  it("stores only what he changed, and RESET (null) puts each back to the default on its own", () => {
    expect(writeBriskSettings({ goal: 20 })).toEqual({ goal: 20, cadence: 100 });
    expect(writeBriskSettings({ cadence: 120 })).toEqual({ goal: 20, cadence: 120 });
    expect(JSON.parse(localStorage.getItem(BRISK_PREFS_KEY)!)).toEqual({ goal: 20, cadence: 120 });
    expect(writeBriskSettings({ goal: null })).toEqual({ goal: 10, cadence: 120 });
    expect(JSON.parse(localStorage.getItem(BRISK_PREFS_KEY)!)).toEqual({ cadence: 120 });
    expect(writeBriskSettings({ cadence: null })).toEqual(DEFAULT_BRISK_SETTINGS);
    expect(localStorage.getItem(BRISK_PREFS_KEY)).toBeNull();
    // Choosing the default value is the same as RESET.
    writeBriskSettings({ goal: 30, cadence: 90 });
    writeBriskSettings({ goal: 10, cadence: 100 });
    expect(localStorage.getItem(BRISK_PREFS_KEY)).toBeNull();
  });

  it("refuses a goal or pace the screen never offers, and changes nothing", () => {
    writeBriskSettings({ goal: 15 });
    expect(() => writeBriskSettings({ goal: 4 })).toThrow(/BRISK_GOAL_RANGE/);
    expect(() => writeBriskSettings({ goal: 65 })).toThrow(/BRISK_GOAL_RANGE/);
    expect(() => writeBriskSettings({ cadence: 105 as never })).toThrow(/BRISK_CADENCE/);
    expect(readBriskSettings()).toEqual({ goal: 15, cadence: 100 });
  });

  it("travels in the backup's settings block and comes back on restore", () => {
    expect(Object.hasOwn(TRAVELLING_SETTINGS, BRISK_PREFS_KEY)).toBe(true);
    writeBriskSettings({ goal: 40, cadence: 110 });
    const block = parseSettingsBlock(JSON.parse(JSON.stringify(readTravellingSettings())));
    localStorage.clear();
    applySettingsBlock(block);
    expect(readBriskSettings()).toEqual({ goal: 40, cadence: 110 });
  });
});
