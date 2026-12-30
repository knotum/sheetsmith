# Spec: Sheetsmith core (YAML worksheets to print PDFs, phase 1)

> Accepted on 2026-12-15. The [requirements](#requirements) record the checks for phases A and B.
> The [lab amendment](lab.md) supersedes the original design where it specifies a change.
> See [phase C](#phase-c---remaining-fields-themes-page-review) and [phase D](#phase-d---figure-tooling-publishing-authoring)
> for the current scope.
> See the [user guides](../public/index.md) for the supported CLI and document format.
> This spec is also the decision record for phase 1 (no separate ADRs): _Decisions_ and _Rules of the arc_ carry the
> why. Facts marked (verified) were run with Typst 0.15.1, mitex 0.2.8, KaTeX 0.19.1, `yaml` 2.9.1 and poppler 24.02
> during two independent reviews of the draft; everything else is design.

## Problem statement

Teachers and tutors write their own worksheets in word processors. The result is not reusable: every sheet is a
one-off file, solutions live in a second file that drifts, writing space is drawn by hand, formulas are typed with
an equation editor, figures are pasted screenshots, and the design changes from sheet to sheet. Nothing can be
checked, versioned or rendered for the web later.

Sheetsmith turns a worksheet into data: one YAML document holds the tasks, their writing space, their solutions and
their machine-readable answers. A build step validates it, normalises it into a JSON intermediate representation
(IR), and a Typst theme package renders the IR into print PDFs in four variants. Design comes from a swappable
theme, so one tool serves any number of brands. The IR is designed so a later web view and an interactive practice
mode can read the same documents without a format change.

## Goals

- Author a worksheet once, in YAML with a small text grammar, LaTeX math and inline gaps, and get four PDFs from it:
  with writing space, compact, full solution, short answer key.
- Errors point to the author's file, line and column with a hint, never into a package.
- No answer ever reaches a student PDF, not even hidden.
- Swapping the theme restyles every document and every figure without touching content or components.
- Builds are reproducible and offline after setup: the same commit gives the same bytes.
- A content repository can publish a static directory (PDFs, thumbnails, `manifest.json`) for any web server.

## Non-goals

- Web rendering, interactive checking, accounts, progress tracking (later phases; the IR prepares them).
- Scripts (gap-filled lecture notes, `kind: script`), tests with points, task reuse across documents, randomised
  parameters (later phases).
- A WYSIWYG editor. Authors edit YAML; an AI assistant or a person writes it.
- Pixel-exact visual regression tests. The look is the maintainer's manual check (E-19).
- Chemistry notation (`\ce`) and declarative plots beyond the [plot amendment](plots.md).

## Decisions

All decided by the maintainer on 2026-12-15.

| # | Decision |
| --- | --- |
| E-01 | **Two kinds of repository.** This public tool repository (`sheetsmith`) and any number of content repositories created from its template. Content repositories hold documents, figures and own themes; they pin one tool version and copy no tool code. |
| E-02 | **Parse once.** Only the normaliser (Node) reads YAML (YAML 1.2, with source positions). Typst reads only the IR, through `json()`. |
| E-03 | **Vocabulary.** A document has **problems** ("Problem 1"); a problem has **parts** (a, b, c). Variants are `write`, `compact`, `solution`, `key`. |
| E-04 | **Versioned format.** `schema: 1` is required in every document. The schema grows per slice and is frozen as v1 at the end of phase D; from then on every bump ships `sheetsmith migrate`. |
| E-05 | **Closed text grammar.** The normaliser parses a small Markdown subset with LaTeX math and gaps into an AST. Text is never evaluated. Only a plot line's `function` field has a separate [arithmetic grammar](plots.md#function-grammar) for computing the drawing. No raw Typst or HTML. |
| E-06 | **Math is LaTeX.** Rendered in Typst by vendored `mitex`; every formula is linted with KaTeX in strict mode. Native Typst math is not used in content, so a browser renderer (KaTeX) can show the same strings later. |
| E-07 | **Gaps are resolved by the normaliser.** `{{answer}}` in text, `\gap{answer}` in math. Student variants receive gap-free data; no macro ever decides whether an answer is printed. `[[name]]` is reserved for parameters. |
| E-08 | **No text wrap.** A figure beside text is a two-column `side` block. |
| E-09 | **Pinned, offline toolchain.** Typst 0.15.1 is downloaded, SHA-256-verified and cached by the CLI (never a Typst on the `PATH`). The tool vendors mitex 0.2.8 and takes npm dependencies from the lock file. In a checkout, after `pnpm install --frozen-lockfile` and `sheetsmith setup`, checks, builds and tests run offline. Only `just bundle`, which builds an archive, also downloads the pinned Node and Typst for the other systems. An [installed copy](install.md) brings Typst and the dependencies along. Only an explicit [`update`](install.md#decisions) needs the network. |
| E-10 | **Themes are directories.** A theme is `tokens.json` with optional `fonts/` (TTF or OTF) and `assets/`; it may extend `default`. It can live in the tool or in a content repository. |
| E-11 | **Theme-neutral figures.** Figure scripts write sentinel colours and font names; the renderer substitutes theme tokens at load time. |
| E-12 | **Content repositories are private by default**: their sources contain solutions. Only variants listed in a document's `publish` ever leave the build. |
| E-13 | **Publishing is a directory.** `sheetsmith build --publish-dir <dir>` writes published PDFs, thumbnails and `manifest.json`; any static server serves it. No build output is committed. |
| E-14 | **The download page belongs to the consuming website**, which reads `manifest.json`. The tool ships no page in phase 1. |
| E-15 | **Licences.** Tool code MIT; bundled fonts SIL OFL with their licence files; vendored packages keep theirs (mitex: Apache-2.0). An [archive](install.md) also ships Node (MIT, its `LICENSE` covers the parts built into it), Typst (Apache-2.0, with its `NOTICE`) and the runtime packages katex, commander, unpdf and zod (MIT) and yaml (ISC), each with its licence file; unpdf contains pdf.js (Apache-2.0) and brings the licences of that and its other parts; content licence per content repository (template default CC BY-NC-SA 4.0). |
| E-16 | **Toolchain.** Node 26 LTS + TypeScript for the CLI, Typst for typesetting, Python only to regenerate figures. Installing without prerequisites uses [one archive per system](install.md) with Node and the source instead of a single binary (D5). Development, CI and the archives use the same Node major version ([I-14](install.md#decisions)). |
| E-17 | **Name.** The tool, repository, npm package, Typst package and CLI are all called `sheetsmith`. One command name takes more typing but keeps examples consistent and avoids conflicts with other programs. The Python figure library is `sheetsmith_figures`. |
| E-18 | **One column by default, with optional pairs of parts.** Short calculations can share a row in student copies to leave more room for writing. The row stays together, so a page may end early. A long part can span both columns. Worked solutions and key entries keep the full width. This replaces the earlier single-column restriction. See [parts in columns](#parts-in-columns). |
| E-19 | **The look is checked by hand.** Tests guard structure, content and leaks, never pixels. `sheetsmith build --png` renders review pages; the maintainer signs off the reference pages of phase C. |
| E-20 | **Prior art.** The legal-text pipeline and the print kit in knotum Site (`packages/documents`, `packages/print-kit`, same maintainer, public) already use Markdown → zod-validated JSON tree → Typst, and a pinned, hash-verified Typst runner. Sheetsmith reuses these patterns and may copy that code. |

## Rules of the arc

- **No answer in a student variant.** `write` and `compact` never contain gap answers, `solution`, `result`,
  `answer`, `hints` or `mistakes` - not in the text layer, not in alt text, not as white or hidden text. `key`
  never contains `solution`, `answer`, `hints` or `mistakes`; `solution` never contains `answer`, `hints` or
  `mistakes`.
- **Errors belong to the author's file.** Every error the CLI reports names file, line, column, a code
  (`<area>/<name>`) and a hint. An error inside Typst or a package is a bug in Sheetsmith.
- **Fail loudly.** A Typst warning, an unknown placeholder, a missing font, an oversize unit or an exceeded page
  budget fails the build. Nothing is dropped silently.
- **Content never sets style.** Documents never name colours, fonts or strokes; themes never contain content.
- **Fixtures are synthetic.** Only content written for this repository; no exam tasks, no textbook pages, no real
  people.
- **Same input, same bytes.** With the same commit, tool version and inputs, two builds produce identical PDFs.

## Target shape

### Repositories

```text
sheetsmith/                      # this repository (public)
├── AGENTS.md                    # agent guide
├── docs/specs/core.md           # this spec
├── docs/testing.md              # the test contract
├── src/                         # CLI and normaliser (TypeScript)
│   ├── cli/                     # commands: setup, check, build, watch, test, new, migrate, figures
│   ├── config/                  # sheetsmith.config.yaml schema and discovery
│   ├── yaml/                    # parsing with positions, YAML lint
│   ├── schema/                  # zod schemas: document, items, fields; JSON Schema generation
│   ├── text/                    # text grammar parser
│   ├── ir/                      # IR builder, numbering, references, gaps, IR schema
│   ├── render/                  # build staging, Typst runner, diagnostics, markers
│   └── publish/                 # publish directory, manifest, thumbnails
├── typst/                       # the Typst package @local/sheetsmith
│   ├── lib.typ                  # entry: sheet(ir, mode, theme, …)
│   └── src/                     # layout, blocks, fields, gaps, text, math
├── themes/default/              # tokens.json, fonts/, assets/
├── themes/_test/                # second theme for tests (synthetic brand)
├── locales/                     # en.yaml, de.yaml
├── schema/                      # generated: document.v1.json, ir.v1.json, tokens.v1.json, config.v1.json
├── vendor/preview/mitex/0.2.8/  # vendored Typst package (Apache-2.0)
├── toolchain.json               # versions and SHA-256 per platform: Typst, and Node for the archives
├── figures/                     # Python package sheetsmith_figures (phase D)
├── fixtures/content/            # a content repository used by the tests
│   ├── sheetsmith.config.yaml
│   └── documents/<subject>/<slug>/document.yaml
├── fixtures/invalid/            # negative fixtures, one file each
└── template/                    # starter content repository (phase D)
```

A content repository:

```text
materials/
├── sheetsmith.config.yaml
├── documents/<subject>/<slug>/
│   ├── document.yaml
│   └── figures/                 # scripts and generated SVG
├── themes/<name>/               # optional own themes
└── .github/workflows/check.yml
```

### Config

The content root is the nearest ancestor of the working directory that contains `sheetsmith.config.yaml`
(override: `--root`). Documents are `documents/<subject>/<slug>/document.yaml` below it; the folder name is the
slug, unique in the content root, and the subject folder must equal the document's `subject`. Unknown config keys
are errors.

<!-- x-release-please-start-version -->

```yaml
# tool: the exact tool version to run for this project
tool: 0.1.0
# theme: a built-in theme name, or a path such as ./themes/school
theme: default
lang: en
# paper: a4 or letter
paper: a4
license: CC-BY-NC-SA-4.0
publish: [write, compact]
# header_fields: optional; without it the theme token header.fields applies
header_fields: [name, date]
subjects:
  physics: { en: Physics, de: Physik }
# suffixes: one per variant, all distinct even when compared without case
suffixes: { write: '', compact: -compact, solution: -solution, key: -key }
```

<!-- x-release-please-end -->

The config follows the same YAML conventions as a document (_YAML conventions_), so a comment sits on its own line.

An [installed command](install.md#rules) selects the exact `tool` version before checking the other keys.
This keeps a project usable with the schema and rendering rules it was written for. A missing version stops
the command with `config/tool-version` before it touches the build. A checkout runs its own source and still
reports a mismatched pin. For `new --from`, the target selects the version and the source must use it too.

### Render pipeline

1. **Normalise.** Parse YAML with positions; YAML lint; validate against the schema; expand shorthands and
   defaults; check ids and references; assign every number; parse every text field into the AST; resolve gaps and
   their owners; lint every formula with KaTeX strict; resolve file paths. Output: `build/<slug>/ir.json`.
2. **Stage.** Typst reads only files under `--root`. For each document the CLI writes `render.typ`,
   `ir.student.json` (see _IR v1_), `footer.json` (the expanded footer for each variant) and staged
   figures in `build/<slug>/`. Once per build it stages the shared files under `build/.sheetsmith/`.
   These are `packages/local/sheetsmith/<version>/` (a copy of `typst/`), `theme.json` (the merged
   theme tokens) and `theme-assets/`. The CLI creates the staging folders and copies files individually.
   Recursive copying in Node 26 preserves read-only folder permissions from an installation, which
   would block the generated package files and cleanup on the next build. Discovery skips dot folders,
   so refreshing the theme can never clear a worksheet named `theme-assets`. This keeps worksheet paths
   stable at the cost of a new path for tools that inspect the staged inputs. See
   [older builds](#build-and-handout-folders).
3. **Render.** Typst compiles `render.typ` with `--root <content root>`, `--package-path build/.sheetsmith/packages`,
   `--package-cache-path <tool>/vendor`, `--ignore-system-fonts`, `--ignore-embedded-fonts`, `--font-path` for the
   fonts of the theme chain, `--creation-timestamp`, `--pdf-standard ua-1` (every PDF is held to PDF/UA-1 unless the
   build is told `--pdf-standard none`), and the inputs `ir`, `mode`, `paper`, `revision`, `date`.
   `render.typ` imports `@local/sheetsmith:<version>` and calls `sheet(…)`. (The name `document` would shadow
   Typst's element, verified.)
4. **Check.** Parse Typst diagnostics (any warning fails: `typst/warning`); read the layout markers; fail on
   oversize units and page budgets; write a page-count report.
5. **Publish** (planned for phase D, only with `--publish-dir`): copy published variants, write thumbnails and `manifest.json`.

### Revision stamp

The CLI passes `revision` and `date`: short hash and committer date of the last commit that touched the document
folder, with `+` appended when the folder has uncommitted changes. Outside a git work tree it uses
`SHEETSMITH_REVISION` and `SHEETSMITH_DATE` when set, and otherwise prints no stamp. `--creation-timestamp` is that
date, or 0.

### IR v1

`{ ir: 1, form, slug, meta, labels, problems: [{ id, number, printed, title, source, given, items }] }`. `meta` holds
the document fields after defaults; `labels` the locale strings the document uses. `form` is `full` in
`build/<slug>/ir.json`, which `solution` and `key` read; `write` and `compact` read the student form (`form: student`,
`build/<slug>/ir.student.json`): a projection without `solution`, `result`, `answer`, `hints` and `mistakes`, without
gap answers and without the free `meta` data, whose closed schema rejects any of them (E-07). Every item is
`{ type, … }` with `type` equal to its YAML key; numbered nodes carry `number`. Every target with a number carries
`printed`, its printed form, composed once by the normaliser from the locale's words: a problem "Problem 1" (its
header), a part "1 a)" ("a)" in a shorthand document; its key line), a figure "Figure 2" and a table "Table 1" (their
captions). A part also carries `label` ("a") and `printed_label` ("a)", beside its prompt). Numbered figures and tables
carry `printed` even without an `id`. Figures and tables in a solution and the problem of a shorthand document omit
`printed`. Typst prints these fields verbatim. A text value is `{ type: "root", children }`. Blocks: `paragraph`, `list`
(`ordered`, `items`), `math_display`. Inline nodes: `text` (`value`), `strong`, `emph`, `code` (`value`), `math` (see
Gaps), `gap` (`answer`, `width`, `owner`; the student form keeps only `width`), `ref` (`target`, `kind`, `printed`: its
target's `printed`), `link` (`url`, `children`). `schema/ir.v1.json` validates every fixture IR in both forms. The IR is
not a stable public interface before the web phase.

## Document format

Every content file starts with `# yaml-language-server: $schema=<path to schema/document.v1.json>` for editor
completion.

### Document fields

| Field | Type | Req. | Purpose |
| --- | --- | --- | --- |
| `schema` | integer `1` | yes | Format version |
| `kind` | `worksheet` | yes | Document type; more kinds come with later schema versions |
| `lang` | BCP 47 tag | no | Locale, hyphenation, number format; default from config; `de-CH` falls back to `de` |
| `title` | string | yes | Title; also PDF metadata title |
| `subject` | key of the config's `subjects` | yes | Shown with its localised name |
| `level` | `{ from: integer, to?: integer, school?: string }` or `uni` | yes | Target level |
| `topic` | string | yes | Running header text |
| `eyebrow` | string | no | Replace the student eyebrow with plain text |
| `source` | string | no | Document attribution for the footer, plain text |
| `unit` | string | no | Optional third eyebrow segment ("Optics") |
| `difficulty` | `basic`, `standard`, `advanced` | no | Filtering |
| `duration` | integer minutes | no | Shown in the manifest |
| `tags` | string list | no | Search |
| `authors` | string list | no | Credits line |
| `license` | SPDX id or `proprietary` | no | Default from config |
| `publish` | list of variants | no | Variants copied to the publish directory; default from config; `[]` publishes nothing |
| `default_variant` | `write` or `compact` | no | Which student variant the download page offers first; default `write` |
| `header_fields` | list of `name`, `date`, `class` | no | Fill-in line on page 1; document, else config, else theme token `header.fields` |
| `max_pages` | map variant → integer | no | Page budget; exceeding it fails with `layout/page-budget` |
| `params` | map name → `{ value: string, unit?: string }` | no | Named values for figure scripts and lint (decimal strings keep their digits); text interpolation comes later |
| `lead` | text | no | Intro paragraph |
| `given` | list of `{ label, value }` | no | Given values for the whole document |
| `meta` | free map | no | Ignored by rendering |
| `problems` | list of problems | one of | Numbered problems |
| `items` | list of items | one of | Shorthand for one problem without header; normalised to a problem with id `main` (reserved) |

### Problem fields

| Field | Type | Req. | Purpose |
| --- | --- | --- | --- |
| `id` | id | yes | Stable key |
| `title` | string | no | "Problem 1 · Rod pendulum" |
| `source` | string | no | Attribution, right-aligned in the problem header |
| `given` | list of `{ label, value }` | no | Given values for this problem |
| `columns` | 1 or 2 | no | Number of columns for parts in student copies, default 1 |
| `items` | list of items | yes | Blocks and parts in reading order |

Part labels restart in every problem. Context text between two parts is a `text` item between them.

### Part fields (`part:` item)

| Field | Type | Req. | Purpose |
| --- | --- | --- | --- |
| `id` | id | yes | Stable key, never the label letter |
| `prompt` | text | yes | Task text, may contain gaps |
| `marks` | positive integer | no | Marks available for the part, printed beside the prompt |
| `work` | field or list of fields | no | Writing space |
| `solution` | text or list of items | see below | Worked solution; items inside a solution take no `id` and no number |
| `result` | inline text | no | Final line, highlighted |
| `answer` | answer spec | no | Experimental: validated loosely, never rendered |
| `hints`, `mistakes` | lists | no | Experimental, never rendered |
| `span` | `full` | no | Use the whole width of a two-column problem, outside `side` |
| `page_break` | list of variants | no | Start the part on a new page in these variants |

`solution` may be omitted when the part owns at least one gap or has a `choices`, `truefalse` or `matching` field;
otherwise `lint/missing-solution`. Gaps inside `solution`, `result`, `hints` or `mistakes` are errors
(`lint/gap-in-solution`).

Both forms of the IR keep `marks` as a number. The key name distinguishes marks for a part from the `points`
of a plot. They belong to the question, so they appear wherever the prompt does, including beside a figure.
They have no effect on a reference, a key entry or the check for a complete key.

The number and its unit (`marks.one` for one, `marks.other` otherwise) stay together at the right edge of the
part, in `size.small` and `color.text-muted`. The prompt gives up that width plus `space.paragraph` on every
line. This can add a line but keeps text and gaps clear of the marks. Writing space and worked solutions
keep their usual width.

### Ids and references

- Ids match `^[a-z][a-z0-9]*(-[a-z0-9]+)*$` and are unique per document across problems, parts, figures, tables,
  notes and code listings. `main` is reserved.
- `[@id]` may target a figure, table, problem or part; a note or code listing is `lint/unknown-reference`.
- Every `figure` (also inside `figures` and `side`) and every `table` item is numbered in document order. Numbers
  are assigned once and are identical in every variant.
- A part reference renders "1 b)", or "b)" in a document written with the `items` shorthand. A reference prints the
  same form as its target, whose header, caption or key line prints it: both come from the target's `printed` in the IR
  (_IR v1_), with a no-break space between word and number or between number and part.

### YAML conventions

Lint reads the YAML syntax tree. Errors:

| Code | Rule |
| --- | --- |
| `yaml/syntax` | Parser error. When it concerns a colon in a plain scalar, or a value that starts with `{`, `[`, `*`, `&`, `!`, `@` or a backtick, the hint says to use a block scalar (`|` or `>`) |
| `yaml/double-quoted-backslash` | A double-quoted scalar whose source contains a backslash or `$` (`"\frac"` would load a form feed, verified) |
| `yaml/comment-after-text` | A comment after a plain scalar on the same line (`Use method #2` loads as "Use method", verified) |
| `yaml/anchor-or-tag` | Any anchor, alias or tag |
| `yaml/control-character` | Any control character other than a line feed, and a tab outside a block scalar |

A file that cannot be read is `yaml/unreadable`.

Use a literal block scalar (`|`) when a line break starts a new paragraph, list item or display formula.
If YAML folding would silently change the text structure, `text/folded-scalar` points to the affected line.
[Code listings and starters](listings.md#contract) preserve every line.

Table cells are strings. Inside math the normaliser replaces `µ` (U+00B5) and `μ` (U+03BC) by `\mu ` before
linting (KaTeX strict rejects them, verified).

## Text, math and gaps

### Text classes

- **text** (paragraphs, lists, display math allowed): `text` item, `prompt`, `solution`, `lead`, note `text`.
- **inline** (one paragraph, no list, no display math): `result`, captions, table heads and cells, field labels,
  choice texts, `given` labels and values, `heading`, graph `x` and `y`, note `title`.
- **string** (never parsed): `title`, `topic`, `eyebrow`, `unit`, `level.school`, problem `title`, `source`, `alt`,
  `tags`, `authors`, code `body`, `language` and `starter`. A gap here would print its answer as written.
  `{{` or `\gap` followed by an opening brace or bracket (with optional whitespace after `\gap`) produces
  `lint/gap-in-string`. This includes [literal code in solutions](listings.md#contract).

### Grammar (closed)

| Construct | Syntax | Node |
| --- | --- | --- |
| Paragraph | separated by a blank line; a single newline is a space | `paragraph` |
| List | `- ` or `1. ` at line start; flat; items hold inline content | `list` |
| Strong, emphasis | `**…**`, `*…*` | `strong`, `emph` |
| Inline code | `` `…` `` | `code` |
| Inline math | `$…$` | `math` |
| Display math | a line that starts and ends with `$$`, or the lines between two lines that are exactly `$$`; it ends the paragraph before it | `math_display` |
| Gap | `{{answer}}` or `{{answer | width=l}}` (a bare vertical bar separates options; the answer is literal text, trimmed) | `gap` |
| Reference | `[@id]` | `ref` |
| Link | `[text](https://…)` | `link` |

Escapes follow CommonMark: a backslash before any ASCII punctuation character makes it literal (`\$`, `\*`, `\{`,
`` \` ``, `\\`). Every unescaped `$` delimits math; an unpaired one is an error. Anything outside the grammar
(headings, HTML, tables, images, raw Typst) is an error in text. So are a text, list
item, formula or inline code that holds only whitespace, a gap without an answer, a link without text and `****` within
a line (`text/empty`). Quotes are printed as typed.

### Math

- LaTeX syntax; KaTeX strict lint in the normaliser with the document's file and line; mitex renders it.
- KaTeX accepts more than mitex prints. Only commands, environments and delimiters that a probe found to print pass;
  any other fails with `math/unsupported` at its character. The allowlist, `src/math/support.json`, is generated:
  `just math-support` sends every name KaTeX defines through KaTeX strict, mitex and the pinned Typst and records the
  three versions and the default math font; `just verify` fails when one of them has changed since. The probe does not
  compare positions, spacing or combinations ([what it checks](../dev/architecture.md#math-support-list)).
- One shared macro: `\unit{#1}` = `\,\mathrm{#1}` (number and unit never break apart). `\unit{\sqrt{m}}` works with
  this definition (verified).
- `\num{2.50}` is resolved by the normaliser: `2.50`, or `2\mathord{,}50` for languages with a decimal comma
  (`2{,}50` still gets a space in mitex, verified). A raw comma between digits in math is a lint error for
  comma languages.

### Gaps

| Where | Syntax | `write`, `compact` | `solution` | `key` |
| --- | --- | --- | --- | --- |
| Text | `{{self-induction}}` | blank on a writing line | answer highlighted | listed |
| Text, sized | `{{many turns, large area | width=l}}` | blank of size class | same | listed |
| Math | `$U = \gap{-L \cdot \dot I}$`, `\gap[30mm]{…}` | empty box | formula with answer | listed |
| Table cell | a cell whose whole content is one gap | empty cell | answer in the cell | listed |

- **Resolution.** Per math node the normaliser writes `tex` (each answer wrapped as `\gapanswer{…}`), `tex_blank`
  (each gap replaced by `\gapslot{n}`) and `gaps: [{ answer, width, owner }]` (`owner` in the full form only).
  Student variants receive only `tex_blank`; a `\gap` macro never reaches Typst (as a macro, `\gap[30mm]{…}`
  printed the answer, verified).
- **Sizes.** Width does not follow the answer. Classes: `s` 25 mm, `m` 45 mm (default), `l` 80 mm, `line` = rest
  of the line, or an explicit length. A math gap without a width is `m`; `line` is refused in a formula
  (`math/gap-width`). Paragraphs containing gaps use a line pitch of at least 8 mm. Math slots are
  at least `field.gap-math-min` (12 × 8 mm) and keep that size in exponents and fractions (verified).
- **Ownership.** A gap belongs to the nearest preceding part of the same problem in document order; a part inside
  `side.items` counts. Gaps before the first part belong to the problem. The document's `lead` and `given` values
  belong to no problem, so the key could list no answer for them: a gap there is an error
  (`lint/gap-outside-problem`). The caption of a side block's figure holds no gap (`lint/gap-in-side-caption`): its
  owner, the parts beside it or the part before the block, would change with `position` alone, and a refusal can be
  lifted later without breaking a document.
- **Alt text.** Equation alt text is `tex_blank` in `write` and `compact`, and `tex` otherwise (PDF/UA-1 requires
  alt text on every equation, verified).

### Answer spec (experimental)

`{ value: "81e-6", unit: m, tolerance: 3% }`, `{ choice: b }`, `{ expr: "3/4*x" }`. Validated for shape only; never
rendered; no stability promise in phase 1.

## Blocks

| Block | YAML | Renders as |
| --- | --- | --- |
| Text | `text:` block scalar | Paragraphs |
| Heading | `heading:` inline text | Sub-heading inside a problem |
| Break | `break: [write]` (empty list: all variants) | Page break in the listed variants |
| Figure | `figure: { id, src, alt, caption, width, styled, source, license }` | Numbered figure, centred |
| Figure row | `figures: [ { id, src, alt, caption, width }, … ]` | 2-3 figures side by side, bottom-aligned, captions in a second grid row |
| Side by side | `side: { figure: {…}, items: […], ratio, position }` | Figure in one column (`ratio` = its share of the text width, default 0.35; `position: left` or `right`, default `right`), the items in the other |
| Table | `table: { id, head, rows, caption, align, widths, transpose }` | Themed table, header repeats on page breaks |
| Note | `note: { id, kind, title, text }` | Highlighted box; `kind`: `definition`, `rule`, `formula`, `example`, `warning` |
| Code | `code: { id, language, body, caption, numbers }` | [Listing](listings.md) without highlighting |
| Word bank | `wordbank: { words: […] }` | [Explicit list](wordbank.md) of words for students (L-40) |

**Figure keys.** Choose a [plot](plots.md) or an image file. Both need `alt`, which reaches student PDFs
and must contain no answer. The optional `caption` takes inline text. The `width` takes a fraction of the
column above 0 and at most 1, or a length. It defaults to 0.6, or 1 inside `figures` or `side`.

An image needs `src`, the path to an `.svg`, `.png` or `.jpg` relative to the document folder.
For images, `styled` defaults to `true`. Give `source` and `license` unless a script with the same
base name and `.py` lies beside `src`.

**Table keys.** `head`: list of inline text, required. `rows`: list of lists of strings, each as long as `head`,
required. `align`: per column `left` (default), `center`, `right` or `decimal` (aligns on the first `.` or `,`).
`widths`: per column a fraction or `auto`; not with `transpose`. `transpose: true` prints each `head` entry as a row
label with the values across (a measurement series); `align` still refers to `head` entries. A cell that is exactly
one gap renders as an empty cell; other gaps in a cell render inline. A head holds no gap (`lint/gap-in-table-head`).
`widths` add up to at most 1. Decimal alignment applies to plain-text cells; any other cell of the column is centred.

**Lengths** are `<number>mm` or `<number>cm`; no other unit is legal.

## Work fields

`work` holds one field or a list; a field is a map with exactly one type key plus that type's options.

| Type | YAML | Size | Slice |
| --- | --- | --- | --- |
| Lines | `{ lines: 4 }` | integer ≥ 1 or `fill` | A |
| Box | `{ box: 40mm }` | length or `fill` | A |
| Dots | `{ dots: 60mm }` | length or `fill` | C |
| Squares | `{ squares: 60mm }` | length or `fill` | C |
| Graph | `{ graph: 80mm, x, y, ruling, origin, ticks }` | length | C |
| [Work table](tables.md) | `{ table: { head, rows } }` | 1–20 empty rows or a list of rows | C |
| [Canvas](canvas.md) | `{ canvas: { plot, alt, width } }` or an image with `src` and `alt` | plot width or image height | C |
| Code | `{ code: 8, language, starter }` | line count | C |
| Choices | `{ choices: [ { text, correct } ], multiple, columns }` | none | C |
| True/false | `{ truefalse: [ { text, correct } ] }` | none | C |
| Matching | `{ matching: [ [left, right] ], seed }` | none | C |

- `label` (inline text) on any field prints a bold lead-in ("Observation:") at the start of the first writing line
  or above an area.
- In `write`, `fill` extends the last field of a part to the bottom margin. It needs at least 40 mm and
  cannot sit inside a `side` block. See [L-05, L-06 and L-13](lab.md#decisions) for page breaks.
- Field geometry comes from tokens; documents never set strokes or colours.

## Output variants

| Element | `write` | `compact` | `solution` | `key` |
| --- | --- | --- | --- | --- |
| Title block, lead, given, blocks, prompts | yes | yes | yes | title block only |
| Marks per part | yes | yes | yes | no |
| Writing-space fields (`lines`, `dots`, `squares`, `graph`, `box`, `canvas`, `code`) | yes | no | no | no |
| [Writing-space labels](blanks.md#contract) | yes | only with gaps | only with gaps | gap answers only |
| [Open table](tables.md#contract) | all rows | one empty row | head only unless the solution has a table | no |
| Work table with values | blank gaps | blank gaps | filled gaps | gap answers |
| Choices | empty boxes | empty boxes | correct marked | correct texts |
| True/false | empty boxes | empty boxes | correct marked | truth values in order |
| [Matching](matching.md#contract) | unpaired | unpaired | paired | numbered letters |
| Code starter | yes | yes | removed | no |
| Gaps | empty | empty | filled | listed |
| Word bank | yes | yes | yes | no |
| `solution`, `result` | no | no | yes | `result` only |
| Header fields | yes | yes | no | no |
| Variant name in footer | no | no | yes | yes |

- **Solution placement.** The worked solution and result appear once at the first removed field,
  below its label if retained. When no field is removed, they follow the last field or, without fields,
  the prompt. See [B-06](blanks.md#decisions) and [L-19](lab.md#decisions).
- **Key layout.** The title block comes first. Each part with answers starts with its `printed` label
  (for example “1 a)”). Problem-owned gaps precede the parts. [Table answers](key-coverage.md#decisions)
  can take a line per row. See the [variant guide](../public/commands.md#variants).
- File names: `<slug><suffix>.pdf` with the config's suffixes.

## Page layout and breaking

### Structure

| Element | Behaviour |
| --- | --- |
| Paper | Build input `paper`: `a4` or `letter`; not a token |
| Margins | Tokens `page.margin.{left,right,top,bottom}`; design target of at least 20 mm on the left, currently unchecked |
| Header | Optional bar (`header.bar`), logo, name, tagline left; subject · topic right; hairline below; every part optional |
| Header fields | "Name ___ Date ___ Class ___" on page 1 |
| Title block | Eyebrow (localised kind · subject · unit); title; optional accent mark; optional lead. In `solution` and `key` the eyebrow is the variant name |
| Problem header | Localised "Problem n", optional title, `source` right-aligned in muted text; space and a hairline between problems |
| Problem introduction | Given values and all blocks before the first part use the full column. Smaller figures stay centred in it. |
| Parts | Prompts and solutions start after `space.label-gutter`. Part labels occupy that inset. The [writing area](#parts-in-columns) may use it too. |
| Footer | Token templates (see Theme); revision stamp; variant name in `solution` and `key` |

Only a part needs room for a label. Giving that space to the introduction lines up a rule box with
the title and leaves more room for diagrams. Relative widths can make a figure taller and change a
page break. Apply the rule afresh to each problem, including the single problem written with `items`.
A page break keeps the current alignment. The renderer measures text and page breaks at the printed width.

In a `side` block, the first part ends the introduction both beside and below the figure. An opening
figure on the left starts at the margin. Apply `ratio` to the column width less one label gutter
throughout the problem. This keeps the figure size stable and gives any extra room to the items
beside it. A larger figure could crowd out an existing writing area or an unbreakable word.

The implementer decides visual details that no token covers. Flag choices that need the maintainer's
attention at the page review.

### Parts in columns

Both forms of the IR keep the optional `columns` on a numbered problem and `span` on a part. The item order,
numbers and gap ownership stay the same. In `write` and `compact`, `columns: 2` pairs consecutive top-level parts
from left to right. A non-part item closes a row, even a `break` that does not apply to the variant. A part
starting a new page starts a row there. An unpaired part keeps the left column. A `span: full` part and one
with `fill` use the ordinary full-width flow, so a field taking the rest of the page never shortens a neighbour.
`solution` and `key` always use one column to leave room for derivations and lists of answers.

The two columns have equal width with `space.column` between them (10 mm in the default theme, twice
`space.block` in older standalone themes). Each contains a complete part, preserving reading order for
assistive technology and gap markers. The first writing areas align below the taller prompt, allowing for
field labels. In `compact` the first visible field sets the alignment. A gap label or starter shown on
its own counts as the field, so a later label cannot shift it. Each row, even an
unpaired one, is a single unbreakable unit across all its fields and moves with its introduction. A row taller
than a page fails with `layout/oversize` at its first part. The build checks text and gaps against each column.

`field.align` starts writing areas at the prompt text (`text`, the default) or at the left margin of their
column (`page`). Using the gutter gives more room to write, at the cost of the original shared edge with the
prompt. Lines, boxes, dots, squares, graphs, canvases and tables to fill in use this alignment in each variant
that shows them. After the first part, problem text, headings, figures and tables follow it so a diagram
can share the width of the area to draw on. Prompts, worked solutions, notes, word banks and code listings
keep the label gutter there. The [problem introduction](#structure) uses the full column in either setting.
The first field clears the prompt by at least the greater of `space.paragraph` and half the body size.
The final paragraph or list item reserves extra depth for its deepest inline formula, as a fraction can
extend below its line box. This can add space even when the fraction ends on an earlier line.

### Page breaking

Unbreakable units: a part's prompt with its first field (with only the first 30 mm of that field when it is taller
than 120 mm); every further field up to 120 mm; a note; a figure with its caption; a table row; a `side` block.
Breaks fall between units. Long text breaks between lines. In `solution`, the last block of a part's solution and
the entire result move together whenever they fit on a fresh page. For a final text block, only its last paragraph,
list or display formula moves with the result. If the pair is taller than a page, normal page breaks apply.

A unit taller than the text area fails with `layout/oversize` and the id of its part or block. The renderer emits a
start and an end marker per unit. The CLI fails the build when an end marker lies below the text area or on another
page than its start marker (Typst lets an oversize unbreakable block run off the page silently, verified).

## Theme

`tokens.json` is the single source for Typst and figure scripts; it is validated against `schema/tokens.v1.json`
(closed: unknown keys are errors). A theme may set `"extends": "<name or path>"`; merging is deep, arrays replace.
The renderer uses [page frame tokens](#page-frame-options). Custom functions in `theme.typ` remain an open question.

### Page frame options

[Header and title](../public/themes.md#header-and-title) defines the token choices. The colour band
is a page background so it reaches the PDF edge without changing the text area. Printers can clip it.
Only a PNG in the selected theme's assets is accepted for the logo. This keeps it self-contained
and lets Typst decode the pixels without embedding the original file. A theme that inherits a logo
name supplies its own file. The stacked right side can use the existing topic as a shorter title.

The student eyebrow and footer source belong to document metadata so a single theme can serve
different courses and attributions. Both are public strings copied into student IR. An empty
footer side needs no placeholder. The variant and revision still have their own centre column.
With `problem.title: pill`, the title takes the source position and a source follows below.
This uses more height but preserves both texts. Without the divider, `space.problem` alone
separates problems. Defaults retain the original layout, also for existing standalone themes.

### Default theme

Plain and printer-friendly: one ink, one grey, one blue accent, no bar, no logo.

```json
{
  "extends": null,
  "color": {
    "text": "#111111", "text-muted": "#555555", "line": "#8c8c8c", "field-line": "#8c8c8c",
    "surface": "#f2f2f2", "accent": "#1f5fbf", "dark": "#1a1a1a",
    "figure-series": ["#1f5fbf", "#c2410c", "#111111"]
  },
  "font": { "body": "Source Sans 3", "heading": "Source Sans 3", "math": "Libertinus Math", "mono": "Source Code Pro" },
  "size": { "body": "11pt", "small": "9pt", "caption": "9pt", "label": "11pt", "h1": "24pt", "h2": "14pt", "eyebrow": "8pt", "leading": 1.5 },
  "text": { "justify": false, "hyphenate": false },
  "space": { "paragraph": "3mm", "block": "5mm", "part": "6mm", "problem": "10mm", "label-gutter": "8mm", "column": "10mm", "gap-line-pitch": "8mm" },
  "stroke": { "hairline": "0.5pt", "rule": "0.8pt", "field": "0.5pt" },
  "radius": { "box": "2mm", "note": "2mm" },
  "page": { "margin": { "left": "22mm", "right": "18mm", "top": "20mm", "bottom": "18mm" } },
  "header": { "bar": null, "logo": null, "logo-size": "9mm", "right": "inline", "name": null, "tagline": null, "rule": true, "fields": ["name", "date"] },
  "title": { "accent-mark": false, "eyebrow": true, "weight": 700, "muted": false },
  "problem": { "rule": true, "title": "inline", "weight": 700 },
  "footer": { "left": "{t.credits}", "right": "{t.page} {page} / {pages}", "revision": true },
  "field": { "align": "text", "line-pitch": "9mm", "grid": "5mm", "canvas-width": 0.6, "table-row": "8mm", "table-style": "grid", "table-head-width": "auto", "gap-s": "25mm", "gap-m": "45mm", "gap-l": "80mm", "gap-math-min": ["12mm", "8mm"] },
  "highlight": { "weight": "bold", "underline": true, "color": "#1f5fbf" },
  "figure": { "stroke": "0.8pt", "grid": "#999999", "grid-style": "lines", "numbers": "outside", "font-size": "9pt" },
  "lint": { "allow": [] }
}
```

- `size.leading` times the font size is the distance between baselines.
- `header.bar`: `null` or `{ height, color, line, line-colors }` on every page, always to the edge. `title.accent-mark`: `false` or
  `{ width, height }`. Colours may carry an alpha channel (`#rrggbbaa`).
- Token templates may contain `{page}`, `{pages}`, `{title}`, `{topic}`, `{subject}`, `{license}`, `{authors}`,
  `{source}`, `{variant}` and `{t.<locale key>}`; a locale string may contain the same placeholders, one level deep. An unknown
  placeholder is an error. An empty value removes the placeholder and an adjacent " · ". `t.credits` is
  "{license} · {authors}" in every locale.
- **Print safety** (token lint, phase C): blackness = 1 − (0.2126 R + 0.7152 G + 0.0722 B) / 255 after compositing
  on white; at least 0.40 for `color.text`, `color.text-muted`, `line`, `field-line`, `figure.grid` and `highlight.color`; strokes
  at least 0.4 pt; body text at least 10 pt, nothing below 7 pt. A theme lists accepted deviations in `lint.allow`
  (for example `["color.field-line", "color.line"]`); lint skips and prints them.
- **Fonts.** TTF or OTF only (Typst loads no WOFF, verified). The build passes `--ignore-system-fonts
  --ignore-embedded-fonts`, so an unknown family is a warning (fails the build) and a missing math font an error
  (verified).

### Locales

`locales/<lang>.yaml` holds every fixed string: problem and part labels, reference forms, "Figure n", "Table n",
note kinds, variant names, page, credits, header fields, document kinds. Every shipped locale is complete; a missing
key fails the test suite. `lang` falls back from region to language, then fails. Typst does not read the words of
the printed forms (`problem`, `figure`, `table` and the part form `part`): the normaliser composes each form once into
the IR's `printed` and `printed_label` (_IR v1_). Typst reads the other strings from `labels`.

## Figures

- SVG (or PNG/JPEG for photos), referenced by `figure`, `figures` and `side`.
- Sentinels, matched case-insensitively; `none` and `#ffffff` are always allowed:

| Sentinel | Replaced by |
| --- | --- |
| `#ff00f1` | `color.text` |
| `#ff00f2`, `#ff00f3`, `#ff00f5` | `color.figure-series` entries 1-3 |
| `#ff00f4` | `figure.grid` |
| `SS-Body`, `SS-Math` (font families) | `font.body`, `font.math` |

- The renderer reads the SVG as text, replaces sentinels and passes the bytes to `image()`; SVG text is then set
  with the theme's fonts (verified). Stroke widths and sizes are set by the figure script; `figure.stroke` and
  `figure.font-size` are read by `sheetsmith_figures` only.
- Lint rejects colours or font families other than sentinels unless `styled: false`; with `styled: false`, present
  sentinels are still replaced. Besides sentinels, `none` and `#ffffff`, a styled SVG may use `inherit` and
  `url(#id)`; a gradient's stops and the fallback colour after `url()` are linted.
- `lint/figure-file` covers a mismatch between file content and extension, an external file in an SVG and a JPEG
  whose [private metadata](photos.md#decisions) cannot be removed.
- A figure file that Typst cannot read, such as an SVG that is not well-formed, fails the build
  (`render/figure-file`), at the place Typst names in the SVG or else at `src`.
- Smooth gradients are embedded as raster (at least 15 px/mm) inside the SVG; many-stop SVG gradients render
  unreliably in PDF viewers.
- Phase D: `sheetsmith_figures` (matplotlib, schemdraw) writes sentinel SVGs with `svg.fonttype: none`, a fixed
  `svg.hashsalt` and no date; figures that students read values from assert that each expected value lies on a
  tick; generated SVGs are committed beside their scripts.

## CLI

| Command | Does |
| --- | --- |
| `sheetsmith --version` | Print the default version without looking at a project's pin |
| `sheetsmith setup` | Download, verify and cache the pinned Typst (also run by the first `build`). An [installed copy](install.md#rules) checks its files instead |
| `sheetsmith update [--check]` | Look for a newer stable release online. Without `--check`, [install it](install.md#rules) beside the previous default. Keep all project pins |
| `sheetsmith upgrade [--root <dir>] [--dry-run]` | [Change the project pin](#upgrading-a-project) to the default version offline. With `--dry-run`, preview the change without writing |
| `sheetsmith check [slug]` | Normalise and lint, and check the fonts each document needs from the theme as `build` does (`render/missing-font`; no Typst); prints `path:line:col code message` plus an indented `hint:` per error; `--format json`; exit 1 on any error |
| `sheetsmith build [slug] [--variant v] [--paper p] [--png] [--pdf-standard ua-1\|none]` | Normalise, stage, render, check; `--png` writes every page at 144 ppi for review; Typst holds every PDF to PDF/UA-1 (the default, `ua-1`) unless told `none` |
| `sheetsmith build --publish-dir <dir>` | Same, then publish (phase D) |
| `sheetsmith watch <slug> [--variant v]` | Rebuild one worksheet after each save |
| `sheetsmith new <subject>/<slug> [--from <document.yaml>]` | Start from a sample or copy a worksheet with its images |
| `sheetsmith list [query]` | Search metadata without rendering |
| `sheetsmith handout <slug>` | Build fresh student PDFs into a new folder (L-25) |
| `sheetsmith inspect <file.pdf>` | Print what a local PDF holds, including text, alt texts and metadata (L-38). A file it cannot read fails with `inspect/unreadable` |
| `just check` | Run the [tool repository's checks](../testing.md#commands) |
| `sheetsmith migrate` | Upgrade documents to the current schema (phase D; a no-op for v1) |
| `sheetsmith figures [slug]` | Re-run figure scripts (phase D) |

### Upgrading a project

`upgrade` stops at the nearest entry named `sheetsmith.config.yaml`, even if it is a broken link or
not a regular file. Otherwise it could change a project further up. An explicit `--root` selects only the
named folder. The command validates the config against the running version's schema.
It accepts a different `tool` so it works even when the previous version is missing. A pin that already matches
needs no write. A newer pin stops with `upgrade/newer-pin`. Compare the three numbers in order, then prerelease
identifiers by semantic version precedence. This guards against moving a project backwards by accident.

Only the characters of the YAML scalar change. Using their source position keeps quotes, comments, whitespace
and other occurrences of the same version intact. A symbolic link could refer to a config shared with other
projects, so changing one fails with `upgrade/linked-config`. Write beside the config and rename over it only
after a successful write. This requires write access to the folder and the file, and permission to keep the
file's owner and group. The replacement keeps ordinary permission bits but can lose extended attributes
and per-file access control lists. A write failure reports `upgrade/write-failed` and leaves the original
in place. The command reports both versions and the commands
to check and rebuild. The user decides when to run them. No worksheet, build or handout changes in this step.

### Build and handout folders

`build`, `check` and `handout` share a [lock per content root](../dev/architecture.md#one-writer-per-content-root).
Creating the lock can fail (`build/lock`). A second writer stops with `build/busy`.

Older builds put `theme.json`, `theme-assets` and `_packages` directly under `build/`. A worksheet
could share its folder with arbitrary theme assets, even beside a valid IR. Before the first
write for one of these names, move the entire old path into a fresh `build/.sheetsmith-legacy-*/`
folder in one rename. Create a new worksheet folder marked with its exact slug. Cleanup skips
unmarked paths, including when a check fails. A linked output folder, conflicting marker or IR
of another worksheet stops the write with `build/output-names`. Compare the three names without
regard to case, but require the slug in the marker and IR to match exactly.

This preserves all older files without guessing which were assets. After a partial rebuild,
variants left out of that first build are available only in the private backup. A later partial
build in the marked folder keeps the other variants as usual.

A handout holds only freshly built student PDFs. With `--out`, its parent must exist and the destination must
be new (`handout/exists`). Keep it outside `build/`, `documents/` and existing handouts. The root's `handout/`
itself is reserved for the collection. An unsuitable location fails with `handout/folder`, a write failure with
`handout/write`. See [folder and file names](../public/handout.md#folder-and-file-names).

### Error codes

Every code the CLI can report has an entry in the [registry](../../src/error-codes.ts) with a short description
and the spec section that explains the rule. Add new codes as `<area>/<name>` and document the behaviour they cover.
Run `just error-codes` to update the [error reference](../public/error-codes.md). The verification step checks
both the generated page and every linked section.

A negative fixture is `fixtures/invalid/<name>.yaml` whose first line is `# expect: <code> <line>:<column>`. A
config or discovery error needs a whole content root: `fixtures/invalid/config/<name>/`, with the expect line in the
file the error points to.

## Publishing (phase D)

`manifest.json` lists every document with a published variant: slug, title, subject (key and localised name),
level, topic, unit, difficulty, duration, tags, lang, license, revision, updated, default variant (the first
published student variant if the configured one is not published), and per published variant `url` (relative to
the manifest), `pages` and `bytes`, plus `thumbnail` (page 1 of the default variant, PNG, 600 px wide). Absent
optional fields are omitted. Unpublished variants appear nowhere. The template's `Dockerfile` has two stages: the
first installs the pinned tool plus `git` and `poppler-utils` and runs `sheetsmith build --publish-dir /out` (with
`SHEETSMITH_REVISION`/`SHEETSMITH_DATE` when the platform clones shallowly); the second is a static file server
that receives only `/out`.

## Requirements

A key or value reserved for a later slice fails with `schema/not-in-this-slice`. All item and work field
types now have renderers. Only the graph's [`ruling: mm`](lab.md#decisions) still needs this diagnostic.
Its field checks the value directly so the other types need no registry of future keys.
Every accepted IR node has a renderer. Each slice adds its fixtures under
`fixtures/content/documents/` and `fixtures/invalid/`.

### Phase A - Skeleton

**A0 - Repository scaffold.** _(first)_

- _Technique:_ `package.json` (Node 26, pnpm, `"bin": { "sheetsmith": "./bin/sheetsmith.mjs" }`), TypeScript strict,
  ESLint and Prettier (patterns of knotum Site's `packages/config`), Vitest, `justfile` (`verify`, `check`, `test`,
  `format`), `.github/workflows/ci.yml` (calls `just check`; actions pinned by commit), `docs/testing.md` with this
  spec's test contract. `LICENSE`, `.gitignore`, `CODEOWNERS`, `.claude/settings.json` and the callers
  `pr-check.yml` and `triage.yml` already exist.
- _Check:_ none visible.
- _Tests:_ none.
- _Acceptance criteria:_
  - [x] `just check` runs lint, typecheck and an empty test suite green.
  - [x] CI runs `just check` on every pull request and on `main`.

**A1 - Pinned Typst runner.** _(after A0)_

- _Technique:_ `toolchain.json` (Typst 0.15.1, SHA-256 per `aarch64-apple-darwin`, `x86_64-apple-darwin`,
  `aarch64-unknown-linux-musl`, `x86_64-unknown-linux-musl`); `src/render/typst.ts` after knotum Site's
  `packages/print-kit/bin/typst.mjs` (download, verify, cache in `.cache/`, never the `PATH`); `sheetsmith setup`;
  mitex 0.2.8 vendored under `vendor/preview/mitex/0.2.8/` with its licence.
- _Check:_ none visible.
- _Tests:_ the runner refuses a wrong SHA-256 and ignores a Typst on the `PATH`.
- _Acceptance criteria:_
  - [x] `sheetsmith setup` installs and reports the pinned version; a second run uses the cache.
  - [x] A Typst document importing the vendored mitex compiles offline with `--package-cache-path vendor`.

**A2 - Config, YAML loading and error reporting.** _(after A0)_

- _Technique:_ `src/config/` (schema above, root discovery, `--root`), `src/yaml/` (`yaml` package, YAML 1.2 with
  positions, the five YAML lint rules), the error type with code, position and hint, `sheetsmith check` output and
  `--format json`, the negative-fixture runner (`# expect:` line).
- _Check:_ none visible.
- _Tests:_ negative fixtures for every `yaml/*` code and for config errors.
- _Acceptance criteria:_
  - [x] Each `yaml/*` rule has a negative fixture that reports its code at the expected line and column.
  - [x] An unknown config key and a tool-version mismatch fail with `config/*` codes.

**A3 - Schema v1 (phase A scope).** _(after A2)_

- _Technique:_ zod schemas in `src/schema/` for document, problem and part fields, the items `text`, `heading`,
  `break`, `part`, `figure` (validated; the file must exist) and the fields `lines`, `box`; id rules; shorthand
  `items` → problem `main`; `schema/not-in-this-slice` for every later item and field; `schema/document.v1.json`
  generated from zod; lint `missing-file`, `duplicate-id`, `unknown-subject`, `missing-solution`.
- _Check:_ none visible.
- _Tests:_ negative fixtures for the schema and lint codes.
- _Acceptance criteria:_
  - [x] A document with both `problems` and `items`, an unknown key, a missing required field and a wrong type each
    fail with their code and position.
  - [x] The generated JSON Schema gives completion in VS Code for a fixture (checked by hand once; noted in the PR).

**A4 - Text grammar and IR.** _(after A3)_

- _Technique:_ `src/text/` parser for the full grammar (all nodes, escapes, text/inline/string classes), `src/ir/`
  builder (numbering, labels, defaults), `schema/ir.v1.json`, IR written to `build/<slug>/ir.json`.
- _Check:_ none visible.
- _Tests:_ grammar table (`test.each`) incl. escapes, unpaired `$`, display math forms, inline-only fields; every
  fixture IR validates against `ir.v1.json`.
- _Acceptance criteria:_
  - [x] Every construct of the grammar table and every escape has a row; text outside the grammar fails with a
    `text/*` code at the right position.

**A5 - Page frame and default theme.** _(after A1, A4)_

- _Technique:_ build staging (render pipeline step 2), `typst/lib.typ` with `sheet(ir, mode, theme, paper,
  revision, date)`, page structure (header, header fields, title block, lead, given row, problem header, part
  labels, footer, revision stamp), `themes/default/` with fonts (OFL, TTF) and tokens, token templates, `en` locale,
  rendering of all text nodes except `math`, `math_display`, `gap`, `ref`.
- _Check:_ `sheetsmith build --png` on the A fixtures: header, title block, problem headers and footer look
  orderly in all four variants.
- _Tests:_ the PDF text of a fixture equals its IR text (tree-equals-PDF, as in knotum Site's documents).
- _Acceptance criteria:_
  - [x] A fixture builds in four variants with the default theme; Typst reports no warning.
  - [x] An unknown token placeholder fails the build.

**A6 - Parts, fields, variants and layout checks.** _(after A5)_

- _Technique:_ `lines`, `box` and labels; solution placement and key layout; variant matrix for phase A elements;
  layout markers and `layout/oversize`; Typst diagnostics parsing (`typst/warning`); `--creation-timestamp`; leak
  test harness with sentinel strings (text layer and decompressed PDF bytes, ASCII and UTF-16BE).
- _Check:_ `--png` of a fixture with prompts, solutions and results in `write`, `compact`, `solution` and `key`.
- _Tests:_ leak test; oversize fixture fails with `layout/oversize`; two builds give the same bytes.
- _Acceptance criteria:_
  - [x] `write` and `compact` contain none of the solution, result, answer, hints or mistakes sentinels.
  - [x] An oversize part fails with its id; a normal part never splits from its first field.
  - [x] Two builds of the same fixture are byte-identical.

### Phase B - Math, gaps, references, tables, figures, locales

**B1 - Math.** _(after A6)_

- _Technique:_ KaTeX strict lint (`math/katex` with the document position), `µ`/`μ` normalisation, `\unit`, `\num`,
  mitex rendering of `math` and `math_display` with the theme's math font, equation alt text.
- _Check:_ `--png` of a math fixture: fractions, indices, exponents, roots, units.
- _Tests:_ lint rows for unknown commands and unbalanced braces; `pdftotext` of math fixtures contains no `\`, `$`
  or `{{` (skipping fixtures for `\$` and code).
- _Acceptance criteria:_
  - [x] Every formula of the reference examples passes KaTeX strict and renders.

**B2 - Gaps.** _(after B1)_

- _Technique:_ text gaps with size classes and the 8 mm pitch; math gap resolution (`tex`, `tex_blank`, `gaps`;
  `\gapslot`, `\gapanswer`); ownership; `lint/gap-in-solution`; key listing; alt text per variant.
- _Check:_ `--png` of a gap fixture in all variants.
- _Tests:_ leak test extended to gap answers incl. alt text; markers around gaps measure their width within 0.5 mm;
  ownership rows.
- _Acceptance criteria:_
  - [x] No gap answer appears in `write` or `compact`, in text or in alt text.
  - [x] A mutation probe (render answers into `tex_blank`) makes the leak test fail; shown in the PR.

**B3 - References and numbering.** _(after B2)_

- _Technique:_ `[@id]` resolution and forms, figure and table numbering, part references in both document forms.
- _Check:_ none visible beyond the fixture pages.
- _Tests:_ reference rows incl. `lint/unknown-reference`.
- _Acceptance criteria:_
  - [x] Numbers and references are identical in all variants.

**B4 - Tables and notes.** _(after B3)_

- _Technique:_ `table` (keys above, decimal alignment, transpose, repeated header, gap cells) and `note` (kinds).
- _Check:_ `--png` of a table fixture over a page break.
- _Tests:_ schema rows; gap cells in the leak test.
- _Acceptance criteria:_
  - [x] A table longer than a page repeats its header; transposed and decimal-aligned tables render.

**B5 - Figures.** _(after B3)_

- _Technique:_ `figure`, `figures`, `side`; sentinel substitution; `styled`; `lint/sentinel`; hand-written sentinel
  SVG fixtures (the figure library comes in phase D).
- _Check:_ `--png` of a figure fixture with the default and the test theme.
- _Tests:_ sentinel lint rows; a figure's colours change with the theme (read from the staged SVG bytes).
- _Acceptance criteria:_
  - [x] Switching the theme changes figure colours and fonts without touching the SVG files.

**B6 - Locales, fonts and reference example 1.** _(after B4, B5)_

- _Technique:_ `de` locale, fallback, completeness check, decimal comma; font test; glyph fixture; reference
  example 1 as a fixture.
- _Check:_ `--png` of example 1 in all variants with `lang: de` and `en`.
- _Tests:_ font test (every `pdffonts` name without subset prefix is a file of the theme's `fonts/`); glyph fixture
  (Greek, µ, Ω, °, −, ×, ·, „“, ß survive `pdftotext`, one font).
- _Acceptance criteria:_
  - [x] Example 1 builds in all variants without warnings and passes the leak test.
  - [x] One fixture passes PDF/UA-1 (`--pdf-standard ua-1`); the veraPDF check is run locally and noted in the PR.
    (veraPDF `--flavour ua1`, run by the maintainer on 2026-12-16: PASS for all 8 PDFs of example 1, both languages.
    PDF/UA-1 has since been the default for every build.)

### Phase C - Remaining fields, themes, page review

- [x] **C1 - Work fields and blocks.** The [authoring guide](../public/authoring.md) covers dots, squares,
  graph, open table, canvas, code, choices, true/false, matching, word banks and code listings.
  [Lab decisions](lab.md#second-lab-run) keep word banks explicit and listings unhighlighted.
- [x] **C2 - Page limits.** `fill` on lines, boxes, dots and squares, per-variant `max_pages` and
  [page reports](../public/commands.md#page-budgets-and-the-page-report). A side block stays together and refuses `fill` (L-06).
- [x] **C3 - Themes and paper.** [Theme tokens](../public/themes.md), `extends`, print-safety lint,
  `lint.allow`, the synthetic `_test` theme and Letter paper. See the [checks](lab.md#requirements).
- [x] **C4 - Generate reference pages.** [Review every valid fixture](../testing.md#review-reference-pages)
  in all four variants under both themes. Flag over-budget previews and keep the original limits.
- [ ] **C4 - Maintainer review.** Inspect the reference pages and sign off the appearance (E-19).
  See [sample print and listening checks](../dev/follow-ups.md#print-and-listen).

### Phase D - Figure tooling, publishing, authoring

- [ ] **D1 - Python figures.** The [plot renderer](plots.md) and [SVG support](../public/figures.md)
  already cover graphs and themed images. The `sheetsmith_figures` library and `figures` command remain open.
- [ ] **D2 - Publish directory, manifest and thumbnails.** [Handout](../public/handout.md) makes private
  student copies independently of `publish` (L-25). It does not implement [publishing](#publishing-phase-d).
- [x] **D3 - Local authoring.** [Create or copy a worksheet](authoring.md), [watch it](watch.md) and
  [find it again](list.md). Variants of one document render in parallel.
- [ ] **D3 - Remaining tooling.** Content repository template, Dockerfile, incremental builds and
  parallel builds across documents. Plan `migrate` with the first schema transition (E-04).
- [x] **D4 - Authoring guide and examples.** The [guide](../public/authoring.md) has generated
  [field](../public/fields.md) and [error](../public/error-codes.md) references.
  [Reference example 2](../../fixtures/content/documents/maths/example-2/document.yaml)
  exercises a quadratic function, table gaps, a blank canvas and the worked plot (B1).
- [ ] **D5 - Install without prerequisites.** One command installs an archive with everything it runs, as
  [specified](install.md) in [issue #94](https://github.com/knotum/sheetsmith/issues/94).

## Test contract

What users rely on, and what costs rights or data when wrong:

| Contract | Layer |
| --- | --- |
| Every author error names file, line, column, code and hint | Logic (Vitest): negative fixtures |
| No answer in a student variant (text, alt text, PDF bytes); no solution in `key` | Render (Vitest + pinned Typst): leak test with sentinels; mutation probe |
| The PDF shows the document's text in order | Render: tree-equals-PDF |
| Same input, same bytes | Render: two builds |
| Nothing silently lost: oversize units, warnings, unknown placeholders, missing fonts fail | Render: fixtures |
| A part's prompt never splits from its first field | Render: page position |
| A part's result stays with the end of its solution | Render: page position |
| Gap sizes and the gap line pitch | Render: layout markers |
| Theme switch restyles text and figures | Render: staged SVG and font checks |
| The pinned runner never uses another Typst | Logic |

Not guarded: the look (manual page review, E-19), configuration files, constants.

## Timeline

A0 → A1 and A2 in parallel → A3 → A4 → A5 → A6 → B1 → B2 → B3 → B4 and B5 in parallel → B6. Shared files:
`src/schema/` (A3, B4, B5), `typst/src/` (A5 onwards), `locales/` (A5, B6). The timeline records the original
implementation order. The maintainer reviews the reference pages in C4.

## Open questions

### Phase C

The [lab decisions](lab.md#decisions) settle graph defaults (L-03), `fill` (L-05, L-06, L-13) and
true/false answers (L-11). See [tables](tables.md) for blank cells and open rows and
[matching](matching.md) for the seed and answer order.

- Millimetre ruling versus the stroke minimum.
- Theme functions: signatures of `header`, `title-block`, `footer`; whether a theme may replace any component, or
  tokens gain weight, tracking and case per text role.
- Calibration mark token; image comparison is out (E-19).
- Page review: whether key results are highlighted like the solution's result; the look of the solution's accent
  rule; whether a box taller than 120 mm closes at every page break or is redrawn as separate boxes; whether a field
  label that holds a gap sits above its writing lines (a `line` gap's blank now merges with the first writing line).

### Phase D

The open questions cover thumbnails beyond page 1, `sheetsmith test` in a content repository,
the `$schema` URL for content repositories and how a figure proves it matches its `params`.

## Rules for implementing agents

- Follow [the project guide](../../AGENTS.md). A request in the session sets the scope. Phase and slice
  names organise the requirements. Local work can span them without a Task issue or PR.
- Use synthetic content only. Exclude names, content repository branding, exam and textbook material.
- Document lasting design changes with their reasons and tradeoffs. Keep existing documents usable.
  Ask the maintainer before a breaking change. Only mark a requirement complete after verifying it.
- **Releases belong to the maintainer.** Never tag or release. A release exists only when the maintainer merges
  the release pull request; the release workflow then creates the tag and the GitHub release
  ([Releasing](../dev/releasing.md)). npm stays excluded.
