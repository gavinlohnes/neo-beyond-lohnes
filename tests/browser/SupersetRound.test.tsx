/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { saveRoutineEdit } from "../../src/application/routineEditCommands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { db } from "../../src/persistence/db";
import { WORKOUT_TEMPLATES } from "../../src/domain/workout/types";
import { runCueOpener } from "../../src/ui/screens/train/runCueLink";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { openExerciseList, openExerciseSheet } from "./helpers/trainLayout";

/**
 * GRAYSON-SUPERSETS-001 (PR A): the phone check. Machine Chest Press is paired with Pec Deck in Workout A. DONE SET on
 * the chest press brings Pec Deck up by itself with a 30 second rest; DONE SET on Pec Deck starts its own rest and the
 * chest press is back. A set inside a round replaces a running rest. The rest alert names the set that really comes
 * next. 320 / 360 / 412 px and axe on the live workout. VITE_WALKTHROUGH_SHOTS=<dir> saves the PR screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
let clock = new Date(2026, 11, 13, 2).getTime();
const advance = (seconds: number) => { clock += seconds * 1000; vi.setSystemTime(clock); };
const settle = (ms = 300) => new Promise<void>((r) => setTimeout(r, ms));
const gym = () => document.querySelector("[data-gym-mode]");
const heading = () => document.querySelector(".gym-mode__name")?.textContent;
const cue = () => document.querySelector("[data-superset-cue]")?.textContent ?? null;
const nextPeek = () => document.querySelector(".gym-mode__next")?.textContent;
const links = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.map((c) => String(c[0]));
const lastAlert = (spy: { mock: { calls: unknown[][] } }) => {
  const url = links(spy).at(-1)!;
  return (JSON.parse(decodeURIComponent(url.slice(url.indexOf("&p=") + 3, url.indexOf("#Intent")))) as { cues: { text: string }[] }).cues.at(-1)!.text;
};
/** Seconds of the rest running now. */
async function restSeconds(sessionId: string) {
  const endsAt = (await db.workoutSessions.get(sessionId))?.activeRestEndsAt;
  return endsAt ? Math.round((Date.parse(endsAt) - clock) / 1000) : null;
}
async function fits(label: string, name: string) {
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 800);
    await settle();
    expect(document.documentElement.scrollWidth, `${label} at ${width}`).toBeLessThanOrEqual(width);
    const r = await axe.run(gym()!, { runOnly: ["wcag2a", "wcag2aa"] });
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), `${label} at ${width}`).toEqual([]);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${width}-${name}.png` });
  }
  await page.viewport(360, 800);
}

/** Routine A: chest press (rest 120) paired with Pec Deck (rest 75), as he'd tick it in the routine editor; started. */
async function supersetWorkout() {
  await db.healthImportReceipts.add({ id: "r1", importedAt: "2026-12-10T10:00:00.000Z", exportedAt: "2026-12-10T09:59:00.000Z", producerVersion: "0.17.0", inserted: 3, revised: 0, skipped: 0 });
  const [chest, pec, ...rest] = structuredClone(WORKOUT_TEMPLATES.A!.exercises);
  await saveRoutineEdit("A", { exercises: [{ ...chest!, restSeconds: 120, supersetWithNext: true }, { ...pec!, restSeconds: 75 }, ...rest] });
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  const past = await startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
  await logSet(day.id, past.id, "machine-chest-press", 1, 135, 10);
  await logSet(day.id, past.id, "pec-deck", 1, 100, 12);
  await logSet(day.id, past.id, "leg-press", 1, 200, 10);
  await completeWorkout(day.id, past.id, "STANDARD", "COMPLETED");
  return startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
}

beforeEach(async () => {
  await page.viewport(360, 800);
  vi.useFakeTimers({ toFake: ["Date"] });
  clock = new Date(2026, 11, 13, 2).getTime();
  vi.setSystemTime(clock);
  localStorage.clear();
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("GRAYSON-SUPERSETS-001 supersets come up by themselves", { timeout: 120_000 }, () => {
  it("chest press, then Pec Deck after 30 seconds, then Pec Deck's own rest and the chest press is back", async () => {
    const open = vi.spyOn(runCueOpener, "open").mockReturnValue(true);
    const session = await supersetWorkout();

    const screen = await render(<TrainScreen />);
    await expect.poll(heading).toBe("Machine Chest Press");
    await expect.poll(cue).toBe("Superset · then Pec Deck");
    expect(nextPeek()).toBe("Next: Pec Deck · set 1");
    await fits("chest press in a superset", "superset-chest-press");

    // Round 1: DONE SET on the chest press brings Pec Deck up, with 30 seconds to get there.
    await screen.getByRole("button", { name: "DONE SET" }).click();
    await expect.poll(heading).toBe("Pec Deck");
    await expect.poll(() => document.activeElement?.textContent).toBe("Pec Deck");
    expect(await restSeconds(session.id)).toBe(30);
    await expect.poll(cue).toBe("Superset · back to Machine Chest Press");
    expect(nextPeek()).toBe("Next: Machine Chest Press · set 2");
    await expect.poll(() => lastAlert(open)).toMatch(/^Rest's up\. Pec Deck, set 1 of 3, /);
    await fits("Pec Deck, 30 seconds inside the round", "superset-partner-rest");

    // The round ends on Pec Deck: its own 75 seconds, and the chest press is back for set 2.
    advance(20);
    await screen.getByRole("button", { name: "DONE SET" }).click();
    await expect.poll(heading).toBe("Machine Chest Press");
    await expect.poll(() => restSeconds(session.id)).toBe(75);
    await expect.poll(() => lastAlert(open)).toMatch(/^Rest's up\. Machine Chest Press, set 2 of 3, /);
    await fits("round ended, chest press back", "superset-round-end");

    // A set inside the round replaces the rest still running.
    advance(40);
    await screen.getByRole("button", { name: "DONE SET" }).click();
    await expect.poll(heading).toBe("Pec Deck");
    await expect.poll(() => restSeconds(session.id)).toBe(30);
    await expect.poll(() => lastAlert(open)).toMatch(/Pec Deck, set 2 of 3/);

    // Last round, then the group is done: plan order again (Leg Press next, its own peek).
    for (const name of ["Pec Deck", "Machine Chest Press", "Pec Deck"]) {
      advance(60);
      await expect.poll(heading).toBe(name);
      await screen.getByRole("button", { name: "DONE SET" }).click();
    }
    await expect.poll(cue).toBeNull();
    await expect.poll(heading).toBe("Leg Press");
    expect(await restSeconds(session.id)).toBe(75);
    expect(nextPeek()).toMatch(/^Next: Triceps Pressdown · 2 × /);
  });

  it("a drop after jumping back brings Pec Deck up again; a jump away and back picks the group up where it was", async () => {
    vi.spyOn(runCueOpener, "open").mockReturnValue(true);
    const session = await supersetWorkout();
    const screen = await render(<TrainScreen />);
    await expect.poll(heading).toBe("Machine Chest Press");
    await screen.getByRole("button", { name: "DONE SET" }).click();
    await expect.poll(heading).toBe("Pec Deck");

    // Back to the chest press for a drop (ADD DROP in its sheet): no rest for the drop, then Pec Deck with 30 seconds.
    advance(10);
    await (await openExerciseList(screen)).getByRole("button", { name: /^Machine Chest Press — / }).click();
    await expect.poll(heading).toBe("Machine Chest Press");
    await (await openExerciseSheet(screen, "Machine Chest Press")).getByRole("button", { name: "Add a drop set after set 1" }).click();
    await expect.poll(heading).toBe("Pec Deck");
    await expect.poll(() => restSeconds(session.id)).toBe(30);

    // A jump away to Leg Press works as today (its own rest, no superset cue); back on Pec Deck, round 1 is still due.
    advance(30);
    await (await openExerciseList(screen)).getByRole("button", { name: /^Leg Press — / }).click();
    await expect.poll(heading).toBe("Leg Press");
    expect(cue()).toBeNull();
    await screen.getByRole("button", { name: "DONE SET" }).click();
    await expect.poll(() => restSeconds(session.id)).toBe(90);
    advance(90);
    await (await openExerciseList(screen)).getByRole("button", { name: /^Pec Deck — / }).click();
    await expect.poll(heading).toBe("Pec Deck");
    expect(nextPeek()).toBe("Next: Machine Chest Press · set 2");
    await screen.getByRole("button", { name: "DONE SET" }).click();
    await expect.poll(heading).toBe("Machine Chest Press");
    await expect.poll(() => restSeconds(session.id)).toBe(75);
  });
});
