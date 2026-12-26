import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/fonts";
import "../../src/ui/screens/systems/systems.css";
import "../../src/ui/screens/systems/caveFoundation.css";
import { App } from "../../src/app/App";
import { resetBootSequenceForTests } from "../../src/ui/components/BootSequence";
import { markWorkStarted, setWorkContext, startDay, submitCheckIn, logWater } from "../../src/application/commands";
import { MoreScreen } from "../../src/ui/screens/more/MoreScreen";
import { Cave, type CaveTab } from "../../src/ui/screens/systems/CaveVitals";
import { todaySettled } from "./helpers/todaySettled";

/** Temporary probe: tap targets, names, focus rings and clipping on TODAY, MORE, the cave and Delta's sheet. */
const welcomeOn = (on: boolean) => { (globalThis as { __beyondWelcome?: boolean }).__beyondWelcome = on; };
beforeEach(() => { try { localStorage.clear(); } catch { /* */ } welcomeOn(false); resetBootSequenceForTests(); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); welcomeOn(false); resetBootSequenceForTests(); });
const frames = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
const say = (scenario: string, kind: string, detail: string) => console.log(`A11Y|${scenario}|${kind}|${detail}`);
const desc = (el: Element) => {
  const h = el as HTMLElement;
  const name = (h.getAttribute("aria-label") || h.textContent || "").trim().replace(/\s+/g, " ").slice(0, 50);
  const cls = (typeof h.className === "string" ? h.className : "").split(" ").slice(0, 2).join(".");
  return `${h.tagName.toLowerCase()}${cls ? "." + cls : ""} "${name}"`;
};
const visible = (el: Element) => (el as HTMLElement).getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden" && !el.closest("[hidden],[aria-hidden=true]");
const FOCUSABLE = "button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=switch], [role=tab], [tabindex]:not([tabindex='-1'])";

async function probe(scenario: string, root: Element, width: number, scale: number) {
  await page.viewport(width, 800);
  const scaled: { el: HTMLElement; fs: string }[] = [];
  if (scale !== 1) { const all = [...root.querySelectorAll<HTMLElement>("*")].map((el) => ({ el, size: parseFloat(getComputedStyle(el).fontSize) })); for (const { el, size } of all) { scaled.push({ el, fs: el.style.fontSize }); el.style.setProperty("font-size", `${size * scale}px`, "important"); } }
  await frames();
  const tag = `${scenario}@${width}${scale !== 1 ? "x" + scale : ""}`;
  if (document.documentElement.scrollWidth > width) say(tag, "PAGE_WIDE", String(document.documentElement.scrollWidth));
  for (const el of root.querySelectorAll<HTMLElement>(FOCUSABLE)) {
    if (!visible(el) || (el as HTMLButtonElement).disabled) continue;
    const label = el.tagName === "INPUT" ? el.closest("label") : null;
    const r = (label ?? el).getBoundingClientRect();
    const inline = el.tagName === "A" && getComputedStyle(el).display === "inline";
    if (scale === 1 && !inline && (r.height < 43.5 || r.width < 43.5)) say(tag, "SMALL", `${Math.round(r.width)}x${Math.round(r.height)} ${desc(el)}`);
  }
  for (const el of root.querySelectorAll<HTMLElement>("*")) {
    if (!visible(el) || el.closest(".visually-hidden,svg")) continue;
    const s = getComputedStyle(el);
    const clips = s.overflowX === "hidden" || s.overflowX === "clip" || s.textOverflow === "ellipsis" || s.whiteSpace === "nowrap";
    if (clips && el.scrollWidth > el.clientWidth + 1 && el.textContent?.trim() && el.children.length < 4) say(tag, "CLIPPED", `${el.scrollWidth}>${el.clientWidth} ${desc(el)}`);
    const r = el.getBoundingClientRect();
    const scroller = (() => { for (let e = el.parentElement; e; e = e.parentElement) { const o = getComputedStyle(e).overflowX; if (o === "auto" || o === "scroll") return true; } return false; })();
    if (!scroller && el.textContent?.trim() && el.children.length === 0 && r.right > width + 1) say(tag, "OFFSCREEN", `${Math.round(r.right)} ${desc(el)}`);
  }
  if (scale === 1) {
    const res = await axe.run(root, { rules: { "color-contrast": { enabled: false } } });
    for (const v of res.violations) for (const n of v.nodes.slice(0, 4)) say(tag, "AXE", `${v.id} ${n.target.join(" ")} ${(n.html || "").slice(0, 80)}`);
    // Keyboard focus ring: Tab through and look for an outline or a shadow on each stop.
    (document.activeElement as HTMLElement | null)?.blur();
    const seen = new Set<Element>();
    for (let i = 0; i < 40; i++) {
      await userEvent.keyboard("{Tab}");
      const a = document.activeElement;
      if (!a || a === document.body || seen.has(a) || !root.contains(a)) continue;
      seen.add(a);
      const s = getComputedStyle(a);
      const ring = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || (s.boxShadow && s.boxShadow !== "none");
      if (!ring) say(tag, "NO_RING", desc(a));
    }
  }
  if (scenario.startsWith("CAVE") || scenario === "MORE") {
    const off = scale === 1 ? undefined : [...root.querySelectorAll<HTMLElement>("*")].find((el) => visible(el) && el.children.length === 0 && el.textContent?.trim() && el.getBoundingClientRect().right > width + 1);
    if (off) { const chain: string[] = []; for (let e: HTMLElement | null = off; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); chain.push(`${desc(e).slice(0, 40)} w=${Math.round(e.getBoundingClientRect().width)} sw=${e.scrollWidth} ox=${s.overflowX} d=${s.display}`); } say(tag, "CHAIN", chain.join(" <- ")); }
    if (scale !== 1 && (scenario === "CAVE-vitals" || scenario === "MORE")) { const b64 = await page.screenshot({ save: false }); for (let i = 0; i * 60000 < b64.length; i++) console.log(`PSHOT|${tag}|${i}|${b64.slice(i * 60000, (i + 1) * 60000)}`); console.log(`PSHOT|${tag}|END|${b64.length}`); }
  }
  for (const { el, fs } of scaled) el.style.fontSize = fs;
}

async function sweep(scenario: string, root: Element) {
  for (const [w, s] of [[360, 1], [320, 1], [360, 1.3]] as const) await probe(scenario, root, w, s);
}

it("probe: TODAY before the shift, on shift, MORE, the cave tabs and Delta's sheet", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 16, 16, 40));
  const day = await startDay(); await setWorkContext(day.id, "WORK", "MANUAL");
  await submitCheckIn(day.id, { energy: 3, stress: 2, mood: 3, soreness: 2, alcoholUrge: 0 });
  await logWater(day.id, 16);
  vi.setSystemTime(new Date(2026, 9, 16, 17, 10));
  let screen = await render(<App />);
  await todaySettled();
  await sweep("TODAY-pre", document.body);
  await screen.getByRole("button", { name: "Ask Delta" }).first().click();
  const sheet = screen.getByRole("dialog", { name: "DELTA" });
  await expect.element(sheet).toBeVisible();
  await frames();
  await sweep("DELTA", sheet.element());
  await cleanup();
  vi.setSystemTime(new Date(2026, 9, 16, 18, 2)); await markWorkStarted(day.id);
  vi.setSystemTime(new Date(2026, 9, 16, 22, 0));
  screen = await render(<App />);
  await todaySettled();
  await sweep("TODAY-on", document.body);
  await cleanup();
  screen = await render(<MoreScreen />);
  await expect.element(screen.getByRole("heading", { name: "YOUR SYSTEMS.", exact: true })).toBeInTheDocument();
  await frames();
  await sweep("MORE", document.body);
  await cleanup();
  for (const tab of ["tonight", "route", "brief", "vitals", "file", "log", "month"] as CaveTab[]) {
    screen = await render(<div className="cave-host"><Cave initial={{ tab }} onBack={() => {}} /></div>);
    await new Promise((r) => setTimeout(r, 400));
    await frames();
    for (const a of document.getAnimations()) a.finish();
    await sweep(`CAVE-${tab}`, document.body);
    await cleanup();
  }
}, 280_000);
