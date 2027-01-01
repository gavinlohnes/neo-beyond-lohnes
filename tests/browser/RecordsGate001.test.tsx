import axe from "axe-core";
import { afterEach, expect, it, vi } from "vitest";
import { useEffect, useState } from "react";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { startDay } from "../../src/application/commands";
import { db } from "../../src/persistence/db";
import { RecordsGate } from "../../src/ui/components/RecordsGate";
import { reloadNewest } from "../../src/ui/reloadNewest";

/** GRAYSON-DATA-WONT-OPEN-001 (EVOLUTION-BACKLOG R8). */
let restoreOpen = () => {};
afterEach(async () => { restoreOpen(); await cleanup(); });

/**
 * Stands in for the app: one read at start, and a failed read shows as nothing recorded, as TODAY does. (The real app's
 * background reads would fail unhandled while storage is refused; the built app is checked separately.)
 */
let starts = 0;
function Beyond() {
  const [shown, setShown] = useState("");
  useEffect(() => { starts += 1; db.beyondDays.count().then((n) => setShown(`DAYS ${n}`), () => setShown("NOTHING RECORDED")); }, []);
  return <main><h1>{shown || "Reading"}</h1></main>;
}

/** The phone refuses to open BEYOND's storage until `restoreOpen`; `times` refuses only the first few tries. */
function refuseToOpen(times = Infinity) {
  const real = indexedDB.open.bind(indexedDB);
  const deleted = vi.spyOn(indexedDB, "deleteDatabase");
  let left = times;
  const spy = vi.spyOn(indexedDB, "open").mockImplementation((name: string, version?: number) => {
    if (name !== db.name || left <= 0) return version === undefined ? real(name) : real(name, version);
    left -= 1;
    const request: Record<string, unknown> = { error: new DOMException("Internal error opening backing store.", "AbortError") };
    setTimeout(() => (request.onerror as ((event: unknown) => void) | null)?.({ target: request, preventDefault() {}, stopPropagation() {} }), 5);
    return request as unknown as IDBOpenDBRequest;
  });
  restoreOpen = () => { spy.mockRestore(); deleted.mockRestore(); restoreOpen = () => {}; };
  return { deleted };
}

it.each([320, 360, 412])("says his records didn't open instead of an empty TODAY, and TRY AGAIN brings them back, at %i px", async (width) => {
  await page.viewport(width, 844);
  const day = await startDay();
  const before = await db.events.toArray();
  db.close({ disableAutoOpen: false });
  const { deleted } = refuseToOpen();
  const screen = await render(<RecordsGate><Beyond /></RecordsGate>);
  await expect.element(screen.getByRole("heading", { name: "Your records didn't open" })).toBeVisible();
  expect(document.body.textContent).not.toContain("NOTHING RECORDED");
  expect(document.body.textContent).toContain("What the phone said: AbortError");
  expect(document.querySelectorAll(".btn-primary")).toHaveLength(1);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  for (const animation of document.getAnimations()) animation.finish();
  expect((await axe.run(document.body)).violations).toEqual([]);

  // Still refused: the screen stays. Then the phone opens it, and everything is there.
  await screen.getByRole("button", { name: "TRY AGAIN" }).click();
  await expect.element(screen.getByRole("button", { name: "TRY AGAIN" })).toBeEnabled();
  expect(deleted).not.toHaveBeenCalled();
  restoreOpen();
  await screen.getByRole("button", { name: "TRY AGAIN" }).click();
  await expect.element(screen.getByText("DAYS 1")).toBeVisible();
  expect(document.body.textContent).not.toContain("didn't open");
  expect((await db.beyondDays.toArray()).map((d) => d.id)).toEqual([day.id]);
  expect(await db.events.toArray()).toEqual(before);
});

it("one failed try that then opens starts the app fresh, without the screen", async () => {
  await startDay();
  db.close({ disableAutoOpen: false });
  refuseToOpen(1);
  starts = 0;
  let seen = false;
  const watch = new MutationObserver(() => { seen ||= document.body.textContent?.includes("didn't open") ?? false; });
  watch.observe(document.body, { childList: true, subtree: true });
  const screen = await render(<RecordsGate><Beyond /></RecordsGate>);
  await expect.element(screen.getByText("Opening your records…")).toBeVisible();
  await expect.element(screen.getByText("DAYS 1")).toBeVisible();
  watch.disconnect();
  expect(seen).toBe(false);
  expect(starts).toBe(2);
});

it("a normal start shows the app at once and starts it only once", async () => {
  await startDay();
  starts = 0;
  const screen = await render(<RecordsGate><Beyond /></RecordsGate>);
  await expect.element(screen.getByText("DAYS 1")).toBeVisible();
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(starts).toBe(1);
});

it("older code still opens newer data, so a rolled-back version shows his records", async () => {
  const day = await startDay();
  const code = db.verno;
  db.close({ disableAutoOpen: false });
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open(db.name, (code + 1) * 10);
    request.onupgradeneeded = () => { request.result.createObjectStore("fromANewerVersion", { keyPath: "id" }); };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });
  await db.open();
  expect((await db.beyondDays.toArray()).map((d) => d.id)).toEqual([day.id]);
  expect((await indexedDB.databases()).find((d) => d.name === db.name)?.version).toBe((code + 1) * 10);
});

it("RELOAD APP switches on a downloaded version first, and still reloads when there is none", async () => {
  const workers = new EventTarget() as EventTarget & { getRegistration: () => Promise<unknown> };
  const order: string[] = [];
  const waiting = { postMessage: (message: { type: string }) => { order.push(message.type); workers.dispatchEvent(new Event("controllerchange")); } };
  workers.getRegistration = async () => ({ waiting });
  await reloadNewest(workers as unknown as ServiceWorkerContainer, () => order.push("reload"));
  expect(order).toEqual(["SKIP_WAITING", "reload"]);
  workers.getRegistration = async () => undefined;
  await reloadNewest(workers as unknown as ServiceWorkerContainer, () => order.push("reload"));
  expect(order).toEqual(["SKIP_WAITING", "reload", "reload"]);
});
