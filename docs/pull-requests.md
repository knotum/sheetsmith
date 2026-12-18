# Sheetsmith pull requests

Use the [shared template][template] and the [workflow][workflow]. The decision categories below apply to Sheetsmith.
The [agent contract](../AGENTS.md) governs permissions and stop conditions throughout.

## Scope and branches

- Link the relevant spec section in the Task. Keep the plan and acceptance criteria in the spec.
- Create a short-lived branch with `gh issue develop <n> --base main --name <type>/<slug> --checkout` from
  current `origin/main`. For a stack, use the preceding branch as the base.
- Aim for one PR per slice. Above about 400 changed lines excluding lock files and fixtures, consider splitting
  the slice into a stack. Give each PR its own tests and explain the split. Ask before combining slices.
- Update affected docs and tick only the criteria the PR fulfils. Push the branch and open a draft.
  Use `Fixes #n` when the PR completes the task and `Part of #n` otherwise.

## Decisions

Keep open questions in the PR where they arise. Never put them in commits or a separate questions file.

- **Decide** covers hard-to-reverse choices with real alternatives, including the public format, dependencies,
  licences and foundations for later phases. Aim for at most five. Link each question to a single inline comment
  on the relevant spec or code line with options and a recommendation. Never submit a PR review.
- **Proposals** contains one pre-checked line per suggestion. Only the maintainer may uncheck one.
- **Decided by the agent** records reversible choices and their reasons. These include names, structure,
  internal APIs, visual details outside the tokens and obvious spec slips.

While questions remain, keep the draft labelled `needs-answers`. Continue unblocked work within scope.
After incorporating all answers, remove the label and comment as specified in the shared workflow.
Only the maintainer sets the PR ready for review and merges by squash.

## Review and evidence

Keep the summary short enough to read in 30 seconds. State the effect, the main risk and any gaps that affect
the merge decision above the template's details block. Mention performance when relevant. Put long test lists,
commands and probe results inside the block.

- Use `Review: deep` for leak rules, text grammar, the IR and the document schema. A session that did not write
  the change checks it before handoff to the maintainer. Record its conclusion in the PR.
- Use `Review: evidence` for other changes and include a short self-review.
- Report `Tests: +N / −M cases`. List every added test by title and explain deletions. Justify any dev dependency
  and list the licences of added fonts and vendored packages.
- Under _How it was checked_, record the commands actually run, counts of passed, failed and skipped cases,
  and every verification gap. Include any required [mutation probe](../test/AGENTS.md#leak-probe).
- Attach the review PNGs named in the slice's _Check_ line. From the repository root, run
  `pnpm sheetsmith build <slug> --root fixtures/content --png` for a fixture.
- Run `gh pr checks --watch`. The PR is done only when all checks on its latest commit are green and the
  evidence and affected docs are complete.

[template]: https://github.com/knotum/.github/blob/main/PULL_REQUEST_TEMPLATE.md
[workflow]: https://github.com/knotum/api/blob/main/docs/process/workflow.md
