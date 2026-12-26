import { captureDesignSurface } from "./helpers/designAudit";
import { openDetailedReviews } from "./helpers/review";
import { commandResult, openCommandPanel } from "./helpers/command";
/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cdp, page, userEvent } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { exportDB } from "dexie-export-import";
import { MoreScreen } from "../../src/ui/screens/more/MoreScreen";
import { WeeklyCheckInScreen } from "../../src/ui/screens/weekly/WeeklyCheckInScreen";
import { App } from "../../src/app/App";
import { startDay } from "../../src/application/commands";
import { getDayCount } from "../../src/application/queries";
import { getHistoryDays } from "../../src/application/historyQueries";
import { getRecommendationLedger } from "../../src/application/reviewQueries";
import { getWeeklySummary } from "../../src/application/weeklyQueries";
import { startWorkout, logSet } from "../../src/application/trainCommands";
import { db } from "../../src/persistence/db";
import { exportBackup } from "../../src/persistence/backup";
import { applyAnyRestore } from "../../src/persistence/restore";

vi.mock("../../src/application/queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/application/queries")>();
  return { ...actual, getDayCount: vi.fn(actual.getDayCount) };
});
vi.mock("../../src/application/historyQueries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/application/historyQueries")>();
  return { ...actual, getHistoryDays: vi.fn(actual.getHistoryDays) };
});
vi.mock("../../src/application/reviewQueries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/application/reviewQueries")>();
  return { ...actual, getRecommendationLedger: vi.fn(actual.getRecommendationLedger) };
});
vi.mock("../../src/application/weeklyQueries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/application/weeklyQueries")>();
  return { ...actual, getWeeklySummary: vi.fn(actual.getWeeklySummary) };
});
vi.mock("../../src/persistence/backup", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/persistence/backup")>();
  return { ...actual, exportBackup: vi.fn(actual.exportBackup) };
});
vi.mock("../../src/persistence/restore", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/persistence/restore")>();
  return { ...actual, applyAnyRestore: vi.fn(actual.applyAnyRestore) };
});
beforeEach(() => {
  vi.mocked(getDayCount).mockReset();
  vi.mocked(getHistoryDays).mockReset();
  vi.mocked(getRecommendationLedger).mockReset();
  vi.mocked(getWeeklySummary).mockReset();
  vi.mocked(exportBackup).mockReset();
  vi.mocked(applyAnyRestore).mockReset();
});
afterEach(async () => {
  await cleanup();
  await cdp().send("Emulation.setEmulatedMedia", { features: [] });
  await page.viewport(1280, 800);
});

const destinations = [
  ["WEEKLY CHECK-IN", "YOU // WEEKLY CHECK-IN"],
  ["RECORD HISTORY", "YOU // RECORD HISTORY"],
  ["REVIEW", "YOU // REVIEW"],
  ["SEARCH", "YOU // SEARCH"],
  ["DECISION JOURNAL", "YOU // DECISION JOURNAL"],
  ["MISSIONS & OBLIGATIONS", "YOU // MISSIONS & OBLIGATIONS"],
  ["WORK SCHEDULE", "YOU // WORK SCHEDULE"],
  // GRAYSON-TRAIN-HOME-001: CUSTOM PROGRAMS became ROUTINES · WORKOUTS, which opens TRAIN (its own test below);
  // the shift checklists are SHIFT ROUTINES.
  ["SHIFT ROUTINES", "YOU // SHIFT ROUTINES"],
] as const;

describe("MORE-OPERATOR-001", () => {
  it("uses the shared section shape and one native way in for each MORE group", async () => {
    await page.viewport(360, 800);
    const screen = await render(<MoreScreen />);
    const summaries = [...screen.container.querySelectorAll<HTMLElement>(".command-group > .command-group__control")];
    expect(summaries.length).toBeGreaterThan(0);
    for (const summary of summaries) {
      // LIFE-PATTERN-001: menu rows keep a plain name and one line; an eyebrow would repeat the name
      // and push Plan below the phone fold (DailyExperience).
      expect(summary.querySelector(".command-group__eyebrow")).toBeNull();
      expect(summary.querySelector(".command-group__name")).not.toBeNull();
      expect(summary.querySelector(".command-group__hint")).not.toBeNull();
      expect(summary.querySelectorAll("button, a")).toHaveLength(0);
      expect(summary.closest("details")?.querySelectorAll(":scope > summary")).toHaveLength(1);
      expect(summary.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    }
    const plan = summaries.find((summary) => summary.querySelector(".command-group__name")?.textContent?.trim() === "Plan")!;
    await plan.click();
    await expect.element(screen.getByRole("button", { name: "PLAN TODAY Your chosen tasks and recorded deadlines", exact: true })).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  });

  it("Weekly hides a previous successful summary throughout failed refresh, pending retry and recovery", async () => {
    const now = new Date(2026, 9, 10, 12);
    const initial = await getWeeklySummary(now);
    const first = { ...initial, weight: { ...initial.weight, avgLbs: 183.5, weighIns: 1 } };
    const recovered = { ...initial, weight: { ...initial.weight, avgLbs: 184.5, weighIns: 1 } };
    let failRefresh!: (error: Error) => void;
    let finishRetry!: (summary: Awaited<ReturnType<typeof getWeeklySummary>>) => void;
    vi.mocked(getWeeklySummary)
      .mockResolvedValueOnce(first)
      .mockImplementationOnce(() => new Promise((_resolve, reject) => { failRefresh = reject; }))
      .mockImplementationOnce(() => new Promise((resolve) => { finishRetry = resolve; }));
    const before = await db.events.toArray();
    const screen = await render(<WeeklyCheckInScreen now={now} />);
    await expect.element(screen.getByText("Avg 183.5 lb", { exact: true })).toBeVisible();

    await screen.rerender(<WeeklyCheckInScreen now={new Date(2026, 9, 11, 12)} />);
    await expect.element(screen.getByRole("status")).toHaveTextContent("Loading…");
    expect(screen.getByText("Avg 183.5 lb", { exact: true }).elements()).toHaveLength(0);
    expect(screen.getByText("FINDINGS", { exact: true }).elements()).toHaveLength(0);
    failRefresh(new Error("Refresh interrupted"));
    await expect.element(screen.getByRole("alert")).toHaveTextContent("Refresh interrupted");
    await expect.element(screen.getByRole("button", { name: "RETRY WEEKLY" })).toBeVisible();
    expect(screen.getByRole("status").elements()).toHaveLength(0);
    expect(screen.getByText("Avg 183.5 lb", { exact: true }).elements()).toHaveLength(0);
    expect(screen.getByText("FINDINGS", { exact: true }).elements()).toHaveLength(0);

    await screen.getByRole("button", { name: "RETRY WEEKLY" }).click();
    await expect.element(screen.getByRole("status")).toHaveTextContent("Loading…");
    expect(screen.getByRole("alert").elements()).toHaveLength(0);
    expect(screen.getByText("Avg 183.5 lb", { exact: true }).elements()).toHaveLength(0);
    expect(screen.getByText("FINDINGS", { exact: true }).elements()).toHaveLength(0);
    finishRetry(recovered);
    await expect.element(screen.getByText("Avg 184.5 lb", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("FINDINGS", { exact: true })).toBeVisible();
    expect(screen.getByText("Avg 183.5 lb", { exact: true }).elements()).toHaveLength(0);
    expect(screen.getByRole("status").elements()).toHaveLength(0);
    expect(screen.getByRole("alert").elements()).toHaveLength(0);
    expect(await db.events.toArray()).toEqual(before);
  });
  it.each(["HISTORY", "REVIEW", "WEEKLY"] as const)("%s read failure stays distinct from empty, supports retry and leaves records unchanged", async (view) => {
    await startDay();
    const before = await db.events.toArray();
    const query = view === "HISTORY" ? vi.mocked(getHistoryDays) : view === "REVIEW" ? vi.mocked(getRecommendationLedger) : vi.mocked(getWeeklySummary);
    query.mockRejectedValueOnce(new Error("Evidence read interrupted"));
    const screen = await render(<MoreScreen initialView={view} />);
    if (view === "REVIEW") await openDetailedReviews(screen);
    await expect.element(screen.getByRole("alert")).toHaveTextContent("unavailable");
    expect(screen.getByText(/No days yet|No recommendations yet/).elements()).toHaveLength(0);
    await screen.getByRole("button", { name: `RETRY ${view}` }).click();
    await expect.poll(() => screen.getByRole("alert").elements().length).toBe(0);
    if (view === "HISTORY") await expect.element(screen.getByRole("button", { name: "SHOW", exact: true })).toBeVisible();
    if (view === "REVIEW") await expect.element(screen.getByText(/No recommendations yet/)).toBeVisible();
    if (view === "WEEKLY") await expect.element(screen.getByText("FINDINGS", { exact: true })).toBeVisible();
    expect(await db.events.toArray()).toEqual(before);
  });
  it.each(destinations)("%s remains reachable with explicit keyboard return and no domain writes", async (name, heading) => {
    const day = await startDay();
    const session = await startWorkout(day.id, "A", "STANDARD");
    await logSet(day.id, session.id, "machine-chest-press", 1, 100, 8);
    const before = await db.events.toArray();
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    const trigger = await commandResult(screen, name);
    trigger.element().focus();
    await userEvent.keyboard("{Enter}");
    await expect.element(screen.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    const back = screen.getByRole("button", { name: "BACK TO MORE" });
    await expect.poll(() => document.activeElement).toBe(back.element());
    expect(screen.getByRole("searchbox", { name: "Find a screen or action" }).elements()).toHaveLength(0);
    await userEvent.keyboard("{Enter}");
    await expect.element(trigger).toBeVisible();
    await expect.poll(() => document.activeElement).toBe(trigger.element());
    expect(await db.events.toArray()).toEqual(before);
    expect((await db.workoutSessions.get(session.id))?.status).toBe("ACTIVE");
    expect(await db.performedSets.where("sessionId").equals(session.id).count()).toBe(1);
  });

  it("opens the exercise library in TRAIN from the keyboard and returns to its search result without writes", async () => {
    const day = await startDay();
    const session = await startWorkout(day.id, "A", "STANDARD");
    await logSet(day.id, session.id, "machine-chest-press", 1, 100, 8);
    const before = await db.events.toArray();
    const screen = await render(<App />);
    const trigger = await commandResult(screen, "EXERCISE LIBRARY");
    trigger.element().focus();
    await userEvent.keyboard("{Enter}");
    await expect.element(screen.getByRole("region", { name: "Exercise library" })).toBeVisible();
    window.history.back();
    await expect.element(trigger).toBeVisible();
    await expect.poll(() => document.activeElement).toBe(trigger.element());
    expect(await db.events.toArray()).toEqual(before);
    expect((await db.workoutSessions.get(session.id))?.status).toBe("ACTIVE");
    expect(await db.performedSets.where("sessionId").equals(session.id).count()).toBe(1);
  });

  it("GRAYSON-TRAIN-HOME-001: ROUTINES · WORKOUTS asks the shell for TRAIN's routines list, with no domain writes", async () => {
    const before = await db.events.toArray();
    const opened: unknown[] = [];
    const screen = await render(<MoreScreen onOpenDestination={(destination) => { opened.push(destination); return true; }} />);
    const trigger = await commandResult(screen, "ROUTINES · WORKOUTS");
    await trigger.click();
    expect(opened).toEqual([{ kind: "routines" }]);
    expect(await db.events.toArray()).toEqual(before);
  });

  it("retains unsaved settings/capsule text, disclosure and scroll on inspection/return", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await (await commandResult(screen, "TARGETS")).click();
    await screen.getByRole("spinbutton", { name: "Calorie target (kcal/day)" }).fill("2345");
    await screen.getByText("Time capsule", { exact: true }).click();
    await screen.getByRole("button", { name: "WRITE ONE" }).click();
    await screen.getByRole("textbox", { name: "Note to future you" }).fill("Unsaved private draft");
    const trigger = (await commandResult(screen, "RECORD HISTORY"));
    trigger.element().scrollIntoView();
    trigger.element().focus();
    const origin = window.scrollY;
    await userEvent.keyboard("{Enter}");
    expect(window.scrollY).toBe(0);
    await screen.getByRole("button", { name: "BACK TO MORE" }).click();
    expect(window.scrollY).toBe(origin);
    await expect.poll(() => document.activeElement).toBe(trigger.element());
    await expect.element(screen.getByRole("textbox", { name: "Note to future you" })).toHaveValue("Unsaved private draft");
    await expect.element(screen.getByRole("spinbutton", { name: "Calorie target (kcal/day)" })).toHaveValue(2345);
    expect(await db.events.where("type").equals("TIME_CAPSULE_SEALED").count()).toBe(0);
    expect(await db.nutritionTargets.get("current")).toBeUndefined();
  });

  it.each([320, 360, 412])("provides immediate recovery access and usable controls at %ipx", async (width) => {
    await page.viewport(width, 800);
    const screen = await render(<MoreScreen />);
    // FIELD-AUTHORITY-001: recovery is a top-level job row on the first screen, opened from the keyboard.
    // MORE-HOME-001: that row is now the first area under YOUR SYSTEMS.; it opens the same panel.
    const row = screen.getByRole("button", { name: "Backup & recovery", exact: true }).element() as HTMLElement;
    expect(row.getBoundingClientRect().bottom).toBeLessThan(600);
    row.focus();
    await userEvent.keyboard("{Enter}");
    await expect.element(screen.getByRole("heading", { name: "Data safety", exact: true })).toBeVisible();
    await openCommandPanel(screen, "settings");
    screen.getByRole("heading", { name: "Data safety", exact: true }).element().scrollIntoView({ block: "start", behavior: "instant" });
    for (const name of ["EXPORT BACKUP", "SHARE BACKUP"]) {
      const box = screen.getByRole("button", { name }).element().getBoundingClientRect();
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.bottom).toBeLessThan(800);
    }
    await screen.getByText("RESTORE — REPLACES ALL DATA", { exact: true }).click();
    await expect.element(screen.getByLabelText("Choose a backup file to restore")).toBeVisible();
    await screen.getByText("Automatic backups & file check", { exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "CHECK A BACKUP" })).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    const smallText = Array.from(screen.container.querySelectorAll<HTMLElement>("p, h1, h2, button, summary, a, select"))
      // Accessibility (amended 2026-11-14): short mono-capital labels may be smaller, never under 10 px.
      .filter((element) => {
        if (!element.checkVisibility()) return false;
        const t = element.textContent?.trim() ?? "", cs = getComputedStyle(element), size = Number.parseFloat(cs.fontSize);
        const isLabel = !element.closest("button, input, select, textarea") && (t === t.toUpperCase() || cs.textTransform === "uppercase") && t.length <= 32;
        return size < (isLabel ? 10 : 16);
      })
      .map((element) => element.textContent);
    expect(smallText).toEqual([]);
  });

  it("loading/unavailable diagnostics never report an unverified zero or inactive day; retry is read-only", async () => {
    await startDay();
    const before = await db.events.toArray();
    let reject!: (error: Error) => void;
    vi.mocked(getDayCount).mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }));
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await screen.getByText("Diagnostic detail", { exact: true }).click();
    await expect.element(screen.getByRole("status")).toHaveTextContent("Reading diagnostic information…");
    await expect.element(screen.getByText("UNKNOWN", { exact: true })).toBeVisible();
    expect(screen.getByText("Days", { exact: true }).elements()).toHaveLength(0);
    reject(new Error("Read interrupted"));
    await expect.element(screen.getByRole("alert")).toHaveTextContent("These readings are unavailable.");
    await expect.element(screen.getByRole("button", { name: "EXPORT BACKUP" })).toBeEnabled();
    await screen.getByRole("button", { name: "RETRY READINGS" }).click();
    await expect.element(screen.getByText("YES", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("Days", { exact: true })).toBeVisible();
    expect(await db.events.toArray()).toEqual(before);
  });

  it.each(["EXPORT BACKUP", "Back up my data"])("%s failure is actionable, releases controls and retries the original backup path once", async (label) => {
    await startDay();
    const before = await db.events.toArray();
    vi.mocked(exportBackup).mockRejectedValueOnce(new Error("Export interrupted"));
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await screen.getByRole("button", { name: label }).click();
    await expect.element(screen.getByRole("status")).toHaveTextContent("Export interrupted");
    await expect.element(screen.getByRole("button", { name: label })).toBeEnabled();
    await screen.getByRole("button", { name: label }).click();
    await expect.element(screen.getByRole("status")).toHaveTextContent(label === "EXPORT BACKUP" ? "Backup file downloaded." : "Saved to this phone.");
    expect(exportBackup).toHaveBeenCalledTimes(2);
    expect(await db.events.toArray()).toEqual(before);
  });

  it("same-tick backup controls cannot initiate a second operation while export is unresolved", async () => {
    let release!: () => void;
    vi.mocked(exportBackup).mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve({ name: "synthetic.json", url: "blob:synthetic" }); }));
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    const button = screen.getByRole("button", { name: "Back up my data", exact: true }).element();
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(exportBackup).toHaveBeenCalledTimes(1);
    release();
    await expect.element(screen.getByRole("button", { name: "EXPORT BACKUP" })).toBeEnabled();
  });

  it("valid restore is preview-only until confirmation; cancel and invalid files never replace records", async () => {
    await startDay();
    const before = await db.events.toArray();
    const blob = await exportDB(db);
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await screen.getByText("RESTORE — REPLACES ALL DATA", { exact: true }).click();
    const input = screen.getByLabelText("Choose a backup file to restore").element() as HTMLInputElement;
    const choose = (file: File) => {
      const transfer = new DataTransfer();
      transfer.items.add(file);
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    };
    choose(new File([blob], "existing-backup.json"));
    await expect.element(screen.getByRole("button", { name: "CONFIRM REPLACE" })).toBeVisible();
    await captureDesignSurface("YOU · restore preview", document.querySelector(".restore-preview")!);
    expect(applyAnyRestore).not.toHaveBeenCalled();
    await screen.getByRole("button", { name: "CANCEL", exact: true }).click();
    expect(input.value).toBe("");
    choose(new File(["not a backup"], "invalid.txt"));
    await expect.element(screen.getByRole("status")).toBeVisible();
    expect(screen.getByRole("button", { name: "CONFIRM REPLACE" }).elements()).toHaveLength(0);
    expect(applyAnyRestore).not.toHaveBeenCalled();
    expect(await db.events.toArray()).toEqual(before);
  });

  it("SYSTEM/top-bar entry and primary MORE reset retain their original navigation authority", async () => {
    await startDay();
    const screen = await render(<App />);
    await screen.getByRole("button", { name: "YOU", exact: true }).click();
    await (await commandResult(screen, "RECORD HISTORY")).click();
    await screen.getByRole("button", { name: "YOU", exact: true }).click();
    await expect.element(screen.getByRole("heading", { name: "YOU", exact: true })).toBeVisible();
    await screen.getByRole("button", { name: "Search everything", exact: true }).click();
    await expect.element(screen.getByRole("textbox", { name: "Search everything" })).toBeVisible();
    await screen.getByRole("button", { name: "BACK TO YOU" }).click();
    await expect.element(screen.getByRole("heading", { name: "YOU", exact: true })).toBeVisible();
    for (const name of ["TODAY", "FUEL", "TRAIN", "YOU"]) {
      await expect.element(screen.getByRole("button", { name, exact: true })).toBeVisible();
    }
  });

  it("restore confirmation keeps backup-before-replace and reports either failure without pretending success", async () => {
    await page.viewport(360, 800);
    await startDay();
    const before = await db.events.toArray();
    const file = new File([await exportDB(db)], "confirmed-backup.json");
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await screen.getByText("RESTORE — REPLACES ALL DATA", { exact: true }).click();
    const input = screen.getByLabelText("Choose a backup file to restore").element() as HTMLInputElement;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    const confirm = screen.getByRole("button", { name: "CONFIRM REPLACE" });
    await expect.element(confirm).toBeVisible();
    vi.mocked(exportBackup).mockRejectedValueOnce(new Error("Safety backup interrupted"));
    await confirm.click();
    await expect.element(screen.getByRole("status")).toHaveTextContent("Restore failed: Safety backup interrupted");
    expect(applyAnyRestore).not.toHaveBeenCalled();
    await expect.element(confirm).toBeEnabled();
    vi.mocked(applyAnyRestore).mockRejectedValueOnce(new Error("Replacement interrupted"));
    await confirm.click();
    // EVOLUTION R7: the safety copy is downloaded, and nothing is replaced until he taps I HAVE THE COPY.
    const have = screen.getByRole("button", { name: "I HAVE THE COPY" });
    await expect.element(have).toBeVisible();
    // It waits a moment, so a second tap on the same spot can't replace before he's looked.
    expect(have.element()).toHaveProperty("disabled", true);
    await expect.element(have).toBeEnabled();
    await expect.element(screen.getByRole("link", { name: "DOWNLOAD IT AGAIN" })).toHaveAttribute("download", expect.stringMatching(/^beyond-backup-.*\.json$/));
    expect(applyAnyRestore).not.toHaveBeenCalled();
    const safety = document.querySelector("[data-restore-safety]")!.closest(".restore-preview") as HTMLElement;
    for (const control of [have.element(), screen.getByRole("link", { name: "DOWNLOAD IT AGAIN" }).element()]) expect(control.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    expect((await axe.run(safety, { runOnly: ["wcag2a", "wcag2aa"] })).violations).toEqual([]);
    await captureDesignSurface("YOU · restore waits for the safety copy", safety);
    // The file name (one long run with no break) wraps inside the card at 320 px.
    await page.viewport(320, 800);
    await expect.poll(() => document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
    const named = safety.querySelector("[data-restore-safety] p")!;
    expect(named.getBoundingClientRect().right).toBeLessThanOrEqual(safety.getBoundingClientRect().right);
    await have.click();
    await expect.element(screen.getByRole("status")).toHaveTextContent("Restore failed: Replacement interrupted");
    expect(exportBackup).toHaveBeenCalledTimes(2);
    expect(applyAnyRestore).toHaveBeenCalledTimes(1);
    expect(applyAnyRestore).toHaveBeenCalledWith(file);
    expect(await db.events.toArray()).toEqual(before);
    await expect.element(have).toBeEnabled();
    // CANCEL drops the copy and goes back to choosing a file; nothing was replaced.
    await screen.getByRole("button", { name: "CANCEL", exact: true }).click();
    expect(screen.getByRole("button", { name: "I HAVE THE COPY" }).elements()).toHaveLength(0);
    expect(applyAnyRestore).toHaveBeenCalledTimes(1);
  });

  it("has no decorative/recommendation surface; settled and expanded controls pass full axe contrast", async () => {
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await screen.getByText("RESTORE — REPLACES ALL DATA", { exact: true }).click();
    await screen.getByText("Automatic backups & file check", { exact: true }).click();
    await screen.getByText("Diagnostic detail", { exact: true }).click();
    await expect.element(screen.getByText("Days", { exact: true })).toBeVisible();
    await Promise.all(document.getAnimations().map((animation) => animation.finished));
    expect(document.querySelector(".command-surface")).toBeNull();
    expect(document.querySelector(".machinery-reveal-overlay")).toBeNull();
    expect((await axe.run(screen.container)).violations).toEqual([]);
  });

  it("reduced motion suppresses inherited animation during disclosure and navigation", async () => {
    await cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    const screen = await render(<MoreScreen />);
    await openCommandPanel(screen, "backup");
    await openCommandPanel(screen, "settings");
    await screen.getByText("RESTORE — REPLACES ALL DATA", { exact: true }).click();
    expect(document.getAnimations()).toHaveLength(0);
    await (await commandResult(screen, "SEARCH")).click();
    await expect.element(screen.getByRole("textbox", { name: "Search everything" })).toBeVisible();
    expect(document.getAnimations()).toHaveLength(0);
  });
});
