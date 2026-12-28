import { afterEach, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import "../../src/ui/styles/fonts";
import { getKeyMomentAlerts, setKeyMomentAlerts } from "../../src/application/keyMomentAlerts";
import { KeyMomentAlerts } from "../../src/ui/screens/more/KeyMomentAlerts";

/** GRAYSON-ALERT-QUIET-001: Quiet hours as Off, Set hours or Follow my sleep, with a margin, at 320 and 360 px. */
afterEach(async () => { await cleanup(); await setKeyMomentAlerts({ off: [], quietFrom: null, quietTo: null }); });

it.each([320, 360])("Quiet hours: on, then Follow my sleep with its margin and its lines; back to Set hours; off; at %ipx", async (width) => {
  await page.viewport(width, 1600);
  await setKeyMomentAlerts({ off: [], quietFrom: null, quietTo: null });
  const screen = await render(<KeyMomentAlerts />);
  const toggle = screen.getByRole("button", { name: "Quiet hours", exact: true });
  await userEvent.click(toggle);
  await expect.poll(async () => (await getKeyMomentAlerts()).quietFrom).toBe("08:00");
  const follow = screen.getByRole("button", { name: "Follow my sleep" });
  await userEvent.click(follow);
  await expect.element(follow).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await getKeyMomentAlerts()).quietMode).toBe("SLEEP");
  await expect.element(screen.getByText("After shifts: your set hours, until Garmin has more nights.")).toBeVisible();
  await expect.element(screen.getByText(/Up for the shift still comes/)).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "30 min" })).toHaveAttribute("aria-pressed", "true");
  await userEvent.click(screen.getByRole("button", { name: "60 min" }));
  await expect.poll(async () => (await getKeyMomentAlerts()).sleepMarginMinutes).toBe(60);
  // Without set hours, a day without enough nights isn't quiet, and the screen says so.
  await userEvent.click(screen.getByRole("button", { name: "Set hours on those days" }));
  await expect.element(screen.getByText("Days off: not quiet, until Garmin has more nights.")).toBeVisible();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  const card = follow.element().closest(".card")!;
  expect((await axe.run(card, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);
  for (const b of card.querySelectorAll("button")) expect(b.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  await userEvent.click(screen.getByRole("button", { name: "Set hours", exact: true }));
  await expect.poll(async () => await getKeyMomentAlerts()).toMatchObject({ quietFrom: "08:00", quietTo: "14:00" });
  expect((await getKeyMomentAlerts()).quietMode).toBeUndefined();
  await userEvent.click(toggle);
  await expect.poll(async () => (await getKeyMomentAlerts()).quietFrom).toBeNull();
});
