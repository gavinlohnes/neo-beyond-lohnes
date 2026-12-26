import { useEffect, useRef, useState } from "react";
import { WhyTraceDisclosure } from "../../components/WhyTrace";
import { getCoachCards, readCoachSkips, skipCoachCard, type CoachCard as Card, type CoachDestination } from "../../../application/coachCards";

/** One optional suggestion below Engine guidance; accepting opens the existing confirmation flow. */
export function CoachCard({ active, refreshKey, variant = "STANDARD", onOpen }: { variant?: "STANDARD" | "REDUCED" | "RESET"; active: boolean; refreshKey: number; onOpen: (destination: CoachDestination) => void }) {
  const [cards, setCards] = useState<Card[]>([]), [skips, setSkips] = useState<string[]>([]), [error, setError] = useState(false), [retry, setRetry] = useState(0);
  const [skipError, setSkipError] = useState(false);
  // GRAYSON-NOT-RIGHT-001: TODAY bumps refreshKey on every return to the app, so only a change of what is asked for
  // (on, variant, retry) clears the card; a refresh re-reads and keeps it on screen until the answer comes.
  const asked = `${active}:${variant}:${retry}`, lastAsked = useRef("");
  useEffect(() => {
    const clear = lastAsked.current !== asked;
    lastAsked.current = asked;
    if (!active) return;
    let live = true, request = 0;
    // GRAYSON-NOT-RIGHT-001: only a new read for new inputs clears the card. The timed and on-return re-reads keep it on
    // screen until the answer comes, so an open THAT'S NOT RIGHT form isn't thrown away under his finger.
    const load = (clear: boolean) => { const current = ++request; if (clear) setCards([]); void getCoachCards(new Date(), variant).then((next) => { if (live && current === request) { try { const dismissed = readCoachSkips(); setCards(next); setSkips(dismissed); setError(false); } catch { setCards([]); setError(true); } } }, () => { if (live && current === request) { setCards([]); setError(true); } }); };
    load(clear);
    const visible = () => { if (document.visibilityState === "visible") load(false); };
    const timer = window.setInterval(() => load(false), 60_000);
    document.addEventListener("visibilitychange", visible);
    return () => { live = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", visible); };
  }, [active, refreshKey, retry, variant, asked]);
  if (!active) return null;
  if (error) return <div className="meta" role="status">Coach advice is unavailable. <button type="button" className="btn-secondary" onClick={() => setRetry((n) => n + 1)}>RETRY COACH</button></div>;
  const card = cards.find((c) => !skips.includes(c.key));
  if (!card) return null;
  return <section key={card.id} className="cc-panel" aria-label="One coach suggestion">
    <p className="tool-label">OPTIONAL COACH SUGGESTION</p><h3>{card.title}</h3><p>{card.evidence}</p>
    {/* GRAYSON C6.4: the rule and the dated facts; REVIEW SUGGESTION below is the way to the records. */}
    {/* GRAYSON-NOT-RIGHT-001: the card's id (kind and subject) stays the same as new sets are logged; its skip key doesn't. */}
    <WhyTraceDisclosure why={card.why} correct={{ surface: "COACH", key: card.id }} />
    {skipError && <p role="alert">Could not keep this skip on this phone. Try again.</p>}
    <p className="meta">Review first. Nothing is changed here.</p>
    <button type="button" className="btn-secondary" onClick={() => onOpen(card.destination)}>REVIEW SUGGESTION</button>{" "}
    <button type="button" className="btn-secondary" onClick={() => { try { skipCoachCard(card); setSkips(readCoachSkips()); setSkipError(false); } catch { setSkipError(true); } }}>SKIP</button>
  </section>;
}
