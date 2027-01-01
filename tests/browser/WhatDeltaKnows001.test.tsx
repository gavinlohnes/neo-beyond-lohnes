import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import { WhatDeltaKnows } from "../../src/ui/screens/more/WhatDeltaKnows";
import { UsedLine } from "../../src/ui/components/AlfredSheet";
import { startDay } from "../../src/application/commands";
import { recordMemory } from "../../src/application/memory";
import { saveCorrection } from "../../src/application/corrections";
import { respondToLearning } from "../../src/application/learningCommands";
import { db } from "../../src/persistence/db";
import type { ContextSource } from "../../src/domain/operatorContext";

/**
 * GRAYSON-DELTA-KNOWS-001 (DN-2): YOU › MEMORY as what Delta knows, with made-up records, and the Used line under a
 * Delta answer. VITE_DELTA_KNOWS_SHOTS=<dir> (inside the repo) saves 360 px screenshots.
 */
const SHOTS = import.meta.env.VITE_DELTA_KNOWS_SHOTS as string | undefined;
let dayId = "";
beforeEach(async () => {
  await db.open(); localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 9, 27, 17));
  dayId = (await startDay(new Date(2026, 9, 27, 16, 30).toISOString())).id;
});
afterEach(async () => { cleanup(); vi.useRealTimers(); await db.delete(); localStorage.clear(); });

const create = (kind: "CONSTRAINT" | "DIRECTION" | "PERSONAL_FACT" | "PREP_FOOD" | "RECOVERY", statement: string, extra: Record<string, unknown> = {}) =>
  recordMemory({ ...(kind === "PERSONAL_FACT" ? { topic: "OTHER" as const } : { dayId }), factId: crypto.randomUUID(), expectedPreviousId: null, action: "CREATED", kind, statement, ...extra });

it("four groups in order, each line says whether Delta reads it, and what he dropped sits in one closed row", async () => {
  await create("CONSTRAINT", "No lifting after 04:00", { scope: "WORK_NIGHTS" });
  await create("PERSONAL_FACT", "Placeholder: I keep family dates together.");
  await create("PREP_FOOD", "Frozen meals are a good backup for me.");
  await saveCorrection({ surface: "COACH", key: "k", rule: "Placeholder rule", chip: "DOESNT_FIT" });
  const stop = await create("RECOVERY", "Placeholder: quiet first after work.");
  await recordMemory({ dayId, factId: stop.factId, expectedPreviousId: stop.id, action: "IRRELEVANT" });
  await respondToLearning({ learningId: "tag-placeholder", action: "DROP", statement: "Learned what #placeholder lines up with.", evidence: { kind: "TAG", days: 5, measure: "NEXT_SLEEP", direction: "LESS" }, expectedHeadId: null });

  await page.viewport(360, 900);
  const screen = await render(<WhatDeltaKnows active />);
  await expect.element(screen.getByText("Delta can use 1 of these now, and 3 more when you turn personal on in Delta.", { exact: false })).toBeVisible();
  const headings = screen.getByRole("heading", { level: 3 });
  await expect.element(headings.first()).toHaveTextContent("STANDING ORDERS (1)");
  expect(headings.elements().map((h) => h.textContent)).toEqual(["STANDING ORDERS (1)", "MEMORIES (2)", "CORRECTIONS (1)"]);
  const order = screen.getByRole("region", { name: "STANDING ORDERS" });
  await expect.element(order.getByText("Standing order · Work nights · tonight's plan draft follows it")).toBeVisible();
  await expect.element(order.getByText("Delta reads this only when you turn personal on in Delta")).toBeVisible();
  await expect.element(screen.getByRole("region", { name: "MEMORIES" }).getByText("Delta reads this", { exact: true })).toBeVisible();
  // Dropped: closed, with the stopped memory and the dropped learning.
  const dropped = screen.getByText("Dropped (2)");
  await expect.element(dropped).toBeVisible();
  expect(screen.getByText("Placeholder: quiet first after work.").elements()[0]!.checkVisibility()).toBe(false);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  expect((await axe.run(screen.container, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/what-delta-knows-360.png` });
  (dropped.element() as HTMLElement).click();
  await expect.element(screen.getByText("Placeholder: quiet first after work.").first()).toBeVisible();
  await expect.element(screen.getByText("Learned what #placeholder lines up with.")).toBeVisible();
  // RESTORE & CONFIRM through the existing command brings the memory back to its group.
  (screen.getByText("Placeholder: quiet first after work.").first().element().closest("article")!.querySelector("summary") as HTMLElement).click();
  await userEvent.click(screen.getByRole("button", { name: "RESTORE & CONFIRM" }).first());
  await expect.element(screen.getByRole("heading", { name: "MEMORIES (3)" })).toBeVisible();
});

it("the Used line names what the answer cited and opens it; an answer citing none shows nothing", async () => {
  await page.viewport(360, 400);
  const src = (kind: ContextSource["kind"], id: string, title: string): ContextSource =>
    ({ key: `${kind}:${id}`, kind, id, revision: "r", title, text: title, classification: "Operator statement", lifecycle: "", freshness: "" });
  const sources = [src("MEMORY", "o1", "No lifting after 04:00"), src("PERSONAL_FACT", "p1", "Placeholder fact"), src("DAY", "d1", "Recorded day")];
  const opened: string[] = [];
  const screen = await render(<div className="alfred-turn"><UsedLine text="Skip it tonight [[MEMORY:o1]] [[PERSONAL_FACT:p1]]." sources={sources} orderIds={new Set(["o1"])} onOpen={(s) => opened.push(s.key)} />
    <UsedLine text="Your last day [[DAY:d1]]." sources={sources} orderIds={new Set()} /></div>);
  await expect.element(screen.getByText("Used:", { exact: false })).toHaveTextContent('Used: your order "No lifting after 04:00", 1 memory.');
  expect(document.querySelectorAll("[data-alfred-used]")).toHaveLength(1);
  await screen.getByRole("button", { name: 'your order "No lifting after 04:00"' }).click();
  expect(opened).toEqual(["MEMORY:o1"]);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/used-line-360.png` });
});
