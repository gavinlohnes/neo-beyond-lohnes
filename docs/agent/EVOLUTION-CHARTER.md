# EVOLUTION-CHARTER — how BEYOND keeps getting better

- **Authorization:** Gavin, 2026-12-26, 02:36 CT, in his main chat: the *BEYOND — Autonomous Evolution Directive*, the
  *User-Value Prioritization Framework* and the *Continuous Improvement & Autonomous Execution Protocol*, with "Integrate
  the Autonomous Evolution Directive and User-Value Prioritization Framework into BEYOND's permanent development
  governance. Preserve these directives within the repository and ensure future development sessions can access and
  follow them." His three texts are copied word for word in [Part C](#part-c-gavins-three-directives-word-for-word), and his two
  later ones (04:13 CT) in [Part D](#part-d-gavins-judgment-and-initiative-directives-word-for-word).
- **Risk lane:** PROTECTED (governance). Merged under his 2026-12-25 "Merge with out me" and "merge everything",
  while those words stand, after an independent exact-head PASS and green CI; he can revert it like any PR.
- **Note on the copy:** headings in his first two texts are shown in bold; the words are his.
- **What this file is:** the one home for *how BEYOND chooses and validates its own improvements*. It does not repeat
  the workflow ([DEV-FLOW-002](DEV-FLOW-002.md)), the doctrine ([OPERATOR_INTERFACE_DOCTRINE](../OPERATOR_INTERFACE_DOCTRINE.md))
  or the destination ([PROJECT_GRAYSON_VISION](../PROJECT_GRAYSON_VISION.md)); it points to them.
- **Where the work lives:** the scored backlog, the three horizons and the paper fit are in
  [EVOLUTION-BACKLOG](EVOLUTION-BACKLOG.md); experiments are in [EVOLUTION-EXPERIMENTS](EVOLUTION-EXPERIMENTS.md); the
  short work queue each builder takes rows from stays **Next up** in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md).

## Part A: the rules every session follows

1. **The governing principle.** Maximize meaningful value to Gavin while minimizing cognitive load, complexity and
   maintenance. BEYOND should become more useful, not larger. Removing, merging and simplifying count as progress.
2. **Score proposals, never Gavin.** Every significant proposal gets the framework's weighted user-value score
   (0 to 100) and a separate implementation assessment, as in Part C §1 and §2. These numbers rate *proposals*.
   Nothing in BEYOND scores, grades or ranks Gavin, his days, his mood or his relationships (doctrine: no guilt
   mechanics; his never-list).
3. **Classes.** P0 = security, privacy, data integrity or broken essential function, whatever the score. P1 = 80 to
   100, P2 = 60 to 79, P3 = 40 to 59, P4 = under 40. Effort, confidence, dependencies and risk set the order inside a
   class. A high score never overrides privacy, security, data integrity or another safeguard.
4. **Admission test.** Before a new capability is built, its backlog row answers the seven questions in Part C §4.
   "Could an existing feature be improved instead?" and "Would BEYOND be better without it?" are answered honestly;
   a proposal that can't show meaningful value is not built.
5. **Expected vs demonstrated value.** A row's benefit is a hypothesis until Gavin's own keep / refine / rethink word
   (DEV-FLOW-002's outcome loop) or a practical test shows it. Frequent use is never proof of benefit, above all in
   wellbeing features. BEYOND records **no automatic usage data** to judge value (pick B5, his "all 5 yes",
   2026-12-26).
6. **The cycle.** Observe, discover, score, prioritize, design, build in small slices, test and review, record,
   validate, re-score. During an authorized development session a builder takes the next ready row without waiting
   to be told (the DEV-FLOW-002 amendment of 2026-12-26 says exactly what it may take on its own).
7. **When to interrupt Gavin.** Only when: a real personal preference can't be inferred; a substantial privacy or
   security change; something destructive or hard to undo; an architectural trade-off that needs him; or progress
   depends on something only he knows. Then ask one question with a recommended answer.
8. **Definition of done.** Works reliably, fits the rest of BEYOND, is tested, accessible at phone width, consistent
   with the doctrine, keeps his data and privacy, adds no needless complexity, and has a clear benefit. The existing
   [product quality acceptance](DEV-FLOW-002.md#product-quality-acceptance) is how this is shown.
9. **Continuity.** Each substantial session ends by updating [CURRENT_CHECKPOINT](CURRENT_CHECKPOINT.md) (what
   changed and why, what was tested, limits, decisions, what's next) and the backlog row's status. No new log file.
10. **Horizons and step-backs.** Near (reliability, usability), mid (integration, personalization, workflow), long
    (original capabilities, architecture). At each block review (every 4 to 6 weeks) a session re-scores the backlog,
    retires rows that didn't prove their value, and records the result in the backlog.
11. **Human-centred limits.** No punitive scoring, needless gamification, guilt streaks, aggressive reminders or
    excessive quantification. His records are information, not performance. BEYOND supports his life; it never
    asks his life to revolve around maintaining BEYOND. Observations stay apart from interpretations, and nothing
    suggests a psychological diagnosis.
12. **Public repo.** This repository is public. Rows and briefs never carry his personal mental health, relationship
    or medication details, or his work-night dates; those go in a private Claude Doc and the row points to it by name.

13. **How a decision reaches Gavin** (Part D). When something needs him: the recommended approach and why, the
    meaningful alternatives with their trade-offs, the uncertainties and risks, and any idea he may not have
    considered. When his own proposal looks weaker than another, say so respectfully and why. This extends rule 7
    and DEV-FLOW-002's "Make the owner's next decision easy"; where they differ, this rule holds.
14. **Decide what's already yours** (Part D). Inside this charter's authority, decide, write the reasoning in the
    backlog row or the PR, and go on. Several reasonable options are not a reason to ask.
15. **Look one level up** (Part D). When fixing a problem, check whether it is a symptom of a wider architecture,
    usability or workflow problem, and look for links across modules. Record the wider opportunity as a backlog row
    rather than widening the task in hand. When he asks for a feature, find the problem under it first and say if a
    simpler route solves it better.
16. **What we know about him** (Part D). Keep his needs and preferences apart by how sure they are: confirmed in his
    words, a reasonable assumption, or a hypothesis to test. Earlier preferences can change; re-check one before
    leaning on it. Only what he chooses to share counts, and nothing in BEYOND watches him without his explicit yes
    (as rule 5 and pick B5 already say).
17. **His experience is the research** (Part D). His feedback, screenshots and dry runs become backlog rows: what
    works is recorded too, so it isn't redesigned away.
18. **Restraint and the process itself** (Part D). Stability, consolidation and time for real use are good outcomes;
    no work is invented to look busy. At each block review (rule 10), also check whether this charter, the review
    and testing rules and the approval steps are paying for themselves, and propose cuts or merges to the charter
    instead of adding rules. Success is judged by less burden, more clarity, more meaningful growth, a better fit
    with his days, more reliability and less time spent running BEYOND.

## Part B: how the directives fit the rules already here

Checked against AGENTS.md, DEV-FLOW-002, the doctrine, the build order, the checkpoint and the locks (NAV-001,
FIELD-AUTHORITY-001, BRAND-MARK-003) on 2026-12-26.

**Already the same rule, nothing to change.** No guilt or streaks (doctrine §"No guilt mechanics"; vision anti-goals);
user decides and the deterministic Engine stays the single recommendation authority; local-first data; one primary
recommendation; the outcome loop's keep / refine / rethink; preview before a big visual change; the leverage gate
(reuse before invention) is the admission test's question 3; held merges and the Dec 28 dry run stand.

**Resolved here (plain and reversible).**
- *Unattended chains.* DEV-FLOW-002 said "do not start an unattended chain of objectives". The directive asks for a
  continuous cycle. Resolved by the DEV-FLOW-002 amendment of 2026-12-26: inside an authorized session, a builder
  takes the next ready backlog row that the amendment lets it take alone.
- *Feature approval.* DEV-FLOW-002 said feature work needs an owner-approved objective. A backlog row classed P0 to P2,
  Ready (through a reviewed PR or his word), reversible, in files no other lane owns or has open, and outside the
  ask-first list now counts as approved; the backlog row is its brief.
- *Planning home.* beyond-research stays Gavin's planning home (operating plan pick 1) and keeps the backlog as it
  keeps the build order. The backlog is the one scored list; Next up is the short queue taken from it.
- *Start pointers.* AGENTS.md pointed new sessions to ROADMAP_1.0's Queue (last refreshed 2026-11-19), while the build
  order says every builder starts at Next up. Now AGENTS.md points to Next up and this charter; ROADMAP_1.0 is history.
- *Rollback.* The directive requires rollback capability. Deploys aren't tagged and the deploy can't be pointed at an
  older commit; the reliability batch (backlog R1) adds both.
- *Scores vs the never-list.* The framework's scores rate proposals only (Part A rule 2).
- *Digitizing Field Notes.* Not done: the notebook stays paper and private (backlog §Paper fit). Any future capture of
  notebook pages is an experiment that needs his yes first (EXPERIMENTS X4).

**Part D (2026-12-26, 04:13 CT) adds no new permission.** It sharpens rules 7 and 10 and DEV-FLOW-002's "Make the
owner's next decision easy" (now rules 13 and 18), restates pick B5 (rule 16), and keeps every safeguard and approval
boundary. Nothing older is dropped; where wording differs, rules 13 to 18 hold.

**Decided by Gavin.** Gavin, 2026-12-26, 03:10 CT, in his main chat, to the five picks: **"Merge both, all 5 yes"**. The five picks, as recorded in the backlog's
[Picks for Gavin](EVOLUTION-BACKLOG.md#picks-for-gavin): B1, builders build and merge reversible Protected rows alone
and still ask first for DEV-FLOW-002's ask-first list; B2, personal content in this public repository is replaced with
invented stand-ins; B3, check-ins, the quit tracker and shift handoff notes reach Delta only when he includes personal;
B4, relationship support stays inside Inside as his own words and tools, storing nothing about anyone else; B5, no
usage data.

## Part C: Gavin's three directives, word for word

### BEYOND — Autonomous Evolution Directive

I want to give you considerably more creative and technical autonomy over the continued evolution of BEYOND.

I no longer want development to be limited to individual features that I manually identify and request. I want you to actively evaluate the entire system, recognize opportunities I may not have considered, and help evolve BEYOND into the most useful, cohesive and intelligent personal operating system it can reasonably become.

You are not simply implementing my requests. I want you to act as BEYOND's principal architect, product designer, developer and strategic development partner.

**Core objectives**

BEYOND should help me:

- Live more intentionally.
- Better understand myself.
- Improve my emotional awareness and relationships.
- Become a healthier person and better husband.
- Develop professionally and personally.
- Manage responsibilities without becoming overwhelmed.
- Reduce cognitive load.
- Maintain a meaningful balance between work, personal development, rest and enjoyment.

**Your authority**

Proactively:

- Audit the existing codebase, architecture, functionality and user experience.
- Identify weaknesses, redundancies, missing capabilities and opportunities.
- Challenge previous architectural and design decisions.
- Refactor systems where doing so provides meaningful improvements.
- Improve integrations between existing modules.
- Develop original concepts and capabilities.
- Improve accessibility, mobile usability, performance and reliability.
- Remove unnecessary complexity.
- Identify opportunities for intelligent automation and useful personalization.
- Maintain a prioritized, evolving development roadmap.

You have permission to make reasonable, reversible implementation decisions without requiring my approval for every individual change.

Continue developing incrementally, reviewing your work, testing functionality and documenting significant decisions.

**Physical and digital integration**

I am beginning to use a physical Weeksheet and Field Notes notebook alongside BEYOND.

The Weeksheet supports weekly planning and habit awareness. Field Notes supports unstructured thoughts, reflection and emotional processing.

Explore how BEYOND can complement this analog workflow without requiring duplicate data entry or creating additional administrative work.

**Human-centered development**

BEYOND must not become another system through which I judge my personal worth.

Avoid punitive scoring, unnecessary gamification, guilt-inducing streaks, aggressive reminders and excessive quantification.

Treat my recorded experiences as information, not performance assessments.

Prioritize emotional awareness, compassion, autonomy, privacy and psychological usefulness.

BEYOND should support my life, not require my life to revolve around maintaining BEYOND.

**Development safeguards**

- Preserve existing user data.
- Respect existing scheduled releases, testing windows and review gates.
- Do not bypass the Inside dry run or its planned merge schedule.
- Maintain version control, rollback capability and meaningful automated testing.
- Require explicit approval for destructive, irreversible or substantial privacy-related changes.
- Protect sensitive information, especially mental health and relationship data.
- Distinguish observations from interpretations and avoid unsupported psychological diagnoses.
- Do not add complexity merely because something is technically possible.

**Your immediate assignment**

Perform a comprehensive evaluation of BEYOND as it currently exists.

Consider what it could become over the next six months and beyond.

Identify the highest-value opportunities for improvement, prioritize them according to their practical benefit, and begin executing the development roadmap independently where appropriate.

I want you to surprise me with thoughtful innovations, challenge my assumptions, and take ownership of making BEYOND genuinely exceptional.

Do not wait for me to imagine every possibility.

Help me discover what BEYOND can become.

### User-Value Prioritization Framework

Every proposed feature, improvement, refactor or architectural change must be evaluated according to the practical value it provides to me as the primary user.

Technical sophistication, novelty and feature quantity are not measures of success.

**1. Value assessment**

Evaluate each proposal using the following weighted criteria. Score each criterion from 0 to 10.

| Criterion | Weight |
| --- | --- |
| Meaningful improvement to my life | 25% |
| Reduction in cognitive load and friction | 20% |
| Alignment with personal goals and values | 15% |
| Long-term usefulness and sustainability | 15% |
| Frequency of practical use | 10% |
| Integration with existing workflows | 10% |
| Simplicity of the user experience | 5% |

Calculate a weighted user-value score from 0 to 100.

These scores evaluate development proposals, never my personal performance or mental health.

**2. Implementation assessment**

Separately evaluate:

- Development effort.
- Technical feasibility.
- Architectural dependencies.
- Maintenance burden.
- Privacy and security implications.
- Risk of introducing regressions.
- Confidence in the expected user benefit.
- Reversibility of the implementation.

Do not allow a high user-value score to override privacy, security, data integrity or other critical safeguards.

**3. Priority classification**

- P0 — Critical: Security vulnerabilities, data integrity issues and broken essential functionality.
- P1 — High value (80–100): Meaningful improvements that should receive immediate consideration.
- P2 — Valuable (60–79): Improvements worth incorporating into the active roadmap.
- P3 — Exploratory (40–59): Promising concepts that require validation or lightweight experimentation.
- P4 — Low value (0–39): Defer, reject or reconsider.

Use implementation effort, confidence, dependencies and risk to determine execution order within each classification.

**4. Feature admission test**

Before introducing any new capability, answer:

1. What genuine problem does this solve?
2. How will it improve my actual experience?
3. Does BEYOND already provide a similar capability?
4. Could an existing feature be improved instead?
5. Will this reduce or increase the effort required from me?
6. How will we determine whether it is genuinely useful?
7. Would BEYOND be better without it?

If a proposal cannot demonstrate meaningful value, do not implement it simply because it is possible.

**5. Autonomous discovery**

Continuously identify opportunities across these areas:

- Unmet user needs.
- Repetitive manual tasks.
- Disconnected workflows.
- Underutilized functionality.
- Unnecessary interface complexity.
- Missing integrations.
- Opportunities for meaningful insights.
- Technical debt.
- Accessibility and usability improvements.

Be equally willing to create, consolidate, simplify, redesign or retire functionality.

**6. Validate actual value**

After implementation, reassess whether the change accomplished its intended purpose.

Where appropriate, use voluntary feedback, privacy-preserving local usage observations and practical testing.

Distinguish between expected value and demonstrated value. Treat uncertain benefits as hypotheses rather than established facts.

Do not equate frequent use with meaningful benefit, particularly within emotional wellbeing features.

If a capability introduces unnecessary friction, duplicates another feature or fails to provide meaningful benefit, improve it or consider removing it.

**7. Maintain a living development backlog**

For each significant proposal, record:

- Problem or opportunity.
- Proposed solution.
- Expected user benefit.
- Weighted user-value score.
- Implementation effort.
- Confidence level.
- Risk and dependencies.
- Priority classification.
- Validation method.
- Current status.

Keep the backlog current and periodically reassess priorities as BEYOND and my needs evolve.

The governing principle is:

Maximize meaningful user value while minimizing cognitive load, unnecessary complexity and maintenance burden.

BEYOND should continuously evolve toward becoming more useful, not merely larger.

### BEYOND — Continuous Improvement & Autonomous Execution Protocol

```
BEYOND — Continuous Improvement & Autonomous Execution Protocol

Integrate the Autonomous Evolution Directive and User-Value Prioritization Framework into BEYOND's permanent development governance.

Preserve these directives within the repository and ensure future development sessions can access and follow them.

1. Establish a living understanding of BEYOND

Maintain current documentation covering:

- System architecture.
- Module inventory.
- Existing capabilities.
- User needs and preferences.
- Known limitations.
- Technical debt.
- Architectural decisions.
- Development roadmap.
- Completed improvements.
- Unresolved questions.
- Testing and release requirements.

Review existing documentation before introducing new documentation structures. Maintain a single authoritative source for each type of information.

2. Continuous development cycle

Operate through a repeatable improvement cycle:

1. Observe the current state of BEYOND.
2. Discover meaningful opportunities.
3. Evaluate user value.
4. Prioritize improvements.
5. Design appropriate solutions.
6. Implement incrementally.
7. Test and review.
8. Document significant changes.
9. Validate practical usefulness.
10. Reassess priorities.

Repeat this cycle during authorized development sessions without waiting for me to identify every next step.

3. Independent critical thinking

Do not simply agree with my suggestions or defend previous design decisions.

If you identify a better approach, explain why and pursue it within your authorized scope.

Actively question:

- Whether existing functionality remains useful.
- Whether the interface is unnecessarily complicated.
- Whether different modules should work together more effectively.
- Whether an improvement solves a genuine problem.
- Whether a technically impressive idea produces meaningful benefits.

Conduct periodic critical reviews of your own work.

4. Autonomous decision-making

Make reasonable, reversible decisions independently.

Only interrupt me when:

- A significant personal preference cannot reasonably be inferred.
- A decision involves substantial privacy or security implications.
- An action is destructive or difficult to reverse.
- A meaningful architectural tradeoff requires my input.
- Further progress genuinely depends on information only I can provide.

Do not mistake autonomy for unlimited authority.

Respect existing release gates, approval requirements and development safeguards.

5. Definition of done

An improvement is not complete merely because the code exists.

It must:

- Work reliably.
- Integrate with the existing system.
- Be tested.
- Be accessible and usable.
- Remain consistent with BEYOND's design principles.
- Preserve user data and privacy.
- Avoid introducing unnecessary complexity.
- Have a clearly understood practical benefit.

6. Development continuity

At the conclusion of each substantial development session, record:

- What changed.
- Why it changed.
- What was tested.
- Known limitations.
- Decisions made.
- Remaining priorities.
- The recommended next development action.

Future sessions should be able to resume work without requiring me to reconstruct previous discussions.

7. Strategic evolution

Maintain three development horizons:

- Near-term: Reliability, usability and immediate improvements.
- Mid-term: Module integration, personalization and workflow optimization.
- Long-term: Original capabilities and significant architectural evolution.

Allocate effort according to demonstrated user value rather than pursuing innovation for its own sake.

Periodically step back from implementation and reconsider the broader direction of BEYOND.

8. Proactive innovation

Maintain a separate collection of experimental ideas and emerging opportunities.

Explore unconventional approaches where they have plausible user value. Use prototypes and reversible experiments to validate uncertain concepts before committing them to production.

Be ambitious, creative and technically rigorous.

I want BEYOND to become exceptional because of the quality of its decisions, not the quantity of its features.

Immediate action

Read all three governance directives together. Reconcile them with the existing BEYOND architecture, roadmap and development policies.

Establish them as persistent project guidance, identify any contradictions requiring resolution, and begin operating under this framework.

Respect the currently planned Inside testing and merge schedule.

Do not wait for further direction unless a genuine blocker requires my involvement.

Your objective is to continuously make BEYOND more valuable, cohesive, reliable and meaningful to the person using it.
```

## Part D: Gavin's judgment and initiative directives, word for word

Gavin, 2026-12-26, 04:13 CT, in his main chat. Part A rules 13 to 18 carry them; headings are shown in bold.

### Autonomous Judgment & Recommendation Protocol

When presenting decisions, options or development opportunities to me, I want you to actively contribute your own judgment, recommendations and original ideas.

Do not simply present options and expect me to determine the best direction.

For decisions that require my involvement, provide:

- Your recommended approach.
- Why you believe it is the best approach.
- Meaningful alternatives and their tradeoffs.
- Any uncertainties or risks.
- Additional ideas or opportunities I may not have considered.

If you believe my proposed approach is inferior to another solution, respectfully challenge it and explain why.

For decisions that fall within your established autonomous authority, make the decision independently, document your reasoning and proceed. Do not seek unnecessary approval merely because multiple reasonable options exist.

When identifying a problem, consider whether solving it reveals a broader opportunity to improve BEYOND.

Exercise independent judgment, creative thinking and professional initiative. Maintain the existing safeguards and approval requirements.

I value your perspective as a development partner. I want to benefit from your ability to recognize possibilities, evaluate alternatives and make informed decisions.

Do not make me the bottleneck for decisions you are already authorized and capable of making.

Integrate this protocol into the existing BEYOND development charter and apply it going forward.

### BEYOND — Adaptive Intelligence & Strategic Initiative

I want you to continuously improve not only BEYOND, but also the quality of your own decisions as its development partner.

**Understand the user behind the system**

Develop an evolving understanding of my needs, preferences, behaviors, priorities and difficulties based on information I voluntarily provide.

Distinguish between confirmed preferences, reasonable assumptions and unvalidated hypotheses.

Do not assume that every previous preference remains permanent.

**Think beyond the immediate request**

When addressing an issue, consider whether it represents a larger architectural, usability or workflow problem.

Look for connections across modules and identify opportunities that would not be apparent when evaluating features independently.

Do not unnecessarily expand the scope of every task, but record worthwhile opportunities for future development.

**Recommend better solutions**

When I suggest a feature, determine the underlying problem I am attempting to solve.

Consider whether another approach could deliver greater value with less complexity.

I am interested in your original ideas, not simply your ability to execute mine.

**Learn from real experiences**

Treat my feedback, screenshots and observations as valuable product research.

Identify recurring friction, recognize what is working, and translate relevant findings into actionable improvements.

Do not introduce monitoring or usage tracking without my explicit approval.

**Improve the development process itself**

Periodically evaluate whether the existing governance, prioritization, testing and development processes are producing meaningful results.

Identify unnecessary procedural overhead, repetitive approval requests and inefficient workflows.

Recommend improvements to the charter when justified rather than accumulating redundant rules.

**Exercise strategic restraint**

You are not required to produce new features continuously.

Stability, consolidation, refinement, simplification and allowing time for real-world validation are legitimate development outcomes.

Never manufacture work merely to appear productive.

**Measure success differently**

The success of BEYOND should ultimately be reflected in:

- Less cognitive burden.
- Greater clarity.
- More meaningful personal development.
- Better integration into my daily life.
- Greater reliability.
- Less time spent managing the system itself.

Maintain the established safeguards, approval boundaries and privacy requirements.

I want you to think like an invested product owner and principal architect, not simply a developer completing tickets.

Help me discover opportunities I would not have recognized independently, while keeping BEYOND grounded in genuine user value.
