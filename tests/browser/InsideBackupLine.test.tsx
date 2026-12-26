import { afterEach, beforeEach, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/global.css";
import { InsideBackupLine } from "../../src/ui/screens/more/InsideBackupLine";
import { startDay } from "../../src/application/commands";
import { recordInside } from "../../src/application/insideCommands";
import { markEncryptedBackupSaved } from "../../src/application/driveBackup/backupKeys";
import { recordBackupExported } from "../../src/persistence/backup";
import { captureDesignSurface } from "./helpers/designAudit";

/** EVOLUTION R6: MORE's BACKUP says when Inside hasn't been in a backup, and the line goes once an encrypted one has. */
beforeEach(() => { try { localStorage.clear(); } catch { /* ignore */ } });
afterEach(async () => { await cleanup(); });

it("shows Inside's own backup age until a backup that carries it is saved, at 320 px", async () => {
  await page.viewport(320, 800);
  await startDay();
  await recordInside("START", { anxiety: 2 });
  const screen = await render(<InsideBackupLine />);
  const line = screen.getByText("Inside isn't in a backup yet. Only the encrypted backup carries it.", { exact: true });
  await expect.element(line).toBeVisible();
  expect(parseFloat(getComputedStyle(line.element()).fontSize)).toBeGreaterThanOrEqual(16);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
  await captureDesignSurface("MORE · Backup, Inside's own backup line", line.element());
  // A plain export leaves Inside out, so the line stays; the encrypted file clears it at once.
  recordBackupExported();
  await new Promise((r) => setTimeout(r, 100));
  await expect.element(line).toBeVisible();
  markEncryptedBackupSaved();
  await expect.element(line).not.toBeInTheDocument();
});
