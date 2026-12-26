# Writing tests

Verify the change by running it. If an existing test already catches the failure, cite it in the handoff.
A refactor that preserves covered behaviour needs no new case.

- Add a case only if it guards a [contract row](../docs/testing.md#test-contract) and catches a specific failure
  the suite misses. Keep coverage required by the change.
- For a fix, reproduce the bug on the [cheapest layer](../docs/testing.md#layers). Keep one regression case
  that fails before the fix and passes afterwards. Prefer a row in an existing `test.each` table or a
  [fixture](../fixtures/AGENTS.md#choose-the-input).
- Test distinct behaviour once. Repeat across layers, locales or variants only when they can fail independently.
  For example, a clean student IR alone cannot catch an answer in PDF metadata.
- Exercise real code. Skip assertions about internal calls, mock interactions, constants or third-party behaviour.
- Set expectations independently of the code under test. Never mock the unit under test.
- No pixel or image comparisons, whole-PDF snapshots or fixed waits (E-19). Avoid testing configuration for its
  own sake.
- Keep each test as small as the contract allows. Explain any lost coverage.
- If preparing a PR, list added cases by title under _Testing_ and explain each removal.

## Leak probe

When changing the leak test, gaps or variant logic, deliberately introduce an answer into a student variant
for a local run. Run the [leak test](leak.render.test.ts) and confirm it fails for that answer.
Restore the original code, rerun the test and report both results. Never commit the mutation.

For a focused run after setup, use
`mise exec node@22 -- pnpm test:render test/leak.render.test.ts --maxWorkers=2`.
The full suite still runs through `just check`.
