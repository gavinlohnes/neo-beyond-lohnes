# GRAYSON-DELTA-FIX-001 — Delta gets dates right and keeps the conversation when a request fails

- **Authorization:** Gavin, 2026-11-29 20:02 CT, with a screenshot of the Alfred sheet:
  > "I just want to make you aware. Delta is not working as well as I'd like it to."

  and at 20:04 CT, answering the plan to fix dates and lost context before 1.0 and leave calendar writing for 1.1:
  > "Brief it after TRAIN"

  and at 2026-11-29 21:34 CT, on one more persona rule from the Grok Round 4 AI-coach research
  (`grayson/research/ROUND-4-AICOACH-triage.md` in the planning project's files, rows C10 and 5):
  > "Add the rule"

  That rule is the last bullet of 1D. **Merging this brief approves the defaults below.** His standing rule still
  holds: **"I should be able to edit and tweak or correct everything in this app."**
- **Lane: PROTECTED.** Item 2B changes when model history is kept across outside record changes, which
  [OPERATOR-CONTEXT-002A](OPERATOR-CONTEXT-002A.md) settled ("outside operational changes start fresh model history"),
  and item 1 changes the `NOW:` line of the shared context projection (`src/application/operatorContext.ts`). Both are
  context contracts. No Dexie version, event, Engine or recommendation change. Personal-context resets stay exactly as
  they are (privacy). Every card still waits for his SAVE; ALFRED-ACT-001's at-once logs are unchanged. **Gavin merges**,
  after green CI and a fresh-context reviewer's exact-head PASS posted on the PR. If the build seems to need a stored
  table, a new event or a Dexie version, stop and ask Gavin.
- **Starting commit:** brief written against `4d69c17` (master after #769, the LAYOUT-002 brief). **Do not start until
  GRAYSON-TRAIN-LAYOUT-002 (X7) has merged.** Then re-fetch `origin/master` and record the exact start SHA in the PR.
- **Builder:** Codex. Branch `codex/grayson-delta-fix-001`. **Reviewer:** a fresh-context reviewer, not the builder.
  **One builder at a time** (Gavin, Nov 27: "one at a time").
- **Order:** inside Launch 1.0, right after X7 (target: merged and phone-checked by Fri Dec 4). FUEL's main button is
  "Tell Delta what you ate", so a Delta that trips on dates or forgets the last message hurts the launch. The builder adds
  it as row **X8** to the Launch 1.0 table in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md) in its PR.

## What happened (Sun Nov 29, 20:02 CT, Alfred sheet)

1. He: "Add Sleep Doctor appointment for 0845 in Peoria to my calendar."
2. Alfred: "I can add this as a BEYOND reminder, but I don't have a date for the appointment. Which day is it? …"
3. He replied about tomorrow. That send failed. The sheet showed "That request didn't go through. Your next message
   starts a fresh conversation; Alfred won't see the exchange above."
4. He sent it again ("You don't have a date, even if I say to add it to tomorrow?"). Alfred: "Tomorrow is Mon, Nov 30 …
   I don't have the earlier message in this chat, so what's the reminder for, and do you want a time on it?"

Three problems: Alfred asked for a day it could have defaulted; a failed send wiped what Alfred knew; and it can't
write to Google Calendar (out of scope here, see the end).

## Why each happens (master `4d69c17`)

**Dates.**
- `operatorContext.ts` line ~178 gives the model `NOW: ${now.toLocaleString("en-US")} (local time).`, which reads
  "11/29/2026, 8:02:00 PM": no weekday, no ISO date, no time zone, and a 12-hour clock while the persona asks for 24-hour
  times. Haiku has to work out the weekday and "tomorrow" itself.
- The persona in `src/application/alfred/alfredClient.ts` (`PERSONA`, ~lines 23-46) says "If one part is unclear (…
  what time, which task or day) … ask one short question about that part only; never guess it" and "Never invent
  numbers, dates or events." Nothing says a time with no day means its next occurrence, so asking is the obedient answer.
- The only night-shift date rule is "a night shift's 'tonight' is the date the shift starts" (~line 44). Nothing covers
  "tomorrow" or "today" said after midnight on a work night, and the free helper's `oneDate()`
  (`src/application/helper/freeHelper.ts` ~line 72) uses chrono's calendar "tomorrow", so the two can disagree.
- `add_reminder` (`alfredTools.ts` ~252) accepts any real date, including one already past.

**Lost context.**
- `AlfredSession.send()` (`alfredClient.ts` ~91-160) pushes his message onto `this.messages` and clears
  `openToolUses` / `pendingReads` before the request. If a call throws partway (network, a 5xx, a rate limit, or
  `CONTEXT_CHANGED` from `assertFresh()` between rounds), the history is left half-written.
- So `sendToAlfred()` in `src/ui/components/AlfredSheet.tsx` (~230-237) throws the whole session away
  (`session.current = null`), shows the "fresh conversation" notice, and puts his words back in the box. The next send
  builds a new session with no history. That is exactly the screenshot.
- Separately, when any outside record changes between two messages (a Garmin sync moving today's steps, a reminder
  alert, a log from another screen), `sendToAlfred()` (~206-218) compares `recordVersion` and starts a fresh model
  conversation ("Current records changed…"). Because `recordVersion` includes every record's revision, this happens often
  in a normal evening, and a retry after a `CONTEXT_CHANGED` failure always lands here, so even a perfect retry would
  still forget.

The cause of Sunday's failure itself is not recorded: the error line under the box isn't in the screenshot. Fix the
behaviour for every failure; don't guess one.

## Recommended defaults (approved when Gavin merges this brief)

### 1. Dates: resolve, say it, don't ask

**1A. One resolver, used by Alfred and the free helper.** Add a pure function in `src/domain/` (no I/O, unit tested)
that turns day words into a calendar date from `now`, the phone's time zone, and the current lived day's start:
"today", "tonight", "tomorrow", "the day after tomorrow", weekday names ("Monday" = the next Monday, never today; "this
Monday" the same; "next Monday" = the Monday after that), and "in N days". The free helper's `oneDate()` applies it to
those words after chrono, so "remind me tomorrow…" gives the same date whichever path answers.

**1B. After midnight on a work night** (the lived day started yesterday and hasn't rolled over yet), day words count from
the lived day, the way he talks before he has slept: at 02:00 Tuesday on Monday's night shift, "today" is Monday's lived
day, "tomorrow" is Tuesday, "tonight" is tonight's shift start date (Tuesday). Outside that window, plain calendar days.
- **Editable:** one setting in the Alfred sheet's Limits area, "After midnight, 'tomorrow' means": **the day after I
  sleep** (default, the rule above) · **the next calendar day**. Stored in localStorage like `SPEAK`; no Dexie change.

**1C. Give the model the answer, not the arithmetic.** Replace the `NOW:` line with one that states it plainly, from
1A, for example:
`NOW: Sun 2026-11-29 20:02 (America/Chicago). Lived day: Sun 2026-11-29. Day words: today = Sun 2026-11-29, tonight =
Sun 2026-11-29, tomorrow = Mon 2026-11-30. Next 7 days: Mon 2026-11-30, Tue 2026-12-01, …`
24-hour times, weekday on every date. This changes text only; `recordVersion` must not change because of it (keep the
clock out of the version, as now).

**1D. Persona rules** (`PERSONA`, replace the conflicting lines, keep everything else):
- Day words resolve from the NOW line's table. Never ask which day when he used a day word.
- A reminder or appointment with a time but no day is the **next** time that clock time comes round, from now (at
  20:02, "08:45" is tomorrow 08:45; at 06:30, it is today 08:45). Propose it and say the date in the reply, e.g. "Mon,
  Nov 30 at 08:45. Say another day if that's wrong." Ask only when there is no time and no day at all.
- Every reply that proposes a dated card names the weekday and date it resolved.
- "Never invent dates" stays for facts from the records; resolving his own day word is not inventing.
- **No question tail** (amendment, 2026-11-29): don't end a reply with a question unless the reply needs his answer
  to go on (a missing amount, which of two things he meant, a card he has to choose). No "Anything else?", "Want me
  to…?" or "How did that feel?" closers; a reply that has said what it needs to simply ends. Why: AI-coach users name
  "every message ends with a question" as what makes a coach exhausting, and his North Star is "know me increasingly
  well while asking increasingly little". This narrows when Delta asks; it never stops the one short question the
  rules above allow (an unclear part with no time and no day, or an unclear food or amount).

**1E. Guards.** `add_reminder` with a `due_date` before today's date (lived-day rule from 1B) goes back to Alfred as a
read result ("That date has passed; check the day with him") instead of becoming a card. The card shows the weekday:
`humanDate()` (`alfredTools.ts` ~93) gives e.g. "Mon, Nov 30", and the time when one is set ("Remind: Sleep Doctor ·
Mon, Nov 30 · 08:45").

**1F. Editable before SAVE.** The `add_reminder` card gets a small CHANGE control that opens a date and an optional time
field filled with Alfred's values (native inputs, 48 px targets), so a wrong day is a tap, not a new conversation. SAVE
uses what is shown. If a saved reminder's date and time can't already be changed where reminders live, say so in the PR
and add that control there too (reuse the existing editor if one exists).

**1G. The free helper catches the common wording.** Its reminder reader (`remind()`, `freeHelper.ts` ~176) also reads
"add … to my calendar", "put … on my calendar" and "appointment … at HH:MM / HHMM" as a reminder card (title in his
words, place kept in the note), using 1A–1D's rules. Free, offline, and the same card Alfred would make. Anything it
isn't sure of still goes to Alfred, as now.

### 2. Lost context: a failure keeps the conversation

**2A. A failed send rolls back instead of resetting.** In `AlfredSession.send()`, take a snapshot of `messages.length`,
`openToolUses` and `pendingReads` before pushing his message; on any throw, restore all three exactly and rethrow. The
session is then exactly as it was before the failed message, so it is safe to keep. In `sendToAlfred()`:
- Keep `session.current` on failure. Remove the "Your next message starts a fresh conversation" notice for this case.
- Keep his message on screen, marked "Didn't send" with the plain error from `describeAlfredError()` under it, and a
  **RETRY** button that sends the same words again (his words also stay editable in the box, as now). One tap on RETRY
  is the same as SEND: same route, same cap check, same guards.
- Usage already charged by a failed request still counts (as now).
- `CONTEXT_TOO_LARGE` is the one failure that still offers a fresh start, because a retry can't succeed; its message
  already says so. It offers a **START FRESH** button rather than resetting on its own.

**2B. Outside record changes refresh the records, not the memory.** When only operational records changed between
messages (`recordVersion` differs, `personalVersion` doesn't): keep the model history, call `updateContext()` with the
new records, and add one line to the start of his next user turn: `[BEYOND: records refreshed at HH:MM. Numbers quoted
in earlier turns may be out of date; use the BEYOND RECORDS above.]` Old cards keep their original guards, exactly as
now (an old day still can't gain a new card). This keeps OPERATOR-CONTEXT-002A's intent (old transcript numbers never
pass as current: the model is told, and the records it reads are fresh) while no longer forgetting what he said.
- When `assertFresh()` throws `CONTEXT_CHANGED` mid-send for an operational change only, roll back (2A), refresh, and
  retry that send **once** automatically. If it fails again, show RETRY as in 2A.
- **Personal context changes are untouched:** opting in or out, or a corrected or removed personal fact, still clears
  the exchange and starts a fresh model conversation with today's notice. That is a privacy guard, not a bug.

**2C. He decides when to start fresh.** Today the only ways to a fresh conversation are closing the sheet and the
personal-context toggle (`chooseContext()`, ~line 346). Add one small neutral **NEW CONVERSATION** button near the
cost line (not red; it starts nothing), which clears the exchange and the model history with the existing "Fresh
conversation. Earlier requests sent to Claude cannot be recalled." notice. No other path resets model history without
telling him, apart from the personal-context guard above and opening the sheet (unchanged in this brief).

## Leverage gate
**REUSE / OWN.** Reuses chrono-node (already a dependency) for parsing, `livedDayStartOf` / the lived-day queries for the
night window, the existing `AlfredSession`, `updateContext()`, `describeAlfredError()`, the Limits panel and localStorage
pattern for settings, and native date/time inputs. Owned code: one small pure date resolver and the rollback snapshot.
No new dependency, no new store.

## Out of scope (noted for 1.1)
- **Delta writes to Google Calendar.** Not new from scratch: `src/application/googleCalendar.ts` and
  [GCAL-SYNC-001](GCAL-SYNC-001.md) already write shifts and opt-in task dates to a "BEYOND" Google calendar, but due
  tasks go out as all-day events (`calendarExport.ts` ~64-68) and the time and place are dropped. The 1.1 brief would
  send a reminder with a time as a timed event (with its note as the location), on his confirm. Until then Alfred's
  "I can't write to an outside calendar" stays true and should add "your BEYOND reminder can sync to Google Calendar as
  a day item if calendar sync is on" only if that sync is connected (read from `readGoogleCalendarConnection()`). That
  sentence is optional in this PR; skip it if it adds risk.
- **Closing and reopening the sheet** still starts fresh (the `useEffect` on `open`, ~line 123). Keeping a recent
  conversation across a quick close is a 1.1 question for Gavin.

## Done when
- CI green on the exact head; a fresh-context reviewer's exact-head PASS posted on the PR.
- **Unit tests (resolver):** at Sun 20:02 "tomorrow" = Mon; at Tue 02:00 inside Monday's lived night shift "tomorrow" =
  Tue with the default and Wed with the other setting, "today" = Mon then Tue; "Monday" said on a Monday = next week;
  time-only "08:45" at 20:02 = tomorrow, at 06:30 = today; a time zone with a DST change week; New Year rollover.
- **Session tests** (fake client, no network): a throw at round 0, at round 2 after a read tool, and from `assertFresh`
  each leave `messages`, `openToolUses` and `pendingReads` exactly as before the send; the next send includes the
  earlier exchange. An operational change keeps history and adds the refresh line; a personal change still resets.
- **Persona test:** `PERSONA` contains the no-question-tail rule (1D, last bullet).
- **Browser tests:** the screenshot's journey replayed with a client that fails once: the message shows "Didn't send",
  RETRY succeeds, and the reply refers to the Sleep Doctor appointment without asking again. A reminder card shows
  "Mon, Nov 30 · 08:45", CHANGE edits it, SAVE saves what is shown. A past date never becomes a card. The night setting
  changes the date. The free helper turns "Add Sleep Doctor appointment for 0845 in Peoria to my calendar" into the same
  card offline. axe clean at 320/360/412.
- **360 px phone screenshots in the PR**, realistic synthetic data: a failed message with RETRY; the reply after RETRY;
  a reminder card with its date and time; CHANGE open; the night setting in Limits.
- No live model call is required for CI; if the builder makes one, it says so and what it cost.
- The PR description lists passed, failed, skipped and unrun checks, and that the phone check is still Gavin's.
