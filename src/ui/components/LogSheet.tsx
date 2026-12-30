import { useEffect, useRef, type ReactNode } from "react";
import "../foundation/foundation.css";
import "./logSheet.css";
import "./sheetFoundation.css";

/** One native modal node: updating a value or changing its contents never reopens it. */
export function LogSheet({ open, title, onClose, canClose, returnFocusTo, firstFocus, children }: {
  open: boolean; title: string; onClose: () => void; canClose?: () => boolean; returnFocusTo?: () => HTMLElement | null;
  /** A selector inside the body to focus first (it needs tabIndex -1 if it isn't a control); unset keeps the usual first control. */
  firstFocus?: string; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const originScroll = useRef(0);
  const close = () => { if (!canClose || canClose()) onClose(); };
  useEffect(() => {
    const element = dialog.current!;
    if (open) {
      originScroll.current = window.scrollY;
      trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      element.showModal();
    } else if (element.open) {
      element.close();
      const target = trigger.current;
      requestAnimationFrame(() => {
        const requested = returnFocusTo?.();
        if (requested?.isConnected && requested.getClientRects().length) {
          requested.focus();
        } else if (target?.isConnected && target.getClientRects().length) {
          target.focus({ preventScroll: true });
          window.scrollTo({ top: originScroll.current, behavior: "instant" });
        }
      });
    }
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      const body = dialog.current?.querySelector<HTMLElement>(".log-sheet__body");
      const chosen = firstFocus ? body?.querySelector<HTMLElement>(firstFocus) : null;
      if (chosen?.getClientRects().length) { chosen.focus({ preventScroll: true }); return; }
      const target = [...(body?.querySelectorAll<HTMLElement>('[aria-pressed="true"], input:not([type="checkbox"]), textarea, button') ?? [])].find((element) => element.getClientRects().length);
      if (target?.getClientRects().length) target.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, title]);
  useEffect(() => () => { dialog.current?.close(); }, []);
  return <dialog onKeyDown={(event) => {
    if (event.key !== "Tab") return;
    const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]')].filter(element => element.getClientRects().length);
    const first = controls[0]; const last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first && last) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last && first) { event.preventDefault(); first.focus(); }
  }} ref={dialog} className="bf log-sheet" aria-label={title} onCancel={(event) => { event.preventDefault(); close(); }}>
    <header className="log-sheet__header"><span className="bf-slashes log-sheet__slashes" aria-hidden="true">///</span><h2>{title}</h2><button type="button" className="btn-secondary" disabled={canClose ? !canClose() : false} onClick={close}>CLOSE</button></header>
    <div className="log-sheet__body">{children}</div>
  </dialog>;
}
