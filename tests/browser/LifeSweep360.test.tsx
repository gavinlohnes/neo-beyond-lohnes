import { afterEach, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/global.css";
import "../../src/ui/screens/more/wholeLife.css";

/** 360 px sweep, Dec 25: Life's chosen commitment period is underlined in ink, not red. */
afterEach(() => { cleanup(); });
const colorOf = (value: string) => { const el = document.createElement("span"); el.style.color = value; document.body.append(el); const c = getComputedStyle(el).color; el.remove(); return c; };

it("underlines the chosen period in ink at 360 px", async () => {
  await page.viewport(360, 800);
  const screen = await render(<div className="whole-life"><div className="wl-period" role="group" aria-label="Commitment period">
    <button type="button" aria-pressed="true">Today</button><button type="button" aria-pressed="false">This week</button>
  </div></div>);
  const chosen = screen.getByRole("button", { name: "Today", exact: true }).element();
  expect(getComputedStyle(chosen).borderBottomColor).toBe(colorOf("var(--text-1)"));
  expect(getComputedStyle(chosen).borderBottomColor).not.toBe(colorOf("var(--red)"));
  expect(chosen.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
});
