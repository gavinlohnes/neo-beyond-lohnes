import { openTrainOptions, closeSheet, openExerciseList, openExerciseSheet, openTrainRow } from "./helpers/trainLayout";
/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cdp, page, userEvent } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { logEvent, startDay, submitCheckIn } from "../../src/application/commands";
import { getActiveDay } from "../../src/application/queries";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { getActiveWorkoutSession, getPerformedSets, getRecentSubstitutions } from "../../src/application/trainQueries";
import { db } from "../../src/persistence/db";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { holdToConfirm } from "./helpers/hold";
import { settleVisuals } from "./helpers/settleVisuals";

// Real canonical commands/queries by default; fail one specific operation
// to prove that retry never replays a write which already committed.
vi.mock("../../src/application/commands", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/application/commands")>();
  return { ...actual, logEvent: vi.fn(actual.logEvent) };
});
vi.mock("../../src/application/queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/application/queries")>();
  return { ...actual, getActiveDay: vi.fn(actual.getActiveDay) };
});
vi.mock("../../src/application/trainCommands", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/application/trainCommands")>();
  return { ...actual, logSet: vi.fn(actual.logSet), startWorkout: vi.fn(actual.startWorkout), completeWorkout: vi.fn(actual.completeWorkout) };
});
vi.mock("../../src/application/trainQueries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/application/trainQueries")>();
  return { ...actual, getPerformedSets: vi.fn(actual.getPerformedSets), getRecentSubstitutions: vi.fn(actual.getRecentSubstitutions) };
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 4, 17));
  vi.mocked(getActiveDay).mockReset();
  vi.mocked(logEvent).mockReset();
  vi.mocked(logSet).mockReset();
  vi.mocked(startWorkout).mockReset();
  vi.mocked(completeWorkout).mockReset();
  vi.mocked(getPerformedSets).mockReset();
  vi.mocked(getRecentSubstitutions).mockReset();
});
afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
  await cdp().send("Emulation.setEmulatedMedia", { features: [] });
  await page.viewport(1280, 800);
});

async function ready(active = false) {
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  const session = active ? await startWorkout(day.id, "A", "STANDARD") : undefined;
  return { day, session };
}

describe("TRAIN-OPERATOR-001", () => {
  it("shows loading rather than an unverified default workout until the initial read resolves", async () => {
    const { day } = await ready();
    let release!: (value: Awaited<ReturnType<typeof getActiveDay>>) => void;
    vi.mocked(getActiveDay).mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }));
    const screen = await render(<TrainScreen />);
    await expect.element(screen.getByRole("status")).toHaveTextContent("Reading your workout…");
    expect(screen.getByRole("button", { name: "START WORKOUT" }).elements()).toHaveLength(0);
    release(day);
    await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();
  });
  it("keeps START ahead of deliberate prescription/WHY inspection, with keyboard disclosure and no writes", async () => {
    await ready();
    const screen = await render(<TrainScreen />);
    await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();
    const before = await db.events.count();
    const list = screen.getByRole("list", { name: "Today's exercises" });
    expect(list.elements()).toHaveLength(0);
    const counts = screen.getByRole("button", { name: /exercises · about .* min/i });
    (counts.element() as HTMLElement).focus();
    await userEvent.keyboard("{Enter}");
    await expect.element(list.getByText("Machine Chest Press", { exact: true })).toBeVisible();
    await openTrainRow(screen, "Variant and why");
    await expect.element(screen.getByRole("heading", { name: "Variant and why" })).toBeVisible();
    expect(await db.events.count()).toBe(before);
    expect(await getActiveWorkoutSession()).toBeUndefined();
  });

  it("puts current set operation before intelligence at 320/360/412 px without overflow", async () => {
    await ready(true);
    const screen = await render(<TrainScreen />);
    await expect.element(screen.getByRole("button", { name: "DONE SET", exact: true })).toBeVisible();
    const log = screen.getByRole("button", { name: "DONE SET", exact: true }).element();
    expect(screen.getByText("Progression and substitution", { exact: true }).elements()).toHaveLength(0);
    for (const width of [320, 360, 412]) {
      await page.viewport(width, 800);
      expect(log.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    }
    await openExerciseSheet(screen, "Machine Chest Press");
    await expect.element(screen.getByText("LAST TIME: no recorded set", { exact: true })).toBeVisible();
    // Measure settled colors, not composited opacity during finite mount motion.
    await settleVisuals(document.querySelector(".train-operator")!);
    const results = await axe.run(document.querySelector(".train-operator")!);
    expect(results.violations).toEqual([]);
  });

  it("honors reduced motion and readable control/metadata text in TRAIN and Gym Mode", async () => {
    await cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await page.viewport(320, 800);
    await ready(true);
    const screen = await render(<TrainScreen />);
    await expect.element(screen.getByRole("button", { name: "DONE SET", exact: true })).toBeVisible();
    expect(window.matchMedia("(prefers-reduced-motion: reduce)").matches).toBe(true);
    expect(document.getAnimations()).toHaveLength(0);
    await expect.element(screen.getByRole("dialog", { name: "Workout" })).toBeVisible();
    await expect.element(screen.getByRole("heading", { name: "Machine Chest Press", exact: true })).toHaveFocus();
    for (const element of document.querySelectorAll<HTMLElement>(".train-operator *")) {
      const ownText = [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
      if (ownText && element.getClientRects().length && getComputedStyle(element).visibility !== "hidden") {
        expect(parseFloat(getComputedStyle(element).fontSize), element.textContent ?? "").toBeGreaterThanOrEqual(16);
      }
    }
    expect(document.getAnimations()).toHaveLength(0);
    await userEvent.keyboard("{Escape}");
    await expect.poll(() => document.activeElement?.textContent).toBe("RESUME WORKOUT");
  });

  it("reports logged and skipped sets separately from the prescription", async () => {
    const { day, session } = await ready(true);
    await logSet(day.id, session!.id, "machine-chest-press", 1, 100, 10);
    const screen = await render(<TrainScreen />);
    await openExerciseSheet(screen, "Machine Chest Press");
    await screen.getByRole("button", { name: "SKIP SET 2", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 2", exact: true })).toHaveTextContent("skipped");
    await expect.element(screen.getByRole("progressbar", { name: "Sets logged" })).toHaveAttribute("aria-valuenow", "1");
    expect((await getPerformedSets(session!.id)).filter((set) => !set.skipped)).toHaveLength(1);
  });

  it("offers explicit continuation after inspecting a finished lift without recording anything", async () => {
    const { day, session } = await ready(true);
    for (let n = 1; n <= 3; n++) await logSet(day.id, session!.id, "machine-chest-press", n, 100, 10);
    const screen = await render(<TrainScreen />);
    await (await openExerciseList(screen)).getByRole("button", { name: /Machine Chest Press — 3 of 3 sets/ }).click();
    await expect.element(screen.getByRole("button", { name: "NEXT EXERCISE", exact: true })).toBeVisible();
    const before = await db.events.count();
    await screen.getByRole("button", { name: "NEXT EXERCISE", exact: true }).click();
    await expect.element(screen.getByRole("heading", { name: "Pec Deck", exact: true })).toBeVisible();
    await expect.poll(() => document.activeElement?.textContent).toBe("Pec Deck");
    expect(await db.events.count()).toBe(before);
  });

  it("keeps a chosen substitution visible beside the prescription and records its existing free-text value", async () => {
    const { session } = await ready(true);
    const screen = await render(<TrainScreen />);
    await openExerciseSheet(screen, "Machine Chest Press");
    await screen.getByText("Progression and substitution", { exact: true }).click();
    await screen.getByRole("textbox", { name: "Substitute exercise (optional)" }).fill("Alternate press");
    await closeSheet(screen);
    await expect.element(screen.getByText("Recording as: Alternate press", { exact: true })).toBeVisible();
    await screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" }).fill("100");
    await screen.getByRole("spinbutton", { name: "Set 1 repetitions" }).fill("10");
    await screen.getByRole("button", { name: "DONE SET", exact: true }).click();
    await expect.element(screen.getByText("Recorded as: Alternate press", { exact: true })).toBeVisible();
    expect(await getPerformedSets(session!.id)).toEqual([expect.objectContaining({ substitutedName: "Alternate press" })]);
  });

  it("does not call an unrecorded substitution recorded when the set was skipped", async () => {
    await ready(true);
    const screen = await render(<TrainScreen />);
    await openExerciseSheet(screen, "Machine Chest Press");
    await screen.getByText("Progression and substitution", { exact: true }).click();
    await screen.getByRole("textbox", { name: "Substitute exercise (optional)" }).fill("Alternate press");
    await screen.getByRole("button", { name: "SKIP SET 1", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toHaveTextContent("skipped");
    await expect.element(screen.getByText("Recording as: Alternate press", { exact: true })).toBeVisible();
    expect(screen.getByText("Recorded as: Alternate press", { exact: true }).elements()).toHaveLength(0);
  });

  it("read failure offers a read-only retry rather than a default/restart workout", async () => {
    const { session } = await ready(true);
    vi.mocked(getActiveDay).mockRejectedValueOnce(new Error("Storage temporarily unavailable"));
    const before = await db.events.count();
    const screen = await render(<TrainScreen />);
    await expect.element(screen.getByRole("alert")).toBeVisible();
    expect(screen.getByRole("button", { name: "START WORKOUT" }).elements()).toHaveLength(0);
    await screen.getByRole("button", { name: "RETRY WORKOUT READ" }).click();
    await expect.element(screen.getByRole("button", { name: "DONE SET", exact: true })).toBeVisible();
    expect((await getActiveWorkoutSession())?.id).toBe(session!.id);
    expect(await db.events.count()).toBe(before);
  });

  it("failed LOG keeps entered values, then retries one canonical write", async () => {
    const { session } = await ready(true);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" }).fill("105");
    await screen.getByRole("spinbutton", { name: "Set 1 repetitions" }).fill("9");
    vi.mocked(logSet).mockRejectedValueOnce(new Error("Storage temporarily unavailable"));
    await screen.getByRole("button", { name: "DONE SET", exact: true }).click();
    await expect.element(screen.getByText(/Could not confirm set recording/)).toBeVisible();
    expect(await getPerformedSets(session!.id)).toHaveLength(0);
    await screen.getByRole("button", { name: "RETRY WORKOUT READ" }).click();
    await expect.element(screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" })).toHaveValue(105);
    await expect.element(screen.getByRole("spinbutton", { name: "Set 1 repetitions" })).toHaveValue(9);
    await screen.getByRole("button", { name: "DONE SET", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 1", exact: true })).toHaveTextContent("105 lb × 9");
    expect(await getPerformedSets(session!.id)).toHaveLength(1);
  });

  it("a slow retry read never takes focus from a set field the operator has moved into", async () => {
    const { session } = await ready(true);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" }).fill("100");
    await screen.getByRole("spinbutton", { name: "Set 1 repetitions" }).fill("10");
    vi.mocked(logEvent).mockRejectedValueOnce(new Error("Event write unavailable"));
    await screen.getByRole("button", { name: "DONE SET", exact: true }).click();
    await expect.element(screen.getByText(/Could not confirm set recording/)).toBeVisible();
    // Hold the retry's read open while the operator starts typing.
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    const real = vi.mocked(getActiveDay).getMockImplementation()!;
    vi.mocked(getActiveDay).mockImplementationOnce(async () => { await held; return real(); });
    const reads = vi.mocked(getPerformedSets).mock.calls.length;
    const advisoryReads = vi.mocked(getRecentSubstitutions).mock.calls.length;
    await screen.getByRole("button", { name: "RETRY WORKOUT READ" }).click();
    const weight = screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" });
    await expect.element(weight).toBeVisible();
    await weight.click();
    release();
    await expect.poll(() => vi.mocked(getPerformedSets).mock.calls.length).toBeGreaterThan(reads);
    // Substitutions are the final advisory read (sets alone are too early). Wait for the whole
    // batch, then a frame for the handler's focus step, rather than guessing 50 ms is enough.
    await expect.poll(() => vi.mocked(getRecentSubstitutions).mock.calls.length).toBeGreaterThan(advisoryReads);
    await Promise.all(vi.mocked(getRecentSubstitutions).mock.results.slice(advisoryReads).map((result) => result.value));
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    await expect.poll(() => document.activeElement).toBe(weight.element());
    await weight.fill("105");
    await screen.getByRole("spinbutton", { name: "Set 1 repetitions" }).fill("8");
    await screen.getByRole("button", { name: "DONE SET", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 1", exact: true })).toHaveTextContent("105 lb × 8");
    expect((await getPerformedSets(session!.id)).map((set) => [set.weight, set.reps])).toEqual([[105, 8]]);
  });

  it("reconciles an unconfirmed command failure without replaying it; the atomic rollback leaves the set unrecorded", async () => {
    const { session } = await ready(true);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" }).fill("100");
    await screen.getByRole("spinbutton", { name: "Set 1 repetitions" }).fill("10");
    // WORKOUT-ATOMICITY-001 (issue #221): the row and event now share one
    // transaction, so failing the event after the real row add rolls the row
    // back too. The UI still cannot know that from the error alone: it must
    // reconcile, not blindly replay that command.
    vi.mocked(logEvent).mockRejectedValueOnce(new Error("Event write unavailable"));
    await screen.getByRole("button", { name: "DONE SET", exact: true }).click();
    await expect.element(screen.getByText(/Could not confirm set recording/)).toBeVisible();
    expect(await getPerformedSets(session!.id)).toHaveLength(0);
    await screen.getByRole("button", { name: "RETRY WORKOUT READ" }).click();
    await expect.element(screen.getByRole("spinbutton", { name: "Set 1 repetitions" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Fix set 1", exact: true }).elements()).toHaveLength(0);
    expect(vi.mocked(logSet)).toHaveBeenCalledTimes(1);
    expect(await getPerformedSets(session!.id)).toHaveLength(0);
    expect((await db.events.toArray()).filter((event) => event.type === "SET_LOGGED")).toHaveLength(0);
    expect(document.querySelectorAll(".set-earned")).toHaveLength(0);

    await screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" }).fill("100");
    await screen.getByRole("spinbutton", { name: "Set 1 repetitions" }).fill("10");
    await screen.getByRole("button", { name: "DONE SET", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 1", exact: true })).toHaveTextContent("100 lb × 10");
    expect(await getPerformedSets(session!.id)).toHaveLength(1);
    expect((await db.events.toArray()).filter((event) => event.type === "SET_LOGGED")).toHaveLength(1);
  });

  it("post-commit read failure truthfully reports success and retries reads without duplicating the set", async () => {
    const { session } = await ready(true);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" }).fill("100");
    await screen.getByRole("spinbutton", { name: "Set 1 repetitions" }).fill("10");
    // Fail the UI refresh after commit, not the transactional duplicate-slot read.
    const commands = await vi.importActual<typeof import("../../src/application/trainCommands")>("../../src/application/trainCommands");
    vi.mocked(logSet).mockImplementationOnce(async (...args) => {
      await commands.logSet(...args);
      vi.mocked(getPerformedSets).mockRejectedValueOnce(new Error("Updated read unavailable"));
    });
    await screen.getByRole("button", { name: "DONE SET", exact: true }).click();
    await expect.element(screen.getByText(/Your set was recorded/)).toBeVisible();
    expect(await getPerformedSets(session!.id)).toHaveLength(1);
    await screen.getByRole("button", { name: "RETRY WORKOUT READ" }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 1", exact: true })).toHaveTextContent("100 lb × 10");
    expect(await getPerformedSets(session!.id)).toHaveLength(1);
    expect(vi.mocked(logSet)).toHaveBeenCalledTimes(1);
  });

  it("remount resumes the same workout and advances to the unrecorded set without an earned replay", async () => {
    const { day, session } = await ready(true);
    await logSet(day.id, session!.id, "machine-chest-press", 1, 100, 10);
    await render(<TrainScreen />);
    await expect.poll(() => document.querySelector("[data-gym-mode]")).not.toBeNull();
    await cleanup();
    const screen = await render(<TrainScreen />);
    await expect.element(screen.getByRole("spinbutton", { name: "Set 2 repetitions" })).toBeVisible();
    expect(document.querySelectorAll(".set-earned")).toHaveLength(0);
    expect((await getActiveWorkoutSession())?.id).toBe(session!.id);
    expect(await getPerformedSets(session!.id)).toHaveLength(1);
  });

  it("failed START reconciles without writing or losing the operator's chosen template/variant", async () => {
    await ready();
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "Workout B", exact: true }).click();
    await openTrainRow(screen, "Variant and why");
    await screen.getByRole("button", { name: "REDUCED", exact: true }).click();
    await screen.getByRole("button", { name: "Back to TRAIN", exact: true }).click();
    vi.mocked(startWorkout).mockRejectedValueOnce(new Error("Storage temporarily unavailable"));
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    await expect.element(screen.getByRole("alert")).toBeVisible();
    await screen.getByRole("button", { name: "RETRY WORKOUT READ" }).click();
    await expect.element(screen.getByRole("button", { name: "Workout B", exact: true })).toHaveAttribute("aria-pressed", "true");
    await openTrainOptions(screen);
    await expect.element(screen.getByRole("button", { name: /^Variant and why.*REDUCED$/i })).toBeVisible();
    expect(await getActiveWorkoutSession()).toBeUndefined();
    await expect.poll(() => document.activeElement?.tagName).toBe("H1");
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    await expect.element(screen.getByRole("button", { name: "DONE SET", exact: true })).toBeVisible();
    expect(await getActiveWorkoutSession()).toMatchObject({ templateId: "B", sessionType: "REDUCED" });
  });

  it("failed finish retains the session and recorded set; read retry does not complete it", async () => {
    const { day, session } = await ready(true);
    await logSet(day.id, session!.id, "machine-chest-press", 1, 100, 10);
    const screen = await render(<TrainScreen />);
    vi.mocked(completeWorkout).mockRejectedValueOnce(new Error("Storage temporarily unavailable"));
    await holdToConfirm((await openExerciseList(screen)).getByRole("button", { name: "COMPLETE", exact: true }));
    await expect.element(screen.getByRole("alert")).toBeVisible();
    await screen.getByRole("button", { name: "RETRY WORKOUT READ" }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 1", exact: true })).toHaveTextContent("100 lb × 10");
    expect((await getActiveWorkoutSession())?.id).toBe(session!.id);
    expect(await getPerformedSets(session!.id)).toHaveLength(1);
    expect(vi.mocked(completeWorkout)).toHaveBeenCalledTimes(1);
    await holdToConfirm((await openExerciseList(screen)).getByRole("button", { name: "COMPLETE", exact: true }));
    await expect.element(screen.getByRole("heading", { name: /Workout A done/i })).toHaveFocus();
    await screen.getByRole("button", { name: "DONE", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();
    await expect.poll(() => document.activeElement?.tagName).toBe("H1");
  });

  it("DONE tapped before the post-finish read settles keeps the finished workout gone and focus on TRAIN's heading", async () => {
    const { day, session } = await ready(true);
    await logSet(day.id, session!.id, "machine-chest-press", 1, 100, 10);
    const screen = await render(<TrainScreen />);
    // Hold every read of the day that starts after the workout is saved, so the end card is up while TRAIN's own
    // read after finishing is still waiting (as on a slow phone or a busy CI runner).
    const realComplete = vi.mocked(completeWorkout).getMockImplementation()!;
    const realDay = vi.mocked(getActiveDay).getMockImplementation()!;
    let finished = false;
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    vi.mocked(completeWorkout).mockImplementation(async (...args) => { const result = await realComplete(...args); finished = true; return result; });
    vi.mocked(getActiveDay).mockImplementation(async () => { if (finished) await held; return realDay(); });

    await holdToConfirm((await openExerciseList(screen)).getByRole("button", { name: "COMPLETE", exact: true }));
    await expect.element(screen.getByRole("heading", { name: /Workout A done/i })).toHaveFocus();
    expect(vi.mocked(getActiveDay).mock.calls.length).toBeGreaterThan(0);
    await screen.getByRole("button", { name: "DONE", exact: true }).click();
    // The read is still held: the finished workout and its EXERCISES list must not come back, and focus stays put.
    await expect.poll(() => document.activeElement?.tagName).toBe("H1");
    expect(document.querySelector("[data-gym-mode]")).toBeNull();
    expect(screen.getByRole("dialog", { name: "EXERCISES" }).elements()).toHaveLength(0);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(document.activeElement?.tagName).toBe("H1");
    expect(document.querySelector("[data-gym-mode]")).toBeNull();

    release();
    await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();
    expect(document.activeElement?.tagName).toBe("H1");
    expect(await getActiveWorkoutSession()).toBeUndefined();
    expect(vi.mocked(completeWorkout)).toHaveBeenCalledTimes(1);
  });
});
