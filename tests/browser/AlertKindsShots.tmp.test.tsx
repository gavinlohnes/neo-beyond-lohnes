import { afterEach, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/global.css";
import "../../src/ui/styles/fonts";
import { KeyMomentAlerts } from "../../src/ui/screens/more/KeyMomentAlerts";
afterEach(async () => { await cleanup(); });
it("shots", async () => {
  await page.viewport(360, 1600);
  const screen = await render(<KeyMomentAlerts />);
  const toggle = screen.getByRole("button", { name: "Coming up alert", exact: true });
  await expect.element(toggle).toBeVisible();
  const card = toggle.element().closest(".card")!;
  const b64 = await page.screenshot({ save: false, element: card });
  for (let i = 0; i * 60000 < b64.length; i++) console.log(`PSHOT|alerts-coming-up-360|${i}|${b64.slice(i * 60000, (i + 1) * 60000)}`);
  console.log(`PSHOT|alerts-coming-up-360|END|${b64.length}`);
});
