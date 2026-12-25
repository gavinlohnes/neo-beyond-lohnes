/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { REST_ALERT_KEY } from "../../src/application/restAlert";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { db } from "../../src/persistence/db";
import { runCueOpener } from "../../src/ui/screens/train/runCueLink";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";

/**
 * GRAYSON-REST-ALERT-001 (L2): DONE SET hands Health Bridge the rest's end, ± resends it, SKIP REST stops it, the
 * switch off sends nothing, and a reload mid-rest sends nothing. The link opener is watched, so the page never leaves.
 * VITE_WALKTHROUGH_SHOTS=<dir> saves the PR screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
let clock = new Date(2026, 11, 13, 2).getTime();
const advance = (seconds: number) => { clock += seconds * 1000; vi.setSystemTime(clock); };

async function settle() {
  for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish();
  await new Promise<void>((resolve) => setTimeout(resolve, 300));
}
async function shot(name: string) {
  if (!SHOTS) return;
  await settle();
  const el = document.querySelector("[data-rest-alert]") as HTMLElement | null;
  await page.screenshot({ path: `${SHOTS}/${name}.png`, ...(el ? { element: el } : {}) });
}
async function axeClean(label: string) {
  await settle();
  const root = document.querySelector("[data-rest-alert]");
  expect(root, label).not.toBeNull();
  const r = await axe.run(root!, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), label).toEqual([]);
}
/** No sideways scroll, nothing he reads under 16 px, every button 44 px tall, at 320, 360 and 412. */
async function fits(label: string, shots: string) {
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 900);
    await settle();
    expect(document.documentElement.scrollWidth, `${label} at ${width} px`).toBeLessThanOrEqual(width);
    const small = Array.from(document.querySelectorAll<HTMLElement>("[data-rest-alert] :is(p, button, label, legend, select)"))
      .filter((el) => {
        if (!el.checkVisibility()) return false;
        const t = el.textContent?.trim() ?? "", cs = getComputedStyle(el), size = Number.parseFloat(cs.fontSize);
        if (!t) return false;
        const isLabel = (t === t.toUpperCase() || cs.textTransform === "uppercase") && t.length <= 32;
        return size < (isLabel ? 10 : 16);
      }).map((el) => el.textContent);
    expect(small, `${label} small text at ${width} px`).toEqual([]);
    for (const control of document.querySelectorAll<HTMLElement>("[data-rest-alert] :is(button, select)")) {
      if (control.checkVisibility()) expect(control.getBoundingClientRect().height, `${control.textContent} at ${width} px`).toBeGreaterThanOrEqual(44);
    }
    await shot(`${width}-${shots}`);
  }
  await page.viewport(360, 900);
}

const links = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.map((c) => String(c[0]));
const ops = (spy: { mock: { calls: unknown[][] } }) => links(spy).map((u) => u.match(/^intent:\/\/run\?op=(\w+)&p=/)?.[1] ?? u);
const payloadOf = (url: string) => JSON.parse(decodeURIComponent(url.slice(url.indexOf("&p=") + 3, url.indexOf("#Intent")))) as {
  id: string; title: string; startedAt: number; cues: { at: number; kind: string; text: string; speak: boolean; buzz: boolean }[];
};
const lastPayload = (spy: { mock: { calls: unknown[][] } }) => payloadOf(links(spy).at(-1)!);
/** Seconds from the payload's start to its last cue: the rest's end. */
const endAtOf = (p: ReturnType<typeof payloadOf>) => p.cues.at(-1)!.at;
const alertSwitch = (screen: Awaited<ReturnType<typeof render>>) =>
  screen.getByRole("switch", { name: "Buzz and speak with the phone locked (Health Bridge)" });

async function bridgeHasSentData() {
  await db.healthImportReceipts.add({ id: "r1", importedAt: "2026-12-10T10:00:00.000Z", exportedAt: "2026-12-10T09:59:00.000Z", producerVersion: "0.16.0", inserted: 3, revised: 0, skipped: 0 });
}
/** Last time's Machine Chest Press was 135 × 10, so DONE SET logs set 1 with that prefill and a rest starts. */
async function workoutStarted() {
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  const past = await startWorkout(day.id, "C", "STANDARD");
  await logSet(day.id, past.id, "machine-chest-press", 1, 135, 10);
  await completeWorkout(day.id, past.id, "STANDARD", "COMPLETED");
  return startWorkout(day.id, "A", "STANDARD");
}
async function doneSet(screen: Awaited<ReturnType<typeof render>>) {
  await screen.getByRole("button", { name: "DONE SET" }).click();
  await expect.element(screen.getByText("RESTING", { exact: true })).toBeVisible();
}
async function activeRestEndsAt(sessionId: string) {
  return (await db.workoutSessions.get(sessionId))?.activeRestEndsAt;
}

beforeEach(async () => {
  await page.viewport(360, 900);
  vi.useFakeTimers({ toFake: ["Date"] });
  clock = new Date(2026, 11, 13, 2).getTime();
  vi.setSystemTime(clock);
  localStorage.clear();
});
afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Android shows the Bridge for a moment after DONE SET: BEYOND's page goes hidden, then comes back. */
function bridgeShownForAMoment() {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
  document.dispatchEvent(new Event("visibilitychange"));
  delete (document as unknown as { visibilityState?: unknown }).visibilityState;
  document.dispatchEvent(new Event("visibilitychange"));
}
const realWait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const restEndBuzzes = (spy: { mock: { calls: unknown[][] } }) =>
  spy.mock.calls.filter((c) => ["[200,100,200]", "[400,150,400]"].includes(JSON.stringify(c[0]))).length;

describe("GRAYSON-REST-ALERT-001 rest alert with the phone locked", { timeout: 90_000 }, () => {
  it("with no Health Bridge data, DONE SET opens nothing and the card says what to install", async () => {
    const open = vi.spyOn(runCueOpener, "open").mockReturnValue(true);
    await workoutStarted();
    const screen = await render(<TrainScreen />);
    await doneSet(screen);
    await expect.element(alertSwitch(screen)).not.toBeChecked();
    await expect.element(screen.getByText("Install the newest Health Bridge to feel and hear rest's end with the phone locked.")).toBeVisible();
    expect(ops(open)).toEqual([]);
    await axeClean("REST ALERT, no Bridge");
    await fits("REST ALERT, no Bridge", "rest-alert-no-bridge");
  });

  it("with the Bridge, DONE SET sends one rest ending at the rest's end with the next set's words; ± resends; SKIP REST stops it", async () => {
    const open = vi.spyOn(runCueOpener, "open").mockReturnValue(true);
    await bridgeHasSentData();
    const session = await workoutStarted();
    const screen = await render(<TrainScreen />);
    await settle(); // the Bridge-seen read settles
    expect(ops(open)).toEqual([]); // nothing on load

    await doneSet(screen);
    await expect.element(alertSwitch(screen)).toBeChecked();
    expect(ops(open)).toEqual(["start"]);
    const first = lastPayload(open);
    const endsAt = await activeRestEndsAt(session.id);
    expect(endsAt).toBeTruthy();
    expect(first.id).toBe(`${session.id}:rest:${endsAt}`);
    expect(first.startedAt + endAtOf(first) * 1000).toBe(Date.parse(endsAt!));
    expect(first.cues.map((c) => c.kind)).toEqual(["REST"]); // heads-up off by default
    // Set 2 as TRAIN prefills it after set 1 at 135 × 10.
    expect(first.cues[0]!.text).toMatch(/^Rest's up\. Machine Chest Press, set 2 of \d+, 135 for 10\.$/);
    expect(first.cues[0]).toMatchObject({ speak: true, buzz: true });
    await axeClean("REST ALERT, on");
    await fits("REST ALERT, on", "rest-alert-on");

    // +15 resends the same rest with a later end.
    const plus = screen.getByRole("button", { name: "Add 15 seconds to rest" });
    if (!plus.elements().length) await screen.getByRole("button", { name: "Expand rest timer controls" }).click();
    await screen.getByRole("button", { name: "Add 15 seconds to rest" }).click();
    await expect.poll(() => ops(open)).toEqual(["start", "start"]);
    expect(endAtOf(lastPayload(open))).toBe(endAtOf(first) + 15);

    await screen.getByRole("button", { name: "SKIP REST" }).click();
    await expect.poll(() => ops(open)).toEqual(["start", "start", "end"]);
  });

  it("a ± after he changes the next set mid-rest speaks the new weight", async () => {
    const open = vi.spyOn(runCueOpener, "open").mockReturnValue(true);
    await bridgeHasSentData();
    await workoutStarted();
    const screen = await render(<TrainScreen />);
    await settle();
    await doneSet(screen);
    expect(lastPayload(open).cues.at(-1)!.text).toMatch(/set 2 of \d+, 135 for 10\.$/);

    await screen.getByRole("spinbutton", { name: "Set 2 weight in pounds" }).fill("140");
    if (!screen.getByRole("button", { name: "Add 15 seconds to rest" }).elements().length) await screen.getByRole("button", { name: "Expand rest timer controls" }).click();
    await screen.getByRole("button", { name: "Add 15 seconds to rest" }).click();
    await expect.poll(() => ops(open)).toEqual(["start", "start"]);
    expect(lastPayload(open).cues.at(-1)!.text).toMatch(/set 2 of \d+, 140 for 10\.$/);
  });

  it("a reload mid-rest sends nothing until a ±, and the switch off stops it and sends nothing on the next DONE SET", async () => {
    const open = vi.spyOn(runCueOpener, "open").mockReturnValue(true);
    await bridgeHasSentData();
    await workoutStarted();
    let screen = await render(<TrainScreen />);
    await settle();
    await doneSet(screen);
    expect(ops(open)).toEqual(["start"]);

    await cleanup();
    advance(5);
    screen = await render(<TrainScreen />);
    await expect.element(screen.getByText("RESTING", { exact: true })).toBeVisible();
    await settle();
    expect(ops(open)).toEqual(["start"]); // the reload opened nothing

    // A ± after the reload hands the Bridge the new end, with the set after the rest.
    if (!screen.getByRole("button", { name: "Add 15 seconds to rest" }).elements().length) await screen.getByRole("button", { name: "Expand rest timer controls" }).click();
    await screen.getByRole("button", { name: "Add 15 seconds to rest" }).click();
    await expect.poll(() => ops(open)).toEqual(["start", "start"]);
    expect(lastPayload(open).cues.at(-1)!.text).toMatch(/set 2 of \d+, 135 for 10\.$/);

    // Switching off mid-rest stops the Bridge; the next DONE SET sends nothing.
    await alertSwitch(screen).click();
    await expect.element(alertSwitch(screen)).not.toBeChecked();
    expect(JSON.parse(localStorage.getItem(REST_ALERT_KEY)!)).toMatchObject({ on: false });
    expect(ops(open)).toEqual(["start", "start", "end"]);
    await screen.getByRole("button", { name: "SKIP REST" }).click();
    await doneSet(screen);
    expect(ops(open)).toEqual(["start", "start", "end"]);
  });

  it("CHANGE shows what he hears and the heads-up; buzz only and a 10-second heads-up go in the next rest; RESET puts them back", async () => {
    const open = vi.spyOn(runCueOpener, "open").mockReturnValue(true);
    await bridgeHasSentData();
    await workoutStarted();
    const screen = await render(<TrainScreen />);
    await settle();
    await doneSet(screen);
    await screen.getByRole("button", { name: "CHANGE" }).click();
    await expect.element(screen.getByText("Rests started from the lock screen show their end time but don't alert.")).toBeVisible();
    await axeClean("REST ALERT, changing");
    await fits("REST ALERT, changing", "rest-alert-change");

    await screen.getByRole("combobox", { name: "What you hear" }).selectOptions("Buzz only");
    await screen.getByRole("combobox", { name: "Heads-up buzz" }).selectOptions("10 seconds before");
    // Both picks are saved before the next rest starts, and the next rest's own start has reached the Bridge
    // before its payload is read (reading at once could catch the first rest's payload on a slow runner).
    await expect.poll(() => JSON.parse(localStorage.getItem(REST_ALERT_KEY) ?? "{}")).toMatchObject({ voice: "NONE", headsUp: 10 });
    const startsBefore = ops(open).filter((o) => o === "start").length;
    await screen.getByRole("button", { name: "SKIP REST" }).click();
    await doneSet(screen);
    await expect.poll(() => ops(open).filter((o) => o === "start").length).toBe(startsBefore + 1);
    const quiet = lastPayload(open);
    expect(quiet.cues.map((c) => [c.kind, c.speak, c.buzz])).toEqual([["SOON", false, true], ["REST", false, true]]);
    expect(quiet.cues[0]!.at).toBe(endAtOf(quiet) - 10);

    // A new rest shows a fresh card, folded: CHANGE, then RESET.
    await screen.getByRole("button", { name: "CHANGE" }).click();
    await screen.getByRole("button", { name: "RESET" }).click();

    expect(JSON.parse(localStorage.getItem(REST_ALERT_KEY)!)).toMatchObject({ voice: "FULL", headsUp: 0, timed: true });
  });

  it("while the Bridge holds the rest, TRAIN doesn't buzz its end as well (Bridge 0.17.1 buzzes it, screen on or off)", async () => {
    const open = vi.spyOn(runCueOpener, "open").mockReturnValue(true);
    const vibrate = vi.spyOn(navigator, "vibrate").mockImplementation(() => true);
    await bridgeHasSentData();
    const session = await workoutStarted();
    const screen = await render(<TrainScreen />);
    await settle();
    await doneSet(screen);
    expect(ops(open)).toEqual(["start"]);
    bridgeShownForAMoment();
    await realWait(2700); // past the Bridge-opened check: it opened
    vi.setSystemTime(clock = Date.parse((await activeRestEndsAt(session.id))!) + 500);
    await realWait(1500); // TRAIN's 1 s tick sees the end
    expect(restEndBuzzes(vibrate)).toBe(0);
  });

  it("when the Bridge link didn't open, TRAIN still buzzes the rest's end itself", async () => {
    vi.spyOn(runCueOpener, "open").mockReturnValue(true);
    const vibrate = vi.spyOn(navigator, "vibrate").mockImplementation(() => true);
    await bridgeHasSentData();
    const session = await workoutStarted();
    const screen = await render(<TrainScreen />);
    await settle();
    await doneSet(screen);
    await realWait(2700); // the page never left: the Bridge is missing
    vi.setSystemTime(clock = Date.parse((await activeRestEndsAt(session.id))!) + 500);
    await expect.poll(() => restEndBuzzes(vibrate), { timeout: 3000 }).toBe(1);
  });
});
