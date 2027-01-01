# AGENTS.md — BEYOND rules for every builder

The entry point for every AI agent working on BEYOND: Claude Code reads it through `CLAUDE.md`;
Codex and other qualified agents read it directly. This file routes agents to the current workflow
charter and binding product/engineering safeguards; older procedural documents do not override them.

This is a navigation/guardrail document, not a product spec. The durable constitutional authority
for product/interface doctrine is `docs/OPERATOR_INTERFACE_DOCTRINE.md`; specific locked product
and UX adjudications live in the Decision Register: `docs/UX_DECISIONS.md` plus `docs/decisions/`. Doctrine constrains implementation but does
not itself authorize a feature, campaign, or code change.

[`docs/PRODUCT_DIRECTION.md`](docs/PRODUCT_DIRECTION.md) captures the owner-approved vision and
creative approach. Contribute research, original ideas, constructive disagreement and complete
experiences; exercise routine design/engineering judgment within an approved objective.

[`docs/PROJECT_GRAYSON_VISION.md`](docs/PROJECT_GRAYSON_VISION.md) is the canonical destination:
BEYOND is what was built; Project Grayson is what it is becoming; GRAYSON is the Life OS; Delta is
the companion intelligence inside it. Current runtime truth remains BEYOND and Alfred until approved
changes ship. Every provider should use the concise
[`Project Grayson handoff`](docs/agent/PROJECT_GRAYSON_HANDOFF.md); the destination grants no standing
implementation or redesign authority.

The owner-approved [GRAYSON Evolution Rule](docs/PROJECT_GRAYSON_VISION.md#grayson-evolution-rule)
governs every proposal: BEYOND is the functioning foundation, no proposal begins from a blank canvas,
and external products or open-source systems are research donors rather than replacement templates.
Establish repository truth, identify what survives, and prefer connection, deepening, reframing, or
careful adaptation. A proposed replacement must prove evolution insufficient, preserve capability and
data through a migration plan, and obtain every applicable Protected approval.

[`docs/GRAYSON_CAMPAIGN_PLAN.md`](docs/GRAYSON_CAMPAIGN_PLAN.md) breaks the road to Project Grayson into
bounded campaigns and holds the shared progress tracker. Before starting Grayson work, find the item
there and check open PRs for its ID; name the item ID in your PR and update its tracker row in the same
PR (when several PRs are open at once, DEV-FLOW-002 says which one edits the tracker). The plan grants no authority: each item still needs owner approval and its lane under DEV-FLOW-002.

## Development workflow

[`docs/agent/DEV-FLOW-002.md`](docs/agent/DEV-FLOW-002.md) is the single current development
workflow authority after its owner-approved adoption merges. It supersedes legacy procedural
rules in Drops, Factory records, and skills; product doctrine and engineering invariants remain
binding. Protected work requires independent exact-head review, green required CI and owner merge
approval; the adoption's historical brief is not the current objective.

- Builders are provider-neutral: Claude Code, Codex, GPT Work, or another qualified agent may
  implement an approved objective. One active Builder owns each objective.
- Read the checkpoint, fetch fresh `origin/master`, inspect the working tree and open PRs, and
  check for overlapping work before editing. Preserve recoverable work before changing builders.
- Use one concise durable brief per objective with authorization, risk lane, scope/exclusions,
  acceptance evidence, starting commit, Builder, and active PR. Routine work needs no separate
  authorization PR, formal Drop, or Factory activation.
- Every PR needs owner merge approval, except a non-Protected PR the Builder of record may merge under
  DEV-FLOW-002's owner merge delegation (independent exact-head PASS plus green CI; Gavin, 2026-11-19),
  a docs-only PR that only records Gavin's own pick, which merges after green CI (Gavin, 2026-12-12), and a docs-only
  PR (Markdown and images under `docs/` only, not governance or doctrine) its Builder may merge after an independent
  exact-head PASS plus green CI (Gavin, 2026-12-23; DEV-FLOW-002 sets the exact limits).
  Protected work also needs explicit bounded owner approval and independent exact-head review. No
  self-review, no other self-merge, automatic merge, or admin bypass.
- Maintain `docs/agent/CURRENT_CHECKPOINT.md` in GitHub with the objective, branch/PR, verification,
  remaining risks, and next action. No mandatory closure PR or Factory lifecycle for new work.
- Governance changes are Protected and require bounded owner authorization, regardless of provider.

## Evolution charter

Gavin's directives of 2026-12-26 ([`EVOLUTION-CHARTER.md`](docs/agent/EVOLUTION-CHARTER.md)) govern how every
session chooses, scores, admits, validates and retires improvements, and DEV-FLOW-002's "Autonomous evolution"
amendment says which backlog rows a builder may take without asking. They add no exception to the safeguards below.

## Operating quality standard

Every approved improvement follows the [product operating quality standard](docs/PRODUCT_DIRECTION.md#operating-quality-standard)
and [DEV-FLOW-002 product quality acceptance](docs/agent/DEV-FLOW-002.md#product-quality-acceptance):
useful, visually excellent where applicable, trustworthy, complete and verified. State the operator
benefit in the existing brief; show implementation evidence for changed UI; independently review
Feature/Protected work for experience quality as well as code correctness. Keep Routine work
lightweight and evidence proportional. This standard grants no additional implementation or
merge authority and does not authorize a redesign campaign.

## "Advance BEYOND" / "Let's work" protocol

Treat "Advance BEYOND" (case-insensitive) and "Let's work" as entry points to the
[`Advance BEYOND` protocol in DEV-FLOW-002](docs/agent/DEV-FLOW-002.md#advance-beyond).
Establish current truth, continue authorized work when ownership permits, or recommend one
valuable next objective for approval. Take responsibility for investigation and routine choices;
Gavin should not have to invent the next assignment or manage each step. This phrase adds no
implementation, takeover, review, merge, or product authority beyond the existing approvals.

Claude Code exposes `/advance-beyond`; Codex's repository skill is `advance-beyond` (invoke
explicitly as `$advance-beyond` where supported). Natural-language invocation follows the same
protocol. Both skill entry points delegate to DEV-FLOW-002 rather than defining another workflow.

## Record owner rulings

Record objective authorization in its brief. Record new product decisions in the Decision Register
and priorities in the roadmap when relevant, without duplicating the workflow charter. Any
qualified Builder may record decisions within the owner's approved scope.

## Report-only missions

A report-only mission never closes, merges, or deletes anything without owner approval.

## Authority order (use when sources disagree)

1. Direct owner decision.
2. BEYOND Operator Interface Doctrine (`docs/OPERATOR_INTERFACE_DOCTRINE.md`).
3. Canonical Spec + later explicitly locked Decision Register entries (`docs/UX_DECISIONS.md` and `docs/decisions/`).
4. The current objective's approved brief, if one is in flight.
5. Current repository implementation truth (the code itself).
6. Current visual/interaction contracts.
7. R&D / North Star material.
8. Historical build/recovery material.

Repository truth answers WHAT EXISTS. Higher product authority answers WHAT IT IS ALLOWED TO
MEAN. Do not silently reconcile a genuine conflict between these — surface it.

## Repository and planning archive

Repository doctrine, locked decisions, the approved brief, and code guide implementation. Google
Drive is a planning archive, not a competing implementation authority. A brief may cite archive
material for context; unresolved product-authority conflicts go to the owner. Do not modify Drive
or add unrelated research as part of an implementation objective.

## Architecture layer rules

```
src/engine/         pure, deterministic, no I/O. Never imports application/* or persistence/*
                     (persistence/db.ts has a top-level `new BeyondDB()` side effect — engine
                     stays free of it so it's unit-testable without fake-indexeddb). See
                     .claude/rules/engine.md when editing this layer.
src/application/     commands (writes, one per user action) + queries (reads). Sole gateway to
                     persistence/db.ts. The UI layer never touches Dexie directly.
src/domain/          pure types shared across engine/application/ui.
src/persistence/     Dexie schema (db.ts), backup/restore, legacy-format compat. See
                     .claude/rules/persistence.md when editing this layer.
src/ui/              screens + components. Calls application/* only, never engine/* directly
                     for anything requiring persistence, never persistence/* directly.
```

Before editing `src/engine/**`, `src/persistence/**` or `test-fixtures/protected/**`, read the
matching file in `.claude/rules/` (Claude loads these automatically; other agents read them
by hand). The correctness-critical invariants every agent must preserve are in
`docs/agent/BEYOND_ENGINEERING_CONTRACT.md`.

## Product safeguards and decision revisions

Read and preserve `docs/OPERATOR_INTERFACE_DOCTRINE.md`; it is the constitutional source rather
than this navigation file. Prefer executable/derived repository truth over duplicated manually
maintained values. When a diagnostic, version, schema identifier, build identifier, or similar
fact can be derived from its authoritative source, do not create another independent source of
truth without justification.

Challenge historical assumptions with evidence and a better option. Unlocked, reversible details
may evolve within approved scope; a locked decision or Protected boundary needs Gavin's specific
approval and an amendment in its existing source. Do not treat every routine presentation choice
as constitutional, or use creative freedom as standing approval for protected changes.

## The leverage gate

**Reuse before invention.** Before consequential implementation, ask: **has this already
been solved, inside BEYOND or elsewhere, and can we legally reuse or adapt the solution?**

1. Inspect existing BEYOND code and tests, then the relevant entries in
   [`CAPABILITY_MAP.md`](docs/agent/CAPABILITY_MAP.md) and prior decisions. Verify implementation
   truth; a stale summary is not evidence that a capability is missing.
2. Investigate suitable standards, maintained libraries, open-source implementations and proven
   designs to the depth the task warrants. Trivial fixes need no external search; do not repeat
   settled research without a concrete new need or new evidence.
3. Choose the approach that best fits BEYOND: reuse or adapt a suitable solution; build custom
   code when existing options do not adequately fit. Classify the decision:
   `BUILD OWNED` · `USE DEPENDENCY` · `ADAPT UPSTREAM` · `INTEGRATE PROVIDER` · `STANDARDIZE` ·
   `DEFER` · `REJECT`.
4. Every new brief and PR description must include this concise disposition:
   - **REUSE:** name the in-repo surface, proven product pattern or OSS primitive being matched.
   - **OWN:** only the BEYOND-specific mapping to its events, rules and data.
   - **BUILD FROM SCRATCH:** one sentence explaining why existing solutions do not fit, or `none`.
   Link concrete evidence where useful. For trivial repairs, keep these entries short and identify
   the existing path being repaired; no external search or separate report is required.

Prefer legally reusable behavior and proven patterns by default. Own what is specifically BEYOND:
Engine semantics, the lived-day model, provenance, owner-wins Garmin reconciliation, local-first
behavior and FIELD doctrine. This is a reuse boundary, not permission to alter those safeguards.

Check licenses and attribution (including separately licensed data/assets), privacy/security,
compatibility, performance and lifetime maintenance cost. Respect access controls and proprietary
assets. Do not add dependencies merely for convenience or hand-build commodity infrastructure
merely for purity. Reuse does not bypass Protected boundaries or owner approval requirements.

Update the capability map when a significant finding or shipped capability would prevent future
rediscovery or duplicate work; link actual code and preserve useful prior decisions. Do not turn
it into an exhaustive inventory or duplicate the rule in provider-specific instructions.

## Commands

```
npm run typecheck      tsc -b
npm test               vitest run              (full suite: node + real-Chromium browser projects)
npm run test:browser   vitest run --project browser
npm run build          tsc -b && vite build
npm run verify         full local gate; select checks proportionally under DEV-FLOW-002
```

## Protected fixtures — never edit in place

`test-fixtures/protected/*.json` + `MANIFEST.md` — real historical BEYOND backup exports. See
`.claude/rules/protected-fixtures.md` when touching this path.

## Escalate before continuing

Obtain bounded owner approval before crossing any unapproved Protected boundary; do not repeat
approval already given for the objective. Examples: Engine behavior changes; recommendation-
priority changes;
command/event semantic changes; new or destructive schema/migration; correction-model changes;
historical fixture modification; backup-contract changes; removing user capability; changing
TODAY/TRAIN/BODY/MORE primary information architecture; changing Mission/Obligation semantics;
a meaningful new runtime dependency; an external provider/account/backend beyond those approved
(Anthropic and the free food databases, RULES-2026-10-31); paid
infrastructure; a composition change that materially changes how recommendation authority or
user choice is experienced; or a genuine conflict between current code and higher authority.
Stop on unresolved conflicts.

## Pointers

- `docs/PRODUCT_DIRECTION.md` — product vision and creative approach; no implementation authority.
- `docs/PROJECT_GRAYSON_VISION.md` — owner-approved Life OS destination and evolution map.
- `docs/GRAYSON_CAMPAIGN_PLAN.md` — Grayson campaigns and the shared progress tracker (done / in progress / left).
- `docs/agent/PROJECT_GRAYSON_HANDOFF.md` — provider-neutral onboarding for Claude, Duet, Codex and future agents.
- `docs/agent/DEV-FLOW-002.md` — current workflow authority; risk lanes, review, and owner control.
- `docs/agent/CURRENT_CHECKPOINT.md` — the handoff note; read first, update last.
- `docs/agent/EVOLUTION-CHARTER.md` — Gavin's evolution directives (2026-12-26): how proposals are scored, admitted,
  validated and retired. Scores rate proposals, never Gavin.
- `docs/agent/EVOLUTION-BACKLOG.md` — the one scored backlog, the three horizons and the open picks; Next up in
  `docs/agent/GRAYSON-BUILD-ORDER.md` is the short queue taken from it. Start there on "let's work".
- `docs/ROADMAP_1.0.md` — the 1.0 build plan and its Queue (history since 2026-11-19; the backlog replaces the Queue).
- `docs/OPERATOR_INTERFACE_DOCTRINE.md` — constitutional product/interface doctrine; constrains
  future work but never authorizes implementation by itself.
- `docs/UX_DECISIONS.md` — BEYOND UX Decision Register, the canonical locked-decision log.
  Entries recorded after #624 merges live one file each in `docs/decisions/`, part of the same register.
- `docs/agent/BEYOND_ENGINEERING_CONTRACT.md` — the shared engineering invariants.
- `docs/agent/CAPABILITY_MAP.md` — repo-native index into Google Drive's owner-approved
  Research & Reuse Register / Donor & Experience Program: per-domain existing primitives,
  already-adjudicated BUILD/BORROW/ADAPT/INTEGRATE/REJECT rulings, and rejected patterns not to
  re-litigate. Check this before researching a commodity subsystem from scratch.
- `.claude/rules/` — path-scoped detail for Engine, persistence, and protected fixtures.
- `.claude/skills/beyond-drop/SKILL.md` — historical Drop procedures and Factory evidence;
  retained for reference, superseded for new work by DEV-FLOW-002.
- `README.md` — architecture overview and screen map.
