import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import axe from "axe-core";
import { captureDesignSurface } from "./helpers/designAudit";
import { cleanup, render } from "vitest-browser-react";
import { db } from "../../src/persistence/db";
import { importSleepSnapshot } from "../../src/application/externalSleepCommands";
import { getImportedSleep } from "../../src/application/externalSleepQueries";
import { ImportedSleepEvidence } from "../../src/ui/screens/health/ImportedSleepEvidence";
import { syntheticSleep } from "../helpers/syntheticSleep";

/** GRAYSON-SLEEP-WRONG-001: NOT RIGHT? on a night in GARMIN SLEEP. */
beforeEach(async () => { await db.open(); await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); }); });
afterEach(async () => { await cleanup(); });

describe("NOT RIGHT? on a Garmin night", () => {
  it("sets a night aside with UNDO, and keeps it listed with USE GARMIN AGAIN", async () => {
    await importSleepSnapshot(syntheticSleep());
    const screen = await render(<ImportedSleepEvidence />);
    await screen.getByRole("button", { name: "NOT RIGHT?" }).first().click();
    await screen.getByRole("button", { name: "I DIDN'T SLEEP THEN" }).click();
    await expect.element(screen.getByText("Set aside by you.")).toBeVisible();
    expect(await getImportedSleep()).toHaveLength(syntheticSleep().records.length - 1);
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.poll(() => screen.getByText("Set aside by you.").elements().length).toBe(0);
    expect(await getImportedSleep()).toHaveLength(syntheticSleep().records.length);

    await screen.getByRole("button", { name: "NOT RIGHT?" }).first().click();
    await screen.getByRole("button", { name: "I DIDN'T SLEEP THEN" }).click();
    await screen.getByRole("button", { name: "USE GARMIN AGAIN" }).click();
    await expect.poll(() => screen.getByText("Set aside by you.").elements().length).toBe(0);
    expect(await getImportedSleep()).toHaveLength(syntheticSleep().records.length);
  });

  it("saves his own times, and says what's wrong with times that can't be a night", async () => {
    await importSleepSnapshot(syntheticSleep());
    const screen = await render(<ImportedSleepEvidence />);
    await screen.getByRole("button", { name: "NOT RIGHT?" }).first().click();
    await screen.getByRole("button", { name: "USE MY TIMES" }).click();
    const form = screen.getByRole("form", { name: "Your times for this night" });
    await form.getByLabelText("Minutes asleep").fill("100000");
    await form.getByRole("button", { name: "SAVE" }).click();
    await expect.element(screen.getByRole("alert")).toHaveTextContent("Asleep can't be longer than the night.");
    await form.getByLabelText("Minutes asleep").fill("");
    await form.getByRole("button", { name: "SAVE" }).click();
    await expect.element(screen.getByRole("alert")).toHaveTextContent("Enter the minutes asleep.");
    await form.getByLabelText("Woke up").fill("");
    await form.getByLabelText("Minutes asleep").fill("40");
    await form.getByRole("button", { name: "SAVE" }).click();
    await expect.element(screen.getByRole("alert")).toHaveTextContent("Enter a start and an end.");
    await screen.getByRole("button", { name: "USE MY TIMES" }).click();
    await screen.getByRole("button", { name: "USE MY TIMES" }).click();
    await form.getByLabelText("Minutes asleep").fill("40");
    await form.getByRole("button", { name: "SAVE" }).click();
    await expect.element(screen.getByText(/^Your times: \d\d:\d\d → \d\d:\d\d, 40m asleep\.$/)).toBeVisible();
    expect((await getImportedSleep()).some((r) => r.ownerTimes)).toBe(true);
  });

  it("fits 320 and 360 px with the form open, with no axe violations", async () => {
    await importSleepSnapshot(syntheticSleep());
    for (const width of [320, 360]) {
      await page.viewport(width, 844);
      const screen = await render(<ImportedSleepEvidence />);
      await screen.getByRole("button", { name: "NOT RIGHT?" }).first().click();
      await screen.getByRole("button", { name: "USE MY TIMES" }).click();
      await expect.element(screen.getByRole("button", { name: "SAVE" })).toBeVisible();
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
      if (width === 360) await captureDesignSurface("YOU · Garmin sleep NOT RIGHT? with own times open");
      expect((await axe.run(screen.container, { rules: { region: { enabled: false } } })).violations.map((v) => v.id)).toEqual([]);
      await cleanup();
    }
  });
});
