/**
 * SCRATCH (not for merge): a 360 px sweep of every tab and its main sheets. It prints what it finds and never fails, so CI's
 * log carries the report. Checks: sideways overflow, clipped text, text under 16 px, touch targets under 44 px, and every
 * element painted in the red token (text, fill or border).
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { App } from "../../src/app/App";
import { startDay, submitCheckIn, logBodyweight } from "../../src/application/commands";
import { saveQuitHabit } from "../../src/application/quitCommands";
import { saveShotPlan } from "../../src/application/shotLogCommands";
import { defaultShotPlan } from "../../src/domain/body/shotLog";
import { createSavedMeal } from "../../src/application/nutritionCommands";

type Screen = Awaited<ReturnType<typeof render>>;
const nav = (screen: Screen, name: string) => screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name, exact: true });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 5, 20));
  await page.viewport(360, 800);
  localStorage.setItem("beyond.orientation.v1", "seen-elsewhere");
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  await logBodyweight(day.id, 182.4);
  await saveShotPlan({ ...defaultShotPlan(), on: true });
  await saveQuitHabit({ name: "Synthetic habit" });
  await createSavedMeal({ name: "Shift dinner", calories: 600, proteinG: 45, carbsG: 60, fatG: 15 });
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.removeItem("beyond.orientation.v1"); });

function probe(value: string, prop: "color" | "backgroundColor" = "color") {
  const el = document.createElement("span");
  el.style[prop] = value;
  document.body.appendChild(el);
  const out = getComputedStyle(el)[prop];
  el.remove();
  return out;
}

function describe(el: Element) {
  const cls = typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\s+/).slice(0, 3).join(".") : "";
  const label = el.getAttribute("aria-label");
  const text = (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 50);
  return `${el.tagName.toLowerCase()}${cls}${label ? `[${label.slice(0, 40)}]` : ""} "${text}"`;
}

async function sweep(name: string) {
  await document.fonts.ready;
  for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish();
  await wait(600);
  const reds = new Set(["var(--red)", "var(--accent)", "var(--accent-strong)", "var(--danger)"].flatMap((v) => [probe(v), probe(v, "backgroundColor")]));
  reds.delete("rgba(0, 0, 0, 0)");
  const all = [...document.querySelectorAll<HTMLElement | SVGElement>("body *")].filter((el) =>
    el.getClientRects().length > 0 && getComputedStyle(el).visibility === "visible" && !el.closest("[hidden]") && !el.closest("[aria-hidden='true']:not(svg)"));
  const W = window.innerWidth;
  const out = { overflow: document.documentElement.scrollWidth > W ? document.documentElement.scrollWidth : 0, wide: [] as string[], clipped: [] as string[], small: {} as Record<string, string[]>, targets: [] as string[], red: [] as string[] };
  for (const el of all) {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const direct = [...el.childNodes].some((c) => c.nodeType === Node.TEXT_NODE && c.textContent?.trim());
    const scroller = el.parentElement?.closest<HTMLElement>("*") && [...ancestors(el)].some((a) => ["auto", "scroll"].includes(getComputedStyle(a).overflowX));
    if (r.right > W + 1 && r.width > 0 && !scroller) out.wide.push(`${Math.round(r.right)} ${describe(el)}`);
    if (el instanceof HTMLElement && direct && el.scrollWidth > el.clientWidth + 1 && (s.overflowX === "hidden" || s.textOverflow === "ellipsis" || s.overflowX === "clip")) out.clipped.push(describe(el));
    if (el instanceof HTMLElement && direct && s.overflowY === "hidden" && el.scrollHeight > el.clientHeight + 2) out.clipped.push(`(height) ${describe(el)}`);
    if (direct && parseFloat(s.fontSize) < 16 && !el.closest(".sr-only,.visually-hidden")) (out.small[s.fontSize] ??= []).push(describe(el));
    if (el.matches("button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=switch]") && (r.height < 44 || r.width < 44)
      && !(el instanceof HTMLInputElement && ["checkbox", "radio"].includes(el.type) && el.closest("label")) && !el.closest(".sr-only,.visually-hidden") && r.width > 1)
      out.targets.push(`${Math.round(r.width)}x${Math.round(r.height)} ${describe(el)}`);
    const parts: string[] = [];
    if (direct && reds.has(s.color)) parts.push("text");
    if (reds.has(s.backgroundColor)) parts.push("fill");
    if (["Top", "Right", "Bottom", "Left"].some((side) => parseFloat(s.getPropertyValue(`border-${side.toLowerCase()}-width`)) > 0 && reds.has(s.getPropertyValue(`border-${side.toLowerCase()}-color`)))) parts.push("border");
    if (el instanceof SVGElement && (reds.has(s.fill) || reds.has(s.stroke))) parts.push("svg");
    if (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0 && reds.has(s.outlineColor) && el !== document.activeElement) parts.push("outline");
    if (parts.length) out.red.push(`${parts.join("+")} ${describe(el)}`);
  }
  for (const k of Object.keys(out.small)) out.small[k] = [`${out.small[k]!.length}x`, ...out.small[k]!.slice(0, 6)];
  // eslint-disable-next-line no-console
  console.log(`SWEEP360 ${name} ${JSON.stringify(out)}`);
}
function* ancestors(el: Element) { let a = el.parentElement; while (a) { yield a; a = a.parentElement; } }

async function openLog(screen: Screen, option: string) {
  await nav(screen, "Open LOG").click();
  const chooser = screen.getByRole("dialog", { name: "LOG", exact: true });
  await expect.element(chooser).toBeVisible();
  if (option === "chooser") return;
  const buttons = [...chooser.element().querySelectorAll("button")].map((b) => b.textContent?.trim() ?? "");
  const match = buttons.find((t) => t === option || t.startsWith(option));
  if (!match) { console.log(`SWEEP360 LOG·${option} missing; chooser has ${JSON.stringify(buttons)}`); return; }
  await chooser.getByRole("button", { name: match, exact: true }).click();
  await wait(300);
}

it.each(["TODAY", "FUEL", "TRAIN", "YOU"])("sweeps the %s landing", async (tab) => {
  const screen = await render(<App />);
  await nav(screen, tab).click();
  await expect.element(nav(screen, tab)).toHaveAttribute("aria-current", "page");
  await sweep(tab);
}, 120_000);

it.each(["chooser", "WATER", "MEAL", "SLEEP", "BODYWEIGHT", "NOTE", "URGE", "SHOT", "SAY IT TO"])("sweeps +LOG → %s", async (option) => {
  const screen = await render(<App />);
  await openLog(screen, option);
  await sweep(`LOG·${option}`);
}, 120_000);

it.each(["Routines", "Library", "History", "Records", "Progress", "Garmin"])("sweeps TRAIN → %s", async (label) => {
  const screen = await render(<App />);
  await nav(screen, "TRAIN").click();
  const group = screen.getByRole("group", { name: "Training shortcuts" });
  await expect.element(group).toBeVisible();
  await group.getByRole("button", { name: label, exact: true }).click();
  await wait(500);
  await sweep(`TRAIN·${label}`);
}, 120_000);

it.each(["Progress", "Health history", "Whole picture", "Training records", "Shot log", "Weekly check-in", "Life"])("sweeps YOU → %s", async (label) => {
  const screen = await render(<App />);
  await nav(screen, "YOU").click();
  await expect.element(nav(screen, "YOU")).toHaveAttribute("aria-current", "page");
  const row = screen.getByRole("navigation", { name: "YOU shortcuts" }).getByRole("button", { name: new RegExp(`^${label}`) });
  await row.first().click();
  await wait(500);
  await sweep(`YOU·${label}`);
}, 120_000);

it.each(["MORE"])("sweeps %s", async () => {
  const screen = await render(<App />);
  const more = [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => /^(MORE|SYSTEMS|Menu)$/i.test(b.getAttribute("aria-label") ?? b.textContent ?? ""));
  console.log(`SWEEP360 MORE button ${more ? describe(more) : "not found"}`);
  if (more) { more.click(); await wait(500); await sweep("MORE"); }
  expect(screen).toBeTruthy();
}, 120_000);
