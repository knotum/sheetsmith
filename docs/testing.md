# Testing

What the tests guard, on which layer, and how to run them. The rules for adding a test are in
[`AGENTS.md`](../AGENTS.md#test-budget); the plan is in [`specs/core.md`](specs/core.md).

## Commands

| Command | Runs | When |
| --- | --- | --- |
| `just verify` | format check, lint, typecheck, generated schemas up to date, `sheetsmith check` of `fixtures/content/`, logic tests | the agent loop, before every push |
| `just check` | `verify` plus the render tests | before a PR is done; CI on every pull request and on `main` |
| `just format` | Prettier on code, JSON and YAML | after editing |
| `just schema` | regenerates `schema/*.json` from the zod schemas (`verify` fails while they differ) | after changing a schema |

## Layers

- **Logic** (Vitest, `*.test.ts`): the normaliser, the CLI and the runner, without Typst (the runner's tests use a
  stub release, a temporary pin and cache, and a stub `fetch`). Negative fixtures live in `fixtures/invalid/`; each
  must produce exactly the one error its first line names, `# expect: <code> <line>:<column>`, with a hint.
  `test/invalid.test.ts` runs them all from one table:
  - `fixtures/invalid/<name>.yaml` is checked as a document on its own, without a config: the YAML layer, the
    schema (`schema-*.yaml`) and the document lint (`lint-*.yaml`). A file a fixture refers to, such as a figure,
    lies in `fixtures/invalid/figures/`.
  - `fixtures/invalid/config/<name>/` is a content root, checked as a whole from inside it, for errors that need one:
    config and discovery errors, and the document's subject against the config and its folder
    (`lint/unknown-subject`, `lint/subject-folder`), and a figure outside the root, by its path or by a symbolic
    link (`lint/missing-file`, fixtures `config/figure-outside` and `config/figure-symlink`); the expect line sits in
    the file the error points to (`sheetsmith.config.yaml`, or a `document.yaml`).
    Each also runs through `sheetsmith check`, which must exit with 1 and print `path:line:col code message` and a
    `hint:` line.

  The expect line may also sit in a `.yml` file (`config/missing-document` points at a misspelt `document.yml`).
  A new error code gets a fixture there, not a new test - except a `text/*` code, which gets a row in the text
  grammar table (below). Not guarded, because a fixture cannot express them: the errors without a place in a file
  (`config/not-found`, `config/unknown-slug`) and `yaml/unreadable` (file permissions do not survive git). `fixtures/content/` is the fixture content repository; `just verify` runs
  `sheetsmith check` on it, so a lint rule that flags valid content fails the loop. Its documents cover the phase-A
  format: `slit` uses `problems` with every phase-A item and field, `pendulum` the `items` shorthand, `line` every
  construct of the text grammar in fields of both text classes. A clean check writes their IR to
  `fixtures/content/build/` (ignored by git).
  Every fixture config pins `tool:` to the version in `package.json`, as a content repository must: a version bump
  changes the `tool:` line of `fixtures/content/` and of each `fixtures/invalid/config/*/` in the same commit
  (`fixtures/invalid/config/tool-version/` excepted, which pins another version on purpose).
  - **Text grammar** (`src/text/parse.test.ts`): one `test.each` table with a row per construct of the spec's
    grammar table, per escape (every ASCII punctuation character) and per inline-only rule, and one with every
    `text/*` error at its offset in the loaded value, with a hint. The expected trees are written by hand. Where such
    an offset lies in the file is guarded by the fixtures `fixtures/invalid/text-*.yaml`, one per scalar style:
    literal (`|`, also with an indentation indicator), folded (`>-`), plain over two lines, single-quoted with `''`,
    double-quoted. `text/folded-scalar` is found in the scalar's source lines, not in the loaded value, so it has no
    row in the table; its fixtures (`text-folded-scalar*.yaml`) guard it.
  - **IR** (`test/ir.test.ts`): the IR of every document in `fixtures/content/` validates against the committed
    `schema/ir.v1.json`, read by Ajv rather than by the zod schema it is generated from.
- **Render** (Vitest with the pinned Typst, `*.render.test.ts`): builds fixture documents and reads the PDFs back -
  text, bytes, fonts and layout markers. Never pixels: the look is checked by hand (E-19). Run `pnpm sheetsmith
  setup` once first. Render tests then run offline: the runner gives Typst no network, so a package that is not in
  `vendor/` fails instead of being downloaded.

## Test contract

What users rely on, and what costs rights or data when wrong:

| Contract | Layer |
| --- | --- |
| Every author error names file, line, column, code and hint | Logic (Vitest): negative fixtures |
| No answer in a student variant (text, alt text, PDF bytes); no solution in `key` | Render (Vitest + pinned Typst): leak test with sentinels; mutation probe |
| The PDF shows the document's text in order | Render: tree-equals-PDF |
| Same input, same bytes | Render: two builds |
| Nothing silently lost: oversize units, warnings, unknown placeholders, missing fonts fail | Render: fixtures |
| Gap sizes and the gap line pitch | Render: layout markers |
| Theme switch restyles text and figures | Render: staged SVG and font checks |
| The pinned runner never uses another Typst | Logic |

Not guarded: the look (manual page review, E-19), configuration files, constants.
