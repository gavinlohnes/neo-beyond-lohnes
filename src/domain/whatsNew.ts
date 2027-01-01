/**
 * GRAYSON-WHATS-NEW-001 (Gavin, 2026-12-28: "Add both"): what changed for him, in plain words. Builders add one entry
 * with each merge that changes what he sees or does; user-facing lines only, newest first. An entry's id only grows.
 */
export interface WhatsNewEntry {
  /** Grows with every entry; the card shows the entries above the last one he dismissed on this phone. */
  id: number;
  /** The day it merged in his time (Central), YYYY-MM-DD. */
  date: string;
  lines: readonly string[];
}

export const WHATS_NEW: readonly WhatsNewEntry[] = [
  {
    id: 25, date: "2027-01-01",
    lines: [
      "Log caffeine in one tap: LOG › CAFFEINE ›, then your drink. Pick when, like water. Add, rename, reorder or remove drinks; a switch hides it.",
      "ROUTE's caffeine card lists tonight's drinks, with REMOVE and UNDO, and says when one came after your cut-off. It only records; your cut-off never moves.",
    ],
  },
  {
    id: 24, date: "2027-01-01",
    lines: [
      "After you make the same fix three times, MORE › Your numbers may suggest changing the number behind it. It lists your fixes.",
      "It covers AFTER SHIFT times you moved, full workouts when TRAIN offered a shorter one, and your rest timers. It changes only on your tap, with UNDO.",
    ],
  },
  {
    id: 23, date: "2027-01-01",
    lines: [
      "Home jobs can count from WHEN I DO IT: change the filter late, and the next one counts from that day. Set it on a new job or with EDIT.",
      "REST UNTIL holds a repeating home job until spring, fall or a day you pick. It's next due on its first repeat date from then, with UNDO.",
      "Last done on a Home job now goes by your own day, which turns over at 16:30, so it can read one day earlier.",
    ],
  },
  {
    id: 22, date: "2026-12-30",
    lines: [
      "After a check-in, MESSAGES on TODAY gives plain facts: your sleep, energy and stress against your own usual. A step under it is always optional.",
      "HOW TO on TRAIN has pictures of most moves, and SWAP and ADD EXERCISE show small ones. Each loads online once, then stays on your phone.",
    ],
  },
  {
    id: 21, date: "2027-01-01",
    lines: [
      "Tell Delta a check-in answer was wrong (\"my stress was a 2, not a 4\"). The card changes only what you named; CONFIRM saves it, with UNDO.",
      "Or a workout set: \"my last bench set was 6 reps, not 5\", take one out, or add one you forgot. It's TRAIN's own set fix, with UNDO.",
      "If you change an entry again after Delta's fix, that fix's UNDO leaves your newer value and says so.",
    ],
  },
  {
    id: 20, date: "2027-01-01",
    lines: [
      "Tell Delta a sleep or a weigh-in was wrong (\"I slept 6 and a half, not 7\", \"Tuesday's weight was 182.4\") and it shows a card with before and after.",
      "CONFIRM saves it as your correction, with UNDO. Delta now reaches back 7 lived days for meals, water, protein, sleep and weight.",
    ],
  },
  {
    id: 19, date: "2027-01-01",
    lines: [
      "TODAY: above tonight's plan, one heads-up when the next week has two short sleeps before a run, something due on a work night, or a workout with no room.",
      "Tap it for the records behind it. GOT IT closes that one.",
    ],
  },
  {
    id: 18, date: "2027-01-01",
    lines: [
      "WEEK IN REVIEW: PLAN FOR IT under a Delta notice puts that line in your 16:30 briefings for the week ahead. TAKE IT OFF or UNDO removes it.",
    ],
  },
  {
    id: 17, date: "2027-01-01",
    lines: [
      "Out late? THE NIGHT says how many minutes after the scheduled end, and MOVE SLEEP moves tonight's planned sleep by that much, with UNDO.",
      "The shift bar on TODAY now runs to when you really got out.",
    ],
  },
  {
    id: 16, date: "2027-01-01",
    lines: [
      "YOU › Memory is now What Delta knows: your standing orders, memories, the learnings you kept, and your corrections, each with its fix buttons.",
      "Each line says whether Delta reads it. Under a Delta answer, a Used line names the memories, orders and learnings it cited; tap one to open it.",
    ],
  },
  {
    id: 15, date: "2027-01-01",
    lines: [
      "YOU › Nights: every work night of the last 8 weeks, in and out, how you named it, and the sleep after, with one pattern line on top.",
      "The weekly review's NIGHTS row adds that 8-week line and opens the page.",
    ],
  },
  {
    id: 14, date: "2026-12-30",
    lines: [
      "Tonight's plan drafts from your own nights: with 3 or more like tonight saved (same kind, same place in the run), it uses your usual times.",
      "Tap the source line to see which nights it used. Fewer than 3: the defaults stay, and it says how many are saved.",
    ],
  },
  {
    id: 13, date: "2026-12-30",
    lines: [
      "Standing orders: a direction or constraint in YOU › Life › Memory can cover work nights or nights off and end on a date.",
      "Tonight's plan draft follows orders like \"No lifting after 04:00\" and marks the block \"per your order\". Your own edit always wins.",
    ],
  },
  {
    id: 12, date: "2026-12-30",
    lines: [
      "Goal range: MORE › TARGETS takes an optional low end under your goal weight. Leave it blank to keep one number.",
      "WEEK IN REVIEW's GOAL row then shows the range and how many weigh-ins sat inside it.",
    ],
  },
  {
    id: 11, date: "2026-12-30",
    lines: [
      "YOU › Review opens on WEEK IN REVIEW: the week night by night, your goal weight, nights, sleep, training and protein beside last week.",
      "Then what Delta noticed, the week ahead, and START WEEKLY INTERVIEW. INSIDE and MORE THIS WEEK keep everything that was there.",
    ],
  },
  {
    id: 10, date: "2026-12-28",
    lines: [
      "Tonight's plan: times are typed in 24 hours, like the rest of the card, and asking Delta to add a block keeps the ones already there.",
    ],
  },
  {
    id: 9, date: "2026-12-28",
    lines: [
      "Weekly review: DELTA NOTICED lists up to three plain facts about the week's nights, like sleep after the nights you called busy.",
      "Patterns, not causes: no scores, and nothing shows until there are at least two nights each way.",
    ],
  },
  {
    id: 8, date: "2026-12-28",
    lines: [
      "New alert, off until you turn it on: Shift ending, 15 minutes before the shift ends, to tap WORK ENDED or STAYING LATE.",
      "Turn it on in MORE › Key-moment alerts. It never pushes out a task or shot reminder.",
    ],
  },
  {
    id: 7, date: "2026-12-28",
    lines: [
      "THE NIGHT: WORK ENDED opens your night against tonight's plan, in plain facts, then START SHIFT DOWN and your sleep.",
      "Pick CALM, NORMAL or BUSY for the night if you want to. Nothing is picked for you, and UNDO takes it back.",
    ],
  },
  {
    id: 6, date: "2026-12-28",
    lines: [
      "PLAN MY NIGHT in Delta: say what you want tonight and Delta puts it around your shift and sleep. OPEN, change it, ADD TO MY NIGHT.",
      "Tonight's plan shows on the day bar at the top of TODAY.",
    ],
  },
  {
    id: 5, date: "2026-12-27",
    lines: [
      "Friction: hold +LOG and tap Friction to note what got in your way, in a few words. It stays on this phone and in your backup.",
      "YOU › Friction lists them, with COPY ALL to send to the builders and REMOVE with UNDO.",
    ],
  },
  {
    id: 4, date: "2026-12-27",
    lines: [
      "PLAN TONIGHT on TODAY: a draft of tonight from your shift, sleep and workout. Change anything, then ADD TO MY NIGHT.",
      "Nothing can be planned inside your sleep.",
    ],
  },
  {
    id: 3, date: "2026-12-27",
    lines: [
      "Mood is optional in the check-in. Leave it blank and nothing guesses it.",
      "Gentler wording on the check-in reminder, the daily note and the weekly interview.",
    ],
  },
  {
    id: 2, date: "2026-12-27",
    lines: ["Your shift starts and ends by your schedule when you forget to tap. FIX it if it was different."],
  },
  {
    id: 1, date: "2026-12-28",
    lines: ["What's new shows here after an update. CLOSE hides it until the next one."],
  },
];

/** The entries he hasn't dismissed: all above `seen`; with no usable marker (malformed or unreadable), only the newest. */
export function unseenWhatsNew(seen: number | null, entries: readonly WhatsNewEntry[] = WHATS_NEW): WhatsNewEntry[] {
  const sorted = [...entries].sort((a, b) => b.id - a.id);
  if (seen === null) return sorted.slice(0, 1);
  return sorted.filter((e) => e.id > seen);
}

export const newestWhatsNewId = (entries: readonly WhatsNewEntry[] = WHATS_NEW): number => Math.max(0, ...entries.map((e) => e.id));
