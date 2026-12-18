---
name: sdlc-code-review
description: Independently review a specified change for correctness, requirements coverage, regressions and verification evidence without editing it.
---

# Code review

Read `../sdlc-work/references/roles/reviewer.md` and follow its snapshot, evidence, severity, finding and verdict contract. Review the exact requested changes and their relevant callers without editing or delegating. Verify independence only from host dispatch evidence; if unavailable, report INDEPENDENCE: NOT VERIFIED and REVIEW: PENDING rather than AI_PASS. Do not imply a read-only sandbox from instructions. A standalone review request grants read-only analysis, not implementation, merge or deployment.
