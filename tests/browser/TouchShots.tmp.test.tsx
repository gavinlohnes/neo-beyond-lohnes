import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/fonts";
import { App } from "../../src/app/App";
import { resetBootSequenceForTests } from "../../src/ui/components/BootSequence";
import { setWorkContext, startDay, submitCheckIn, logWater } from "../../src/application/commands";
import { MoreScreen } from "../../src/ui/screens/more/MoreScreen";
import { todaySettled } from "./helpers/todaySettled";

const welcomeOn = (on: boolean) => { (globalThis as { __beyondWelcome?: boolean }).__beyondWelcome = on; };
beforeEach(() => { try { localStorage.clear(); } catch { /* */ } welcomeOn(false); resetBootSequenceForTests(); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); welcomeOn(false); resetBootSequenceForTests(); });
const frames = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
async function shot(name: string, el?: Element) {
  const b64 = await page.screenshot({ save: false, ...(el ? { element: el } : {}) });
  for (let i = 0; i * 60000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 60000, (i + 1) * 60000)}`);
  console.log(`PSHOT|${name}|END|${b64.length}`);
}
it("shots", async () => {
  await page.viewport(360, 800);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 16, 16, 40));
  const day = await startDay(); await setWorkContext(day.id, "WORK", "MANUAL");
  await submitCheckIn(day.id, { energy: 3, stress: 2, mood: 3, soreness: 2, alcoholUrge: 0 });
  await logWater(day.id, 16);
  vi.setSystemTime(new Date(2026, 9, 16, 17, 10));
  const screen = await render(<App />);
  await todaySettled();
  await shot("today-header-360", document.querySelector(".cc-mode")!);
  await shot("today-life-state-360", document.querySelector(".today-life-state")!);
  await shot("today-brief-fold-360", document.querySelector(".support-disclosure")!);
  await screen.getByRole("button", { name: "Ask Delta" }).first().click();
  const sheet = screen.getByRole("dialog", { name: "DELTA" });
  await expect.element(sheet).toBeVisible();
  await frames();
  for (const a of document.getAnimations()) a.finish();
  await shot("delta-folds-360", sheet.element().querySelector(".alfred-coach__more")!);
  await shot("delta-context-fold-360", sheet.element().querySelector(".alfred-context")!);
  await cleanup();
  const more = await render(<MoreScreen />);
  const input = more.getByRole("searchbox", { name: "Find a screen or action" });
  (input.element() as HTMLInputElement).focus();
  await frames();
  await shot("more-search-focus-360", input.element().closest(".command-search")!.parentElement!);
}, 120_000);
