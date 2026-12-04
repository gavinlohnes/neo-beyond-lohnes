import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render, cleanup } from "vitest-browser-react";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import { App } from "../../src/app/App";
import { MoreScreen } from "../../src/ui/screens/more/MoreScreen";
import { SystemsReadout } from "../../src/ui/screens/systems/SystemsReadout";
import { backUpToDrive } from "../../src/application/driveBackup/driveBackupService";
import { startDay } from "../../src/application/commands";
import { exportBackup, recordBackupExported } from "../../src/persistence/backup";
import { todaySettled } from "./helpers/todaySettled";

vi.mock(import("../../src/application/driveBackup/driveBackupService"), async (original) => ({
  ...await original(), backUpToDrive: vi.fn(),
}));
vi.mock(import("../../src/application/driveBackup/googleAuth"), async (original) => ({
  ...await original(), loadGoogleIdentity: vi.fn(async () => { throw new Error("Synthetic sign-in"); }),
}));
vi.mock(import("../../src/persistence/backup"), async (original) => ({
  ...await original(), exportBackup: vi.fn(async () => { (await original()).recordBackupExported(); }),
}));

const NOW = new Date(2026, 10, 30, 20, 42);
const DAY = 86_400_000;
const shots = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;

function drive(days: number | null, failure: "FAILED" | "PAUSED" | null = null) {
  localStorage.setItem("beyond:driveBackupState", JSON.stringify({
    on: true, folderId: "synthetic", lastSuccessAt: days === null ? null : new Date(NOW.getTime() - days * DAY).toISOString(), failure,
  }));
}
async function ready() {
  await startDay();
  const view = await render(<App />);
  await todaySettled();
  return view;
}
async function verifyPanel(panel: HTMLElement) {
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
  expect((await axe.run(panel, { runOnly: ["wcag2a", "wcag2aa"] })).violations).toEqual([]);
}

beforeEach(async () => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.clearAllMocks();
  localStorage.setItem("beyond:autoBackupPreference", JSON.stringify({ enabled: true, everyDays: 1 }));
  await page.viewport(320, 800);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.clear(); });

it("gets to a fresh Drive backup in two taps even after a phone file was saved today", async () => {
  drive(17);
  recordBackupExported();
  vi.mocked(backUpToDrive).mockImplementation(async () => {
    drive(0);
    return { kind: "OK", at: NOW.toISOString() };
  });
  const view = await ready();
  const stale = view.getByText("Drive backup 17 days old.", { exact: true });
  await expect.element(stale).toBeVisible();
  expect(stale.element().getAttribute("data-signal")).toBe("backup-line");
  const signal = stale.element().closest("button")!;
  await verifyPanel(signal);
  if (shots) {
    await page.viewport(360, 800);
    stale.element().scrollIntoView({ block: "center", behavior: "instant" });
    await expect.poll(() => stale.element().getBoundingClientRect().bottom).toBeLessThan(700);
    await page.screenshot({ path: `${shots}/360-today-stale.png`, element: signal.closest("section")! });
    await page.viewport(320, 800);
  }
  await stale.click();
  await view.getByRole("navigation", { name: "YOU areas" }).getByRole("button", { name: "Settings", exact: true }).click();
  await view.getByRole("button", { name: "Back up to Drive", exact: true }).click();
  const caption = view.getByText("Backed up to Drive · 8:42 PM.", { exact: true });
  await expect.element(caption).toBeVisible();
  expect(backUpToDrive).toHaveBeenCalledExactlyOnceWith({ interactive: true });
  expect(exportBackup).not.toHaveBeenCalled();
  await verifyPanel(caption.element().closest("section")!);
  if (shots) { await page.viewport(360, 800); await page.screenshot({ path: `${shots}/360-drive-success.png` }); }
  await view.getByRole("button", { name: "TODAY", exact: true }).click();
  await expect.element(stale).not.toBeInTheDocument();
});

it("shows no warning for a fresh Drive copy and reads Drive time in Systems", async () => {
  drive(0);
  const view = await ready();
  await expect.element(view.getByRole("heading", { name: /TODAY/i }).first()).toBeVisible();
  expect(document.querySelector('[data-signal="backup-line"]')).toBeNull();
  await cleanup();
  drive(17);
  const systems = await render(<SystemsReadout active />);
  const row = systems.getByText("Last backup", { exact: true });
  await expect.element(row).toBeVisible();
  expect(row.element().closest(".systems__row")?.querySelector(".systems__value--warn")?.textContent).toMatch(/8:42 PM/);
});

it("shows Drive failure, offers a file fallback and retains the stale Drive status", async () => {
  drive(17, "FAILED");
  vi.mocked(backUpToDrive).mockResolvedValue({ kind: "FAILED", message: "Drive backup didn't finish." });
  const view = await render(<MoreScreen />);
  const card = view.getByRole("article", { name: "Backup", exact: true });
  const lastDrive = card.getByText(/last backup .*8:42 PM/);
  await expect.element(lastDrive).toBeVisible();
  const textColor = getComputedStyle(lastDrive.element());
  const amber = document.querySelector<HTMLElement>(".sys-card")!.appendChild(document.createElement("span"));
  amber.style.color = "var(--warning)";
  expect(textColor.color).toBe(getComputedStyle(amber).color);
  amber.remove();
  await card.getByRole("button", { name: "Back up now", exact: true }).click();
  const caption = view.getByText("Drive backup didn't finish.", { exact: true });
  await expect.element(caption).toBeVisible();
  await verifyPanel(caption.element().closest("section")!);
  if (shots) { await page.viewport(360, 800); await caption.element().scrollIntoView({ block: "center" }); await page.screenshot({ path: `${shots}/360-drive-failed.png` }); }
  await view.getByRole("button", { name: "SAVE A FILE INSTEAD" }).click();
  await expect.element(view.getByText("Backup file downloaded. Keep it somewhere safe.")).toBeVisible();
  expect(exportBackup).toHaveBeenCalledOnce();
  await expect.element(card.getByText(/last backup .*8:42 PM/)).toHaveClass("sys-card__warning");
});

it("uses a phone file when Drive is off", async () => {
  const view = await render(<MoreScreen />);
  await view.getByRole("navigation", { name: "YOU areas" }).getByRole("button", { name: "Settings", exact: true }).click();
  await view.getByRole("button", { name: "Back up my data", exact: true }).click();
  const caption = view.getByText("Saved to this phone. Set up Google Drive in Backup & recovery for a copy off the phone.");
  await expect.element(caption).toBeVisible();
  await verifyPanel(caption.element().closest("section")!);
  expect(exportBackup).toHaveBeenCalledOnce();
  expect(backUpToDrive).not.toHaveBeenCalled();
});

it("changes the stale threshold with the existing interval setting while Drive is on", async () => {
  drive(2);
  const snoozedUntil = new Date(NOW.getTime() + DAY).toISOString();
  localStorage.setItem("beyond:autoBackupSnoozedUntil", snoozedUntil);
  const view = await render(<MoreScreen />);
  const card = view.getByRole("article", { name: "Backup", exact: true });
  await expect.element(card.getByRole("button", { name: "Back up now", exact: true })).toBeVisible();
  await view.getByRole("navigation", { name: "YOU areas" }).getByRole("button", { name: "Backup & recovery" }).click();
  await view.getByText("Automatic backups & file check", { exact: true }).click();
  await view.getByRole("combobox", { name: "Show stale Drive backup warning after" }).selectOptions("3");
  await expect.element(card.getByRole("button", { name: "Back up now", exact: true })).not.toBeInTheDocument();
  await expect.element(view.getByText("On, once a day to Google Drive.", { exact: true })).toBeVisible();
  expect(localStorage.getItem("beyond:autoBackupSnoozedUntil")).toBe(snoozedUntil);
  expect(localStorage.getItem("beyond:lastRestoreCheckAt")).toBeNull();
});

it("clears the warning if the upload finishes after returning to TODAY", async () => {
  drive(17);
  let finish!: () => void;
  const upload = new Promise<void>((resolve) => { finish = resolve; });
  vi.mocked(backUpToDrive).mockImplementation(async () => {
    await upload;
    drive(0);
    return { kind: "OK", at: NOW.toISOString() };
  });
  const view = await ready();
  const stale = view.getByText("Drive backup 17 days old.", { exact: true });
  await stale.click();
  await view.getByRole("navigation", { name: "YOU areas" }).getByRole("button", { name: "Settings", exact: true }).click();
  await view.getByRole("button", { name: "Back up to Drive", exact: true }).click();
  await view.getByRole("button", { name: "TODAY", exact: true }).click();
  await expect.element(stale).toBeVisible();
  finish();
  await expect.element(stale).not.toBeInTheDocument();
});
