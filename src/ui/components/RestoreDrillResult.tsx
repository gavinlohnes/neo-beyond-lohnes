import type { RestoreDrillResult } from "../../application/autoBackupQueries";
import { describeRestoreDrill, describeRestoreDrillDetails } from "./restoreCheckCopy";
import "./restoreDrill.css";

/**
 * GRAYSON-RESTORE-DRILL-001: TRY A FULL RESTORE's result, one line that says it passed or which area failed, with the
 * technical detail and each area's count behind Details.
 */
export function RestoreDrillResultView({ result }: { result: RestoreDrillResult }) {
  return (
    <div className="restore-drill" role="status">
      <p className="meta restore-drill__line">{describeRestoreDrill(result)}</p>
      <details className="restore-drill__details">
        <summary>Details</summary>
        <ul>
          {describeRestoreDrillDetails(result).map((line, i) => <li key={i}>{line}</li>)}
        </ul>
      </details>
    </div>
  );
}
