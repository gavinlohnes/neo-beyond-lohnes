/**
 * NUMBERS-CLEANUP-001: the cave's own copy of today's numbers and weight sits in a closed "Today's readings"
 * disclosure under DATA's dashboard. Tests that use those controls open it first (they are one tap away).
 */
export async function openReadings(): Promise<void> {
  for (let i = 0; i < 100; i++) {
    const summary = [...document.querySelectorAll("summary")].find((s) => s.textContent === "Today's readings");
    if (summary) {
      const details = summary.parentElement as HTMLDetailsElement;
      if (!details.open) summary.click();
      await new Promise((r) => setTimeout(r, 30));
      return;
    }
    await new Promise((r) => setTimeout(r, 30));
  }
  throw new Error("openReadings: the \"Today's readings\" disclosure never appeared");
}

/**
 * YOU Layout A (Gavin, 2026-12-13): the full weight instrument (trend, pace, lean mass, steps) lives on the WEIGHT
 * screen under "Trend details". YOU's weight card opens that screen with "Trend ›"; this opens both.
 */
export async function openWeightDetails(): Promise<void> {
  const wait = () => new Promise((r) => setTimeout(r, 30));
  for (let i = 0; ; i++) {
    const trend = [...document.querySelectorAll<HTMLButtonElement>(".you-weight button")].find((b) => b.textContent === "Trend" && b.getClientRects().length);
    if (trend) { trend.click(); break; }
    if (i > 100) throw new Error("openWeightDetails: YOU's weight card never showed Trend");
    await wait();
  }
  for (let i = 0; ; i++) {
    const summary = [...document.querySelectorAll("summary")].find((s) => s.textContent === "Trend details" && s.getClientRects().length);
    if (summary) { if (!(summary.parentElement as HTMLDetailsElement).open) summary.click(); break; }
    if (i > 100) throw new Error("openWeightDetails: \"Trend details\" never appeared");
    await wait();
  }
  for (let i = 0; !document.querySelector(".data-weight-instrument"); i++) {
    if (i > 100) throw new Error("openWeightDetails: the weight instrument never appeared");
    await wait();
  }
}
