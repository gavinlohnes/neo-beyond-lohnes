import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import { InsideScreen } from "../../src/ui/screens/more/InsideScreen";
import { getSessionNotes } from "../../src/application/sessionNoteCommands";

/** INSIDE-005, INSIDE-011: YOU · INSIDE › NOTES. Write, add a photo, edit, take out and UNDO. 320/412 px with axe. Invented words. */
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
  const section = screen.getByRole("region", { name: "NOTES", exact: true });
  await section.getByRole("button", { name: "NEW NOTE", exact: true }).click();
  const date = section.getByLabelText("Date", { exact: true });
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
  const section = screen.getByRole("region", { name: "NOTES", exact: true });
  await section.getByRole("button", { name: "NEW NOTE", exact: true }).click();
  await section.getByRole("button", { name: "SAVE NOTE", exact: true }).click();
  await expect.element(section.getByRole("alert")).toHaveTextContent("Write something, pick a word, add a Field Notes page or a photo first.");
  expect(await getSessionNotes()).toEqual([]);
});

it("INSIDE-011: a Field Notes page with two words saves without a line, search finds it, and topics fold with UNDO", async () => {
  const screen = await render(<InsideScreen active />);
  const section = screen.getByRole("region", { name: "NOTES", exact: true });
  await section.getByRole("button", { name: "NEW NOTE", exact: true }).click();
  const words = section.getByRole("group", { name: "Kinds of words" });
  await words.getByRole("button").first().click();
  const wordGroup = section.getByRole("group", { name: / words$/ }).last();
  await wordGroup.getByRole("button").nth(0).click();
  await expect.poll(() => section.element().textContent ?? "").toMatch(/Picked: [^,.]+\./);
  await wordGroup.getByRole("button").nth(1).click();
  await expect.poll(() => section.element().textContent ?? "").toMatch(/Picked: [^.]+, [^.]+\./);
  const picked = /Picked: ([^,]+), ([^.]+)\./.exec(section.element().textContent ?? "")!;
  await section.getByRole("checkbox", { name: "From Field Notes" }).click();
  await section.getByLabelText("Book", { exact: true }).fill("1");
  await section.getByLabelText("Page or pages", { exact: true }).fill("14");
  for (const width of [320, 412]) {
    await page.viewport(width, 800);
    expect((await axe.run(screen.container)).violations).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  }
  await section.getByRole("button", { name: "SAVE NOTE", exact: true }).click();
  await expect.poll(async () => (await getSessionNotes()).map((n) => [n.text, n.words?.length, n.marks?.fieldNotes])).toEqual([["", 2, { book: "1", pages: "14" }]]);
  await section.getByText("YOUR NOTES", { exact: true }).click();
  const search = section.getByRole("searchbox", { name: "Search your notes" });
  await search.fill(picked[2]!.toLowerCase());
  await expect.element(section.getByText("Field Notes, book 1, p. 14", { exact: false })).toBeVisible();
  await search.fill("nothing-like-this");
  await expect.element(section.getByText("No note has all of those words.")).toBeVisible();

  await section.getByRole("textbox", { name: "Topic", exact: true }).fill("Placeholder topic");
  await section.getByRole("button", { name: "ADD TOPIC", exact: true }).click();
  const talked = section.getByRole("button", { name: "Talked about: Placeholder topic" });
  await expect.element(talked).toBeVisible();
  await expect.element(section.getByRole("textbox", { name: "Topic", exact: true })).toHaveFocus();
  for (const width of [320, 412]) {
    await page.viewport(width, 800);
    expect((await axe.run(screen.container)).violations).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
    expect(section.getByRole("textbox", { name: "Topic", exact: true }).element().getBoundingClientRect().width).toBeGreaterThan(120);
  }
  await talked.click();
  await expect.element(talked).not.toBeInTheDocument();
  await section.getByRole("button", { name: "UNDO", exact: true }).click();
  await expect.element(section.getByRole("button", { name: "Talked about: Placeholder topic" })).toBeVisible();
  expect(section.element().textContent ?? "").not.toMatch(/\b\d+ (topics?|notes?)\b/i);
});
