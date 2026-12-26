import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { startDay, logBodyweight } from "../../src/application/commands";
import { saveShotPlan } from "../../src/application/shotLogCommands";
import { defaultShotPlan } from "../../src/domain/body/shotLog";

/**
 * Accessibility sweep, Dec 26: YOU, Whole picture and Life don't spill past a 360 px screen at double text size (a large
 * system font), Whole picture's view tabs are 44 px wide, and the shot log's heading follows the page's.
 */
type Screen = Awaited<ReturnType<typeof render>>;
const nav = (screen: Screen, name: string) => screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name, exact: true });
const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
const shown = (el: Element) => el.getClientRects().length > 0 && !el.closest("[hidden]");

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 5, 20));
  await page.viewport(360, 800);
  localStorage.setItem("beyond.orientation.v1", "seen-elsewhere");
  const day = await startDay();
  await logBodyweight(day.id, 182.4);
  await saveShotPlan({ ...defaultShotPlan(), on: true });
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.removeItem("beyond.orientation.v1"); });

/**
 * Doubles every element's text size, as the large-text audit does, and returns how far right the screen's own content
 * reaches (outside sideways scrollers). Settings rows of other screens shown on the same page are not this screen's.
 */
async function widthAtDoubleText(rootSelector: string): Promise<number> {
  await document.fonts.ready;
  for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish();
  const els = [...document.querySelectorAll<HTMLElement>("main *")].filter(shown).map((el) => ({ el, size: Number.parseFloat(getComputedStyle(el).fontSize) }));
  for (const { el, size } of els) el.style.setProperty("font-size", `${size * 2}px`, "important");
  await frames();
  const root = document.querySelector(rootSelector);
  expect(root, rootSelector).not.toBeNull();
  // What spills, for the failure message: the deepest elements past the edge, outside any sideways scroller.
  const scrolls = (el: Element) => { for (let a = el.parentElement; a; a = a.parentElement) if (["auto", "scroll"].includes(getComputedStyle(a).overflowX)) return true; return false; };
  const past = [...root!.querySelectorAll<HTMLElement>("*")].filter((el) => shown(el) && el.getBoundingClientRect().right > 361 && !scrolls(el));
  // The source of a spill is an element that sticks out past its own parent's right edge, or is wider than it.
  spill = past.filter((el) => { const p = el.parentElement; if (!p) return false; const r = el.getBoundingClientRect(), pr = p.getBoundingClientRect();
    return r.right > pr.right + 1 || (r.width > p.clientWidth + 1 && getComputedStyle(p).display !== "inline"); }).slice(0, 10)
    .map((el) => `${Math.round(el.getBoundingClientRect().left)}-${Math.round(el.getBoundingClientRect().right)} ${el.tagName.toLowerCase()}.${el.getAttribute("class")?.split(" ")[0] ?? ""} (${getComputedStyle(el).display} ${getComputedStyle(el).whiteSpace} minw=${getComputedStyle(el).minWidth}) in ${el.parentElement?.tagName.toLowerCase()}.${el.parentElement?.getAttribute("class")?.split(" ")[0] ?? ""} (${el.parentElement ? getComputedStyle(el.parentElement).display : ""} ${el.parentElement?.clientWidth}) "${(el.textContent ?? "").trim().slice(0, 30)}"`).join(" | ");
  // Also name what overflows its own box: the deepest source of a wide column.
  const own = [...root!.querySelectorAll<HTMLElement>("*")].filter((el) => shown(el) && !scrolls(el) && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0
    && getComputedStyle(el).overflowX === "visible").filter((el, _, all) => ![...el.querySelectorAll("*")].some((c) => all.includes(c as HTMLElement))).slice(0, 6)
    .map((el) => `${el.tagName.toLowerCase()}.${el.getAttribute("class")?.split(" ")[0] ?? ""} scroll=${el.scrollWidth} client=${el.clientWidth} "${(el.textContent ?? "").trim().slice(0, 30)}"`);
  if (own.length) spill += ` || overflowing: ${own.join(" | ")}`;
  const width = Math.max(0, ...[...root!.querySelectorAll<HTMLElement>("*")].filter((el) => shown(el) && !scrolls(el)).map((el) => el.getBoundingClientRect().right));
  for (const { el } of els) el.style.removeProperty("font-size");
  return width;
}
let spill = "";

async function openYou(screen: Screen, row?: string) {
  await nav(screen, "YOU").click();
  await expect.element(nav(screen, "YOU")).toHaveAttribute("aria-current", "page");
  if (row) await screen.getByRole("navigation", { name: "YOU shortcuts" }).getByRole("button", { name: new RegExp(`^${row}`) }).first().click();
}

it("keeps YOU's page within 360 px at double text size", async () => {
  const screen = await render(<App />);
  await openYou(screen);
  await expect.element(screen.getByRole("group", { name: "Quick links" })).toBeVisible();
  { const width = await widthAtDoubleText(".you-home"); expect(width, spill).toBeLessThanOrEqual(360); }
}, 90_000);

it("keeps Whole picture within 360 px at double text size, with 44 px view tabs", async () => {
  const screen = await render(<App />);
  await openYou(screen, "Whole picture");
  const tabs = screen.getByRole("tablist", { name: "Whole picture views" });
  await expect.element(tabs).toBeVisible();
  for (const tab of tabs.getByRole("tab").elements()) expect(tab.getBoundingClientRect().width, tab.textContent ?? "").toBeGreaterThanOrEqual(44);
  // Dec 26 regression sweep: each label stays whole and no tab runs into the next ("The picture" over "Compare").
  const tabEls = tabs.getByRole("tab").elements();
  for (const tab of tabEls) expect(tab.scrollWidth, tab.textContent ?? "").toBeLessThanOrEqual(tab.clientWidth + 1);
  for (let i = 1; i < tabEls.length; i++) expect(tabEls[i]!.getBoundingClientRect().left, tabEls[i]!.textContent ?? "").toBeGreaterThanOrEqual(tabEls[i - 1]!.getBoundingClientRect().right);
  { const width = await widthAtDoubleText(".whole-picture"); expect(width, spill).toBeLessThanOrEqual(360); }
}, 90_000);

it("keeps Life within 360 px at double text size", async () => {
  const screen = await render(<App />);
  await openYou(screen, "Life");
  await expect.poll(() => document.querySelector(".whole-life .wl-section-head")).not.toBeNull();
  { const width = await widthAtDoubleText(".whole-life"); expect(width, spill).toBeLessThanOrEqual(360); }
}, 90_000);

it("gives the shot log a heading one level under the page's", async () => {
  const screen = await render(<App />);
  await openYou(screen, "Shot log");
  await expect.element(screen.getByRole("heading", { name: /^SHOT LOG/, level: 2 })).toBeVisible();
  const result = await axe.run(document.querySelector("main")!, { runOnly: ["heading-order"] });
  expect(result.violations).toEqual([]);
}, 90_000);

/** Normal text size: none of the large-text rules moves anything he sees today. */
for (const width of [320, 360, 412]) {
  it(`keeps Whole picture's three readouts in one row and Life's area arrows beside their words at ${width} px`, async () => {
    await page.viewport(width, 800);
    const screen = await render(<App />);
    await openYou(screen, "Whole picture");
    await expect.poll(() => document.querySelectorAll(".whole-picture .readout > div").length).toBe(3);
    const tops = [...document.querySelectorAll<HTMLElement>(".whole-picture .readout > div")].map((el) => Math.round(el.getBoundingClientRect().top));
    expect(new Set(tops).size, tops.join(",")).toBe(1);
    await cleanup();
    const again = await render(<App />);
    await openYou(again, "Life");
    await expect.poll(() => document.querySelectorAll(".wl-area-nav button").length).toBe(6);
    for (const button of document.querySelectorAll<HTMLElement>(".wl-area-nav button")) {
      const label = button.querySelector(".wl-area-nav__label")!.getBoundingClientRect(), arrow = button.querySelector("svg")!.getBoundingClientRect();
      expect(arrow.left, button.textContent ?? "").toBeGreaterThanOrEqual(label.right - 1);
      expect(arrow.right, button.textContent ?? "").toBeLessThanOrEqual(button.getBoundingClientRect().right + 1);
    }
  }, 90_000);
}

