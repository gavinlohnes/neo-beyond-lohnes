import { afterEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { App } from "../../src/app/App";
import { resetBootSequenceForTests } from "../../src/ui/components/BootSequence";
import { startDay } from "../../src/application/commands";
import { settleVisuals } from "./helpers/settleVisuals";

afterEach(async () => { await cleanup(); vi.useRealTimers(); resetBootSequenceForTests(); (globalThis as { __beyondWelcome?: boolean }).__beyondWelcome = false; try { localStorage.clear(); } catch { /* ignore */ } });
const shout = (name: string, b64: string) => {
  for (let i = 0; i * 3000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 3000, (i + 1) * 3000)}`);
  console.log(`PSHOT|${name}|END|${b64.length}`);
};

it("temporary: 360 px shots of Delta's name on the sheet and the welcome sheet", async () => {
  try { localStorage.clear(); } catch { /* ignore */ }
  (globalThis as { __beyondWelcome?: boolean }).__beyondWelcome = false;
  await page.viewport(360, 800);
  await startDay();
  const screen = await render(<App />);
  await screen.getByRole("button", { name: "Ask Delta" }).first().click();
  const sheet = screen.getByRole("dialog", { name: "DELTA" });
  await expect.element(sheet.getByText("DELTA / COACH")).toBeVisible();
  await settleVisuals(sheet.element());
  shout("delta-name-sheet-360x800", await page.screenshot({ save: false }));
  await cleanup();
  resetBootSequenceForTests();
  (globalThis as { __beyondWelcome?: boolean }).__beyondWelcome = true;
  const again = await render(<App />);
  await expect.element(again.getByText("Ask Delta", { exact: true })).toBeVisible();
  await settleVisuals(document.body);
  shout("delta-name-welcome-360x800", await page.screenshot({ save: false }));
});
