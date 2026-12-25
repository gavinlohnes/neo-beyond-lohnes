import { afterEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { App } from "../../src/app/App";
import { resetBootSequenceForTests } from "../../src/ui/components/BootSequence";
import { startDay } from "../../src/application/commands";
import { settleVisuals } from "./helpers/settleVisuals";

/** Temporary: prints 360 px screenshots for PR #922 into the CI log, to be decoded and committed. Removed before merge. */
const welcomeOn = (on: boolean) => { (globalThis as { __beyondWelcome?: boolean }).__beyondWelcome = on; };
async function dump(name: string, element?: Element) {
  const b64 = await page.screenshot({ save: false, ...(element ? { element } : {}) });
  for (let i = 0; i * 3000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 3000, (i + 1) * 3000)}`);
  console.log(`PSHOT|${name}|END|${b64.length}`);
}
afterEach(async () => { await cleanup(); vi.useRealTimers(); welcomeOn(false); resetBootSequenceForTests(); try { localStorage.clear(); } catch { /* ignore */ } });

it("shot: the welcome sheet over TODAY at 360 x 640", async () => {
  try { localStorage.clear(); } catch { /* ignore */ }
  welcomeOn(true);
  await page.viewport(360, 640);
  const screen = await render(<App />);
  const sheet = screen.getByRole("dialog", { name: "WELCOME", exact: true });
  await expect.element(sheet).toBeVisible();
  await settleVisuals(sheet.element());
  await new Promise((r) => setTimeout(r, 300));
  await dump("welcome-360x640");
});

it("shot: Delta's coach cards at 360 px", async () => {
  try { localStorage.clear(); } catch { /* ignore */ }
  welcomeOn(false);
  await page.viewport(360, 800);
  await startDay();
  const screen = await render(<App />);
  await screen.getByRole("button", { name: "Ask Alfred" }).first().click();
  const sheet = screen.getByRole("dialog", { name: "ALFRED" });
  await expect.element(sheet.getByRole("button", { name: /Explain today/ })).toBeVisible();
  await settleVisuals(sheet.element());
  sheet.element().querySelector(".alfred-coach")!.scrollIntoView({ block: "start" });
  await new Promise((r) => setTimeout(r, 300));
  await dump("delta-cards-360", sheet.element().querySelector(".alfred-coach")!);
  await dump("delta-sheet-360x800");
});
