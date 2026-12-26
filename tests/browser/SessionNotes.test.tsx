import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import { InsideScreen } from "../../src/ui/screens/more/InsideScreen";
import { getSessionNotes } from "../../src/application/sessionNoteCommands";

/** INSIDE-005: YOU · INSIDE › BETWEEN SESSIONS. Write, add a photo, edit, take out and UNDO. 320/412 px with axe. Invented words. */
beforeEach(async () => { localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 3, 17)); await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

async function pngFile(): Promise<File> {
  const c = document.createElement("canvas"); c.width = 40; c.height = 30;
  const ctx = c.getContext("2d")!; ctx.fillStyle = "#888"; ctx.fillRect(0, 0, 40, 30);
  const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/png"));
  return new File([blob], "placeholder.png", { type: "image/png" });
}

it("writes a dated note with a photo, edits it, takes it out and brings it back; nothing leaves the phone", async () => {
  const fetch = vi.spyOn(window, "fetch");
  const screen = await render(<InsideScreen active />);
  const section = screen.getByRole("region", { name: "BETWEEN SESSIONS" });
  await section.getByRole("button", { name: "NEW NOTE", exact: true }).click();
  const date = section.getByLabelText("Session date");
  await expect.element(date).toHaveValue("2026-11-03");
  await expect.element(section.getByRole("textbox", { name: "Note", exact: true })).toHaveFocus();
  await date.fill("2026-11-02");
  await section.getByRole("textbox", { name: "Note", exact: true }).fill("Placeholder note line");
  const input = section.getByLabelText("Choose a photo").element() as HTMLInputElement;
  const dt = new DataTransfer(); dt.items.add(await pngFile());
  input.files = dt.files; input.dispatchEvent(new Event("change", { bubbles: true }));
  await expect.element(section.getByRole("img", { name: "Photo 1 of 1" })).toBeVisible();
  for (const width of [320, 412]) {
    await page.viewport(width, 800);
    expect((await axe.run(screen.container)).violations).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  }
  await section.getByRole("button", { name: "SAVE NOTE", exact: true }).click();
  await expect.poll(async () => (await getSessionNotes()).map((n) => [n.sessionOn, n.text, n.photos.length])).toEqual([["2026-11-02", "Placeholder note line", 1]]);
  await expect.element(section.getByRole("button", { name: "NEW NOTE", exact: true })).toHaveFocus();
  await section.getByText("YOUR NOTES", { exact: true }).click();
  await section.getByRole("button", { name: /Edit the note for/ }).click();
  await expect.element(section.getByRole("textbox", { name: "Note", exact: true })).toHaveFocus();
  await section.getByRole("textbox", { name: "Note", exact: true }).fill("Placeholder note line, edited");
  await section.getByRole("button", { name: "Remove photo 1" }).click();
  await expect.element(section.getByRole("button", { name: "ADD PHOTO (OPTIONAL)", exact: true })).toHaveFocus();
  await section.getByRole("button", { name: "SAVE NOTE", exact: true }).click();
  await expect.poll(async () => (await getSessionNotes()).map((n) => [n.text, n.photos.length])).toEqual([["Placeholder note line, edited", 0]]);
  await section.getByText("YOUR NOTES", { exact: true }).click();
  await section.getByRole("button", { name: /Take out the note for/ }).click();
  await expect.poll(async () => (await getSessionNotes()).length).toBe(0);
  await expect.element(section.getByRole("button", { name: "NEW NOTE", exact: true })).toHaveFocus();
  await section.getByRole("button", { name: "UNDO", exact: true }).click();
  await expect.poll(async () => (await getSessionNotes()).length).toBe(1);
  expect(fetch).not.toHaveBeenCalled();
});

it("an empty note doesn't save and says why", async () => {
  const screen = await render(<InsideScreen active />);
  const section = screen.getByRole("region", { name: "BETWEEN SESSIONS" });
  await section.getByRole("button", { name: "NEW NOTE", exact: true }).click();
  await section.getByRole("button", { name: "SAVE NOTE", exact: true }).click();
  await expect.element(section.getByRole("alert")).toHaveTextContent("Write something or add a photo first.");
  expect(await getSessionNotes()).toEqual([]);
});
