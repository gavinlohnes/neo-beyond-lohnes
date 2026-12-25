import { LogSheet } from "./LogSheet";
import "./welcomeSheet.css";

/**
 * GRAYSON-TAP-FIXES-001 (row D1b): one screen on what the app is for and what each tab holds. The five
 * tab lines are GRAYSON-NAV-MAP-001's approved "The five tabs", word for word. It names no app (queued
 * follow-up 5); the chat button is called by the label it carries on screen.
 */
export const WELCOME_TAB_LINES: readonly (readonly [string, string])[] = [
  ["TODAY", "Your day, shift, check-in and next action."],
  ["FUEL", "Food and water, saved meals, meal plans, eating window and what goes into your targets."],
  ["+LOG", "Record a meal, water, sleep, weight, a note, an urge, a shot when enabled, or jump to a workout set."],
  ["TRAIN", "Start or resume a workout, manage routines, find exercises, and review lifts and workout history."],
  ["YOU", "Weight and health history, Shot log, Weekly check-in, plans and notes. Targets, settings and backup are at the bottom."],
];

export function WelcomeSheet({ open, onClose, onPlaceToStart, returnFocusTo }: {
  open: boolean; onClose: () => void; onPlaceToStart: () => void; returnFocusTo?: () => HTMLElement | null;
}) {
  return <LogSheet open={open} title="WELCOME" onClose={onClose} {...(returnFocusTo ? { returnFocusTo } : {})}>
    {open && <div className="welcome-sheet">
      <p className="welcome-sheet__lead">Your day, food, training and records in one place, built around your shifts.</p>
      <ul className="welcome-sheet__tabs" aria-label="The five tabs">
        {WELCOME_TAB_LINES.map(([tab, line]) => <li key={tab}><strong>{tab}</strong> {line}</li>)}
      </ul>
      <p>The speech button at the top, <strong>Ask Alfred</strong>, answers questions and can log things for you.</p>
      <p>Everything can be edited, and changes show Undo.</p>
      <div className="welcome-sheet__actions">
        <button type="button" className="btn-secondary" onClick={onPlaceToStart}>A place to start</button>
        {/* A7 (polish audit): the sheet opens over TODAY, whose START DAY is the one red, so Got it is outlined. */}
        <button type="button" className="btn-secondary" onClick={onClose}>Got it</button>
      </div>
    </div>}
  </LogSheet>;
}
