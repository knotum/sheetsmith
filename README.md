# sheetsmith

Teaching sheets from YAML: worksheets, tests, answer keys. Under development.

## Development

Node 22.18 or later, pnpm, `tar` with xz support and [`just`](https://github.com/casey/just). `pnpm install`, then
`pnpm sheetsmith setup` once: it downloads the Typst release pinned in [`toolchain.json`](toolchain.json), checks its
SHA-256 and caches it in `.cache/`; a second run uses the cache. Sheetsmith never runs a Typst from the `PATH`. Then
`just verify` (format check, lint, typecheck, logic tests) or `just check` (the full suite). The plan is in
[`docs/specs/core.md`](docs/specs/core.md), the test layers in [`docs/testing.md`](docs/testing.md).

## Usage

A content repository has a `sheetsmith.config.yaml` at its root and one folder per document:
`documents/<subject>/<slug>/document.yaml`; the folder name is the document's slug. The config pins the tool version
(`tool`), sets defaults (`theme`, `lang`, `paper`, `license`, `publish`, `header_fields`, `suffixes`) and names the
subjects; [`schema/config.v1.json`](schema/config.v1.json) describes every key, and unknown keys are errors. A
YAML file anywhere else under `documents/`, or a document folder without a file named exactly `document.yaml`, is an
error rather than a document that never builds.
[`fixtures/content/`](fixtures/content/) is a small example.

A document is YAML: `schema: 1`, `kind: worksheet`, `title`, `subject` (a key of the config's `subjects`, equal to
the subject folder), `level`, `topic`, and either `problems` (numbered problems, each `{ id, items }`) or `items`
(the blocks and parts of one problem without a header). Items are `text`, `heading`, `break`, `part` and `figure`; a
part has an `id`, a `prompt`, and optionally `work` (`{ lines: 4 }`, `{ box: 40mm }`), `solution` and `result`.
Lengths are written in `mm` or `cm`. [`schema/document.v1.json`](schema/document.v1.json) describes every key; start a
document with `# yaml-language-server: $schema=<relative path to it>` for completion in editors. Blocks and fields
that later versions add (tables, notes, further work fields, the page budget `max_pages`) are reported as
`schema/not-in-this-slice`.

`sheetsmith check [slug]` finds the content root (the nearest directory upwards with `sheetsmith.config.yaml`, or
`--root <dir>`), loads the config and every document, and prints each error as `path:line:col code message` with a
`hint:` line below; `--format json` prints the same as JSON. It exits with 1 on any error, else 0. Besides the
schema it checks that ids are unique (`main` is reserved for the problem of an `items` document), that figure files
exist and carry `source` and `license`, and that every part has a `solution` unless it has a gap.

YAML is read as YAML 1.2 and linted: no control characters other than line feeds (tabs only inside a block scalar),
no backslash or `$` in double quotes, no comment after unquoted text, no anchors, aliases or tags. Text with colons,
`#`, quotes or LaTeX belongs in a block scalar (`|`).
