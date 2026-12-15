# Testing

What the tests guard, on which layer, and how to run them. The rules for adding a test are in
[`AGENTS.md`](../AGENTS.md#test-budget); the plan is in [`specs/core.md`](specs/core.md).

## Commands

| Command | Runs | When |
| --- | --- | --- |
| `just verify` | format check, lint, typecheck, logic tests | the agent loop, before every push |
| `just check` | `verify` plus the render tests | before a PR is done; CI on every pull request and on `main` |
| `just format` | Prettier on code, JSON and YAML | after editing |

## Layers

- **Logic** (Vitest, `*.test.ts`): the normaliser, the CLI and the runner, without Typst (the runner's tests use a
  stub release, a temporary pin and cache, and a stub `fetch`). Negative fixtures live in `fixtures/invalid/`, one
  file each, whose first line is `# expect: <code> <line>:<column>`.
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
