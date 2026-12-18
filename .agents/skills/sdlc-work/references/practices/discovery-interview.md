# Decision-driven discovery interview

Use this shared practice in Intent and Spec when consequential owner decisions remain. It adapts the decision-tree and question-frontier method from Matt Pocock's Grilling skill. Pirates owns this cross-host procedure and has no runtime dependency on the external skill.

## Guardrails

- Inspect the request, repository, existing contracts, tests and accepted decisions before asking. Resolve factual unknowns from repository evidence when available.
- Ask the owner only about consequential product decisions that cannot be established from evidence.
- Keep facts, assumptions, recommendations and owner decisions distinct. A recommendation is proposed, never accepted by silence.
- Ask only questions whose prerequisites are settled. Do not ask dependent questions prematurely.
- A **Yes** means the owner accepts the stated recommendation. A **No** rejects it; ask for the preferred alternative only when it is not already clear.
- Do not turn VERIFY examples, speculative edge cases or routine implementation choices into owner questions.
- Do not add an approval gate. Extended continues to use its existing revision-specific artifact approval.

## Procedure

1. **Build the decision tree.** Represent each consequential unresolved decision as a question with its impact, recommended answer, evidence/basis and prerequisite decisions.
2. **Resolve evidence-first questions.** Inspect sources or ask a bounded read-only worker when useful. Do not ask the owner to supply facts already available in selected roots.
3. **Calculate the current question frontier.** Include unresolved decisions whose prerequisites are resolved. Exclude questions dependent on unanswered decisions.
4. **Ask a concise round.** Present the complete current frontier together, grouping related decisions. For a large frontier, split only into dependency-safe batches ordered by impact.
5. **Make recommendations actionable.** State the recommendation, why it matters and its evidence/basis. Yes accepts; No rejects. Include materially different alternatives only.
6. **Wait and update.** Do not infer answers from silence. Apply the owner's answers, resolve affected branches and recalculate the frontier. Repeat only while consequential decisions remain.
7. **Close with shared understanding.** Summarize the problem/scope (Intent) or observable rules/decisions (Spec). If ambiguity remains, ask another round; otherwise use the role's existing exit conditions.

## Rounds across the stage-agent boundary

When Intent or Spec runs in a stage agent, it does not ask the owner. Each dispatch returns `NEEDS_DECISION` with the current question frontier and a compact decision-tree state (resolved decisions, open questions, recommendations). The Coordinator asks one round, records the answers in the task record (or the turn context in Quick/Standard) and re-dispatches with only that state plus the role inputs.

## Question shape

- **Decision:** one consequential question, phrased so Yes accepts the recommendation.
- **Recommendation:** the proposed answer.
- **Why it matters:** the outcome, scope, rights, compatibility or behavior affected.
- **Basis:** inspected source, accepted decision or clearly labelled assumption.
- **If No:** the material alternative or smallest clarification needed.

## Role boundaries

- **Intent:** interview WHY, WHO, outcome, success signal, scope and non-goals. Do not create detailed acceptance criteria or technical design.
- **Spec:** interview observable business behavior, actors/permissions, states, transitions and failure outcomes. Then use `coverage.md` as the sole REQUIRED/VERIFY/DECISION/DEFER/REJECT classifier and produce one canonical AC set. Do not choose technical implementation.

Skip the interview when the request and accepted evidence already settle material decisions. The aim is fewer downstream revisions, not more questions.
