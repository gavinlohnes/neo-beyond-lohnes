# GRAYSON-DELTA-READS-001 addendum — a sensitive-data class for slice A

- **Authorization:** owner approval, 2026-12-22. This addendum extends the approved GRAYSON-DELTA-READS-001 slice A.
  It changes no default from that brief. Merging this addendum approves the rules below.
- **Lane: PROTECTED** (privacy, Delta's context). Same PR as slice A, or a follow-up PR on top of it. Independent
  exact-head review, green CI; the owner merges.
- **Starting commit:** `origin/master` `710d57c` or later. Re-fetch before starting.
- **Builder:** slice A's builder, as named in GRAYSON-DELTA-READS-001 (a Duet builder from 2027-01-04, owner pick
  2026-12-22). Same branch, `claude/grayson-delta-reads-001-a`. One builder for both.
- **Not before:** 2027-01-04, superseded by owner approval on 2026-12-23: build slice A now, one Duet builder, merge on
  the owner's call. The Dec 28 dry run and Dec 30 demo keep today's defaults, since nothing changes until a row is changed.

## Objective and benefit
Slice A gives every kind of record Delta reads a row and a state. Later record kinds will hold more private
self-reported data. They need one rule that holds everywhere data can leave the app, so that a new kind can never
reach an automatic run, the home-screen widget or a Delta tool by accident. This addendum adds that rule now, while
nothing uses it, so later briefs only have to set a flag.

## Rules (approved when the owner merges this addendum)
1. **Flag:** each registry row in `domain/deltaReads.ts` gets `sensitive: boolean`. Every row that exists today is
   `false`, so Delta's context stays byte-for-byte what master builds (slice A's guard test still applies).
2. **Default:** a row with `sensitive: true` defaults to **Never**. The owner can open it to **When I include
   personal** later. "Always" is not offered for a sensitive row.
3. **Automatic runs:** the TODAY brief, the weekly review and any other automatic Delta run never read a sensitive
   row, whatever its state. The brief text handed to Health Bridge (the widget) therefore never contains sensitive
   data.
4. **Tools:** `search_records`, `get_days` and every other Delta tool that reads records skip record and event types owned by a
   sensitive row, whatever its state, unless the conversation's personal switch is on and the row is set to When I
   include personal.
5. **No visible row yet:** no sensitive row ships in this PR. The page shows nothing new from this addendum.
6. **Record search today:** read from master `710d57c`, `searchRecords` scans every event payload and skips only
   memory, mission, shot-log, drink and routine-step events, with no personal-switch check. So decision-journal and
   quit-tracker events come back with personal off. Slice A's rule 5 must gate them: quit-tracker events through the
   Quit tracker row; decision-journal events through a row the builder names. If no row matches, or the row's
   default would change what Delta gets today, use the parent brief's stop rule and ask the owner. A test proves
   the gate with personal on and off.

## Reuse
- **REUSE:** slice A's registry, three states and read gate; the existing automatic-run path in `operatorContext.ts`; the existing tool filter in `alfredSearch.ts`.
- **OWN:** one boolean per registry row and the rule that a sensitive row never reaches automatic runs or tools.
- **BUILD FROM SCRATCH:** none.

## Scope
`domain/deltaReads.ts` (flag, default rule), `operatorContext.ts` (automatic-run filter), `alfredSearch.ts` and the
record-reading tools (type filter), the automatic brief writer (`buildAlfredContext`, a test only), tests.

## Tests
- With no setting saved, conversation, automatic and local context are byte-for-byte master (slice A's test).
- A test-only sensitive row: defaults to Never; cannot be set to Always; never appears in an automatic run even when
  set to When I include personal; never appears in `search_records` results unless personal is on and its state
  allows it, nor in `get_days`; never reaches the saved TODAY brief, tested through the automatic context that
  writes it (through `buildAlfredContext`, which sets the automatic purpose itself), since `buildBridgePlan` only trims the brief it is
  handed.
- A test fails if a sensitive row is added without a default of Never.
- Fixtures are invented placeholders only. No real backup or real values.

## Excluded
Any new record kind, screen or field. Any change to existing rows' defaults. Drive or phone-backup changes (slice B and
later briefs).

## Acceptance
- Slice A's phone check, unchanged.
- The PR shows the sensitive-row tests passing and answers rule 6.

## Stop and ask the owner if
- An automatic run or a tool reads records without going through the registry and can't be filtered the same way.
