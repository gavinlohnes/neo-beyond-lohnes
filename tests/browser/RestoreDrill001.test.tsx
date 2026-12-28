import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { MoreScreen } from "../../src/ui/screens/more/MoreScreen";
import { db } from "../../src/persistence/db";
import { exportNativeBackup } from "../../src/persistence/backup";
import { logWater, startDay } from "../../src/application/commands";
import { openCommandPanel } from "./helpers/command";
import { captureDesignSurface } from "./helpers/designAudit";

/**
 * GRAYSON-RESTORE-DRILL-001: MORE · Backup → TRY A FULL RESTORE. The backup goes into a trial copy that is deleted, the
 * line says it passed, Details shows each area, and nothing on the phone changes. 320 and 360 px, axe, 44 px targets.
 */
beforeEach(() => { try { localStorage.clear(); } catch { /* ignore */ } });
afterEach(async () => { await cleanup(); });

async function openBackupSettings() {
  const screen = await render(<MoreScreen />);
  await openCommandPanel(screen, "backup");
  await openCommandPanel(screen, "settings");
  await screen.getByText("Automatic backups & file check", { exact: true }).click();
  await expect.element(screen.getByRole("button", { name: "TRY A FULL RESTORE" })).toBeVisible();
  return screen;
}

function choose(input: HTMLInputElement, file: File) {
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

describe("TRY A FULL RESTORE", () => {
  for (const width of [320, 360]) {
    it(`passes this phone's own backup and changes nothing here, at ${width} px`, async () => {
      await page.viewport(width, 800);
      const day = await startDay();
      await logWater(day.id, 16);
      const file = new File([await exportNativeBackup(true)], "beyond-backup.json", { type: "application/json" });
      const eventsBefore = await db.events.count();
      const screen = await openBackupSettings();
      choose(screen.getByLabelText("Choose a backup file to try a full restore with").element() as HTMLInputElement, file);
      const line = screen.getByText(/^Full restore passed: \d+ records in \d+ areas read back in this version\./);
      await expect.element(line).toBeVisible();
      expect(await db.events.count()).toBe(eventsBefore);
      expect((await indexedDB.databases()).map((d) => d.name)).not.toContain("beyond-restore-drill");
      await expect.element(screen.getByText(/Last checked/)).toBeVisible();

      const summary = screen.getByText("Details", { exact: true });
      await summary.click();
      await expect.element(screen.getByText(/^Days: 1 of 1$/)).toBeVisible();
      for (const animation of document.getAnimations()) if (animation.effect?.getComputedTiming().iterations !== Infinity) animation.finish();
      expect(summary.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      const tryButton = screen.getByRole("button", { name: "TRY A FULL RESTORE" }).element();
      expect(tryButton.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
      const row = tryButton.closest(".equipment-row") as HTMLElement;
      expect((await axe.run(row, { runOnly: ["wcag2a", "wcag2aa"] })).violations).toEqual([]);
      if (width === 360) await captureDesignSurface("MORE · backup, full restore passed", row);
    });
  }

  it("names the step that failed for a file that isn't a backup", async () => {
    await page.viewport(360, 800);
    await startDay();
    const screen = await openBackupSettings();
    choose(screen.getByLabelText("Choose a backup file to try a full restore with").element() as HTMLInputElement,
      new File(["{}"], "not-a-backup.json", { type: "application/json" }));
    await expect.element(screen.getByText("Full restore didn't start: this file couldn't be read as a backup. Nothing was imported.")).toBeVisible();
    await captureDesignSurface("MORE · backup, full restore didn't start", screen.getByText(/Full restore didn't start/).element().closest(".equipment-row")!);
  });
});
