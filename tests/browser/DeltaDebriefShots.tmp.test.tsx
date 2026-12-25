import { afterEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { App } from "../../src/app/App";
import { resetBootSequenceForTests } from "../../src/ui/components/BootSequence";
import { startDay } from "../../src/application/commands";
import { settleVisuals } from "./helpers/settleVisuals";

afterEach(async () => { await cleanup(); vi.useRealTimers(); resetBootSequenceForTests(); try { localStorage.clear(); } catch { /* ignore */ } });
const shout = (name: string, b64: string) => {
  for (let i = 0; i * 3000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 3000, (i + 1) * 3000)}`);
  console.log(`PSHOT|${name}|END|${b64.length}`);
};

it("temporary: 360 px shot of Delta's sheet with DEBRIEF MY SHIFT outlined", async () => {
  try { localStorage.clear(); } catch { /* ignore */ }
  (globalThis as { __beyondWelcome?: boolean }).__beyondWelcome = false;
  await page.viewport(360, 800);
  await startDay();
  const screen = await render(<App />);
  await screen.getByRole("button", { name: "Ask Alfred" }).first().click();
  const sheet = screen.getByRole("dialog", { name: "ALFRED" });
  await expect.element(sheet.getByRole("button", { name: "DEBRIEF MY SHIFT" })).toBeVisible();
  await settleVisuals(sheet.element());
  sheet.getByRole("button", { name: "DEBRIEF MY SHIFT" }).element().scrollIntoView({ block: "center" });
  shout("p-shared-delta-debrief-outlined-360x800", await page.screenshot({ save: false }));
});
