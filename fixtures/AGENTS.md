# Fixtures

Write short, synthetic examples here. No real people, schools, addresses, student work, exam tasks, textbook
pages, outside worksheets or material from content repositories. Use German only for `lang: de` examples.

## Choose the input

- `content/documents/<subject>/<slug>/document.yaml` for valid input. Keep the slug unique across subjects.
  Run `pnpm sheetsmith check --root fixtures/content` from the repository root.
- `invalid/<name>.yaml` for a single document error, or `invalid/config/<name>/` for a whole content root.
  Put `# expect: <code> <line>:<column>` on the first line of the offending YAML file. In SVG use
  `<!-- expect: <code> <line>:<column> -->`. Expect exactly one error. Run `pnpm test test/invalid.test.ts`.
- `render/leak/` for answer isolation. Use a unique sentinel and check it appears where allowed.
  Follow the [leak probe](../test/AGENTS.md#leak-probe) when changing the leak test or variant logic.

Read the [YAML conventions](../docs/specs/core.md#yaml-conventions) before writing formulas. Double quotes
turn `\f` in `\frac` into a form feed. A space before `#` in a plain scalar starts a comment.

## Review pages

Run `pnpm sheetsmith build <slug> --root fixtures/content --png` from the repository root.
Inspect the pages in `fixtures/content/build/<slug>/`. Attach the PNGs named in the slice's _Check_ line
to the PR. Keep generated output out of git.
