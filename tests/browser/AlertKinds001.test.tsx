import { afterEach, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import "../../src/ui/styles/fonts";
import { getKeyMomentAlerts } from "../../src/application/keyMomentAlerts";
import { KeyMomentAlerts } from "../../src/ui/screens/more/KeyMomentAlerts";

/** GRAYSON-ALERT-KINDS-001: Coming up in Key-moment alerts, on by default, after the wake prompt, at 320 px. */
afterEach(async () => { await cleanup(); });

it.each([320, 360])("lists Coming up after Up for the shift, on by default, with its own switch, at %ipx", async (width) => {
  await page.viewport(width, 1600);
  const screen = await render(<KeyMomentAlerts />);
  const toggle = screen.getByRole("button", { name: "Coming up alert", exact: true });
  await expect.element(toggle).toHaveAttribute("aria-pressed", "true");
  await expect.element(screen.getByText(/^Once, at 16:00 on the day something you set to show early enters its lead time/)).toBeVisible();
  const titles = [...(screen.container as HTMLElement).querySelectorAll(".card-title")].map((h) => h.textContent);
  expect(titles.indexOf("Coming up")).toBe(titles.indexOf("Up for the shift") + 1);
  expect(titles.indexOf("Coming up")).toBeLessThan(titles.indexOf("Eating window opens"));
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  const card = (screen.container as HTMLElement).querySelector(".card-title")!.closest("section")!;
  expect((await axe.run(card, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);
  await userEvent.click(toggle);
  await expect.element(toggle).toHaveAttribute("aria-pressed", "false");
  await expect.poll(async () => (await getKeyMomentAlerts()).off).toContain("COMING_UP");
  await userEvent.click(toggle);
  await expect.poll(async () => (await getKeyMomentAlerts()).off).not.toContain("COMING_UP");
});
