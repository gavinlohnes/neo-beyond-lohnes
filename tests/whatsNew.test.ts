import { expect, it } from "vitest";
import { WHATS_NEW, newestWhatsNewId, unseenWhatsNew } from "../src/domain/whatsNew";

it("GRAYSON-WHATS-NEW-001: the entries above the one he closed; only the newest when he never closed one", () => {
  const entries = [{ id: 1, date: "2026-12-27", lines: ["a"] }, { id: 3, date: "2026-12-28", lines: ["c"] }, { id: 2, date: "2026-12-28", lines: ["b"] }];
  expect(unseenWhatsNew(null, entries).map((e) => e.id)).toEqual([3]);
  expect(unseenWhatsNew(1, entries).map((e) => e.id)).toEqual([3, 2]);
  expect(unseenWhatsNew(3, entries)).toEqual([]);
  expect(newestWhatsNewId(entries)).toBe(3);
});

it("the changelog keeps unique, growing ids, real dates and plain lines", () => {
  const ids = WHATS_NEW.map((e) => e.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect([...ids].sort((a, b) => b - a)).toEqual(ids);
  for (const entry of WHATS_NEW) {
    expect(entry.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(entry.lines.length).toBeGreaterThan(0);
    for (const line of entry.lines) expect(line.length).toBeLessThanOrEqual(160);
  }
});
