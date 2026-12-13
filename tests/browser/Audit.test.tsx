import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { App } from "../../src/app/App";
import { startDay, submitCheckIn, logBodyweight } from "../../src/application/commands";
import { saveQuitHabit } from "../../src/application/quitCommands";
import { saveShotPlan } from "../../src/application/shotLogCommands";
import { defaultShotPlan } from "../../src/domain/body/shotLog";
import { db } from "../../src/persistence/db";
import { auditPath, captureDesignSurface } from "./helpers/designAudit";
import { openTrainRow } from "./helpers/trainLayout";

type Screen = Awaited<ReturnType<typeof render>>;
type Control = ReturnType<typeof page.getByRole>;
const navigation = (screen: Screen) => screen.getByRole("navigation", { name: "Primary" });
const primary = (screen: Screen, name: string) => navigation(screen).getByRole("button", { name, exact: true });
const chooser = (screen: Screen) => screen.getByRole("dialog", { name: "LOG", exact: true });
const snapshot = it.runIf(Boolean(auditPath));
const date = new Date(2026, 11, 5, 12);
let taps: string[];

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(date);
  await page.viewport(360, 800);
  localStorage.setItem("beyond.orientation.v1", "seen-elsewhere");
  taps = [];
});
afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
  localStorage.removeItem("beyond.orientation.v1");
});

async function tap(label: string, control: Control) {
  await control.click();
  taps.push(label);
}

async function logOption(screen: Screen, name: string) {
  await tap("+LOG", primary(screen, "Open LOG"));
  await tap(name, chooser(screen).getByRole("button", { name, exact: true }));
}

snapshot.each(["TODAY", "FUEL", "TRAIN", "YOU"])("captures the %s landing", async (name) => {
  await startDay();
  const screen = await render(<App />);
  await primary(screen, name).click();
  await expect.element(primary(screen, name)).toHaveAttribute("aria-current", "page");
  await captureDesignSurface(`${name} · landing`);
}, 90_000);

snapshot.each([
  ["WATER", "WATER"], ["MEAL", "MEAL"], ["SLEEP", "SLEEP"], ["BODYWEIGHT", "BODYWEIGHT"],
  ["NOTE", "NOTE"], ["URGE", "URGE"], ["SHOT", "SHOT"], ["SAY IT TO ALFRED", "ALFRED"],
])("captures +LOG → %s", async (label, title) => {
  await startDay();
  if (label === "SHOT") await saveShotPlan({ ...defaultShotPlan(), on: true });
  if (label === "URGE") await saveQuitHabit({ name: "Synthetic habit" });
  const screen = await render(<App />);
  await logOption(screen, label);
  await expect.element(screen.getByRole("dialog", { name: title, exact: true })).toBeVisible();
  await captureDesignSurface(`LOG · ${label}`);
}, 90_000);

snapshot("captures the +LOG chooser", async () => {
  await startDay();
  const screen = await render(<App />);
  await primary(screen, "Open LOG").click();
  await expect.element(chooser(screen)).toBeVisible();
  await captureDesignSurface("LOG · chooser");
}, 90_000);

snapshot.each([
  ["Routines", "heading", "Routines"], ["Library", "region", "Exercise library"],
  ["History", "heading", "History"], ["Records", "heading", "Records"],
  ["Progress", "region", "Progress"], ["Garmin", "region", "Garmin history and settings"],
  ["Home workouts", "heading", "Home workouts"],
] as const)("captures TRAIN → %s", async (label, role, target) => {
  await startDay();
  const screen = await render(<App />);
  await primary(screen, "TRAIN").click();
  // GRAYSON-POLISH-001 R1: Home workouts left the shortcuts (START's row starts it) and opens from OPTIONS' list.
  if (label === "Home workouts") await openTrainRow(screen, label);
  else await screen.getByRole("group", { name: "Training shortcuts" }).getByRole("button", { name: label, exact: true }).click();
  const destination = screen.getByRole(role, { name: target, exact: true });
  await expect.element(destination).toBeVisible();
  if (label === "Progress") await expect.element(destination).not.toHaveAttribute("aria-busy", "true");
  await captureDesignSurface(`TRAIN · ${label}`);
}, 90_000);

it("logs water in three taps from TODAY", async () => {
  await startDay();
  const screen = await render(<App />);
  await logOption(screen, "WATER");
  await tap("+8 oz", screen.getByRole("dialog", { name: "WATER", exact: true }).getByRole("button", { name: "+8 oz", exact: true }));
  await expect.poll(() => db.events.where("type").equals("WATER_LOGGED").count()).toBe(1);
  expect(taps).toEqual(["+LOG", "WATER", "+8 oz"]);
});

it("logs a weigh-in with three action taps plus entry", async () => {
  await startDay();
  const screen = await render(<App />);
  await logOption(screen, "BODYWEIGHT");
  await screen.getByRole("spinbutton", { name: "Weight (lbs)", exact: true }).fill("180");
  await tap("LOG BODYWEIGHT", screen.getByRole("button", { name: "LOG BODYWEIGHT", exact: true }));
  await expect.poll(() => db.events.where("type").equals("BODYWEIGHT_LOGGED").count()).toBe(1);
  expect(taps).toEqual(["+LOG", "BODYWEIGHT", "LOG BODYWEIGHT"]);
});

it("starts a workout in two taps and logs a filled set in one more", async () => {
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  const screen = await render(<App />);
  await tap("TRAIN", primary(screen, "TRAIN"));
  await tap("START WORKOUT", screen.getByRole("button", { name: "START WORKOUT", exact: true }));
  await expect.poll(() => db.workoutSessions.where("status").equals("ACTIVE").count()).toBe(1);
  expect(taps).toHaveLength(2);
  await screen.getByRole("spinbutton", { name: /^Set \d+ weight in pounds$/ }).fill("100");
  await screen.getByRole("spinbutton", { name: /^Set \d+ repetitions$/ }).fill("8");
  await tap("DONE SET", screen.getByRole("button", { name: "DONE SET", exact: true }));
  await expect.poll(() => db.performedSets.count()).toBe(1);
  expect(taps).toEqual(["TRAIN", "START WORKOUT", "DONE SET"]);
  await captureDesignSurface("TRAIN · active workout");
}, auditPath ? 90_000 : undefined);

it("reaches today's food totals in one tap", async () => {
  await startDay();
  const screen = await render(<App />);
  await tap("FUEL", primary(screen, "FUEL"));
  await expect.element(screen.getByRole("region", { name: "Nutrition today" })).toBeVisible();
  expect(taps).toEqual(["FUEL"]);
});

it("opens the weight trend with two taps from TODAY", async () => {
  const day = await startDay();
  await logBodyweight(day.id, 180);
  const screen = await render(<App />);
  await tap("YOU", primary(screen, "YOU"));
  await tap("Weight", screen.getByRole("navigation", { name: "YOU shortcuts" }).getByRole("button", { name: "Weight", exact: true }));
  await expect.element(screen.getByRole("region", { name: "Weight progress", exact: true })).toBeVisible();
  expect(taps).toEqual(["YOU", "Weight"]);
  await captureDesignSurface("YOU · weight trend");
}, auditPath ? 90_000 : undefined);

it("opens Ask Delta in one tap through the current Ask Alfred control", async () => {
  await startDay();
  const screen = await render(<App />);
  await tap("Ask Alfred", screen.getByRole("button", { name: "Ask Alfred", exact: true }).first());
  await expect.element(screen.getByRole("dialog", { name: "ALFRED", exact: true })).toBeVisible();
  expect(taps).toEqual(["Ask Alfred"]);
});

snapshot.each(["NUMBERS", "TONIGHT", "ROUTE", "BRIEF", "VITALS", "FILE", "LOG", "MONTH"])("captures the Cave's %s view", async (name) => {
  await startDay();
  const screen = await render(<App />);
  await primary(screen, "YOU").click();
  const view = screen.getByRole("group", { name: "Cave view" }).getByRole("button", { name, exact: true });
  await view.click();
  await expect.element(view).toHaveAttribute("aria-pressed", "true");
  await captureDesignSurface(`YOU · Cave · ${name}`, view.element().closest(".cave")!);
}, 90_000);

snapshot("captures the photo framing guide with no camera permission", async () => {
  const camera = vi.spyOn(navigator.mediaDevices, "getUserMedia").mockRejectedValue(new DOMException("Test permission denied", "NotAllowedError"));
  try {
    const screen = await render(<App />);
    await primary(screen, "YOU").click();
    await screen.getByRole("navigation", { name: "YOU shortcuts" }).getByRole("button", { name: "Photos", exact: true }).click();
    await screen.getByRole("button", { name: "USE FRAMING GUIDE", exact: true }).click();
    const dialog = screen.getByRole("dialog", { name: /framing guide$/ });
    await expect.element(dialog.getByRole("alert")).toHaveTextContent("Camera unavailable here.");
    await captureDesignSurface("YOU · photo framing guide");
  } finally {
    camera.mockRestore();
  }
}, 90_000);
