import { afterEach, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/fonts";
import { MoreScreen } from "../../src/ui/screens/more/MoreScreen";

afterEach(async () => { await cleanup(); localStorage.clear(); });
const shout = (name: string, b64: string) => {
  for (let i = 0; i * 3000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 3000, (i + 1) * 3000)}`);
  console.log(`PSHOT|${name}|END|${b64.length}`);
};

it("temporary: 360 px shot of MORE's Delta status card", async () => {
  await page.viewport(360, 800);
  const screen = await render(<MoreScreen />);
  const card = screen.getByRole("article", { name: "Delta" });
  await expect.element(card).toBeVisible();
  card.element().scrollIntoView({ block: "center" });
  for (const a of document.getAnimations()) a.finish();
  shout("delta-everywhere-more-status-360x800", await page.screenshot({ save: false }));
});
