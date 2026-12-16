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

Text fields follow a small, closed grammar: paragraphs separated by a blank line, flat lists (`- ` or `1. ` at the
start of a line), `**strong**`, `*emphasis*`, `` `code` ``, `$math$` in LaTeX, display math (a line `$$ … $$`, or the
lines between two lines that are exactly `$$`), gaps `{{answer}}` and `{{answer | width=l}}` (`s`, `m`, `l`, `line` or
a length), references `[@id]` and links `[text](https://…)`. A backslash makes ASCII punctuation literal (`\$`, `\*`,
`\{`, `\\`); every other `$` delimits math. `result`, `heading`, captions, field labels and `given` hold one paragraph:
no blank line, list or display math. Anything else from Markdown or Typst (headings, HTML, tables, images, `#`
code, `_emphasis_`) is a `text/*` error at its line and column, and so is `{{` inside math, where a text gap would
print its answer (a gap in a formula is `\gap{…}`, which comes with math gaps). Write text with more than one
paragraph, a list or display math in a literal block scalar (`|`): a folded (`>`), plain or quoted scalar joins its
lines, so a blank line there, or a line that would start a list item, display math or a construct outside the grammar,
is a `text/folded-scalar` error.

`sheetsmith check [slug]` finds the content root (the nearest directory upwards with `sheetsmith.config.yaml`, or
`--root <dir>`), loads the config and every document, and prints each error as `path:line:col code message` with a
`hint:` line below; `--format json` prints the same as JSON. It exits with 1 on any error, else 0. Besides the
schema and the text grammar it checks that ids are unique (`main` is reserved for the problem of an `items`
document), that figure files exist and carry `source` and `license`, and that every part has a `solution` unless it
has a gap. A check without errors writes each document's intermediate representation (IR) to `build/<slug>/ir.json`
in the content root (`--format json` names each file): the document after defaults, numbering and parsing, as the
renderer reads it. A check with errors removes the IR an earlier check left for the documents it checked.
[`schema/ir.v1.json`](schema/ir.v1.json) describes it; it is no stable interface before the web phase.

`sheetsmith build [slug] [--root <dir>] [--variant <v>]… [--paper a4|letter] [--png]` checks first, then renders
each document in four variants - `write` (with writing space), `compact`, `solution` and `key` - into
`build/<slug>/<slug><suffix>.pdf`, with the config's `suffixes` (`--variant` picks some, `--paper` overrides the
config's `paper`). `--png` also writes every page as a PNG at 144 ppi for review. It renders only with the pinned
Typst. The build stages what a render needs below the content root's `build/`: the Typst package, the theme's
tokens (`build/theme.json`), and per document its IR, the student form of its IR (`ir.student.json`) and the
expanded footer; the package reads nothing else. `write` and `compact` are given the student form, which holds no
solution, result, answer, hint or mistake and no answer of a text gap (`{{…}}`); a formula with `\gap` has no
student form until math gaps are blanked, and math is not rendered yet. Every page shows a running header
(subject · topic), the title block (kind · subject · unit and the title, or the variant's name in `solution` and
`key`), and a footer from the theme's templates with the revision stamp: the short hash and date of the last commit
that touched the document's folder, with `+` for uncommitted changes (a folder no commit has touched yet gets
`HEAD` with `+`), or `SHEETSMITH_REVISION` and `SHEETSMITH_DATE` outside git. The fill-in line (`header_fields`)
is on page 1 of `write` and `compact`.

This version draws text, lists, strong, emphasis, code and links, headings, breaks, problem headers, given values
and part prompts. A document with math, gaps, references or figures fails with `render/not-implemented` at the
field that holds them, and leaves no PDF of an earlier build. Work fields, solutions, results and the key's lines
are not drawn yet: `solution` shows the prompts without their solutions, `key` only its title block, and `write`
has no writing space, so these PDFs are not complete. Any Typst warning fails the build and leaves no PDF for that
variant.

The theme is `themes/<name>/`: `tokens.json` (every colour, font, size and space), `fonts/` and `assets/`.
`default` is built in: Source Sans 3 and Source Code Pro, both under the SIL Open Font License 1.1 (licence files
beside the fonts). Its math font, Libertinus Math, is not shipped yet; it comes with math rendering (slice B1). A theme sets every token; Typst uses only the fonts in the theme's `fonts/`, so a font family
that is not there fails the build. The footer's tokens are templates: `{page}`, `{pages}`, `{title}`, `{topic}`,
`{subject}`, `{license}`, `{authors}`, `{variant}` and `{t.<key>}` for a string of the locale; an unknown
placeholder fails the build. Fixed strings come from [`locales/en.yaml`](locales/en.yaml); a `lang` without a
locale is an error.

YAML is read as YAML 1.2 and linted: no control characters other than line feeds (tabs only inside a block scalar),
no backslash or `$` in double quotes, no comment after unquoted text, no anchors, aliases or tags. Text with colons,
`#`, quotes or LaTeX belongs in a block scalar (`|`).
