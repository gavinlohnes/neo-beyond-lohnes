import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/fonts";
import { SleepMetricSheet } from "../../src/ui/screens/today/SleepMetricSheet";
import { importSleepSnapshot } from "../../src/application/externalSleepCommands";
import { db } from "../../src/persistence/db";
import { syntheticGarminMonth } from "../helpers/syntheticGarminMonth";

const now = new Date(2026, 9, 21, 22, 10).getTime();
beforeEach(async () => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(now); await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); });
const shout = (name: string, b64: string) => {
  for (let i = 0; i * 3000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 3000, (i + 1) * 3000)}`);
  console.log(`PSHOT|${name}|END|${b64.length}`);
};

it("temporary: 360 px shot of the sleep rhythm on the 24-hour clock", async () => {
  const fixture = syntheticGarminMonth(new Date(2026, 8, 22, 16, 30).getTime(), 30, now);
  await db.beyondDays.bulkAdd(fixture.days); await importSleepSnapshot(fixture.sleep);
  const screen = await render(<SleepMetricSheet open onClose={() => {}} />);
  const sheet = screen.getByRole("dialog", { name: "SLEEP", exact: true });
  const cap = sheet.getByText("RHYTHM · LAST 4 WEEKS", { exact: true });
  await expect.element(cap).toBeVisible();
  const section = (cap.element() as HTMLElement).closest("section") ?? (cap.element() as HTMLElement).parentElement!;
  for (const a of document.getAnimations()) a.finish();
  shout("sleep-rhythm-24h-360", await page.screenshot({ save: false, element: section as HTMLElement }));
});
