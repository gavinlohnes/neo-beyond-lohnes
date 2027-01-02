# GRAYSON-TALK-DELTA-001 — Talk to Delta, week 1: Sonnet for talks, a $20 cap, the key locked down

- **Authorization:** Gavin, 2027-01-02 (main channel): "I just want to make a really gigantic leap forward with
  beyond" and "I'd be willing to spend $20 a month on it for now"; then (beyond-research, 12:30Z): **"Let's get it up
  and running properly today. I'd like delta to work well and function like an AI companion like red Vs blue."**
  Block 2 plan row T1 ("Talk to Delta, the headline row", score 92.5, P1, Lane B). Backlog R9 (page security policy)
  folds into part B. The companion voice is its own brief, [GRAYSON-DELTA-COMPANION-001](GRAYSON-DELTA-COMPANION-001.md).
- **Model pick (beyond-research, within his $20):** talks run on **Claude Sonnet 5.6** by default, switchable to
  Haiku 5.5 in one tap (Limits). TODAY's brief, the weekly review and the label reader stay on Haiku 5.5. THINK HARDER
  stays on Opus 5.5. Gavin can overrule with one word ("Haiku"); the setting makes that a tap, not a PR.
- **Lane: PROTECTED** (Delta's model and spend, and a page-wide security policy). Reversible: every part is a setting
  or a file revert. Nothing changes a command, an event, the schema, a backup's format or the Engine. Under Gavin's
  2026-12-25 "Merge with out me" and the 2026-12-26 charter, the builder merges after an **independent exact-head
  PASS and green CI**. The $20 figure is his own; raising it is his call, never the builder's.
- **Starting commit:** fresh `origin/master` (checked at `b10e3ed`, 2027-01-02). Re-fetch before starting.
- **Builders, two PRs that share no file:**
  - **Part A** (model, cap, spend line, append-only talk): Claude Code, **"Project GRAYSON TRAIN builder"** (the Night
    Loop builder, which knows Delta's files). After its open #1130 merges or closes (that PR adds a line to
    `settingsTransfer.ts`; whichever merges second merges master in, rule S5). Branch `claude/grayson-talk-delta-001a`.
  - **Part B** (page security policy, key-leak tests): Claude Code, **"BEYOND TRAIN deep pass builder"**, after its
    open #1132. Branch `claude/grayson-talk-delta-001b`.
  - **Reviewer:** a fresh-context reviewer for each PR.

## Objective and benefit

Delta's chat already works: one conversation in Delta's sheet, answers from his records, every write a card he
confirms, clear low-risk logs saved with UNDO, the free helper first, dictation and spoken replies, the 16:30
`night_plan` card (#1102). Today it answers on the cheapest model and has no cap unless he sets one.

After this, talking to Delta is good enough to run his night on, and it can't cost more than $20 a month: Sonnet
answers talks, the sheet shows "$6.40 of $20 this month", Delta steps down to Haiku near the limit and stops at it,
and the key can only ever be sent to Anthropic.

## What exists (verified in code, 2027-01-02)

| Part | Where | Note for this brief |
|---|---|---|
| Models | `alfredClient.ts` `ALFRED_MODELS` (`everyday: claude-haiku-5-5`, `deep: claude-opus-5-5`), `modelParams`, `PRICE` | Add a talk model; keep the brief/review/label paths on Haiku |
| Spend | `alfredSpend.ts`: month estimate, `getMonthlyCap()` returns **null (no cap) unless he set one**, `assertWithinCap` | Default becomes $20 |
| Key | `AlfredSheet.tsx` `beyond.alfredKey` in localStorage; `settingsTransfer.ts` leaves it out of backups | Part B proves it stays out everywhere |
| Records | `AlfredSession` puts the records in `system`; `AlfredSheet.send` calls `updateContext()` when records change | **Breaks on Sonnet 5.6**, see A3 |
| Errors | `describeAlfredError` | Add the Console-limit case |
| Security policy | none (`index.html` has no Content-Security-Policy) | Part B |

## Part A — Sonnet, the cap and an append-only talk

1. **Talk model.** `ALFRED_MODELS` gains `talk: "claude-sonnet-5-6"`; the sheet's everyday sends use it. A device
   setting `beyond.alfredTalkModel.v1` (`sonnet` | `haiku`, default `sonnet`) under Limits: "Talks run on Sonnet
   (better conversation, about $0.14 a talk) / Haiku (about a cent)". It is a non-secret preference, so it gets one
   line at the end of `TRAVELLING_SETTINGS`. `writeAlfredBrief`, `writeWeeklyReview` and the label reader keep
   `claude-haiku-5-5`; the label reader uses a forced `tool_choice`, which Sonnet 5.6 refuses with a 400, so it must
   not move.
2. **Request shape for Sonnet 5.6** (Anthropic's current API, read 2027-01-02): thinking is always on, so send
   `thinking: { type: "adaptive" }` (never `disabled`, never `budget_tokens`); set `output_config.effort` explicitly,
   `medium` for talks. Inside one talk, only two changes of model or effort are allowed: a THINK HARDER turn (Opus
   5.5, effort `high`, as today) and the 85% step-down to Haiku (item 4). Each is a per-request parameter, not an
   edit of the history, so the talk stays append-only; the other model's thinking blocks are dropped by the API,
   unbilled. Test one THINK HARDER turn inside a Sonnet talk and the Sonnet turn after it. Thinking tokens count
   toward `max_tokens`, so the talk path gets its own limit (about 8,000; today's 4,000 can cut a reply short), and
   a `stop_reason` of `max_tokens` shows "Delta's answer was cut short. Ask again or shorten the question." instead
   of half a reply. Add a second cache breakpoint on the newest user turn so a long talk reads its history from
   cache. `tool_choice` stays `auto`; add the server-side
   refusal fallback as the Opus path already does (`betas: ["server-side-fallback-2026-07-01"]`,
   `fallbacks: "default"`); keep the existing `stop_reason === "refusal"` branch. Price entry for Sonnet 5.6:
   $2 in, $10 out, $0.10 cache read, $2.50 five-minute cache write per million tokens. `cost()` takes the model that
   actually answered (`response.model`), so a fallback or a step-down is charged at its own price.
3. **Append-only conversation (required, or Sonnet breaks mid-talk).** Sonnet 5.6 ties each thinking block to the
   exact `system`, `tools` and earlier messages it was made with; replaying one after any of those changed returns a
   400 on every account. Today every saved log changes the records, and `updateContext()` rewrites the `system`
   records block, so the second message after a log would fail. Change it so:
   - `system` and `tools` are frozen when the session starts and never rebuilt inside it. Today `send()` also
     rebuilds `system` on every call with the block-review fact (`latestBlockReviewFact`) and the rough-weeks fact
     (`roughWeekFact`); both move into the records read, so they are in the frozen opening and in each refresh
     block.
   - When the records change, the next user turn opens with a text block "BEYOND RECORDS, re-read at HH:MM (these
     replace the earlier read):" plus the new read, followed by his words. The existing "records refreshed" note
     folds into this block.
   - When the conversation would pass the size guard, or personal context changes (already a fresh session), start a
     fresh session whose opening user turn carries the visible transcript as plain text (his words and Delta's
     replies; no thinking or tool blocks) and the current records. The sheet says once, in small type, "Delta started
     a fresh page of tonight's talk." The size guard rises to fit Sonnet's window but keeps one call under about
     $0.15 at list price.
   - The rollback on error (trimming the turns it just added) stays; trimming the end is allowed.
   - Send `thinking.block_binding.prefix_mismatch_behavior: "drop_block"` with beta
     `thinking-binding-controls-2026-08-01` in production as a safety net, and `"error"` in the tests, so any future
     edit fails CI instead of degrading his talk quietly.
4. **The cap, on by default.** With nothing stored, the monthly cap is **$20**. He can change it under Limits as
   today. Clearing it now stores `"none"` in `beyond.alfredCap` (today clearing deletes the key, which would bring
   $20 back), `getMonthlyCap()` reads `"none"` as no limit, the value travels in the backup as a number does, and
   the panel says "No BEYOND limit. Your Console limit still applies." Test all three: unset is $20, `"none"` is no
   limit, a number is that number. At **85% of the cap** ($17 at
   $20), talks answer on Haiku for the rest of the month and the first such reply carries one line: "I'm on the lighter
   model until the 1st to stay inside your $20." (the cap he set, not a fixed $20) At the cap, no call; the free helper still logs, and the sheet says
   when it resets. THINK HARDER is refused from 85% with the same reason. Briefs and the weekly review keep their
   current rule (skip at the cap).
5. **The spend line.** Delta's sheet foot reads "$6.40 of $20 this month" (or "$6.40 this month" with no cap), from the
   API's own usage numbers at list price, as `addSpend` counts today. It is an estimate; the Limits panel keeps saying
   the Console has the real bill.
6. **The Console's own limit.** When the API refuses a call because the organization's spend limit is reached (a 400
   whose message names usage limits), `describeAlfredError` says: "Your Console spend limit is reached. Nothing was
   sent. The free helper still logs; Delta is back when the limit resets or you raise it in the Console." Match it
   with the SDK's `BadRequestError` first and the message second, and test it with a mocked 400.
7. **Exclusions:** no proxy or server for the key (the Block 2 plan rejected it: a new backend is Protected and the
   secret problem moves with it); no streaming rewrite; no change to cards, tools, the free helper's routing, what
   Delta reads, or the personal-context rules; no on-phone model (block 3, X3).

## Part B — the key can only go to Anthropic

1. **Content-Security-Policy** in the built page (`index.html` meta tag, or injected at build so `vite dev` keeps
   hot reload). Build the host list from the code, not from memory; the starting inventory (2027-01-02) is
   `api.anthropic.com`, `www.googleapis.com`, `accounts.google.com` (Google Identity Services loads a script from it),
   `world.openfoodfacts.org`, `api.nal.usda.gov`, `maker.ifttt.com`. Research links that only open in a new tab
   (PubMed, CDC and the rest) need no entry. `connect-src` lists only what BEYOND calls; `script-src 'self'` plus the
   Google Identity host; no `unsafe-eval`; `index.html` has an inline `<style>` and a `style` attribute, so
   `style-src` needs their hash or `'unsafe-inline'` (style only); Google sign-in likely needs
   `frame-src accounts.google.com`; check what the service worker, fonts, `blob:` backups and lock-screen
   workout page need before tightening each directive.
2. **Tests that prove it:** a browser test with the policy on that runs every feature that calls out (Delta with a
   mocked Anthropic, food search, Google sign-in start, Drive backup start, IFTTT, the service-worker update) and sees
   no violation; a unit test that the Alfred key never appears in a native backup, a plain export, an encrypted backup's
   settings block, a friction COPY ALL, or any `console` line the app writes during a talk.
3. **Exclusions:** BEYOND's own origin (the rest of R9) stays a separate row; no change to any feature's behaviour.

## Acceptance evidence

- Part A: unit tests for the talk model choice, the $20 default, the 85% step-down (model and the one line), the cap
  stop, cost by answering model, the Console-limit message; a session test that sends three turns with a saved log
  between them and asserts `system` and `tools` are byte-identical across all requests and every earlier message is
  an exact prefix; a fresh-page test; existing Alfred browser tests updated to the new model and still green;
  screenshots at 360 px of the sheet foot and Limits.
- Part B: the policy test and the key-leak test above; full suite green.
- Both: `npm run verify` proportionate under DEV-FLOW-002; an independent exact-head PASS.
- **Gavin's phone check (three taps):** open Delta, ask one question, see "$x of $20 this month".

## REUSE / OWN / BUILD FROM SCRATCH

- **REUSE:** the existing chat, cards, free helper, `alfredSpend.ts` cap and estimate, the Opus path's fallback
  settings, the settings allowlist; Anthropic's documented append-only pattern for preserved thinking and its
  server-side refusal fallback; the standard browser Content-Security-Policy.
- **OWN:** the talk-model setting, the step-down rule at 85%, the records-refresh block, the fresh-page recap, the
  host list.
- **BUILD FROM SCRATCH:** none.

## Gavin's steps (his, not the builder's)

1. If BEYOND doesn't hold his key yet: copy a key in the Claude Console and paste it into Delta's settings (Connect
   Delta). Skip if Delta already answers.
2. **Needs his yes, because it changes his Console:** in the Claude Console, open Spend limits, then Set limit, and set the
   monthly limit to $20, so a leaked key is worth at most $20 a month. BEYOND's own cap is the first lock; this is the
   hard one.
