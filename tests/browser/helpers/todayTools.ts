import { commandResult } from "./command";
import type { render } from "vitest-browser-react";
type Screen = Awaited<ReturnType<typeof render>>;
import { expect } from "vitest";
import type { Locator } from "vitest/browser";

/**
 * Shift Clock (Drop 2): every TODAY capability that isn't one of the current
 * phase's rows lives behind one TOOLS row. Tests that reach for one of those
 * capabilities open TOOLS first — one tap, the same as the operator.
 */
export async function openTodayTools(screen: Screen): Promise<void> {
  if (!screen.getByRole("button", { name: "Open TOOLS" }).elements().length && !screen.getByRole("button", { name: "Close TOOLS" }).elements().length) {
    await (await commandResult(screen, "TODAY TOOLS")).click();
  }
  const close = screen.getByRole("button", { name: "Close TOOLS" });
  if (!close.elements().length) await screen.getByRole("button", { name: "Open TOOLS" }).click();
  await expect.element(close).toBeVisible();
}

/**
 * COMMAND-CENTER-001: quick Capture is TODAY's + LOG → Note (it was its own
 * CAPTURE button). Two taps, the same as the operator.
 */
export async function openCaptureFromLog(screen: { getByRole: (role: "button" | "dialog", options?: { name: string | RegExp }) => Locator }): Promise<void> {
  await screen.getByRole("button", { name: "Open LOG" }).click();
  const sheet = screen.getByRole("dialog", { name: "LOG" });
  await expect.element(sheet).toBeVisible();
  await sheet.getByRole("button", { name: /^Note/i }).click();
}

/**
 * COMMAND-CENTER-001: TODAY's SYSTEM dialog is retired; its catalog is search. YOU Layout A (spec item 12): that is
 * the header's search now. Opens it and types the query; screens show as "Go: LABEL description" rows.
 */
export async function searchCommand(screen: { getByRole: (role: "button" | "textbox", options?: { name: string; exact?: boolean }) => Locator }, query: string): Promise<Locator> {
  const search = screen.getByRole("textbox", { name: "Search everything", exact: true });
  // Already on the search (BACK from a screen opened there lands on it): type there. Otherwise open it from YOU,
  // so BACK from what it opens reads BACK TO YOU, as it did from the old box.
  const you = screen.getByRole("button", { name: "YOU", exact: true });
  // Wait for the app to draw before deciding where we are.
  await expect.poll(() => search.elements().length + you.elements().length).toBeGreaterThan(0);
  if (!search.elements().length) {
    if (you.elements()[0]?.getAttribute("aria-current") !== "page") await you.click();
    await screen.getByRole("button", { name: "Search everything", exact: true }).click();
  }
  await expect.element(search).toBeVisible();
  await search.fill(query);
  return search;
}

export async function revealAllGood(screen: { getByRole: (role: "button" | "dialog", options?: { name: string | RegExp; exact?: boolean }) => Locator }): Promise<void> {
  const sheet = screen.getByRole("dialog", { name: "CHECK IN", exact: true });
  if (!sheet.elements().length) await screen.getByRole("button", { name: "CHECK IN", exact: true }).click();
  const summary = sheet.element().querySelector("details:last-child > summary") as HTMLElement;
  if (!(summary.parentElement as HTMLDetailsElement).open) summary.click();
  await expect.element(sheet.getByRole("button", { name: "ALL GOOD", exact: true })).toBeVisible();
}
