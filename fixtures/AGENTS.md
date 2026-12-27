# Fixtures

Write short, synthetic examples here. No real people, schools, addresses, student work, exam tasks, textbook
pages, outside worksheets or material from content repositories. Use German only for `lang: de` examples.

## Choose the input

- `content/documents/<subject>/<slug>/document.yaml` for valid input. Keep the slug unique across subjects.
  Run `mise exec node@22 -- pnpm sheetsmith check --root fixtures/content` from the repository root.
- `invalid/<name>.yaml` for a single document error, or `invalid/config/<name>/` for a whole content root.
  Put `# expect: <code> <line>:<column>` on the first line of the offending YAML file. In SVG use
  `<!-- expect: <code> <line>:<column> -->`. Expect exactly one error.
  Run `mise exec node@22 -- pnpm test test/invalid.test.ts --maxWorkers=2`.
- `render/leak/` for answer isolation. Use a unique sentinel and check it appears where allowed.
  Follow the [leak probe](../test/AGENTS.md#leak-probe) when changing the leak test or variant logic.

Read the [YAML conventions](../docs/specs/core.md#yaml-conventions) before writing formulas. Double quotes
turn `\f` in `\frac` into a form feed. A space before `#` in a plain scalar starts a comment.

## Review pages

From the repository root run `mise exec node@22 -- pnpm sheetsmith build --root fixtures/content --png`.
For one worksheet, put its slug after `build`, as in
`mise exec node@22 -- pnpm sheetsmith build pendulum --root fixtures/content --png`.
Inspect the pages in `fixtures/content/build/<slug>/` and report what you checked. For a requested PR,
attach the PNGs named in the slice's _Check_ line. Keep generated output out of git.
