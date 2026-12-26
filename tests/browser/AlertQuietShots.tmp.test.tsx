import { afterEach, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/global.css";
import "../../src/ui/styles/fonts";
import { setKeyMomentAlerts } from "../../src/application/keyMomentAlerts";
import { KeyMomentAlerts } from "../../src/ui/screens/more/KeyMomentAlerts";
import type { KeyMomentAlertSettings } from "../../src/domain/common/types";
afterEach(async () => { await cleanup(); });
it("shots", async () => {
  await page.viewport(360, 1600);
  const cases: [string, KeyMomentAlertSettings][] = [["quiet-set-360", { off: [], quietFrom: "08:00", quietTo: "14:00" }], ["quiet-sleep-360", { off: [], quietFrom: "08:00", quietTo: "14:00", quietMode: "SLEEP" }]];
  for (const [name, s] of cases) {
    await setKeyMomentAlerts(s);
    const screen = await render(<KeyMomentAlerts />);
    const toggle = screen.getByRole("button", { name: "Quiet hours", exact: true });
    await expect.element(toggle).toBeVisible();
    if (name === "quiet-sleep-360") await expect.element(screen.getByText(/Up for the shift still comes/)).toBeVisible();
    const card = toggle.element().closest(".card")!;
    const b64 = await page.screenshot({ save: false, element: card });
    for (let i = 0; i * 60000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 60000, (i + 1) * 60000)}`);
    console.log(`PSHOT|${name}|END|${b64.length}`);
    await cleanup();
  }
});
