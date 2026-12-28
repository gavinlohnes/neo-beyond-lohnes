import { afterEach, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/global.css";
import { WhyDisclosure } from "../../src/ui/components/WhyDisclosure";

/** 360 px sweep, Dec 25: RESTORE's warning edge is amber, not red; a WhyDisclosure summary is a 44 px target. */
afterEach(() => { cleanup(); });
const colorOf = (value: string) => { const el = document.createElement("span"); el.style.color = value; document.body.append(el); const c = getComputedStyle(el).color; el.remove(); return c; };

it("draws RESTORE's edge in the warning colour and keeps detail summaries 44 px tall at 360 px", async () => {
  await page.viewport(360, 800);
  const screen = await render(<div>
    <details className="equipment-row restore-disclosure"><summary className="restore-disclosure__summary">RESTORE</summary></details>
    <WhyDisclosure summary="Diagnostic detail"><p>Body</p></WhyDisclosure>
  </div>);
  const restore = document.querySelector<HTMLElement>(".restore-disclosure")!;
  expect(getComputedStyle(restore).borderLeftColor).toBe(colorOf("var(--warning)"));
  expect(getComputedStyle(restore).borderLeftColor).not.toBe(colorOf("var(--red)"));
  const summary = screen.getByText("Diagnostic detail", { exact: true });
  await expect.element(summary).toBeVisible();
  expect(summary.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
});
