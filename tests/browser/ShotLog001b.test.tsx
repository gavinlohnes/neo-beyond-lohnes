import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import "../../src/ui/styles/fonts";
import { db } from "../../src/persistence/db";
import { updateSchedulePattern } from "../../src/application/commands";
import { logShot, rateSymptoms, saveShotPlan } from "../../src/application/shotLogCommands";
import { getShotLogView, getShotPlan } from "../../src/application/shotLogQueries";
import { readDoctorPage } from "../../src/application/shotLogInsights";
import { currentDose, defaultShotPlan, ymdOf, type ShotPlan } from "../../src/domain/body/shotLog";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { bridgeLinks } from "../../src/ui/bridgeHandoff";
import { RatingsPanel, ShotLogSection } from "../../src/ui/screens/body/ShotLog";
import { ShotLogSettings } from "../../src/ui/screens/more/ShotLogSettings";
import { WeightTrend } from "../../src/ui/screens/body/WeightTrend";
import { WeeklyCheckInScreen } from "../../src/ui/screens/weekly/WeeklyCheckInScreen";

/**
 * GRAYSON-SHOT-LOG-001 L15b: the dose on the weight chart, MOVE THIS WEEK'S SHOT, DOCTOR PAGE, the weekly SHOTS
 * section and the #800 review nits on screen. Made-up values only ("Shot", 2.5 and 5 mg).
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
const DAY = 86_400_000;
const { id: _id, createdAt: _c, updatedAt: _u, ...ROTATION } = DEFAULT_SCHEDULE_PATTERN;
const on = (over: Partial<ShotPlan> = {}): ShotPlan => ({ ...defaultShotPlan(), on: true, ...over });
const days = (n: number, h = 12) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, h); };

beforeEach(async () => {
  try { localStorage.clear(); } catch { /* ignore */ }
  localStorage.setItem("beyond.orientation.v1", "seen-elsewhere");
  await db.delete();
  await db.open();
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

async function fits(root: HTMLElement, name: string) {
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 2800);
    await frame();
    expect(document.documentElement.scrollWidth, `${name} ${width}`).toBeLessThanOrEqual(width);
    for (const b of root.querySelectorAll<HTMLElement>("button")) {
      if (b.offsetParent === null) continue;
      expect(b.getBoundingClientRect().height, `${name} ${width} ${b.textContent}`).toBeGreaterThanOrEqual(44);
    }
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}.png`, element: root });
  }
  expect((await axe.run(root, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
}

describe("dose on the weight chart", () => {
  it("a thin tick and \"5 mg\" at each change, the screen reader's words, and the dose line under the chart", async () => {
    const now = days(0, 10);
    const history = Array.from({ length: 40 }, (_, i) => ({ recordedAt: days(i - 39, 8).toISOString(), weightLbs: 224 - i * 0.15 }));
    const dose = currentDose([
      { takenAt: days(-35, 17).toISOString(), dose: 2.5, unit: "mg" },
      { takenAt: days(-21, 17).toISOString(), dose: 5, unit: "mg" },
    ]);
    const screen = await render(<div style={{ padding: 16 }}><WeightTrend history={history} goalWeightLbs={200} dose={dose} now={now} /></div>);
    const root = screen.container as HTMLElement;
    await expect.poll(() => root.querySelectorAll("[data-dose-mark]").length).toBe(1);
    expect(root.querySelector(".weight-trend__dose")!.textContent).toBe("5 mg");
    expect(root.querySelector("svg[role=img]")!.getAttribute("aria-label")).toMatch(/Dose changes: dose 2\.5 to 5 mg on [A-Z][a-z]{2} \d+/);
    expect(root.querySelector("[data-dose-line]")!.textContent).toMatch(/^On 5 mg since [A-Z][a-z]{2} \d+ \(2 weeks\)\. Trend since then: down about \d\.\d% a week\.$/);
    await fits(root, "weight-dose");
  });

  it("without a dose (Shot log off) the chart is unchanged", async () => {
    const history = Array.from({ length: 10 }, (_, i) => ({ recordedAt: days(i - 9, 8).toISOString(), weightLbs: 220 - i * 0.1 }));
    const screen = await render(<WeightTrend history={history} />);
    const root = screen.container as HTMLElement;
    await expect.poll(() => root.querySelector("svg[role=img]")).not.toBeNull();
    expect(root.querySelectorAll("[data-dose-mark]").length).toBe(0);
    expect(root.querySelector("[data-dose-line]")).toBeNull();
  });
});

describe("MOVE THIS WEEK'S SHOT", () => {
  it("shows his shift beside each day, says which side is short, offers MOVE IT only where it fits, with UNDO", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 5, 17));
    await updateSchedulePattern(ROTATION);
    const target = days(4, 17);
    // His usual day is the weekday before the target, so the next shot after the target is 6 days on.
    await saveShotPlan(on({ usualWeekday: (target.getDay() + 6) % 7 }));
    await logShot({ takenAt: new Date(Date.now() - DAY).toISOString(), dose: 5, unit: "mg", siteId: "belly-left" });
    await page.viewport(360, 2000);
    const screen = await render(<ShotLogSection />);
    await screen.getByRole("button", { name: "MOVE THIS WEEK'S SHOT" }).click();
    const sheet = screen.getByRole("dialog", { name: "MOVE THIS WEEK'S SHOT" });
    const group = sheet.getByRole("radiogroup", { name: "Day for this week's shot" });
    await expect.poll(() => group.element().querySelectorAll("button").length).toBe(14);
    expect([...group.element().querySelectorAll("button")].some((b) => /work night|day off/.test(b.textContent ?? ""))).toBe(true);
    expect(group.element().querySelector("button[aria-checked=true]")).toBeNull(); // GRAYSON picks nothing

    // Tomorrow: under 72 hours after his last shot. No MOVE IT, and it says by how much.
    const tomorrow = [...group.element().querySelectorAll("button")][1] as HTMLElement;
    expect(tomorrow.textContent).toMatch(/too soon after your last shot/);
    tomorrow.click();
    await expect.element(sheet.getByText(/^Only .* after your last shot: .* short of your 72-hour gap\./)).toBeVisible();
    expect(sheet.getByRole("button", { name: "MOVE IT" }).elements()).toHaveLength(0);

    const pick = [...group.element().querySelectorAll("button")][4] as HTMLElement;
    expect(pick.textContent).toMatch(/fits/);
    pick.click();
    await expect.element(sheet.getByText(/^5 days( \d+ hours?)? after your last shot\. 6 days before your next \(/)).toBeVisible();
    await expect.element(sheet.getByRole("button", { name: "ALSO FROM NOW ON" })).toBeVisible();
    await fits(sheet.element() as HTMLElement, "shot-mover");
    await sheet.getByRole("button", { name: "MOVE IT" }).click();
    await expect.poll(async () => (await getShotPlan()).nextShotOn).toBe(ymdOf(target));
    expect((await getShotPlan()).usualWeekday).toBe((target.getDay() + 6) % 7);
    await sheet.getByRole("button", { name: "UNDO" }).click();
    await expect.poll(async () => (await getShotPlan()).nextShotOn).toBeUndefined();
  });

  it("#801 review: a day too close to the next this week but fine as his new usual day offers ALSO FROM NOW ON alone", async () => {
    // Last shot 4 days ago; his usual day is in 2 days. The day before it is 1 day from the next: MOVE IT doesn't fit,
    // but as his usual day from now on the next is a week on.
    const usual = days(2, 17);
    await saveShotPlan(on({ usualWeekday: usual.getDay() }));
    await logShot({ takenAt: days(-4, 17).toISOString(), dose: 5, unit: "mg", siteId: "belly-left" });
    const screen = await render(<ShotLogSection />);
    await screen.getByRole("button", { name: "MOVE THIS WEEK'S SHOT" }).click();
    const sheet = screen.getByRole("dialog", { name: "MOVE THIS WEEK'S SHOT" });
    const group = sheet.getByRole("radiogroup", { name: "Day for this week's shot" });
    await expect.poll(() => group.element().querySelectorAll("button").length).toBe(14);
    const dayBefore = [...group.element().querySelectorAll("button")][1] as HTMLElement;
    expect(dayBefore.textContent).toMatch(/fits from now on$/);
    dayBefore.click();
    await expect.element(sheet.getByText(/^MOVE IT doesn't fit this week\. As your usual day from now on it does: /)).toBeVisible();
    expect(sheet.getByRole("button", { name: "MOVE IT" }).elements()).toHaveLength(0);
    await sheet.getByRole("button", { name: "ALSO FROM NOW ON" }).click();
    await expect.poll(async () => (await getShotPlan()).usualWeekday).toBe(days(1).getDay());
    await sheet.getByRole("button", { name: "UNDO" }).click();
    await expect.poll(async () => (await getShotPlan()).usualWeekday).toBe(usual.getDay());
  });
});

describe("DOCTOR PAGE", () => {
  it("builds from his logs, every line editable; edits survive closing and reopening; START FRESH rebuilds; SHARE sends text", async () => {
    await saveShotPlan(on({ foodNoiseOn: true }));
    await logShot({ takenAt: days(-15, 17).toISOString(), dose: 2.5, unit: "mg", siteId: "belly-left" });
    await logShot({ takenAt: days(-8, 17).toISOString(), dose: 5, unit: "mg", siteId: "belly-right" });
    await logShot({ takenAt: days(-1, 17).toISOString(), dose: 5, unit: "mg", siteId: "thigh-left" });
    await rateSymptoms(days(0, 9), { nausea: 4 });
    const share = vi.fn(async () => {});
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    await page.viewport(360, 2400);
    const screen = await render(<ShotLogSection />);
    await screen.getByRole("button", { name: "DOCTOR PAGE" }).click();
    let sheet = screen.getByRole("dialog", { name: "DOCTOR PAGE" });
    const first = sheet.getByRole("textbox", { name: "Medication, line 1" });
    const value = (name: string) => (sheet.getByRole("textbox", { name }).element() as HTMLTextAreaElement).value;
    await expect.poll(() => value("Medication, line 1")).toMatch(/^Shot: 5 mg since [A-Z][a-z]{2} \d+\.$/);
    expect(value("Shots, line 1")).toMatch(/^3 shots logged in 12 weeks/);
    expect((sheet.element() as HTMLElement).textContent).not.toMatch(/miss/i);
    await fits(sheet.element() as HTMLElement, "doctor-page");

    await first.fill("Shot: 5 mg, my words.");
    await sheet.getByRole("button", { name: "Remove Shots, line 2" }).click();
    await sheet.getByRole("textbox", { name: "Questions for my prescriber" }).fill("Ask about travel.");
    await sheet.getByRole("button", { name: "CLOSE", exact: true }).click();
    await screen.getByRole("button", { name: "DOCTOR PAGE" }).click();
    sheet = screen.getByRole("dialog", { name: "DOCTOR PAGE" });
    await expect.element(sheet.getByRole("textbox", { name: "Medication, line 1" })).toHaveValue("Shot: 5 mg, my words.");
    await expect.element(sheet.getByRole("textbox", { name: "Questions for my prescriber" })).toHaveValue("Ask about travel.");
    expect(sheet.getByRole("textbox", { name: "Shots, line 2" }).elements()).toHaveLength(0);

    await sheet.getByRole("button", { name: "SHARE" }).click();
    await expect.poll(() => share.mock.calls.length).toBe(1);
    const sent = (share.mock.calls[0] as unknown as [{ text: string }])[0].text;
    expect(sent).toContain("Shot: 5 mg, my words.");
    expect(sent).toContain("Ask about travel.");
    expect(sent).toContain("From my own logs in GRAYSON. Not a medical record.");
    expect(readDoctorPage().lastSharedTo).toBe(ymdOf(new Date()));

    await sheet.getByRole("button", { name: "START FRESH" }).click();
    await expect.poll(() => (sheet.getByRole("textbox", { name: "Medication, line 1" }).element() as HTMLTextAreaElement).value).toMatch(/^Shot: 5 mg since /);
    expect(readDoctorPage().copy).toBeNull();
    delete (navigator as { share?: unknown }).share;
  });
});

describe("#800 review nits on screen", () => {
  it("LOG SHOT hands the rebuilt plan to the phone in the same tap (Android, his setting on)", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Linux; Android 14) Chrome/130");
    const open = vi.spyOn(bridgeLinks, "open").mockImplementation(() => {});
    await saveShotPlan(on());
    const screen = await render(<ShotLogSection />);
    await screen.getByRole("button", { name: "LOG SHOT" }).click();
    const sheet = screen.getByRole("dialog", { name: "SHOT" });
    await sheet.getByRole("spinbutton", { name: "Dose in mg" }).fill("5");
    await sheet.getByRole("button", { name: "LOG SHOT" }).click();
    await expect.poll(() => open.mock.calls.length).toBe(1);
  });

  it("an emptied number field says which field, not \"give it a name\"; typing clears it", async () => {
    await saveShotPlan(on());
    const screen = await render(<ShotLogSettings />);
    await screen.getByRole("button", { name: "Open SHOT LOG" }).click();
    const gap = screen.getByRole("spinbutton", { name: "Shortest gap between shots (hours)" });
    await gap.fill("");
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();
    await expect.element(screen.getByRole("alert")).toHaveTextContent("Not saved: enter the shortest gap as whole hours, 1 to 336.");
    await gap.fill("48");
    expect(screen.getByRole("alert").elements()).toHaveLength(0);
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();
    await expect.poll(async () => (await getShotPlan()).shortestGapHours).toBe(48);
  });

  it("the ratings panel rolls to the new lived day at 16:30; a past day he picked stays", async () => {
    await saveShotPlan(on());
    const view = await getShotLogView();
    const next = { ...view, today: new Date(Date.parse(view.today) + DAY).toISOString() };
    const dateOf = (iso: string) => ymdOf(new Date(iso));
    const screen = await render(<RatingsPanel view={view} />);
    const input = screen.getByRole("textbox", { name: "Day to rate" }).elements()[0] ?? document.querySelector<HTMLInputElement>("input[aria-label='Day to rate']")!;
    const day = () => (document.querySelector<HTMLInputElement>("input[aria-label='Day to rate']")!).value;
    void input;
    await expect.poll(day).toBe(dateOf(view.today));
    await screen.rerender(<RatingsPanel view={next} />);
    await expect.poll(day).toBe(dateOf(next.today));
    // A past day he picked stays where he put it.
    const picked = ymdOf(new Date(Date.parse(view.today) - 3 * DAY));
    await screen.getByLabelText("Day to rate").fill(picked);
    const later = { ...next, today: new Date(Date.parse(next.today) + DAY).toISOString() };
    await screen.rerender(<RatingsPanel view={later} />);
    await new Promise((r) => setTimeout(r, 100));
    expect(day()).toBe(picked);
  });
});

describe("weekly SHOTS", () => {
  it("shows shots with dose, the top symptoms and food noise only while Shot log is on", async () => {
    await saveShotPlan(on({ foodNoiseOn: true }));
    await logShot({ takenAt: days(-2, 17).toISOString(), dose: 5, unit: "mg", siteId: "belly-left" });
    await rateSymptoms(days(-1, 9), { nausea: 5, headache: 2 });
    await page.viewport(360, 2400);
    const screen = await render(<WeeklyCheckInScreen />);
    const section = screen.getByRole("region", { name: "SHOTS" });
    await expect.element(section).toBeVisible();
    await expect.element(section.getByText(/ · 5 mg$/)).toBeVisible();
    await expect.element(section.getByText(/^nausea: highest 5, average 5/)).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/weekly-shots-360.png`, element: section.element() as HTMLElement });
    await cleanup();
    await saveShotPlan({ ...on(), on: false });
    const off = await render(<WeeklyCheckInScreen />);
    await expect.element(off.getByRole("region", { name: "PROTEIN" })).toBeVisible();
    expect(off.getByRole("region", { name: "SHOTS" }).elements()).toHaveLength(0);
  });
});
