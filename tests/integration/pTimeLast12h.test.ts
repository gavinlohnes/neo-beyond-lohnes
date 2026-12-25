import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { startDay } from "../../src/application/commands";
import { readPresence } from "../../src/ui/presence";
import { clockTime } from "../../src/domain/workRecords";

/** P-TIME A5 (Gavin, 2026-12-13): the last 12-hour times read on the 24-hour clock. Invented data. */
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 5, 17)); });
afterEach(() => { vi.useRealTimers(); localStorage.clear(); });

it("Work record and TODAY's work-due line: 09:00 and 18:30, never AM or PM", () => {
  expect(["00:05", "09:00", "12:00", "18:30", "23:59"].map(clockTime)).toEqual(["00:05", "09:00", "12:00", "18:30", "23:59"]);
});

it("the header's next calendar event: · 18:30", async () => {
  await startDay();
  localStorage.setItem("beyond.googleCalendar.events", JSON.stringify([
    { id: "e1", title: "Dentist", start: new Date(2026, 10, 5, 18, 30).toISOString(), end: new Date(2026, 10, 5, 19).toISOString(), allDay: false, calendar: "primary" },
  ]));
  expect((await readPresence(new Date()))?.calendar).toBe("calendar: Dentist · 18:30");
});
