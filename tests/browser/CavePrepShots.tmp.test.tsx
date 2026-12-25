import { afterEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import "../../src/ui/styles/fonts";
import "../../src/ui/screens/systems/systems.css";
import "../../src/ui/screens/systems/caveFoundation.css";
import { CaveBriefView } from "../../src/ui/screens/systems/CaveBrief";
import { CaveLogView } from "../../src/ui/screens/systems/CaveLog";
import { markWorkStarted, setWorkContext, startDay } from "../../src/application/commands";

afterEach(async () => { await cleanup(); vi.useRealTimers(); });
const shout = (name: string, b64: string) => {
  for (let i = 0; i * 3000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 3000, (i + 1) * 3000)}`);
  console.log(`PSHOT|${name}|END|${b64.length}`);
};

it("temporary: 360 px shots of the cave's LOG and PREFLIGHT on shift", async () => {
  await page.viewport(360, 800);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 16, 16, 40));
  const day = await startDay(); await setWorkContext(day.id, "WORK", "MANUAL");
  vi.setSystemTime(new Date(2026, 9, 16, 18, 2)); await markWorkStarted(day.id);
  vi.setSystemTime(new Date(2026, 9, 16, 18, 20));
  const log = await render(<div className="cave" style={{ padding: 12 }}><CaveLogView /></div>);
  await expect.element(log.getByText("On shift. Work food and bottle weren't marked ready before the shift.", { exact: true })).toBeVisible();
  for (const a of document.getAnimations()) a.finish();
  shout("cave-log-on-shift-360", await page.screenshot({ save: false, element: document.querySelector<HTMLElement>(".cave")! }));
  await cleanup();
  const brief = await render(<div className="cave" style={{ padding: 12 }}><CaveBriefView now={new Date()} /></div>);
  await expect.element(brief.getByRole("listitem").filter({ hasText: "PACK · BOTTLE" })).toBeVisible();
  for (const a of document.getAnimations()) a.finish();
  shout("cave-preflight-on-shift-360", await page.screenshot({ save: false, element: document.querySelector<HTMLElement>(".cave")! }));
});
