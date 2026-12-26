import type { WhyTrace } from "../../domain/intelligence/types";
import { WhyDisclosure } from "./WhyDisclosure";
import { NotRight, type WhyCorrectable } from "./NotRight";
import "./whyTrace.css";

/**
 * GRAYSON C6.4 ("Why am I seeing this?" everywhere): one disclosure for every Delta line, coach card and advisory
 * note: the rule that produced it and the facts it read. Native <details> through WhyDisclosure (DEPTH-001), so it
 * is instant, closed by default and fully readable by a screen reader. An optional action opens the records.
 */
export function WhyTraceDisclosure({ why, records, correct }: { why: WhyTrace; records?: { label: string; onOpen: () => void } | undefined;
  /** GRAYSON-NOT-RIGHT-001: where this Why sits, so THAT'S NOT RIGHT can keep his correction for it. */
  correct?: WhyCorrectable | undefined }) {
  return (
    <WhyDisclosure summary="WHY THIS?" className="why--trace">
      <WhyTraceBody why={why} records={records} correct={correct} />
    </WhyDisclosure>
  );
}

/** The same content without its own disclosure, for a surface that already sits behind one (ADVISORY's WHY). */
export function WhyTraceBody({ why, records, correct }: { why: WhyTrace; records?: { label: string; onOpen: () => void } | undefined; correct?: WhyCorrectable | undefined }) {
  return (
    <div className="why-trace" data-why-trace>
      <p className="why-trace__rule"><span className="why-trace__key">RULE</span> <span>{why.rule}</span></p>
      {why.facts.length > 0 && (
        <dl className="why-trace__facts">
          {why.facts.map((fact) => (
            <div className="why-trace__fact" key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {records && <button type="button" className="btn-secondary why-trace__records" onClick={records.onOpen}>{records.label}</button>}
      {/* Keyed to its Why, so an open form never carries over to another Why that takes its place. */}
      {correct && <NotRight key={`${correct.surface}:${correct.key}`} why={why} correct={correct} />}
    </div>
  );
}
