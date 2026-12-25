import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { resetBootSequenceForTests } from "../../src/ui/components/BootSequence";
import { startDay } from "../../src/application/commands";
import { settleVisuals } from "./helpers/settleVisuals";

/**
 * P-SHARED (GRAYSON-POLISH-001, Shared files; build order rule S7): D1, Delta's sheet's three option cards are dark
 * framed cards with their number, title and line apart; A7, one red on first open (the welcome sheet's Got it is
 * outlined, so TODAY's START DAY is the one red).
 */
const welcomeOn = (on: boolean) => { (globalThis as { __beyondWelcome?: boolean }).__beyondWelcome = on; };
// Drawn red, not just by class: a probe resolves the theme's --p-red, and a visible button whose background matches is
// a red on screen.
const drawnReds = () => {
  const probe = document.createElement("i"); probe.style.background = "var(--p-red, #D0141B)"; document.body.appendChild(probe);
  const red = getComputedStyle(probe).backgroundColor; probe.remove();
  return [...document.querySelectorAll<HTMLElement>("button")].filter((el) => el.getClientRects().length && getComputedStyle(el).backgroundColor === red).map((el) => el.textContent?.trim());
};

afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
  welcomeOn(false);
  resetBootSequenceForTests();
  window.history.replaceState(null, "", window.location.pathname);
  try { localStorage.clear(); } catch { /* ignore */ }
});

describe("A7: one red on first open", () => {
  beforeEach(async () => {
    try { localStorage.clear(); } catch { /* ignore */ }
    welcomeOn(true);
    window.history.replaceState(null, "", window.location.pathname);
    await page.viewport(360, 640);
  });

  it("the welcome sheet's Got it is outlined, so START DAY is the one red on screen", async () => {
    const screen = await render(<App />);
    const sheet = screen.getByRole("dialog", { name: "WELCOME", exact: true });
    await expect.element(sheet).toBeVisible();
    await settleVisuals(sheet.element());
    const gotIt = sheet.getByRole("button", { name: "Got it", exact: true });
    expect(gotIt.element().className).toContain("btn-secondary");
    expect(sheet.element().querySelector(".btn-primary")).toBeNull();
    await expect.poll(drawnReds).toEqual(["START DAY"]);
    await gotIt.click();
    await expect.element(sheet).not.toBeInTheDocument();
  });
});

describe("D1: Delta's option cards", () => {
  beforeEach(async () => {
    try { localStorage.clear(); } catch { /* ignore */ }
    welcomeOn(false);
    await page.viewport(360, 800);
  });

  it("are dark framed cards, apart, with the number, title and line each on its own line, and no red", async () => {
    await startDay();
    const screen = await render(<App />);
    await screen.getByRole("button", { name: "Ask Alfred" }).first().click();
    const sheet = screen.getByRole("dialog", { name: "ALFRED" });
    await expect.element(sheet.getByRole("button", { name: /Explain today/ })).toBeVisible();
    await settleVisuals(sheet.element());
    const cards = [...sheet.element().querySelectorAll<HTMLButtonElement>(".alfred-coach__grid button")];
    expect(cards.map((c) => c.querySelector("strong")!.textContent)).toEqual(["Explain today", "Draft my week", "Read the pattern"]);
    const white = "rgb(255, 255, 255)";
    for (const card of cards) {
      const style = getComputedStyle(card);
      expect(style.backgroundColor).not.toBe(white);
      expect(style.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
      // Dark, not the browser's light grey button face (rgb(239, 239, 239)).
      const [r, g, b] = style.backgroundColor.match(/\d+/g)!.map(Number);
      expect(0.2126 * r! + 0.7152 * g! + 0.0722 * b!).toBeLessThan(40);
      // The line is a sentence, so 16 px (the sheet's size rule); only the mono number label is smaller.
      expect(getComputedStyle(card.querySelector("small")!).fontSize).toBe("16px");
      expect(getComputedStyle(card.querySelector("strong")!).fontSize).toBe("16px");
      expect(style.borderTopStyle).toBe("solid");
      expect(card.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      // The number, title and line stack: each starts below the one before, so "01 / NOWExplain today" can't run together.
      const [num, title, line] = [card.querySelector("span")!, card.querySelector("strong")!, card.querySelector("small")!].map((el) => el.getBoundingClientRect());
      expect(title!.top).toBeGreaterThanOrEqual(num!.bottom - 1);
      expect(line!.top).toBeGreaterThanOrEqual(title!.bottom - 1);
      expect(getComputedStyle(card.querySelector("strong")!).color).not.toBe(style.backgroundColor);
    }
    // Spacing between the cards.
    for (let i = 1; i < cards.length; i++) expect(cards[i]!.getBoundingClientRect().top - cards[i - 1]!.getBoundingClientRect().bottom).toBeGreaterThanOrEqual(8);
    // No red on the cards: the sheet's red stays on its main action.
    const reds = drawnReds();
    for (const card of cards) expect(reds).not.toContain(card.textContent?.trim());
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
    expect((await axe.run(sheet.element().querySelector(".alfred-coach__grid")!)).violations).toEqual([]);
  });

  it("DEBRIEF MY SHIFT is outlined, so once he types, SEND is the sheet's one red", async () => {
    await startDay();
    const screen = await render(<App />);
    await screen.getByRole("button", { name: "Ask Alfred" }).first().click();
    const sheet = screen.getByRole("dialog", { name: "ALFRED" });
    const debrief = sheet.getByRole("button", { name: "DEBRIEF MY SHIFT" });
    await expect.element(debrief).toBeVisible();
    await settleVisuals(sheet.element());
    const inSheet = () => { const names = new Set([...sheet.element().querySelectorAll("button")].map((b) => b.textContent?.trim())); return drawnReds().filter((n) => names.has(n)); };
    expect(debrief.element().className).toContain("btn-secondary");
    expect(inSheet()).not.toContain("DEBRIEF MY SHIFT");
    await sheet.getByRole("textbox", { name: "Message Alfred" }).fill("How did I sleep?");
    await expect.poll(inSheet).toEqual(["SEND"]);
  });
});
