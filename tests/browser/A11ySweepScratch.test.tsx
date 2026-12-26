/**
 * SCRATCH (not for merge): touch and accessibility sweep of YOU, FUEL and Life. Prints a report into the CI log and
 * never fails. Per screen, at 360 px: targets under 44 px, controls with no accessible name (axe), controls whose
 * keyboard focus draws no ring, and at double text size: sideways overflow and clipped text.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { startDay, submitCheckIn, logBodyweight } from "../../src/application/commands";
import { saveShotPlan } from "../../src/application/shotLogCommands";
import { defaultShotPlan } from "../../src/domain/body/shotLog";
import { createSavedMeal } from "../../src/application/nutritionCommands";

type Screen = Awaited<ReturnType<typeof render>>;
const nav = (screen: Screen, name: string) => screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name, exact: true });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const visible = (el: Element) => el.getClientRects().length > 0 && getComputedStyle(el).visibility === "visible" && !el.closest("[hidden],[inert]");

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 5, 20));
  await page.viewport(360, 800);
  localStorage.setItem("beyond.orientation.v1", "seen-elsewhere");
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  await logBodyweight(day.id, 182.4);
  await saveShotPlan({ ...defaultShotPlan(), on: true });
  await createSavedMeal({ name: "Shift dinner", calories: 600, proteinG: 45, carbsG: 60, fatG: 15 });
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.removeItem("beyond.orientation.v1"); });

function describe(el: Element) {
  const cls = typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : "";
  const label = el.getAttribute("aria-label");
  const text = (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
  return `${el.tagName.toLowerCase()}${cls}${label ? `[${label.slice(0, 30)}]` : ""} "${text}"`;
}
const ring = (el: HTMLElement) => { const s = getComputedStyle(el); return `${s.outlineStyle}|${s.outlineWidth}|${s.outlineColor}|${s.boxShadow}|${s.borderColor}|${s.backgroundColor}|${s.textDecorationLine}`; };

async function sweep(name: string) {
  await document.fonts.ready;
  for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish();
  await wait(500);
  const root = document.querySelector("main") ?? document.body;
  const controls = [...root.querySelectorAll<HTMLElement>("button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=switch], [tabindex]:not([tabindex='-1'])")]
    .filter((el) => visible(el) && !(el as HTMLButtonElement).disabled && !el.closest("nav[aria-label='Primary']"));
  const targets: string[] = [];
  for (const el of controls) {
    const r = el.getBoundingClientRect();
    if (el instanceof HTMLInputElement && ["checkbox", "radio"].includes(el.type) && el.closest("label")) continue;
    if (r.width > 1 && (r.height < 44 || r.width < 44)) targets.push(`${Math.round(r.width)}x${Math.round(r.height)} ${describe(el)}`);
  }
  const ax = await axe.run(root, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] });
  const violations = ax.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(" ")).join(" | ")}`);
  const noRing: string[] = [];
  for (const el of controls.slice(0, 60)) {
    (document.activeElement as HTMLElement | null)?.blur();
    const before = ring(el);
    // Keyboard-style focus, so :focus-visible applies.
    el.focus({ preventScroll: true, focusVisible: true } as FocusOptions);
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    if (document.activeElement === el && ring(el) === before && !el.matches(":focus-within *")) noRing.push(describe(el));
    el.blur();
  }
  // Double text size, as a large system font would.
  const originals = [...root.querySelectorAll<HTMLElement>("*")].filter(visible).map((el) => ({ el, v: el.style.getPropertyValue("font-size"), p: el.style.getPropertyPriority("font-size"), size: parseFloat(getComputedStyle(el).fontSize) }));
  for (const o of originals) o.el.style.setProperty("font-size", `${o.size * 2}px`, "important");
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
  const overflow = document.documentElement.scrollWidth > window.innerWidth ? document.documentElement.scrollWidth : 0;
  const wide = [...root.querySelectorAll<HTMLElement>("*")].filter((el) => visible(el) && el.getBoundingClientRect().right > window.innerWidth + 1
    && ![...ancestors(el)].some((a) => ["auto", "scroll"].includes(getComputedStyle(a).overflowX))).slice(0, 8).map((el) => `${Math.round(el.getBoundingClientRect().right)} ${describe(el)}`);
  // The deepest wide elements: wide themselves, with no wide child. Those are what push the page out.
  const wideEls = [...root.querySelectorAll<HTMLElement>("*")].filter((el) => visible(el) && el.getBoundingClientRect().right > window.innerWidth + 1);
  const leaves = wideEls.filter((el) => ![...el.children].some((c) => wideEls.includes(c as HTMLElement))).slice(0, 12).map((el) => {
    const s = getComputedStyle(el);
    return `${Math.round(el.getBoundingClientRect().left)}-${Math.round(el.getBoundingClientRect().right)} ws=${s.whiteSpace} minw=${s.minWidth} w=${s.width} disp=${s.display} parent=${describe(el.parentElement!)} :: ${describe(el)}`;
  });
  console.log(`A11Y-LEAVES ${name} ${JSON.stringify(leaves)}`);
  const clipped = [...root.querySelectorAll<HTMLElement>("*")].filter((el) => {
    if (!visible(el) || el.closest(".sr-only,.visually-hidden")) return false;
    const s = getComputedStyle(el);
    const text = [...el.childNodes].some((c) => c.nodeType === Node.TEXT_NODE && c.textContent?.trim());
    return text && ((["hidden", "clip"].includes(s.overflowX) && el.scrollWidth > el.clientWidth + 1) || (["hidden", "clip"].includes(s.overflowY) && el.scrollHeight > el.clientHeight + 2) || s.textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1);
  }).slice(0, 12).map(describe);
  for (const o of originals) o.el.style.setProperty("font-size", o.v, o.p);
  console.log(`A11Y ${name} ${JSON.stringify({ targets, violations, noRing, big: { overflow, wide, clipped } })}`);
}
function* ancestors(el: Element) { let a = el.parentElement; while (a) { yield a; a = a.parentElement; } }

it.each(["YOU"])("sweeps the %s landing", async (tab) => {
  const screen = await render(<App />);
  await nav(screen, tab).click();
  await expect.element(nav(screen, tab)).toHaveAttribute("aria-current", "page");
  await sweep(tab);
}, 180_000);

it.each(["Progress", "Whole picture", "Life"])("sweeps YOU → %s", async (label) => {
  const screen = await render(<App />);
  await nav(screen, "YOU").click();
  await expect.element(nav(screen, "YOU")).toHaveAttribute("aria-current", "page");
  await screen.getByRole("navigation", { name: "YOU shortcuts" }).getByRole("button", { name: new RegExp(`^${label}`) }).first().click();
  await wait(1500);
  await sweep(`YOU·${label}`);
}, 180_000);

it.skip("sweeps FUEL → MY MEALS and FOOD LOOKUP rows", async () => {
  const screen = await render(<App />);
  await nav(screen, "FUEL").click();
  await expect.element(nav(screen, "FUEL")).toHaveAttribute("aria-current", "page");
  const rows = [...document.querySelectorAll<HTMLButtonElement>("button.fuel-row")].filter(visible).map((b) => b.textContent?.trim() ?? "");
  console.log(`A11Y FUEL rows ${JSON.stringify(rows)}`);
  const first = [...document.querySelectorAll<HTMLButtonElement>("button.fuel-row")].filter(visible)[0];
  if (first) { first.click(); await wait(1200); await sweep(`FUEL·${(first.textContent ?? "").trim().slice(0, 20)}`); }
  await userEvent.keyboard("{Escape}");
}, 180_000);
