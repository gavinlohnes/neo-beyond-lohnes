import { afterEach, beforeEach, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { MoreScreen } from "../../src/ui/screens/more/MoreScreen";
import { startDay } from "../../src/application/commands";
import { recordInside } from "../../src/application/insideCommands";
import { exportNativeBackup } from "../../src/persistence/backup";
import { db } from "../../src/persistence/db";
import { openCommandPanel } from "./helpers/command";

/** Wellbeing export guard: the restore screen lists only what a plain file brings in, and says the phone keeps its own. */
beforeEach(async () => { await db.open(); await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); }); });
afterEach(async () => { await cleanup(); });

async function choose(file: File) {
  const screen = await render(<MoreScreen />);
  await openCommandPanel(screen, "backup");
  await openCommandPanel(screen, "settings");
  await screen.getByText("RESTORE — REPLACES ALL DATA", { exact: true }).click();
  const input = screen.getByLabelText("Choose a backup file to restore").element() as HTMLInputElement;
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await expect.element(screen.getByRole("button", { name: "CONFIRM REPLACE" })).toBeVisible();
  return screen;
}

it("a plain file's restore preview leaves out the tables this phone keeps, and says so", async () => {
  await startDay();
  await recordInside("START", { anxiety: 2 });
  // Even a file that names a kept table in its list doesn't show it as coming in.
  const plain = JSON.parse(await (await exportNativeBackup(true, { inner: "leave-out" })).text());
  plain.data.tables.push({ name: "insideEntries", schema: "id", rowCount: 3 });
  const screen = await choose(new File([JSON.stringify(plain)], "plain.json", { type: "application/json" }));
  await expect.element(screen.getByText("Inside records: this backup leaves them out, so this phone keeps its own.")).toBeVisible();
  expect(screen.getByText(/^insideEntries: /).elements()).toHaveLength(0);
  expect(screen.getByText(/^toolCards: /).elements()).toHaveLength(0);
  await expect.element(screen.getByText(/^beyondDays: 1 rows$/)).toBeVisible();
});

it("a whole backup's preview still lists the inner tables it will replace", async () => {
  await startDay();
  await recordInside("START", { anxiety: 2 });
  const screen = await choose(new File([await (await exportNativeBackup(true)).text()], "whole.json", { type: "application/json" }));
  await expect.element(screen.getByText(/^insideEntries: 1 rows$/)).toBeVisible();
  expect(screen.getByText(/^Inside records: /).elements()).toHaveLength(0);
});
