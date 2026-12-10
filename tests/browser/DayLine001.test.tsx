import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { saveEatingWindowSettings } from "../../src/application/eatingWindow";
import { setUpDailyChecks } from "../../src/application/dailyChecks";
import { readGoogleCalendarConnection, saveGoogleCalendarConnection } from "../../src/application/googleCalendar";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { CaveRouteView } from "../../src/ui/screens/systems/CaveRoute";
import { DailyChecksScreen } from "../../src/ui/screens/more/DailyChecksScreen";
import { GoogleCalendarPanel } from "../../src/ui/screens/weekly/GoogleCalendarPanel";
import "../../src/ui/styles/global.css";
import "../../src/ui/screens/more/operator.css";
import "../../src/ui/screens/systems/systems.css";

/**
 * GRAYSON-DAILY-CHECKS-001 L16g · the day line on ROUTE (planned or recorded points), Daily checks' "See the day line",
 * and Google Calendar's "Also add eating windows and workouts": off by default, a preview before the first write, ADD
 * THESE writes, turning it off removes only those events. Sat Nov 14 2026 is a Week A work night; its window opens
 * 14:00 on Nov 15. Google is a fake in memory. 320/360/412 px with axe.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
async function shot(name: string, width: number) {
  if (!SHOTS) return;
  await page.viewport(width, Math.ceil(document.documentElement.scrollHeight));
  await new Promise((r) => setTimeout(r, 200));
  await page.screenshot({ path: `${SHOTS}/${name}-${width}.png` });
  await page.viewport(width, 900);
}
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const on = { enabled: true, eatingHours: 10, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "14:00" }, safetyCheckedAt: at(1, 16).toISOString() };

type Stored = { id: string; summary: string; extendedProperties?: { private?: Record<string, string> } };
function fakeGoogle() {
  const calendars: Record<string, Map<string, Stored>> = { beyond: new Map(), primary: new Map() };
  const calls: string[] = [];
  let next = 1;
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input));
    const parts = u.pathname.split("/").map(decodeURIComponent);
    const method = init?.method ?? "GET";
    calls.push(`${method} ${parts[3] === "users" ? "list" : parts[4]}`);
    const json = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status });
    if (parts[3] === "users") return json({ items: [{ id: "beyond", summary: "BEYOND" }] });
    const cal = calendars[parts[4]!] ?? (calendars[parts[4]!] = new Map());
    if (method === "GET") return json({ items: [...cal.values()] });
    if (method === "DELETE") return cal.delete(parts[6]!) ? json(null, 204) : json({}, 410);
    const body = JSON.parse(String(init!.body)) as Omit<Stored, "id">;
    const id = parts[6] ?? `g${next++}`;
    cal.set(id, { id, ...body });
    return json({ id, ...body });
  });
  return { calendars, calls, fetch };
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(14, 17));
  localStorage.setItem("beyond.orientation.v1", "seen");
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  await saveEatingWindowSettings(on, at(14, 17));
  await page.viewport(320, 900);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); localStorage.removeItem("beyond.googleCalendar"); window.scrollTo(0, 0); });

describe("L16g · the day line on ROUTE", () => {
  for (const width of [320, 360, 412]) it(`shows the window as planned, with when it closes, at ${width}px`, async () => {
    await page.viewport(width, 900);
    await startDay();
    const screen = await render(<section className="cave" aria-label="Route"><CaveRouteView /></section>);
    await expect.element(screen.getByText("WINDOW OPENS · planned", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("Planned, from your Eating Window. Closes at 00:00, after the day rolls.", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("Each day line point says planned or recorded: from your plans, or from what you logged.", { exact: true })).toBeVisible();
    // The route's own next point keeps the "next" mark.
    await expect.element(screen.getByText(/^SHIFT( ENDS)? · (next|passed)$/).first()).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    expect((await axe.run(screen.container)).violations).toEqual([]);
    await shot("l16g-route", width);
  });

  it("Daily checks' today opens the day line; another day doesn't offer it", async () => {
    await startDay();
    await setUpDailyChecks();
    const open = vi.fn();
    const screen = await render(<DailyChecksScreen active onOpenDayLine={open} />);
    await screen.getByRole("button", { name: "SEE THE DAY LINE" }).click();
    expect(open).toHaveBeenCalledTimes(1);
    await screen.getByRole("button", { name: "Previous day" }).click();
    await expect.element(screen.getByRole("button", { name: "Next day" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "SEE THE DAY LINE" }).elements()).toHaveLength(0);
  });
});

describe("L16g · Google Calendar: eating windows and workouts on his yes", () => {
  for (const width of [320, 360, 412]) it(`is off by default, previews before writing, ADD THESE writes, off removes them, at ${width}px`, async () => {
    await page.viewport(width, 900);
    const google = fakeGoogle();
    vi.stubGlobal("fetch", google.fetch);
    google.calendars.primary!.set("p1", { id: "p1", summary: "Synthetic appointment" });
    saveGoogleCalendarConnection({ ...readGoogleCalendarConnection(), accessToken: "synthetic", expiresAt: Date.now() + 3_600_000, calendarId: "beyond", calendarName: "BEYOND" });
    const screen = await render(<GoogleCalendarPanel now={at(14, 17)} onEventsChanged={() => {}} />);
    const choice = screen.getByRole("checkbox", { name: "Also add eating windows and workouts" });
    await expect.element(choice).not.toBeChecked();

    // Turning it on shows what would be added; nothing is written yet.
    await choice.click();
    const preview = screen.getByRole("group", { name: "Before anything is added" });
    await expect.element(preview.getByText(/^The next sync would add these \d+ to BEYOND\. Titles only: no protein, weight, notes, shot or health detail\.$/)).toBeVisible();
    await expect.element(preview.getByText("Eating window · Sun 15 Nov, 14:00 to 00:00", { exact: true })).toBeVisible();
    expect(google.calls.filter((c) => !c.startsWith("GET") && c !== "GET list")).toEqual([]);
    expect(readGoogleCalendarConnection().dayLine).toBeFalsy();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    expect((await axe.run(screen.container)).violations).toEqual([]);
    await shot("l16g-calendar-preview", width);

    // NOT NOW leaves it off.
    await preview.getByRole("button", { name: "NOT NOW" }).click();
    await expect.element(choice).not.toBeChecked();
    expect(readGoogleCalendarConnection().dayLine).toBeFalsy();

    // ADD THESE turns it on and syncs.
    await choice.click();
    await screen.getByRole("button", { name: "ADD THESE" }).click();
    await expect.element(screen.getByRole("status")).toHaveTextContent("BEYOND events. Read 0 primary-calendar events.");
    await expect.element(choice).toBeChecked();
    const line = () => [...google.calendars.beyond!.values()].filter((e) => e.extendedProperties?.private?.beyondId?.startsWith("dayline-"));
    expect(line().length).toBeGreaterThan(5);
    expect(new Set(line().map((e) => e.summary))).toEqual(new Set(["Eating window"]));
    const others = [...google.calendars.beyond!.values()].filter((e) => !e.extendedProperties?.private?.beyondId?.startsWith("dayline-")).map((e) => e.id);

    // Off removes only those, from BEYOND's calendar.
    const count = line().length;
    await choice.click();
    await expect.element(screen.getByRole("status")).toHaveTextContent(`Turned off. Removed ${count} eating window and workout events from BEYOND.`);
    expect(line()).toEqual([]);
    expect([...google.calendars.beyond!.keys()].sort()).toEqual(others.sort());
    expect([...google.calendars.primary!.keys()]).toEqual(["p1"]);
    expect(readGoogleCalendarConnection().dayLine).toBe(false);
  });
});
