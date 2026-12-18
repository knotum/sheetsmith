# Writing tests

Use these rules for tests here and beside the code in `src/`. Start with the
[test contract](../docs/testing.md#test-contract) and choose the cheapest [layer](../docs/testing.md#layers)
that can catch the bug.

- Every test must guard a contract row and catch a specific bug. Give each fix one regression case.
- Prefer a row in an existing `test.each` table or a new fixture. For invalid input, follow the
  [negative fixture format](../fixtures/AGENTS.md#choose-the-input) in the existing suite.
- Set expectations independently of the code under test. Never mock the unit under test.
- No pixel or image comparisons, whole-PDF snapshots or fixed waits (E-19). Avoid testing configuration for its
  own sake.
- Add fewer test lines than code lines, excluding fixtures. Explain any excess in one sentence in the PR.
- In the PR, give `Tests: +N / −M cases`, list each added title and explain deleted cases.

## Leak probe

When changing the leak test, gaps or variant logic, deliberately introduce an answer into a student variant
for a local run. Run the [leak test](leak.render.test.ts) and confirm it fails for that answer.
Restore the original code, rerun the test and record both results in the PR. Never commit the mutation.

For a focused run after setup, use `pnpm test:render test/leak.render.test.ts`. The full suite still runs
through `just check`.
