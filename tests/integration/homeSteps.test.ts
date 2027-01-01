import "dexie-export-import";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addHomeItem, editHomeItem, restHomeItem, tickHomeStep, undoHomeItemEdit, type HomeItemInput } from "../../src/application/homeCommands";
import { modifyObligation, satisfyObligation } from "../../src/application/intentCommands";
import { getObligation, getObligations } from "../../src/application/intentQueries";
import { stepsFromDetails } from "../../src/domain/intent/homeSteps";
import { applyRestore } from "../../src/persistence/backup";
import { db } from "../../src/persistence/db";

/** GRAYSON-HOME-STEPS-001. Invented house details only. Thursday 31 December 2026. */
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 11, 31, 18));
  await db.open(); await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => vi.useRealTimers());
const STEPS = ["Switch it off", "Check the arrow", "Write the date on the frame"];
const add = async (more: Partial<HomeItemInput> = {}) => (await addHomeItem({ item: "Furnace filter", repeat: { every: 3, unit: "MONTHS", firstDue: "2027-01-04" }, steps: STEPS, ...more })).reminder!;
const steps = async (id: string) => (await getObligation(id))!.steps?.map((s) => [s.text, !!s.done]);
const edit = { item: "Furnace filter", every: 3, unit: "MONTHS" as const, nextDue: "2027-01-04" };
const open = async () => (await getObligations()).filter((o) => o.status === "OPEN");

describe("steps on a home job", () => {
  it("DONE with a step left saves, keeps its ticks, and the next one has the same steps unticked", async () => {
    const job = await add();
    await tickHomeStep(job.id, job.steps![0]!.id, true);
    await tickHomeStep(job.id, job.steps![1]!.id, true);
    await satisfyObligation(job.id);
    expect(await steps(job.id)).toEqual([[STEPS[0], true], [STEPS[1], true], [STEPS[2], false]]);
    const [next] = await open();
    expect(next!.steps).toEqual(job.steps);
    await expect(tickHomeStep(job.id, job.steps![2]!.id, true)).rejects.toThrow("HOME_JOB_RESOLVED");
    await expect(modifyObligation(job.id, { steps: null })).rejects.toThrow("OBLIGATION_ALREADY_RESOLVED");
  });

  it("a tick and an untick each save; two quick taps both stick; a tick already there writes nothing", async () => {
    const job = await add();
    await Promise.all([tickHomeStep(job.id, job.steps![0]!.id, true), tickHomeStep(job.id, job.steps![2]!.id, true)]);
    expect((await steps(job.id))!.map(([, done]) => done)).toEqual([true, false, true]);
    const events = await db.events.count();
    await tickHomeStep(job.id, job.steps![0]!.id, true);
    expect(await db.events.count()).toBe(events);
    await tickHomeStep(job.id, job.steps![0]!.id, false);
    await tickHomeStep(job.id, job.steps![2]!.id, false);
    expect((await getObligation(job.id))!.steps).toEqual(job.steps);
    await expect(tickHomeStep(job.id, "gone", true)).rejects.toThrow("STEP_NOT_FOUND");
  });

  it("EDIT keeps an unchanged line's tick, unticks a reworded one, follows his order; UNDO puts them back; empty takes them off", async () => {
    const job = await add();
    await tickHomeStep(job.id, job.steps![0]!.id, true);
    await tickHomeStep(job.id, job.steps![1]!.id, true);
    const before = (await getObligation(job.id))!.steps;
    const undo = await editHomeItem(job.id, { ...edit, steps: ["Check the arrow twice", "Switch it off"] });
    expect(await steps(job.id)).toEqual([["Check the arrow twice", false], ["Switch it off", true]]);
    await undoHomeItemEdit(undo);
    expect((await getObligation(job.id))!.steps).toEqual(before);
    await editHomeItem(job.id, edit);
    expect((await getObligation(job.id))!.steps).toEqual(before);
    const cleared = await editHomeItem(job.id, { ...edit, steps: [] });
    expect(await db.obligations.get(job.id)).not.toHaveProperty("steps");
    await undoHomeItemEdit(cleared);
    expect((await getObligation(job.id))!.steps).toEqual(before);
  });

  it("UNDO of the edit that added steps takes them off; a tick since then is never lost to it", async () => {
    const job = await add({ steps: [] });
    expect(job).not.toHaveProperty("steps");
    await undoHomeItemEdit(await editHomeItem(job.id, { ...edit, steps: STEPS }));
    expect(await db.obligations.get(job.id)).not.toHaveProperty("steps");
    const undo = await editHomeItem(job.id, { ...edit, steps: STEPS });
    vi.setSystemTime(new Date(2026, 11, 31, 19));
    await tickHomeStep(job.id, (await getObligation(job.id))!.steps![0]!.id, true);
    await expect(undoHomeItemEdit(undo)).rejects.toThrow("CHANGED_SINCE");
  });

  it("a tick at the same moment as SAVE CHANGES isn't lost", async () => {
    const job = await add();
    await Promise.all([tickHomeStep(job.id, job.steps![0]!.id, true), editHomeItem(job.id, { ...edit, item: "Filter", steps: STEPS })]);
    expect((await steps(job.id))![0]).toEqual([STEPS[0], true]);
    expect((await getObligation(job.id))!.title).toBe("Home: Filter");
  });

  it("a tick at the same moment as UNDO isn't lost: UNDO says it changed since", async () => {
    const job = await add();
    const undo = await editHomeItem(job.id, { ...edit, item: "Filter" });
    vi.setSystemTime(new Date(2026, 11, 31, 19));
    const [, undone] = await Promise.allSettled([tickHomeStep(job.id, job.steps![0]!.id, true), undoHomeItemEdit(undo)]);
    expect(String((undone as PromiseRejectedResult).reason)).toContain("CHANGED_SINCE");
    expect((await steps(job.id))![0]).toEqual([STEPS[0], true]);
  });

  it("damaged stored steps never stop DONE: the next one comes without them", async () => {
    const job = await add();
    await db.obligations.update(job.id, { steps: [{ text: "No id" }] } as never);
    await satisfyObligation(job.id);
    const [next] = await open();
    expect(next!.dueAt).toBe("2027-04-04");
    expect(next).not.toHaveProperty("steps");
  });

  it("REST UNTIL, a new date and a change of words keep the steps and their ticks", async () => {
    const job = await add();
    await tickHomeStep(job.id, job.steps![1]!.id, true);
    const ticked = (await getObligation(job.id))!.steps;
    const { undo } = await restHomeItem(job.id, "2027-04-01");
    expect((await getObligation(job.id))!.steps).toEqual(ticked);
    await undoHomeItemEdit(undo);
    await modifyObligation(job.id, { dueAt: "2027-01-09", title: "Home: Filter" });
    expect((await getObligation(job.id))!.steps).toEqual(ticked);
  });

  it("12 steps of 80 characters save; a 13th, a longer one, or steps without a repeat save nothing", async () => {
    const twelve = Array.from({ length: 12 }, (_, i) => `${i}`.padEnd(80, "x"));
    expect((await add({ steps: twelve })).steps).toHaveLength(12);
    const count = await db.obligations.count();
    await expect(add({ steps: [...twelve, "One more"] })).rejects.toThrow("TOO_MANY_STEPS");
    await expect(add({ steps: ["x".repeat(81)] })).rejects.toThrow("STEP_TOO_LONG");
    await expect(addHomeItem({ item: "Filter", details: "16x25x1", steps: ["One"] })).rejects.toThrow("STEPS_NEED_REPEAT");
    expect(await db.obligations.count()).toBe(count);
  });

  it("a backup brings steps and ticks back; one without steps still reads; malformed steps go, never the job", async () => {
    const job = await add();
    await tickHomeStep(job.id, job.steps![0]!.id, true);
    const old = await add({ item: "Gutters", steps: [] });
    const ticked = (await getObligation(job.id))!.steps;
    const backup = new File([await db.export()], "home.json");
    await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
    await applyRestore(backup);
    expect((await getObligation(job.id))!.steps).toEqual(ticked);
    expect(await getObligation(old.id)).not.toHaveProperty("steps");
    for (const steps of ["Switch it off", [{ text: "No id" }], [{ id: "a", text: "" }], [{ id: "a", text: "One" }, { id: "a", text: "Two" }], Array.from({ length: 13 }, (_, i) => ({ id: `${i}`, text: "x" }))]) {
      await db.obligations.update(job.id, { steps } as never);
      const read = await getObligation(job.id);
      expect(read?.title).toBe("Home: Furnace filter");
      expect(read?.steps).toBeUndefined();
    }
  });
});

it("MAKE THESE STEPS cuts details at sentences, semicolons and lines, and offers nothing for one", () => {
  expect(stepsFromDetails("Test each one. Swap the batteries in the hall one.")).toEqual(["Test each one", "Swap the batteries in the hall one"]);
  expect(stepsFromDetails("Drain the hoses; shut the taps before the first freeze.")).toEqual(["Drain the hoses", "Shut the taps before the first freeze"]);
  expect(stepsFromDetails("Switch it off\nIs the arrow right? Good!")).toEqual(["Switch it off", "Is the arrow right?", "Good!"]);
  expect(stepsFromDetails("Use the 1.5 inch brush.")).toEqual([]);
  expect(stepsFromDetails("")).toEqual([]);
  expect(stepsFromDetails("Call Dr. Filter, approx. 3 pm.")).toEqual([]);
  expect(stepsFromDetails("Use the no. 3 bit. Oil the piano. Wipe it")).toEqual(["Use the no. 3 bit", "Oil the piano", "Wipe it"]);
});
