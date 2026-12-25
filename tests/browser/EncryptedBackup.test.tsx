import { afterEach, expect, it, vi } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "dexie-export-import";
import "../../src/ui/styles/global.css";
import { EncryptedBackupRow } from "../../src/ui/screens/more/EncryptedBackupRow";
import { LocalBackupUnlock } from "../../src/ui/screens/more/LocalBackupUnlock";
import { encryptedBackupFile, forgetBackupKey, setUpBackupKey } from "../../src/application/driveBackup/backupKeys";
import { startDay } from "../../src/application/commands";
import { saveSessionNote } from "../../src/application/sessionNoteCommands";

/** INSIDE-009: BACKUP WITH INSIDE, ENCRYPTED, and unlocking such a file before a restore. Invented data only. */
afterEach(async () => {
  await cleanup(); await forgetBackupKey(); vi.restoreAllMocks();
  delete (navigator as unknown as Record<string, unknown>).share; delete (navigator as unknown as Record<string, unknown>).canShare;
});

it("without a Drive backup key it only explains, and offers no button", async () => {
  const screen = await render(<EncryptedBackupRow disabled={false} />);
  await expect.element(screen.getByText(/Inside records stay out of these files/)).toBeVisible();
  expect(screen.getByRole("button").elements()).toHaveLength(0);
});

it("with the key it hands one encrypted .beyond file to the share menu and sends nothing itself", async () => {
  await setUpBackupKey("placeholder pass phrase", 1_000);
  const fetch = vi.spyOn(window, "fetch");
  const share = vi.fn(async (_d: { files: File[] }) => {});
  Object.defineProperty(navigator, "share", { configurable: true, value: share });
  Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
  await page.viewport(320, 800);
  const screen = await render(<EncryptedBackupRow disabled={false} />);
  const button = screen.getByRole("button", { name: "BACKUP WITH INSIDE, ENCRYPTED", exact: true });
  await expect.element(button).toBeVisible();
  expect((await axe.run(screen.container)).violations).toEqual([]);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
  await button.click();
  await expect.poll(() => share.mock.calls.length).toBe(1);
  const [file] = share.mock.calls[0]![0].files;
  expect(file!.name).toMatch(/-encrypted\.beyond$/);
  expect(new TextDecoder().decode(new Uint8Array(await file!.slice(0, 10).arrayBuffer()))).toBe("BEYOND-ENC");
  await expect.element(screen.getByText(/Sent to your share menu/)).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
});

it("unlocks a chosen encrypted file with the passphrase, after a wrong one says so", async () => {
  const day = await startDay();
  await saveSessionNote({ sessionOn: "2026-11-02", text: "Placeholder locked note" });
  await setUpBackupKey("placeholder pass phrase", 1_000);
  const locked = await encryptedBackupFile();
  const onFile = vi.fn((_f: File) => {});
  const screen = await render(<LocalBackupUnlock file={locked} disabled={false} onFile={onFile} onCancel={() => {}} />);
  const form = screen.getByRole("form", { name: "Unlock encrypted backup" });
  await form.getByLabelText("Passphrase").fill("wrong words");
  await form.getByRole("button", { name: "UNLOCK", exact: true }).click();
  await expect.element(form.getByText("That passphrase didn't open it. Check it and try again.")).toBeVisible();
  expect((await axe.run(screen.container)).violations).toEqual([]);
  await form.getByLabelText("Passphrase").fill("placeholder pass phrase");
  await form.getByRole("button", { name: "UNLOCK", exact: true }).click();
  await expect.poll(() => onFile.mock.calls.length).toBe(1);
  expect(await onFile.mock.calls[0]![0].text()).toContain("Placeholder locked note");
  expect(day.id).toBeTruthy();
});

it("if the key is gone by the time he taps, it explains instead of offering a retry that can't work", async () => {
  await setUpBackupKey("placeholder pass phrase", 1_000);
  const screen = await render(<EncryptedBackupRow disabled={false} />);
  const button = screen.getByRole("button", { name: "BACKUP WITH INSIDE, ENCRYPTED", exact: true });
  await expect.element(button).toBeVisible();
  await forgetBackupKey();
  await button.click();
  await expect.element(screen.getByText(/Set up Google Drive backup to also save them/)).toBeVisible();
  expect(screen.getByRole("button").elements()).toHaveLength(0);
});
