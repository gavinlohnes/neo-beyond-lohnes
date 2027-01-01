import { WholePicture, type WholePictureDestination } from "./WholePicture";
import { WeekInReview } from "./WeekInReview";
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { WeeklyDashboard } from "./WeeklyDashboard";
import { WeeklyFocusSoFar } from "./WeeklyFocusSoFar";
import { ReviewAnswers } from "./ReviewAnswers";
import { describeError } from "../../errorMessage";
import { getRecommendationLedger, type LedgerDay } from "../../../application/reviewQueries";
import { describeLedgerDecision, describeLedgerDisposition, describeLedgerRating } from "./reviewCopy";
import { PersonalUnderstanding, type UnderstandingFocus, type UnderstandingSource } from "./PersonalUnderstanding";

/** REVIEW-001: read-only question hub; the Recommendations section keeps the original ledger contract. */
/** PERF-001: memo, so MORE's other views don't re-render this hidden, heavy screen (see MoreScreen's reviewHandlers). */
export const ReviewScreen = memo(function ReviewScreen({ active = true, onOpenHistory, onOpenUnderstandingSource, destination, onDestinationConsumed, understandingFocus = null, onOpenDailyNote, onOpenWeeklyInterview, onOpenNights, monthlyRequest = 0 }: { monthlyRequest?: number; onOpenNights?: (() => void) | undefined; onOpenDailyNote?: (() => void) | undefined; onOpenWeeklyInterview?: (() => void) | undefined; active?: boolean; onOpenHistory?: ((id: string) => void) | undefined; onOpenUnderstandingSource?: ((source: UnderstandingSource) => void) | undefined; destination?: { key: number; view: WholePictureDestination } | null; onDestinationConsumed?: (key: number) => void; understandingFocus?: UnderstandingFocus | null } = {}) {
  const monthlyRef = useRef<HTMLDetailsElement>(null);
  // GRAYSON-WEEKLY-REVIEW-V2-001: INSIDE starts closed under WEEK IN REVIEW; a link into it (a focus or a destination) opens it.
  const insideRef = useRef<HTMLDetailsElement>(null);
  const openDetails = (ref: React.RefObject<HTMLDetailsElement | null>) => {
    const details = ref.current;
    if (!details) return;
    details.open = true;
    details.querySelector("summary")?.focus({ preventScroll: true });
    details.scrollIntoView({ block: "start" });
  };
  // Review of #1110 (1): a layout effect, so INSIDE is open before PERSONAL UNDERSTANDING's own focus effect scrolls to
  // itself (a parent's passive effect runs after its children's, when that scroll had already done nothing).
  useLayoutEffect(() => { if (insideRef.current && (understandingFocus || destination)) insideRef.current.open = true; }, [understandingFocus, destination]);
  // Review of #1110 (1, 2): WEEK IN REVIEW loads after these links land and grows above INSIDE, pushing the section off
  // screen, and WHOLE PICTURE's tab takes focus without scrolling. So the link's section is kept here and scrolled to
  // again once the week has drawn (or at once, if it already has).
  const landing = useRef<string | null>(null);
  // Each link lands once (PersonalUnderstanding's rule from #480): coming back to REVIEW keeps where he was.
  const landed = useRef<string | null>(null);
  const weekDrawn = useRef(false);
  const land = () => {
    const at = landing.current;
    if (!at || !weekDrawn.current) return;
    landing.current = null;
    requestAnimationFrame(() => insideRef.current?.querySelector(at)?.scrollIntoView?.({ block: "start" }));
  };
  useEffect(() => {
    if (!active || !(understandingFocus || destination)) return;
    const key = understandingFocus ? `focus:${understandingFocus.key}` : `destination:${destination!.key}`;
    if (landed.current === key) return;
    landed.current = key;
    landing.current = understandingFocus ? ".personal-understanding" : ".picture-inside__whole";
    land();
  }, [active, understandingFocus?.key, destination?.key]);
  useEffect(() => {
    if (!active || !monthlyRequest || !monthlyRef.current) return;
    const details = monthlyRef.current;
    details.open = true;
    const control = details.querySelector("summary");
    control?.focus({ preventScroll: true });
    details.scrollIntoView({ block: "start" });
  }, [monthlyRequest]);
  const [days, setDays] = useState<LedgerDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [readError, setReadError] = useState<string | null>(null);
  const mounted = useRef(true);
  const revision = useRef(0);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    mounted.current = true;
    if (active) void refresh();
    return () => { mounted.current = false; revision.current++; };
  }, [active]);

  async function refresh() {
    const request = ++revision.current;
    setLoading(true);
    setReadError(null);
    try {
      const nextDays = await getRecommendationLedger();
      if (mounted.current && request === revision.current) setDays(nextDays);
    } catch (error) {
      if (mounted.current && request === revision.current) setReadError(describeError(error, "Could not read the recommendation ledger."));
    } finally {
      if (mounted.current && request === revision.current) setLoading(false);
    }
  }

  return (
    <div className="screen picture-review">
      {/* ONE-LOOK-002: the head is a command bar; its title stays this screen's visible h1. */}
      <header className="bf bf-bar review-bar">
        <div className="bf-bar__id">
          <div className="review-bar__eyebrow"><span className="bf-slashes" aria-hidden="true">///</span><h1 className="bf-bar__eyebrow">YOU // REVIEW</h1></div>
          <p className="bf-bar__day"><span className="bf-bar__date">{new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toUpperCase()}</span></p>
        </div>
      </header>
      <WeekInReview active={active} onOpenDay={onOpenHistory} onOpenNights={onOpenNights} onOpenInterview={onOpenWeeklyInterview} onOpenInside={() => openDetails(insideRef)} onOpenMore={() => openDetails(monthlyRef)} onDrawn={() => { weekDrawn.current = true; land(); }} />
      <details ref={insideRef} className="picture-legacy picture-inside"><summary>Inside</summary>
      <WeeklyFocusSoFar active={active} />
      <PersonalUnderstanding active={active} onOpenHistory={onOpenHistory} onOpenSource={onOpenUnderstandingSource} focus={understandingFocus} onOpenDailyNote={onOpenDailyNote} onOpenWeeklyInterview={onOpenWeeklyInterview} />
      <div className="picture-inside__whole"><WholePicture active={active} onOpenHistory={onOpenHistory} {...(destination === undefined ? {} : { destination })} {...(onDestinationConsumed ? { onDestinationConsumed } : {})} /></div>
      </details>
      <details ref={monthlyRef} className="picture-legacy"><summary>Weekly, monthly & detailed reviews</summary>
      <WeeklyDashboard monthlyRequest={monthlyRequest} active={active} onOpenHistory={onOpenHistory} />
      <ReviewAnswers active={active} onOpenHistory={onOpenHistory} />
      <h2 className="tool-label">RECOMMENDATIONS</h2>
      <p className="card-body" style={{ marginBottom: 16 }}>
        What BEYOND recommended, what you decided, and how you rated it — read-only. For the
        complete raw event log, see HISTORY.
      </p>

      {loading && <p className="empty-state" role="status">Loading…</p>}
      {readError && <div><p role="alert">{readError} The ledger is unavailable, not empty.</p><button type="button" className="btn-secondary" onClick={() => void refresh()}>RETRY REVIEW</button></div>}
      {!loading && !readError && days.length === 0 && (
        <p className="empty-state">
          No recommendations yet. This fills in as BEYOND recommends things and you decide on them.
        </p>
      )}

      {days.map(({ day, entries }) => {
        const isOpen = expanded[day.id] ?? false;
        return (
          <div className="card" key={day.id}>
            <div
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }}
              onClick={() => setExpanded((prev) => ({ ...prev, [day.id]: !isOpen }))}
            >
              <div>
                <p className="card-title" style={{ marginBottom: 2 }}>
                  {new Date(day.startedAt).toLocaleDateString(undefined, {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </p>
                <p className="meta">
                  {entries.length} {entries.length === 1 ? "recommendation" : "recommendations"}
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary"
                style={{ width: "auto", padding: "8px 14px" }}
                onClick={(e) => {
                  e.stopPropagation();
                  setExpanded((prev) => ({ ...prev, [day.id]: !isOpen }));
                }}
              >
                {isOpen ? "HIDE" : "SHOW"}
              </button>
            </div>

            {isOpen && (
              <div style={{ marginTop: 12, borderTop: "1px solid var(--border-subtle)", paddingTop: 12 }}>
                {entries.map(({ recommendation, decision, rating, disposition }) => (
                  <div key={recommendation.id} style={{ padding: "6px 0" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <span className="card-body" style={{ margin: 0 }}>{recommendation.title}</span>
                      <span className="meta" style={{ whiteSpace: "nowrap" }}>
                        {new Date(recommendation.issuedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}
                      </span>
                    </div>
                    <p className="meta" style={{ marginTop: 2 }}>
                      {describeLedgerDecision(decision)} · {describeLedgerRating(rating)} · {describeLedgerDisposition(disposition)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      </details>
    </div>
  );
});
