# DEV-FLOW-002 — BEYOND development workflow

Owner-approved bounded adoption, 2026-10-08. This charter becomes the current development
workflow when its adoption PR merges with owner approval. It replaces conflicting procedural
rules in repository instructions, legacy Drops, Factory records, and skills for new work.
Product doctrine, locked product decisions, engineering invariants, and repository protections
remain binding. This charter governs procedure; it grants no standing product authorization.

Owner amendment, 2026-10-09: [`PRODUCT_DIRECTION`](../PRODUCT_DIRECTION.md) guides creative,
outcome-driven work. EXPLORE / BUILD / REFINE are conversational modes, not additional gates.
Within approved scope, Builders contribute independent product/design/engineering judgment and
resolve routine choices without repeated permission. Favor complete journeys; split PRs only
when risk, complexity, dependencies or reviewability justify it. The brief may describe an
ambitious outcome with clear boundaries rather than prescribe every control. Research/reuse uses
the existing AGENTS.md leverage gate. No extra authorization artifacts or research process.

## Owner authority and Builder responsibility

Gavin controls product direction, priorities, Protected boundaries, material costs, and every PR
merge. Agents may implement ordinary details within an approved objective without repeatedly
asking permission. No agent may independently expand scope, merge a PR (except under the owner merge delegation
below), alter repository
protections, or purchase services. An unapproved boundary or unresolved authority conflict stops
the affected work and goes to the owner; already-approved details do not need duplicate approval.

Claude Code, Codex, GPT Work, or another qualified agent may build according to capability,
availability, and cost. Only one active Builder owns a given implementation objective. Reviewers
must independently inspect the changes and must not review their own work. No provider is
specifically required for review or integration.

## Advance BEYOND

Owner-approved entry protocol, 2026-10-19. "Advance BEYOND" and "Let's work" mean: take the
lead in moving the project through this charter, without requiring Gavin to supply a technical
assignment. This section is the shared command definition, not a second workflow or standing
product authorization. A narrower instruction (for example, report-only or review-only) still
limits the invocation.

### Establish truth and take the appropriate next step

Read `AGENTS.md`, this charter, the checkpoint, product direction and relevant roadmap/owner
rulings. Verify the current master, working tree, active briefs, branches, PRs, exact heads,
reviews and CI using available repository access. Check overlap and preserve unknown work.
Treat checkpoint/roadmap pointers as leads, not proof that an objective is still active. Do not
restart merged work or resurrect retired Factory procedures.

| Verified situation | Next action |
| --- | --- |
| Unfinished approved objective; this session owns it or has an explicit handoff | Resume the same objective and branch from the verified next step. Finish any half-done slice first; do not ask again for approved details. |
| Another Builder owns the objective, or ownership is unclear | Do not take over, edit its branch, or create a competing implementation. Investigate read-only; report the owner/next action. Request an explicit handoff only if needed to proceed. |
| Changes await review or a review blocks progress | Preserve role separation. The assigned Builder fixes findings within scope; an independently assigned Reviewer inspects the exact head. Do not self-review or interpret this command as a review assignment. |
| Approved work is complete or nothing approved is ready | Investigate the highest-value next opportunity and recommend one bounded objective. Obtain missing owner approval before implementation. |
| Required access, evidence, or an unapproved boundary blocks progress | State the specific gap and request only what is needed. Continue independent permitted investigation; never fabricate repository state or approvals. |

Within existing priorities, favor data integrity/reliability problems and recurring field
friction, then complete useful journeys and meaningful progress. Check current capabilities and
prior reuse findings before proposing a new subsystem. Use product/design/engineering judgment;
do not simply choose the next stale Queue item or start another cosmetic pass by default.

### Make the owner's next decision easy

Recommend one direction in plain language: what Gavin will experience, why it matters now,
scope/exclusions, important tradeoffs, and what counts as finished. Show an example interaction
or screen outline when it helps him judge the result. A short owner response is sufficient when
it unambiguously approves the stated scope; record it in the existing brief/PR. Resolve routine
choices yourself and ask only questions whose answers materially affect the outcome, preferably
with a recommended answer. Do not turn this command into a mandatory audit, report, new planning
document, repeated approval ceremony, or unprioritized feature list.

Once authorized, carry the objective through implementation, proportional verification, a PR,
independent review where this charter or the owner requires it, and a durable handoff. If a
required independent Reviewer is unavailable, prepare the exact-head review handoff and report the blocker;
do not claim review completion. Fix review findings within scope, then obtain renewed review
when required. Close with what changed, what Gavin should try, remaining limitations, and one
recommended next step. New scope still waits for approval; do not start an unattended chain of
objectives. Every merge remains Gavin's decision; all existing no-self-merge/no-bypass rules apply, except as the
owner merge delegation below allows.

Default progress/handoff format (brief, with evidence links where useful): **Where we are ·
What I recommend or am doing · Why it matters · What needs your decision**. If no decision is
needed, say so and continue the authorized work rather than stopping at a plan.

### Cross-tool entry points

- Repository-capable agents read `AGENTS.md`; `CLAUDE.md` already imports it. The thin skills in
  `.agents/skills/advance-beyond/` and `.claude/skills/advance-beyond/` route here. They grant no
  additional permissions, access, ownership, or review authority.
- For Claude/ChatGPT project instructions, use this short instruction:

  > When Gavin says "Advance BEYOND" or "Let's work", read the current BEYOND repository's
  > AGENTS.md and the "Advance BEYOND" section of docs/agent/DEV-FLOW-002.md, then follow that
  > protocol. Verify the current checkpoint and live work before acting. If repository access
  > is unavailable, request the current AGENTS.md, DEV-FLOW-002.md, checkpoint, and relevant
  > active brief/PR handoff in one bundle. Use supplied snapshots provisionally, state what
  > cannot be verified, and do not invent live state or treat stale records as authorization.

Installing repository files does not configure chat project settings or guarantee that every
host exposes a skill command. Natural-language invocation uses the same definition once the
host can read it. Do not claim a command is installed or tested in an unavailable host.

## One concise durable brief per objective

Keep one short brief in the repository or a GitHub issue/PR. An existing scope document can serve
as the brief; do not create duplicate authorization artifacts. Record:

- Objective and authorization (the owner instruction or approved objective it implements).
- Risk lane, scope, and exclusions.
- Operator benefit (or the behavior/invariant protected by non-UI work), and acceptance evidence
  appropriate to the change under [Product quality acceptance](#product-quality-acceptance).
- Exact starting commit fetched from `origin/master`.
- REUSE / OWN / BUILD FROM SCRATCH disposition, also required in every new PR description
  (the authoritative format is in [AGENTS.md](../../AGENTS.md#the-leverage-gate)).
- Builder, branch, and active PR (pending until opened, then linked in GitHub).

Routine work within an approved objective needs no separate authorization PR, formal Drop
contract, or Factory activation. Feature work needs an owner-approved capability/objective.
Protected work needs explicit bounded owner approval before implementation. A Queue entry,
archive, or risk-classifier result does not itself supply approval.

Before editing, read `AGENTS.md` and the current checkpoint, fetch master, inspect local changes
and open PRs, and check for overlapping implementation work. Preserve existing work. Use the
existing isolated cloud checkout; do not create a Git worktree unless the owner requests one.

## Product quality acceptance

Owner amendment, Gavin, 2026-11-19: “Make it happen in the best way you can” approves recording
[the operating quality standard](../PRODUCT_DIRECTION.md#operating-quality-standard) in these
existing builder/review rules. Scope is delivery quality, not new product or architecture authority.

For each approved objective, the Builder defines the useful outcome in the existing brief and
shows how the result meets the applicable standard: usefulness, visual excellence, trustworthy
information, a complete relevant journey, and verification. Keep this in the existing brief/PR;
no extra quality document, score, ritual or approval stage is required.

- **Operator-facing changes:** provide representative phone-width screenshots or a short
  interaction recording of the actual implementation, with realistic synthetic data. For changed
  flows, verify the action and result as well as the still image. Include relevant empty/sparse,
  loading, error and recovery states; explain genuinely inapplicable states briefly rather than
  building them for ceremony. Mockups are design evidence only, never implementation evidence.
- **Non-UI changes:** provide focused evidence for the affected behavior, invariant or maintenance
  benefit. Screenshots are unnecessary when appearance and interaction are unchanged.
- **Honest coverage:** distinguish automated/browser evidence from physical-device evidence. An
  unperformed phone check remains unperformed; simulated widths do not prove native permissions,
  notifications, haptics or installation. Record passed, failed, skipped and unrun checks once in
  the handoff, and identify any remaining owner judgement or device check.

Feature and Protected work receive independent review of the exact proposed head before merge.
The Reviewer judges the operator outcome and applicable quality dimensions alongside correctness,
reuse, architecture and regression risk. Check that the evidence supports the claims, including
uncertainty, accessibility and the relevant failure/recovery paths. Do not give PASS to an
in-scope broken flow, materially misleading information, inaccessible primary action or visibly
unfinished changed experience merely because tests pass. Identify concrete blocking findings;
keep subjective preferences and unrelated improvements as non-blocking follow-ups. Any changed
head needs renewed review. Protected and delegated-merge requirements below still apply.

Routine work keeps its existing concise PR and normal review; a copy fix does not acquire a full
visual campaign or a second reviewer solely because of this standard. Evidence scales with the
changed behavior and risk. One focused improvement at a time; fix in-scope quality defects before
handoff, and record out-of-scope opportunities for later rather than expanding the objective.

## Outcome-led build and use loop

Owner amendment, Gavin, 2026-11-19: “Good. Make it a thing from now on” approves these working
habits within this charter. Use the existing brief, PR and checkpoint; no additional process layer.

- **Choose outcomes over feature counts.** Name the daily job and intended benefit in the brief.
  Complete and verify that bounded experience before starting another product objective. Prefer
  fewer parallel product efforts; independent review and disjoint verification can still run in
  parallel, and an urgent field repair can interrupt planned work with a clear handoff.
- **Learn from actual use.** After a meaningful release, invite a brief **keep / refine / rethink**
  verdict and any confusing or slow moment. A short voice note or ordinary message is enough;
  the Builder records its actionable meaning in the existing checkpoint or relevant issue.
  Actual operator experience steers priorities over predicted benefits, with scope and Protected
  decisions still confirmed by the owner. Do not make feedback a mandatory form, recurring nag,
  or gate that blocks other approved work while waiting for an answer.
- **Preview consequential visual changes.** For larger visual changes, show a quick representative
  preview before implementation and invite direction while choices are still cheap. Reuse an
  existing applicable preview; small fixes proceed directly to implementation and verification.
  A preview is not implementation evidence and creates no blanket new approval stage. Explicit
  owner design decisions and mock-first instructions remain binding.
- **Finish the handoff as part of shipping.** Before moving on, update the existing checkpoint
  with what shipped, what remains, verification/limitations, and the next approved action. Keep
  exact-head final review/CI and merge evidence in the linked PR when changing the reviewed head
  would invalidate it. Check live repository truth at every takeover; never rebuild from stale
  notes. Capture useful out-of-scope findings for later rather than starting competing work.

These habits grant no new feature, architecture, provider or merge authority. Existing risk
lanes, independent-review requirements, scope limits and owner control remain unchanged.

## Three risk lanes and proportional evidence

| Lane | Typical scope | Verification and handoff |
| --- | --- | --- |
| ROUTINE | Small repairs, accessibility improvements, copy, isolated tests, low-risk polish within an approved objective. | Focused checks that prove the change; concise PR and checkpoint; green required CI; owner merge approval (or the owner merge delegation below). |
| FEATURE | Owner-approved capabilities and meaningful UI improvements that do not cross Protected boundaries. | Relevant behavior/regression tests and build/type checks as warranted; acceptance evidence; independent exact-head review including product quality; green required CI; owner merge approval (or the owner merge delegation below). |
| PROTECTED | Governance and authorization authority, product doctrine, Engine/recommendation authority, data schemas/migrations, privacy/security, backup integrity, primary information architecture, consequential AI autonomy, or another protected boundary. | Explicit bounded owner approval, appropriate tests and acceptance evidence, independent exact-head review, resolved findings, green required CI, and owner merge approval. |

Owner clarification, 2026-10-23: keep ROUTINE work thin — copy, labels, empty states, list
flattening and plain-language changes use a concise PR and normal review, with no separate
ceremony. “Careful” work (layout order, one-red presentation, sheet UX) uses a short brief and
relevant tests under FEATURE when no Protected boundary is crossed; it is not a fourth lane.
Engine, schema, Garmin write/fill-in semantics, backup and permissions remain PROTECTED with
this charter’s full safeguards. Presentation changes that alter recommendation authority or
other Protected meaning remain Protected regardless of their apparent size. No legacy Factory
ritual is reinstated.

Classify the actual meaning and impact of the change, not its file extension. A governance
amendment is Protected even if it changes only Markdown. `npm run check:risk -- <starting-sha>`
provides conservative path evidence; inspect semantic triggers it cannot detect. Do not downgrade
a protected boundary because most of a diff is Routine. Existing dependency, correction-model,
protected-fixture, architecture, and compatibility safeguards still apply.

Verification must be proportional to risk. Run focused tests where they can demonstrate the
result; use `npm run verify` (architecture, full Node/browser suite, typecheck and production
build) when the scope or regression risk warrants it. Existing required CI remains enabled and
unchanged. Do not duplicate full runs without a new change or unresolved failure, and do not run
full browser verification concurrently. Diagnose failures; never weaken assertions or bypass
checks for a green result. Record passed, failed, skipped, and unrun checks honestly.

Every PR review checks the [AGENTS.md leverage gate](../../AGENTS.md#the-leverage-gate):
is the Reuse decision supported by the existing code and relevant alternatives, does the change
avoid duplicating a capability, and is custom implementation justified? Scale this check to the
task; a label or completed checkbox alone is not evidence. Use the existing brief/PR and review,
not a separate research report or gate. Protected work retains independent exact-head review.

Protected review is performed by an independently assigned qualified agent/session against the
exact PR head and approved brief. Persist the reviewed SHA, evidence, findings/disposition, and
PASS/BLOCK verdict in GitHub. Head changes require renewed exact-head review. A shared GitHub
account does not establish or defeat session independence; obey existing native review and
branch-protection requirements. The Builder cannot supply its own independent review.

Every PR, including Routine, waits for explicit owner merge approval, except as the owner merge delegation below
allows. Preparing a PR does not authorize integration. No self-merge (except under that delegation), automatic merge,
admin bypass, direct-master shipping, or repository-protection change is permitted by this workflow. Any other
integration delegation must be explicitly owner-authorized and separate from the Builder's work.

**Owner merge delegation (amendment, Gavin, 2026-11-19).** Gavin: "You have permission to merge from now on. As long
as it works in good to have you merge." When the conflict with the rule above was put to him, he chose to amend this
charter. Until he revokes it, the Builder of record for a PR may merge that PR when all of these hold:
1. The PR is not Protected. "Protected" means the PROTECTED lane in the table above and every escalation item in
   AGENTS.md's "Escalate before continuing", whichever is broader. Examples: governance and authorization, product
   doctrine, Engine behaviour and recommendation priority or authority, schemas and migrations, event or command
   semantics, the correction model, backup contract, protected fixtures, privacy or security, primary information
   architecture or navigation, Mission/Obligation semantics, removing a user capability, consequential AI autonomy,
   a new provider, account or dependency, and paid infrastructure. When in doubt, it is Protected. Protected PRs,
   this amendment included, still wait for Gavin.
2. CI is green on the exact head being merged.
3. An independently assigned Reviewer posted PASS on that same exact head in GitHub. Any head change needs a renewed
   PASS.
4. Nothing in the PR's brief or review is left marked for the owner's decision.

The merge uses `expectedHeadSha` (no force, no admin bypass), and the checkpoint records each merge. Everything else
above still applies, and Gavin can revoke this delegation at any time by saying so.

**Red master: whoever broke it fixes it (amendment, Gavin, 2026-11-24).** After #666 turned master's CI red, two
builders opened the same fix within two minutes (#676 and #677; Gavin merged #677). Gavin: "Add the rule and fix
whatever is best." So:
1. When required CI goes red on master, the Builder of record of the PR whose merge first turned it red owns the fix.
2. Every other Builder leaves it alone: no second fix PR. Before opening any fix PR, check open PRs for one that
   already fixes master; if one exists, review it instead.
3. If the owning Builder is offline or says it can't fix it, Gavin names who does. The research and planning lead
   may point out the red master and who owns it, but never writes the fix.
4. A fix that stays inside the breaking PR's approved objective is ROUTINE; it still needs green CI and merges under
   the rules above. A fix that changes what the original PR was approved to do is not a fix: stop and ask Gavin.

**Pick-record PRs and phone checks (amendment, Gavin, 2026-12-12).** Gavin, 22:27 CT, in his main chat, on the GRAYSON
operating plan: "I also approve of all 16 of your suggestions" (recorded in
[GRAYSON-OPERATING-PLAN](../decisions/GRAYSON-OPERATING-PLAN.md)). Picks 6 and 12 amend this charter:
1. **Pick-record PRs.** A docs-only PR whose only change writes down a pick Gavin made in his own words, quoted with its
   date and time, in a brief, the build order, the checkpoint or a decision file, may be merged by its author once
   required CI is green on the exact head. It needs no independent review and no owner merge. It adds nothing beyond
   his words and the lines that point to them: no new brief, no new scope, no code, and no other change to governance or
   doctrine. A pick whose meaning is unclear goes back to him first. Every other PR follows the rules above.
2. **Phone checks.** Every PR ends with a "Phone check" of three taps or fewer, and test-browser screenshots at phone
   width (360 px) of every screen it changes. Gavin checks them in a batch on his weekly friction night; a non-Protected
   PR doesn't wait on his check.

**Docs-only PRs: the builder merges (amendment, Gavin, 2026-12-23).** In his main chat at 02:01 CT, his assistant
asked: "Right now docs-only PRs like briefs count as protected. Letting builders merge those after review would cut
your merges about in half, and anything that changes the app would still come to you." Gavin: "Do all of it." So:
1. **What counts.** A docs-only PR changes only Markdown files and images under `docs/`: briefs, the build order, the
   checkpoint, plans, specs, research notes, mockup specs and screenshots. Nothing under `src/`, `tests/`, `scripts/`,
   `android/`, `public/`, `test-fixtures/` or `.github/`, and no config or package file.
2. **Still Protected, still Gavin's merge.** This charter, `AGENTS.md`, `CLAUDE.md`, anything under `.claude/` or
   `.agents/`, the decision register (`docs/UX_DECISIONS.md` and `docs/decisions/`, where only pick-record PRs skip
   his merge), `docs/OPERATOR_INTERFACE_DOCTRINE.md`, `docs/PRODUCT_DIRECTION.md`, `docs/PROJECT_GRAYSON_VISION.md`,
   `docs/ROADMAP_1.0.md`, the standing rule files in `docs/agent/` (`BEYOND_ENGINEERING_CONTRACT.md`,
   `BEYOND_DELIVERY_PROTOCOL.md`, `CAPABILITY_MAP.md`, `PROJECT_GRAYSON_HANDOFF.md`), and any other change to
   governance, authorization or product doctrine, wherever it sits. When in doubt, it is Protected.
3. **How it merges.** Its Builder of record may merge it when required CI is green on the exact head and an
   independently assigned Reviewer posted PASS on that same head in GitHub, as in the owner merge delegation above:
   the merge is pinned to that head (no force, no admin bypass) and the checkpoint records it. Any head change needs a
   renewed PASS. A brief whose review leaves something marked for Gavin's decision waits for him. `npm run
   check:risk` still labels most of `docs/agent/` as governance; for a brief, the build order or a plan, that label
   alone doesn't make the PR Protected under this amendment.
4. **A merged brief is not Protected approval.** Merging a brief records scope; it does not approve crossing a
   Protected boundary. Work that crosses one still needs Gavin's own bounded approval, and its code PR still waits for
   his merge.
5. **Batched merges.** PRs that do wait for Gavin go to him in one ordered list at 4:00 AM and 5:30 AM CT, not one
   at a time. A fix for a red master or a broken install can go to him straight away.
6. **Non-Protected app PRs are unchanged.** Asked at 05:48 CT the same day whether builders keep merging
   non-Protected app PRs, Gavin said: "Keep merging." The "anything that changes the app" in the question above means
   Protected app work. Non-Protected FEATURE and ROUTINE PRs still merge by their Builder under the owner merge
   delegation above.

## Product identity and engineering safeguards

Preserve the Operator Interface Doctrine, UX Decision Register, engineering contract, path rules,
and architecture checks. In particular:

- INFORM → INTERPRET → RECOMMEND → USER DECIDES; one primary recommendation with deterministic
  Engine authority, never a competing recommendation engine.
- No silent AI changes to user plans; manual input, correction routes, and user control remain.
- Local-first and offline-first operation; event provenance, correction integrity, historical
  fixtures, backup integrity, and preview/confirmation safeguards remain.
- Existing architecture-layer boundaries and protected compatibility checks remain.
- BEYOND's distinctive futuristic black/red command-center direction remains; accessibility,
  readable text, adequate controls, contrast, and reduced motion remain binding.
- Project Grayson destination (owner ruling, 2026-11-19): GRAYSON is the Life OS and Delta is its
  companion intelligence. Current runtime truth remains BEYOND and Alfred until separately approved
  changes ship. Delta is core to the destination, but this creates no standing AI implementation,
  provider, autonomy, or rename objective. Preserve deterministic Engine authority and user control;
  each consequential expansion still needs its own bounded owner decision.

The charter neither changes product functionality nor approves future provider/backend, schema,
Engine, primary-navigation, or AI-autonomy work. Google Drive is a planning archive, not a
competing implementation authority. Resolve genuine product-authority conflicts with the owner.

**Batches, conflict-free records, settled tests and quieter runs (amendment, Gavin, 2026-11-23).** After a day of
three parallel logger PRs, each with its own review, CI, fix and re-review cycle, doc conflicts and a wait on each
merge, Gavin asked for "a better way to run this process ... while keeping usage to a minimum" and approved:

1. **One PR per approved batch.** Approved items that belong together ship as one PR: one brief section per item, one
   independent exact-head review, one CI run, one merge. Split an item out only when it is blocked or its risk would
   hold up the rest. One batch PR is open at a time unless Gavin asks for more. Approval and merge rules are unchanged.
2. **Conflict-free records.** The Decision Register is `docs/UX_DECISIONS.md` plus `docs/decisions/`, with equal
   authority. Decision entries recorded after this amendment merges (#624) go one file each in
   `docs/decisions/<ID>.md`; every earlier entry, including those dated 2026-11-23, stays in `docs/UX_DECISIONS.md`.
   Briefs stay one file each. A PR updates its item's tracker row and the checkpoint as before, but when several PRs
   are open at once, only one of them (the batch PR, or the oldest) edits those shared files; the others record their
   status in their PR description, and it is carried into the files by the next PR.
3. **Tests settle before they act.** Browser tests that tap or measure TODAY wait for its async sections with the
   shared `tests/browser/helpers/todaySettled.ts` instead of racing them.
4. **Quieter runs.** The Builder messages Gavin only at decision points: approval needed, ready to merge (or merged),
   blocked, or a finding that changes scope. Progress lives in the PR and the checkpoint. The Builder does not re-run a
   full local browser suite on a head CI is already verifying.

**Autonomous evolution (amendment, Gavin, 2026-12-26).** Gavin, 02:36 CT, in his main chat: "Integrate the Autonomous
Evolution Directive and User-Value Prioritization Framework into BEYOND's permanent development governance" and
"Repeat this cycle during authorized development sessions without waiting for me to identify every next step." His
texts and how they fit are in [EVOLUTION-CHARTER](EVOLUTION-CHARTER.md); the scored list is
[EVOLUTION-BACKLOG](EVOLUTION-BACKLOG.md). This amends three lines above, and only as far as this list says: "New scope
still waits for approval; do not start an unattended chain of objectives" (Advance BEYOND), "Feature work needs an
owner-approved capability/objective" and "A Queue entry ... does not itself supply approval" (One concise durable
brief), and the FEATURE lane's "Owner-approved capabilities". Item 3 also lifts "Protected work needs explicit bounded owner
approval before implementation" for the rows it names:
1. **What a builder may take alone.** A backlog row classed P0, P1 or P2 whose status is Ready, that is reversible,
   whose files no other lane owns or has open, and that is not on the ask-first list below. The backlog row is its
   brief (scope, exclusions, admission answers, validation). A row reaches Ready only through a PR with an independent
   review, or Gavin's own word, so no builder approves its own scope. The builder claims it on Next up first, one
   builder per row, and keeps one PR open at a time. FEATURE and ROUTINE rows merge under the owner merge delegation above.
2. **Ask Gavin first** (one question, with a recommended answer): a destructive change or a migration that could lose
   records; a substantial privacy change (new data leaving his phone, a new provider or account, more records reaching
   Delta, personal content in this public repository); removing a capability he uses (moving it behind a fold or into
   another home while it stays reachable is not removing); a change to primary navigation or information architecture
   (a preview first); loosening any safeguard or this charter; spending money; changing a locked decision.
3. **Protected rows (pick B1).** Gavin, 2026-12-26, 03:10 CT, in his main chat, to the five picks: "Merge both, all 5
   yes". A builder may build and merge a reversible Protected backlog row alone (P0 fixes that only tighten privacy or protect data, additive schema, Engine numbers he can edit, presentation
   of what TODAY shows) after a fresh exact-head PASS and green CI. Everything on the ask-first list in item 2 still
   waits for his yes. For these rows this lifts the owner merge delegation's "Protected PRs ... still wait for Gavin"
   and "Protected work needs explicit bounded owner approval before implementation"; he can withdraw it by saying so.
4. **Gates stay.** The Dec 28 dry run, every held merge, Next up's lane and file rules, independent exact-head review,
   green CI, 360 px screenshots and the phone check all still apply. "Authorized development session" means a session
   started for BEYOND work from his main chat, a lane line or this charter; a scheduled run with no one there takes no
   row that changes the app.
5. **Stop** when the next row needs his pick, a file belongs to another lane, or usage runs low, and record the stop
   in the checkpoint.

## Cost, continuity, and historical evidence

Prefer the most suitable available agent without unnecessary subscriptions, duplicate work, or
excessive verification. Maintain a concise GitHub checkpoint in `docs/agent/CURRENT_CHECKPOINT.md`
or the linked active PR: objective/authorization, Builder, branch/PR, verified results, remaining
risks, and next action. Before switching Builders, commit and push recoverable work in GitHub
and record the next action; do not rely on a chat as the sole handoff. Never commit secrets.

For new work after adoption, mandatory Factory lifecycle steps, routine closure PRs, mandatory
authorization PRs, formal Drop requirements, and permanent provider-specific Builder roles are
retired. Historical Drops, Factory records, contracts, and review evidence remain intact. Old
active/routing pointers do not grant authority or impose the retired lifecycle on new objectives.
Factory implementation and its tests remain available as legacy tooling; no CI is disabled and
Factory Phase 2 is not activated. A future change to that tooling is a separate approved objective.

VCC-001's existing approved scope document remains its brief. After adoption, a fresh Builder
records the exact fetched master starting commit, ownership, and active PR there or in the linked
PR/checkpoint. Factory activation/closure and provider-specific roles are retired; all State Rail
scope, exclusions, behavior, acceptance criteria, six screenshots, and independent exact-head
review remain. This adoption does not implement or start State Rail.

## Adoption brief

- **Objective / authorization:** Gavin explicitly approved one bounded Protected adoption PR on
  2026-10-08 to implement DEV-FLOW-002 and reconcile existing instructions.
- **Risk lane:** PROTECTED — development governance.
- **Starting commit:** `9cf48c07b4b4e1ff807983dbc845d06a2de6eedb`, freshly fetched master;
  PR #200 is merged at that commit.
- **Scope:** this charter; conflicting procedural instructions; governance risk guidance and
  focused regression tests; VCC-001 procedural transfer; concise checkpoint.
- **Exclusions:** product changes, State Rail implementation, historical-record deletion,
  Factory activation/Phase 2, CI/protection changes, merges, PR #201 changes, Drive changes,
  paid services, and unrelated work.
- **Acceptance evidence:** documentation/authority consistency, preserved VCC product sections,
  risk regression tests, architecture, TypeScript, production build, and existing required CI;
  independent exact-head review and owner approval remain prerequisites to integration.
- **Builder:** Codex, assigned Primary Builder for this objective only.
- **Branch:** `codex/dev-flow-002-adoption`.
- **Active PR:** [#203](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/203);
  current status and next action belong in the checkpoint and live GitHub evidence.
