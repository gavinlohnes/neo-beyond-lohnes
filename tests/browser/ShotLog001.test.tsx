import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import "../../src/ui/styles/fonts";
import { db } from "../../src/persistence/db";
import { saveShotPlan } from "../../src/application/shotLogCommands";
import { getShotLogView, getShotPlan, getShots } from "../../src/application/shotLogQueries";
import { logShot } from "../../src/application/shotLogCommands";
import { defaultShotPlan, HIGH_RATING_LINE } from "../../src/domain/body/shotLog";
import { ShotLogSettings } from "../../src/ui/screens/more/ShotLogSettings";
import { ShotLogSection } from "../../src/ui/screens/body/ShotLog";
import { KeyMomentAlerts } from "../../src/ui/screens/more/KeyMomentAlerts";
import { RecordSheets } from "../../src/ui/components/RecordSheets";
import type { RecordSheetTarget } from "../../src/ui/recordSheets";

/**
 * GRAYSON-SHOT-LOG-001 L15a: MORE → Shot log, DATA's SHOT LOG section and sheet, LOG's SHOT, and "Shot day" in
 * Key-moment alerts. Made-up values only ("Shot", 2.5 and 5 mg).
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));

beforeEach(async () => {
  try { localStorage.clear(); } catch { /* ignore */ }
  localStorage.setItem("beyond.orientation.v1", "seen-elsewhere");
  await db.delete();
  await db.open();
});
afterEach(async () => { await cleanup(); vi.restoreAllMocks(); });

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

describe("MORE → Shot log", () => {
  it("is off by default; turning it on keeps the defaults, asks the Delta question with nothing chosen, saves with UNDO", async () => {
    await page.viewport(360, 1400);
    const screen = await render(<ShotLogSettings />);
    const row = screen.getByRole("button", { name: "Open SHOT LOG" });
    await expect.poll(() => row.element().textContent).toMatch(/Off$/);
    await row.click();
    const root = screen.container as HTMLElement;
    const delta = screen.getByRole("radiogroup", { name: "Let Delta read your shot log?" });
    await expect.element(delta.getByRole("radio", { name: "YES" })).toHaveAttribute("aria-checked", "false");
    await expect.element(delta.getByRole("radio", { name: "NO" })).toHaveAttribute("aria-checked", "false");
    await expect.element(screen.getByRole("textbox", { name: "Sites, in rotation order: rename belly left" })).toHaveValue("belly left");
    await expect.element(screen.getByRole("textbox", { name: "Symptoms (hiding keeps every past rating): rename injection site" })).toHaveValue("injection site");
    await fits(root, "shot-log-settings");
    await screen.getByRole("checkbox", { name: "Shot log on" }).click();
    await delta.getByRole("radio", { name: "NO" }).click();
    await screen.getByRole("button", { name: "Move belly right up" }).click();
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();
    await expect.poll(async () => (await getShotPlan()).on).toBe(true);
    const saved = await getShotPlan();
    expect(saved.deltaReads).toBe(false);
    expect(saved.sites.map((s) => s.id).slice(0, 2)).toEqual(["belly-right", "belly-left"]);
    await expect.poll(() => screen.getByRole("button", { name: "Open SHOT LOG" }).element().textContent).toMatch(/On · Shot · Sundays 17:00/);
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.poll(async () => (await getShotPlan()).on).toBe(false);

    // RESET TO DEFAULT fills the defaults back in, keeping his on/off and his Delta answer.
    await screen.getByRole("button", { name: "Open SHOT LOG" }).click();
    await screen.getByRole("textbox", { name: "Name on screen" }).fill("Weekly");
    await screen.getByRole("button", { name: "RESET TO DEFAULT" }).click();
    await expect.element(screen.getByRole("textbox", { name: "Name on screen" })).toHaveValue("Shot");
  });

  it("S4/S5 (polish audit): CLOSE asks before it drops unsaved changes, and the name field doesn't autofill", async () => {
    const screen = await render(<ShotLogSettings />);
    // Nothing changed: CLOSE just closes.
    await screen.getByRole("button", { name: "Open SHOT LOG" }).click();
    const name = screen.getByRole("textbox", { name: "Name on screen" }).element();
    expect([name.getAttribute("autocomplete"), name.getAttribute("autocorrect"), name.getAttribute("spellcheck")]).toEqual(["off", "off", "false"]);
    await screen.getByRole("button", { name: "CLOSE", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "Open SHOT LOG" })).toBeVisible();
    // A change: CLOSE asks; KEEP EDITING keeps what he typed.
    await screen.getByRole("button", { name: "Open SHOT LOG" }).click();
    await screen.getByRole("checkbox", { name: "Shot log on" }).click();
    await screen.getByRole("textbox", { name: "Name on screen" }).fill("Weekly");
    await screen.getByRole("button", { name: "CLOSE", exact: true }).click();
    const ask = screen.getByRole("group", { name: "Close without saving?" });
    await expect.element(ask).toBeVisible();
    await ask.getByRole("button", { name: "KEEP EDITING" }).click();
    expect(document.querySelector("[aria-label='Close without saving?']")).toBeNull();
    await expect.element(screen.getByRole("textbox", { name: "Name on screen" })).toHaveValue("Weekly");
    await expect.element(screen.getByRole("checkbox", { name: "Shot log on" })).toBeChecked();
    // CLOSE WITHOUT SAVING closes and saves nothing.
    await screen.getByRole("button", { name: "CLOSE", exact: true }).click();
    await screen.getByRole("group", { name: "Close without saving?" }).getByRole("button", { name: "CLOSE WITHOUT SAVING" }).click();
    await expect.element(screen.getByRole("button", { name: "Open SHOT LOG" })).toBeVisible();
    const plan = await getShotPlan();
    expect(plan.on).toBe(false);
    expect(plan.name).toBe("Shot");
    // A changed number box counts as a change too.
    await screen.getByRole("button", { name: "Open SHOT LOG" }).click();
    await screen.getByRole("spinbutton", { name: "Shortest gap between shots (hours)" }).fill("96");
    await screen.getByRole("button", { name: "CLOSE", exact: true }).click();
    await expect.element(screen.getByRole("group", { name: "Close without saving?" })).toBeVisible();
  });
});

describe("DATA → SHOT LOG", () => {
  it("logs a shot (dose blank the first time, site suggested), offers the rating step, shows the 8+ line at 8 and not 7, fixes with UNDO", async () => {
    await saveShotPlan({ ...defaultShotPlan(), on: true, foodNoiseOn: true });
    await page.viewport(360, 1600);
    const screen = await render(<ShotLogSection />);
    await expect.element(screen.getByText(/^No shot logged yet\. Next: Sun /)).toBeVisible();
    await screen.getByRole("button", { name: "LOG SHOT" }).click();
    const sheet = screen.getByRole("dialog", { name: "SHOT" });
    await expect.element(sheet.getByRole("spinbutton", { name: "Dose in mg" })).toHaveValue(null);
    await expect.element(sheet.getByRole("radio", { name: "belly left" })).toHaveAttribute("aria-checked", "true");
    await sheet.getByRole("spinbutton", { name: "Dose in mg" }).fill("5");
    await sheet.getByRole("button", { name: "LOG SHOT" }).click();
    await expect.element(sheet.getByText("How are you feeling? You can rate this later.")).toBeVisible();
    await expect.element(sheet.getByRole("button", { name: "UNDO" })).toBeVisible();
    await expect.poll(async () => (await getShots()).length).toBe(1);
    await sheet.getByRole("button", { name: "RATE NOW" }).click();
    await sheet.getByRole("button", { name: "headache 7" }).click();
    await expect.element(sheet.getByText(/headache 7 saved\./)).toBeVisible();
    expect(sheet.getByText(HIGH_RATING_LINE).elements()).toHaveLength(0);
    await sheet.getByRole("button", { name: "nausea 8" }).click();
    await expect.element(sheet.getByText(HIGH_RATING_LINE)).toBeVisible();
    await sheet.getByRole("button", { name: "Food noise 6" }).click();
    await expect.poll(async () => (await getShotLogView()).todayFoodNoise).toBe(6);
    await sheet.getByRole("button", { name: "DONE" }).click();

    await expect.element(screen.getByText(/^Last shot .* · 5 mg · belly left \(today\)\. Next: Sun /)).toBeVisible();
    await expect.element(screen.getByRole("table")).toBeVisible();
    await fits(screen.container as HTMLElement, "shot-log-section");

    // The second shot: the dose is prefilled from the last one, the site moves on, with its reason.
    await screen.getByRole("button", { name: "LOG SHOT" }).click();
    const again = screen.getByRole("dialog", { name: "SHOT" });
    await expect.element(again.getByRole("spinbutton", { name: "Dose in mg" })).toHaveValue(5);
    await expect.element(again.getByRole("radio", { name: "belly right" })).toHaveAttribute("aria-checked", "true");
    await expect.element(again.getByText("Site · Last: belly left")).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/shot-sheet-360.png`, element: again.element() as HTMLElement });
    expect((await axe.run(again.element() as HTMLElement, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
    await again.getByRole("button", { name: "CLOSE", exact: true }).click();

    // Fix the shot: tap it, change the dose, SAVE FIX, then UNDO.
    const [s] = await getShots();
    await screen.getByRole("button", { name: /^Fix shot / }).click();
    await screen.getByRole("spinbutton", { name: "Dose in mg" }).fill("2.5");
    await screen.getByRole("button", { name: "SAVE FIX" }).click();
    await expect.poll(async () => (await getShots())[0]!.dose).toBe(2.5);
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.poll(async () => (await getShots())[0]!.dose).toBe(s!.dose);
  });

  it("hides everything while Shot log is off", async () => {
    await logShot({ takenAt: new Date(Date.now() - 3_600_000).toISOString(), dose: 5, unit: "mg", siteId: "belly-left" });
    const screen = await render(<ShotLogSection />);
    await new Promise((r) => setTimeout(r, 200));
    expect((screen.container as HTMLElement).textContent).toBe("");
  });
});

describe("LOG → SHOT and alerts", () => {
  it("LOG offers SHOT only while Shot log is on", async () => {
    const open = vi.fn<(t: RecordSheetTarget) => void>();
    const props = { target: "log" as const, open, close: () => {}, onSaved: () => {}, onBusy: () => {}, onHistory: () => {}, onWorkout: () => {}, onNotes: () => {} };
    let screen = await render(<RecordSheets {...props} />);
    await expect.element(screen.getByRole("button", { name: "URGE", exact: true })).toBeVisible();
    expect(screen.getByRole("button", { name: "SHOT", exact: true }).elements()).toHaveLength(0);
    await cleanup();
    await saveShotPlan({ ...defaultShotPlan(), on: true });
    screen = await render(<RecordSheets {...props} />);
    await screen.getByRole("button", { name: "SHOT", exact: true }).click();
    expect(open).toHaveBeenCalledWith("shot");
    await cleanup();
    screen = await render(<RecordSheets {...props} target="shot" />);
    await expect.element(screen.getByRole("dialog", { name: "SHOT" }).getByRole("button", { name: "LOG SHOT" })).toBeVisible();
  });

  it("Key-moment alerts shows \"Shot day\" with its own switch", async () => {
    const screen = await render(<KeyMomentAlerts />);
    await expect.element(screen.getByRole("button", { name: "Shot day alert", exact: true })).toHaveAttribute("aria-pressed", "true");
  });
});
