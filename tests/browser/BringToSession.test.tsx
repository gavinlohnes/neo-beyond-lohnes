import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import { InsideScreen } from "../../src/ui/screens/more/InsideScreen";
import { db } from "../../src/persistence/db";
import { saveSessionNote } from "../../src/application/sessionNoteCommands";
import { getInsideSessions } from "../../src/application/insideSessionCommands";

/** INSIDE-012: YOU · INSIDE › BRING TO SESSION. Open a note, SESSION DONE, UNDO, MY SESSIONS. 320/412 px with axe. Invented words. */
beforeEach(async () => {
  localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 10, 17)); await page.viewport(360, 800);
  await db.open(); await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); });
});
afterEach(async () => { await cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

it("shows only what is marked, opens a note, and SESSION DONE clears the list with an UNDO that puts it back", async () => {
  await saveSessionNote({ sessionOn: "2026-11-05", text: "Placeholder first", marks: { bringUp: true } });
  await saveSessionNote({ sessionOn: "2026-11-03", text: "", marks: { bringUp: true, fieldNotes: { book: "2", pages: "7" } } });
  await saveSessionNote({ sessionOn: "2026-11-04", text: "Placeholder unmarked" });
  const screen = await render(<InsideScreen active />);
  const bring = screen.getByRole("region", { name: "BRING TO SESSION", exact: true });
  const rows = bring.getByRole("button", { name: /^Open the note for / });
  await expect.poll(() => rows.elements().map((b) => b.textContent)).toEqual([expect.stringContaining("Field Notes, book 2, p. 7"), expect.stringContaining("Placeholder first")]);
  for (const width of [320, 412]) {
    await page.viewport(width, 800);
    expect((await axe.run(screen.container)).violations).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  }
  // An open form keeps his words; the note opens once he cancels.
  const notes = screen.getByRole("region", { name: "NOTES", exact: true });
  await notes.getByRole("button", { name: "NEW NOTE", exact: true }).click();
  await notes.getByRole("textbox", { name: "Note", exact: true }).fill("Placeholder unsaved");
  await bring.getByRole("button", { name: /Placeholder first/ }).click();
  await expect.element(notes.getByText("Save or cancel this note first, and that note opens.")).toBeVisible();
  await expect.element(notes.getByRole("textbox", { name: "Note", exact: true })).toHaveValue("Placeholder unsaved");
  await notes.getByRole("button", { name: "CANCEL", exact: true }).click();
  await expect.element(notes.getByRole("article", { name: /Nov 5, 2026/ })).toHaveFocus();

  await expect.element(bring.getByLabelText("Session date", { exact: true })).toHaveValue("2026-11-10");
  await bring.getByRole("button", { name: "SESSION DONE", exact: true }).click();
  await expect.element(bring.getByText("Nothing marked.", { exact: true })).toBeVisible();
  await expect.poll(async () => (await getInsideSessions()).map((s) => s.on)).toEqual(["2026-11-10"]);
  await bring.getByRole("button", { name: "UNDO", exact: true }).click();
  await expect.poll(() => rows.elements().length).toBe(2);
  await expect.poll(async () => getInsideSessions()).toEqual([]);

  await bring.getByRole("button", { name: "SESSION DONE", exact: true }).click();
  await expect.element(bring.getByText("Nothing marked.", { exact: true })).toBeVisible();
  await bring.getByText("MY SESSIONS", { exact: true }).click();
  await bring.getByRole("button", { name: "Take out the session on Tue, Nov 10" }).click();
  await expect.poll(() => rows.elements().length).toBe(2);
  expect(bring.element().textContent ?? "").not.toMatch(/\b\d+ (sessions?|notes?)\b/i);
});

it("the summary opens since the last session with the marked notes ticked", async () => {
  await db.insideSessions.put({ id: "s1", on: "2026-11-01", createdAt: new Date(2026, 10, 1, 20).toISOString(), clearedNoteIds: [] });
  await saveSessionNote({ sessionOn: "2026-11-05", text: "Placeholder marked", marks: { bringUp: true } });
  const screen = await render(<InsideScreen active />);
  const summary = screen.getByRole("region", { name: "SESSION SUMMARY", exact: true });
  await summary.getByText("BUILD A SUMMARY", { exact: true }).click();
  await expect.element(summary.getByText("Since your last session on Sun, Nov 1")).toBeVisible();
  await expect.element(summary.getByLabelText("From", { exact: true })).toHaveValue("2026-11-02");
  await expect.element(summary.getByRole("checkbox", { name: /Notes you marked to bring/ })).toBeChecked();
  await expect.poll(() => summary.getByRole("region", { name: "PREVIEW" }).element().textContent ?? "").toMatch(/Marked to bring[\s\S]*Placeholder marked/);
});
