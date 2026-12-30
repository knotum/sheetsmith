# Testing

See the [test rules](../test/AGENTS.md) before adding a case. The [core spec](specs/core.md)
and [lab amendment](specs/lab.md) describe the behaviour these tests guard.

## Commands

| Command | Runs | When |
| --- | --- | --- |
| `just verify` | format check, lint, typecheck, generated schemas, field and error references, versions and font behind the math support list, `sheetsmith check` of `fixtures/content/`, logic tests | before each push |
| `just check` | `verify` plus the render tests | before integrating code and in CI on every pull request and on `main` |
| `just format` | Prettier on code, JSON and YAML | after editing |
| `just schema` | regenerates `schema/*.json` and the [field reference](public/fields.md) from the zod schemas (`verify` fails while one differs, on a `$defs` entry without a name of its own, and on a key the reference cannot describe) | after changing a schema or a description |
| `just error-codes` | regenerates the [error reference](public/error-codes.md) from the [registry](../src/error-codes.ts) and checks the linked spec sections | after changing an error code or its description |
| `just math-support` | probes the commands, environments and delimiters KaTeX defines with the pinned Typst and regenerates [support.json](../src/math/support.json) | after updating KaTeX, mitex, Typst or the default math font, or changing [the probe](../src/math/probe/run.ts) |
| `just bundle [system]` | builds the [archive](specs/install.md) for this system, for another one or for `all` four, with `SHA256SUMS`, in `build/archives/`. The first run downloads the pinned Node and Typst | to try an installed copy, or before `just bundle-test` |
| `just bundle-test <archive>` | the archive tests on that file, those of [install.sh](../install.sh) with it, and the commands of the first guides. For an archive of another system, only the checks of its contents | after changing what an archive holds, the launcher, [installed.ts](../src/installed.ts), `install.sh` or one of [these guides](#layers). [CI](../.github/workflows/bundle.yml) runs it on all four systems for a pull request that touches one of them. Not part of `just check`, as it needs the Node download |

Run checks from the root of the checkout you want to test. ESLint uses that checkout's TypeScript
project. Nested checkouts under `.claude/worktrees/` run their own checks separately.

## Review reference pages

After [setup](../README.md#development), run either command from the checkout.

```sh
just review-pages
just review-pages letter
```

Open the printed `build/review-<paper>-<run>/index.html` locally. Each row links to one worksheet in
all four variants. Compare `default` with `_test`, select a page for its full PNG or open the PDF to print.
Check margins, page breaks, writing space, legibility in greyscale and agreement between the prompt,
solution and key. The maintainer signs off the pages. There are no pixel comparisons.

**Keep the review folder private.** It contains answers. Each run copies the valid fixture set from
`fixtures/content/documents/` into fresh roots. The copies have their own revision stamps.
To show even the last page, the copies omit page limits. The index and terminal flag counts above
the originals' `max_pages`. A complete index means every preview rendered. Use the ordinary build
to enforce budgets. All other build errors stop the review before an index is written.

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
    link (`lint/missing-file`, fixtures `config/figure-outside` and `config/figure-symlink`), and a figure that writes
    a colour other than a sentinel (`lint/sentinel`, `config/figure-sentinel`), and a figure file Typst could not
    read (`lint/figure-file`: a `.png` that is no PNG, `config/figure-not-png`, and an SVG whose `<image>` refers to
    another file, `config/figure-link`), and a figure with `styled: false` whose font family the theme's `fonts/`
    lacks (`render/missing-font`, `config/figure-font`: the check reports it as the build does, which
    `fixtures/render/refused/` holds to it, `foreign`); the expect line sits in the file the error points to
    (`sheetsmith.config.yaml`, a `document.yaml`, or an SVG, where it is an XML comment
    `<!-- expect: <code> <line>:<column> -->`). A `lang` without a locale is a
    `schema/wrong-type` (`schema-unknown-locale.yaml`) or a `config/wrong-type` (`config/unknown-locale`), and a
    subject without a name in the document's language a `lint/subject-name` (`config/subject-name`).
    Each also runs through `sheetsmith check`, which must exit with 1 and print `path:line:col code message` and a
    `hint:` line.
  - A second table in `test/invalid.test.ts` holds the spelling that the hint of `schema/unknown-key` suggests. It
    has none if two keys are close, the key is already there or too short, or the field's type rules it out.

  - `fixtures/invalid/themes/<name>/` is the default theme's tokens with one error (`theme/*`: an unknown token
    placeholder or locale key, an unknown key, a value of the wrong type, a missing token, broken JSON).
    `test/theme.test.ts` builds a content root (a config only, written to a temporary directory) that names each
    theme, so the error must stop `sheetsmith build` before Typst runs, without output; one row names a theme that
    does not exist (`theme/not-found`, at the config's `theme` line). JSON holds no comment, so the table names each
    theme's code, line and column instead of an expect line.
    **Inheritance and print safety** (same file, lab slice C3): small themes in a temporary content root. One row holds
    a chain of three themes to its merged tokens, font directories and the place of an inherited token; one row per
    refusal gives the theme, line and column of a missing parent, one outside the content root through a symbolic link,
    a cycle, a theme that extends itself through a link, one without `extends`, a key set twice, an inherited `__proto__` key, a grid below 1 mm, an unknown
    `lint.allow` entry and one value just below the minimum of each print rule. An allowed finding is a note in
    `check`'s JSON and text, with exit code 0,
    and `build` keeps it beside a document's errors.

  The expect line may also sit in a `.yml` file (`config/missing-document` points at a misspelt `document.yml`).
  Tables and notes (slice B4) have one fixture per rule of their keys: a row with another number of entries
  than the head (`schema/column-count`, `schema-table-column-count.yaml`), `widths` with `transpose`
  (`schema/widths-and-transpose`), and `schema/wrong-type` for an unknown alignment (`schema-table-align.yaml`),
  widths that add up to more than 1 (`schema-table-widths.yaml`), a cell written as a number
  (`schema-table-cell-number.yaml`) or left empty (`schema-table-cell-empty.yaml`; one of only whitespace is
  `text/empty`, `text-table-cell-blank.yaml`) and an unknown note kind (`schema-note-kind.yaml`); a table's and a note's id
  share the document's ids (`lint/duplicate-id`, `lint-duplicate-id-table-note.yaml`), and a problem's id that repeats
  a part's of an earlier problem is reported at the later one (`lint-duplicate-id-later-problem.yaml`). Figure rows and side blocks
  (slice B5) have one fixture per rule of their keys: a row of one figure (`schema-figures-count.yaml`), a `ratio`
  out of range (`schema-side-ratio.yaml`) and an unknown `position` (`schema-side-position.yaml`), each
  `schema/wrong-type`.
  A new error code gets a fixture there, not a new test - except a `text/*` code, which gets a row in the text
  grammar table (below). Not guarded, because a fixture cannot express them: the errors without a place in a file
  (`config/not-found`, `config/unknown-slug`, `render/revision` from the environment variables, `typst/error`
  from a failed Typst run, whose message forms have rows of their own, see _Typst's messages_ below), `yaml/unreadable` (file permissions do not
  survive git), and the `locale/*` codes, which report an error in the tool's own `locales/*.yaml`: the locale rows
  below load every shipped locale, so a broken or incomplete one fails them. `fixtures/content/` is the fixture content repository; `just verify` runs
  `sheetsmith check` on it, so a lint rule that flags valid content fails the loop. Its documents cover the phase-A
  format: `slit` uses `problems` with every phase-A item and field (and references to two of its figures, with a figure
  without an id and one in a solution between them), `pendulum` the
  `items` shorthand (with a reference to a part), `line` every
  construct of the text grammar in fields of both text classes, `spring` everything the renderer draws since
  slice A5 (a lead with a list, given values, problem titles and sources, headings, breaks, strong, emphasis, code
  and a link), and `ramp` what slice A6 adds (work fields with and without labels, a box, two fields in one part, a
  part without work, solutions as text and as blocks, results, and an answer, hints and mistakes that no variant
  prints; in `write`, its part 1 c) does not fit below 1 b) with its first field and starts the next page), and `fall`
  what slice B1 adds (formulas inline and on their own lines, in the lead, given values, prompts, solutions and results:
  fractions, indices, exponents, roots, `\unit`, `\num` and `µ`), `coil` what slice B2 adds (text gaps of every size
  class, a length and `line`, two `line` gaps in a row, math gaps with and without a width, in a fraction, in an
  exponent and in display math, a gap in a field label, gaps before the first part and in several parts), and `rope`
  text gaps only, so the key's answers can be read as text (a problem's own gap before its first part, a part with a
  result and gaps, a part with gaps only, a break in the key before a problem's own gap), and `lever` what slice B3
  adds, in text only: references to a problem and to parts, one pointing forward to a later problem, in a text item, a
  prompt, a field label, a solution and a result, and `stretch` what slice B4 adds: a table of forty readings, longer
  than a page, with right and decimal columns and a caption; a transposed table; a table with column widths, a
  decimal column holding a formula, and gap cells (a whole cell, one with a size whose answer takes two lines in
  `solution`, a gap after text, a math gap), right-aligned in its auto column;
  references to tables; a table with widths and notes in a solution (cells narrower than a right or decimal column,
  which the layout check once took for cells past the text column's right edge); a note of every kind, with and without a title; and `swing`
  the same in plain text only, for the tree-equals-PDF comparison: notes with and without a title, a numbered table
  with a caption that holds a gap, decimal cells, a gap cell and a gap after text, a transposed table, a table and a
  note in a solution; and `sketches` what slice B5 adds: a figure, a row of three (one with `styled: false`), a
  figure in a solution, a PNG, and two side blocks, the figure on the right and on the left, with parts that own gaps,
  a paragraph with a list right after it (#34) and a gap in a caption; its SVGs write sentinel colours and fonts as
  attributes, in `style` attributes, in a style sheet and in the `font` shorthand; and (slice B6) `example-1`, reference example 1, a synthetic worksheet that uses
  much of the format of phases A and B together (problems and parts, given values, text with a bulleted list and
  formulas with `\num` and `\unit`, text gaps of the default size, `s` and `line`, math gaps with and without a width,
  a gap cell, references to a figure, a table and parts, a decimal table, a `formula` note, an SVG figure with
  sentinel colours in a side block, work fields with labels, solutions as text and as blocks with a heading and a
  table, results, an answer, hints and mistakes; not in it: an `l` or explicit-length text gap, a heading item,
  emphasis, code, links, ordered lists, breaks, a figure row, a PNG, a transposed table, the other note kinds and a
  reference to a problem), `example-1-de` the same
  in German (`lang: de`: decimal commas in cells and from `\num`, „…“ typed as quotes), and `glyphs`, German text
  with Greek letters, µ, Ω, °, −, ×, ·, „“ and ß and no formula. Later documents each show a newer kind of content,
  such as `slopes` (plots), `drawing` (canvases), `walk` (tables to fill in), `match` (matching), `tenses` (a word
  bank) and `schleifen` (code listings), or a whole lesson. A clean check writes their IR
  to `fixtures/content/build/` (ignored by git).
  Every fixture config pins `tool:` to the version in `package.json`, as a content repository must. The
  [release pull request](dev/releasing.md#keep-a-version-in-step) changes the marked `tool:` line of
  `fixtures/content/`, of each `fixtures/render/*/` and of each `fixtures/invalid/config/*/` together with
  `package.json` (`fixtures/invalid/config/tool-version/` excepted, which pins another version on purpose).
  `test/version.test.ts` checks the example configs in `docs/public/index.md` and `docs/specs/core.md`, and the version
  that `install.sh` installs.
  In a checkout, a different pin is always a `config/tool-version` error.
  - **New worksheets** (`test/new.test.ts`): `sheetsmith new` in temporary folders. Titles that YAML could misread come
    back unchanged from a clean check, an existing config keeps its text and language, and every refusal, and a write
    that fails halfway, leaves the folder as it was. A copy (`--from`) has the original's bytes and every image it
    names, also a canvas and one in a solution, and a changed licence is noted, never written.
    An image path that needs the original slug fails only for a copy. A matching draft blocks creation.
  - **Tool version** (`test/help.test.ts`, `test/version.test.ts`): `--version` prints the default version without setup.
    Numbers and prereleases sort in version order. A checkout refuses `update` before any download.
  - **Project upgrade** (`test/upgrade.test.ts`): temporary folders with an older pin in several YAML styles.
    Only the version characters change. Preview, invalid config, a newer pin, a linked config and a write failure
    leave the files alone. A broken link or a folder in place of the nearest config stops the search there.
  - **Command help** (`test/help.test.ts`): `--help` and `-h` after each command print its help with status 0 and
    write nothing. The same text as an option's value or after `--` is not a request for help. The printed examples of
    `new`, `list`, `check` and `upgrade` run in this order from an empty folder. `test/help.render.test.ts` pastes
    the examples that need Typst into a shell. The installer tests cover `update` with local downloads.
    A control character quoted in an error is written out, as text and as JSON.
  - **Unfinished drafts** (`test/draft.test.ts`): a folder without a `document.yaml` fails a check of the whole root and
    of its own slug. For another slug it is only a note. A slug used twice fails every check.
    A missing source clears earlier output identified by the IR. An unrelated directory stays intact.
    A worksheet that takes a former shared name preserves the older files, including on a failed build.
    A cleanup error leaves the original error and the selected variants in the JSON report. See
    [the user guide](public/commands.md#unfinished-worksheets-beside-it).
    A link at `build/` leaves earlier output intact on a content error and adds one note to
    each [check or build report](public/commands.md#check-content).
  - **Output names** (`src/render/outputs.test.ts`). An invalid record cannot justify deleting
    an unselected PDF. This covers broken JSON, duplicate suffixes and an invalid path.
  - **Finding worksheets** (`test/list.test.ts`): `list` prints a worksheet's metadata and no other content. It names what
    it could not search, whatever the query, and changes nothing, also while another command holds the lock.
  - **Installed copy** (`test/installed.test.ts`): the source with a list of files at its top, without Node and Typst. It
    prints commands that start with `sheetsmith` and refuses a worksheet anywhere in its own folder. Without its Typst it
    prints the command that repairs it and downloads nothing. If the system stops an intact Typst, the hint has no such
    command. A second launcher records which commands and arguments reach the pinned version and returns its
    own exit status. Missing and damaged versions leave earlier output in place, also with JSON reports.
    The pin takes precedence over YAML lint, even if it changes after version selection. A link to the data
    folder still leads to the pinned copy.
  - **Git** (`src/render/revision.test.ts`): a recording `git` on the `PATH` is called only if the document's folder or one
    above it holds `.git`, a folder or a file. A link counts by where it leads. A signed
    commit gives its stamp also where git is set to show signatures.
  - **The lock** (`test/lock.test.ts`): while a second process holds a root, `check` and `build` report `build/busy` under
    every path to it and change nothing. The lock of a killed holder is cleared. One that may still be held stays.
  - **PDF inspection** (`test/inspect.test.ts`): `sheetsmith inspect` on small PDFs written by hand shows custom metadata,
    hidden notes, attachments and alt texts, and says when tags are missing. A tagged paragraph stays whole around
    nested content. A file it cannot read gives an error and no report. A control character in the PDF, the file name or
    an argument is written out, and escaped in JSON.
  - **Photos** (`test/photos.test.ts`): what a cleaned JPEG keeps, byte for byte, and which files are refused, also inside
    an SVG.
  - **Typst's messages** (`src/render/diagnostics.test.ts`): one row per form of line that Typst prints. A character
    [without a glyph](public/commands.md#characters-the-theme-cannot-print) is named with its code point, and with the font
    if Typst names one. It is the author's to fix, so not every `typst/error` is a bug in Sheetsmith. An unknown form
    fails as `typst/warning`.
  - **Plot geometry** (`src/plot/geometry.test.ts`): decimal and π scales, visible pieces of lines and curves
    computed by hand, rejection of poles, unsupported syntax and excessive sampling.
  - **Schemas**: `src/schema/listing.test.ts` holds the lines of a listing with tabs and blank lines.
    `src/schema/field-reference.test.ts` shows that the field reference stops at a key it cannot describe in full.
  - **Text grammar** (`src/text/parse.test.ts`): one `test.each` table with a row per construct of the spec's
    grammar table, per escape (every ASCII punctuation character) and per inline-only rule, and one with every
    `text/*` error at its offset in the loaded value, with a hint. The expected trees are written by hand. Where such
    an offset lies in the file is guarded by the fixtures `fixtures/invalid/text-*.yaml`, one per scalar style:
    literal (`|`, also with an indentation indicator), folded (`>-`), plain over two lines, single-quoted with `''`,
    double-quoted. `text/folded-scalar` is found in the scalar's source lines, not in the loaded value, so it has no
    row in the table; its fixtures (`text-folded-scalar*.yaml`) guard it.
  - **Formulas** (`src/math/formula.test.ts`): one `test.each` table of formulas and their normalised LaTeX (`µ` and
    `μ`, `\num` with a decimal point and a decimal comma, a comma between digits with each, `\unit` accepted as written,
    plain text in `\text` left as written); one of formulas with math gaps and their resolution, written by hand (`tex`
    with `\gapanswer`, `tex_blank` with `\gapslot`, each gap's answer, width and owner: the default width, a length and
    a class with spaces, in a fraction and an exponent, `\num` in an answer in display math); and one with every
    `math/*` error at its offset in the text value, with a hint: KaTeX strict on an unknown command (inline, display, on
    a formula's second line, after a replaced `µ`, `µ` after a backslash) and unbalanced braces, a `\gap` width without
    its `]`, `\num` without braces or with a comma, a comma between digits (bare and as `{,}`) in a language with a
    decimal comma (with the fixture `math-decimal-comma.yaml`, `lang: de`, since slice B6), a macro definition;
    `math/text` for heading markers, list markers (including numbered items), a label, an escape, `µ` and `\num`
    in a text argument and a text command without braces, its message naming the command (E-05: mitex hands the
    argument to Typst as markup). `math/unsupported` covers a command mitex lacks, one whose symbol the math
    font lacks, one of KaTeX's own, an optional argument, an environment, a length with the wrong unit or a
    trailing decimal point, a font switch with nothing after it and a `\mathscr` of more than letters. It also
    covers a single array row of multiple cells without a row break, an array without a column, with a line or
    with columns aligned differently, a sized `\lfloor` and a `\left\lfloor` that its `\right` does not close.
    The same code covers `\tag` and `\includegraphics`, which carry gaps to the renderer; `math/style` for a colour
    (content never sets style); `math/gap-answer` for a gap without braces, without an answer and inside another,
    `math/gap-width` for `line` and an unknown width, `math/katex` for `\gapslot` written by an author, and
    `math/comment` for a `%` in a gap's answer in display math (KaTeX and mitex skip a comment, the gap resolution would
    not). The fixtures `fixtures/invalid/math-*.yaml` place `math/katex` (inline over two lines and display math, both
    in literal block scalars), `math/num`, `math/macro-definition`, `math/text` and `math/unsupported` in the file. The
    allowlist (`src/math/support.json`) is generated data, with no test per entry; `just math-support-check` holds it to
    the versions and the math font in use, and `src/math/probe/run.test.ts` runs its comparison on changed copies of the
    four files it reads.
  - **Token templates** (`src/theme/template.test.ts`): one `test.each` table of templates and values with their
    expansion, written by hand: an empty value removes its placeholder and one adjacent " · " (an empty licence,
    no authors, both, an empty `{variant}`), and the page counters stay counters.
  - **Locales** (`src/locale/locale.test.ts`, slice B6): one row per file of `locales/` loads it as the build does
    and finds exactly the keys of the locale schema (`src/locale/schema.ts`, closed, every key required), so a shipped
    locale that lacks a key of another, or has one no other has, fails the suite (spec: _Locales_). One table of
    language tags and the locale each uses, written by hand: a region falls back to its language (`de-CH` and `de-AT`
    to `de`, `en-GB` to `en`), and a language without a locale has none (`fr`, `fr-CH`), which the schema refuses at
    the author's `lang` (`schema-unknown-locale.yaml`, `config/unknown-locale`).
  - **Sentinels** (`src/svg/sentinels.test.ts`, slice B5): one `test.each` table of SVG snippets and the values
    `lint/sentinel` finds in them, at their offsets: a fill, a stroke in a `style` attribute, a colour in a style
    sheet, a font family, a fallback family after a sentinel, the `font` shorthand, a gradient's fallback colour,
    `currentColor`, a colour after a family quoted with `&quot;` (whose `;` ends no declaration) and an entity
    declaration (its text could hold any markup) are found; sentinels in any case, `none`, `#ffffff`, `inherit`, a
    gradient reference, the `font` shorthand with a keyword size and a colour outside a paint property are not. One
    table of SVGs and their staged form with the default theme's values, written by hand: colours in attributes, a
    family quoted in an attribute, a `style` attribute and a style sheet, a family between `&quot;` quotes, the body
    family for a file whose text names none, and a sentinel outside a declaration left as it is. That a figure
    with `styled: false` is not linted but still substituted is shown by `sketches` (it checks clean, and the render
    test reads its staged `plain.svg`).
  - **IR** (`test/ir.test.ts`): the IR of every document in `fixtures/content/`, and its student form (what `write`
    and `compact` receive, without any answer), validates against the committed `schema/ir.v1.json`, read by Ajv rather
    than by the zod schema it is generated from; a student IR whose formula holds an answer (`\gapanswer` or an
    unresolved `\gap` in `tex`, or an answer beside `tex_blank`) must fail it, while one with a line break before the
    letters "gap" (`\\gap`, no command) must pass. The ownership rows name each gap of `coil` by its answer and the
    owner the spec gives it (_Gaps_, "Ownership"), written from the fixture by hand, and (slice B5) three gaps of
    `sketches`: two beside a side block's figure, with the figure on the right and on the left, each belonging to the
    part there, and one in a text item after a side block, belonging to the last part inside it. The gap lint rules (`lint/gap-in-solution`, `lint/gap-outside-problem`, `lint/gap-in-string`, from
    slice B4 `lint/gap-in-table-head` and from slice B5 `lint/gap-in-side-caption`) have one negative fixture each.
    The reference rows (slice B3) name each kind of target the fixtures hold and its printed form, written by hand: a
    problem ("Problem 1", in `line` and `lever`), a part in a document with problems ("1 a)"; "2 a)" for a forward
    reference in `lever`) and in one written with `items` ("a)", `pendulum`), figures ("Figure 1" and "Figure 3",
    `slit`: figures count across problems, a figure without an id counts, a figure in a solution does not); every
    reference to the target has that form in the full IR and in the student form; tables ("Table 1" and "Table 3",
    `stretch`, slice B4: tables count across problems, a table in a solution does not), figures in `sketches` (slice B5:
    "Figure 1" to "Figure 6" across a figure, a row, left to right, and two side blocks, the figure in a solution not
    counted) and a part beside a side block's figure ("2 a)"); the target itself carries the same form as its `printed`
    (which its header, caption or key line prints) in both IR forms, and a part also its `printed_label` ("a)"); and one
    row gives the numbers of all tables of `stretch` in the full IR and in the student form. `lint/unknown-reference`
    has four negative fixtures, an id nothing has (`lint-unknown-reference.yaml`), `main` (`lint-reference-main.yaml`),
    a note's id (`lint-reference-note.yaml`) and a code listing's (`lint-reference-listing.yaml`), each reported at the id.
    The fields of lab slice C1a have one fixture per rule: a starter with more lines than rows
    (`schema/starter-too-long`), `ruling: mm` (`schema/not-in-this-slice`), `graph: fill`, a height above 2000 mm
    and a blank starter (`schema/wrong-type`), an option of another type (`schema/unknown-key`), and a gap in an axis label
    (`lint/gap-in-axis-label`) or in a starter (`lint/gap-in-string`). `schema/misplaced-fill` (lab slice C2) has two:
    `fill` before another field and `fill` beside a figure. Choices and true/false statements (lab slice C1b) have one
    fixture per rule: a single option, five columns, two correct options without `multiple` and none with it
    (`schema/wrong-type`), a statement without `correct` (`schema/missing-field`), and a gap in a statement and in a
    label (`lint/gap-in-choice`). That such a part needs no solution is shown by `quick-check`, which checks clean.
    Plots, canvases, matching, word banks, listings and tables to fill in follow the same pattern, with one fixture per
    refusal. The _Tests_ section of each [spec](specs/) names them. The letters of `match` are pinned by hand, so a sheet
    that is already printed keeps its order.
- **Render** (Vitest with the pinned Typst, `*.render.test.ts`): builds fixture documents and reads the PDFs back -
  text, bytes, fonts and layout markers - with `unpdf` (`test/pdf.ts`, and `src/pdf.ts` for the readers that
  `inspect` uses; the text as the PDF maps it, without pdf.js's Unicode normalisation, which would read µ as μ; fonts by the `/FontName` of their descriptors, as `pdffonts` would
  list them, since poppler is no dependency). Never pixels: the look is checked by hand
  (E-19). Run `pnpm sheetsmith setup` once first. Render tests then run offline: the runner gives Typst no network,
  so a package that is not in `vendor/` fails instead of being downloaded.
  - **Tree-equals-PDF** (`test/build.render.test.ts`): `sheetsmith build` of `fixtures/content/` once; for
    `pendulum`, `ramp`, `spring`, `rope`, `lever`, `swing`, `slit`, `walk`, `tenses` and `schleifen` in every variant, and the `key` of `sketches`
    (its SVGs hold labels, which are in the text layer of every other variant), the PDF's body text (between the theme's top and bottom
    margin, so without the running header and the footer) equals, word by word, the text the IR gives for that variant:
    field labels in `write`, and [in `compact` and `solution`](specs/blanks.md#decisions) only if they hold a gap or
    their field stays, such as a table to fill in, solutions and results in `solution`, the key's lines ("1 a)" and the result) in `key`,
    answer specs, hints and mistakes nowhere. A word bank prints its label and entries, a listing its caption and lines,
    and the keys of `walk` and `schleifen`, which name answers by row and column, are written out by hand. With `rope` (slice B2) a text gap prints nothing in `write` and `compact`
    and its answer in `solution`, and the key has a line "1" for a problem's own gaps and, per part, the result and its
    gaps' answers in document order, separated by "; ". The expected text is written in the test from the spec's tables,
    not taken from the renderer. A reference prints its `printed` from the IR (slice B3), and the reference rows above
    pin those forms by hand, so together they show that numbers and references are identical in all variants (B3's
    acceptance). With `swing` (slice B4) a note prints its kind's label, " · " and its title, then its text; a table
    "Table n" and its caption above it, then its head and its rows, a transposed table each head entry with its values
    across; a gap cell prints nothing in `write` and `compact`; and the key lists the caption's answer before the
    cells', as it is printed above the table. With `slit` (slice B5) a numbered figure prints "Figure n" and its caption
    below it, a figure in a solution its caption only; with `sketches` the key lists a part beside a side block's figure
    like any other, with the gap after the block under that part. Every fixture builds without an error.
  - **Theme switch** (same file, slice B5): `sketches` is built with the default theme and, in a temporary content root
    whose config names it, with `_test`. For each, the staged `pendulum.svg` holds the theme's text, series and grid
    colours and its body and math families (written in the test from the two `tokens.json` files), its root the body
    family and the text colour as defaults (a label that names no fill takes the theme's text colour), and no sentinel;
    the staged `plain.svg` (`styled: false`) holds the theme's text colour for its one sentinel; and the PDF embeds
    exactly the theme's fonts (Source Sans 3 in `_test` only for `plain.svg`, which names it). The source SVGs are never
    written.
  - **Theme inheritance** (same file, lab slice C3): `plot` with a theme two levels above `default` has the 10 mm grid of
    the middle theme (layout markers) and embeds the nearest theme's body font and `default`'s math font, all from
    `default`'s `fonts/`.
  - **Formulas** (same file): `fall`, `coil`, `slopes` and both reference examples
    (`example-1`, `example-1-de` and `example-2`) build
    in every variant, and no PDF's text holds `\`, `$` or `{{` (spec, slices B1 and B2), with the vendored mitex
    (`vendor/preview/mitex/0.2.8/`) and the default theme's math font
    (`themes/default/fonts/LibertinusMath-Regular.otf`); a missing one fails the suite.
  - **Gap sizes** (same file): the layout markers at the corners of each blank and slot of `coil`'s `write` (read
    back with `typst eval`, as for `layout/oversize`) give each gap's width within 0.5 mm of the spec's size (s 25,
    m 45, l 80 mm, a length as written; a math slot at least 12 × 8 mm, also in an exponent), a `line` gap ends at
    the text area's right edge, and two `line` gaps in a row lie one gap line pitch (8 mm) apart. So do, in the
    `write` of `sketches`, the gap that ends a paragraph beside a figure and the one in the first item of the list after
    it: a layout marker between the two blocks would move the list (#34). The expected sizes come from the spec, not
    from the tokens file.
  - **Tables** (same file, slice B4): in `stretch`'s `write`, `compact` and `solution`, the page after the one with
    Table 1's first reading holds its last and starts with the table's head again; in `write`, the text runs of the
    two decimal columns of Table 1 (pdf.js reads the part before the separator and the rest as two runs) have one
    right edge for the integer parts of all forty readings, which a left- or right-aligned column of 1.25, 2.5 and 5
    would not give; and the transposed Table 2 reads row by row, each head entry followed by its values.
    For a [work table](specs/tables.md), `test/print.render.test.ts` checks the single inner horizontal rule,
    the positions of two values beside a wide left header and an oversize error at a value that does not fit.
    Check fills, corners, insets and captions by hand.
  - **Locales and fonts** (same file, slice B6): every font that a PDF of the fixture content root embeds, without its
    subset prefix, is a file of the default theme's `fonts/` (`<name>.ttf` or `.otf`). `glyphs` keeps Greek letters, µ,
    Ω, °, −, ×, ·, „“ and ß in the text layer of `write`, `compact` and `solution` - checked as fragments of the body
    ("50 µm", "2 N · m", „Messen“ heißt), since the header, footer and title hold · and ß as well - and embeds Source
    Sans 3 only (regular, semibold, bold): it has no formula and no code, so any other font would be a fallback for a
    glyph the body font lacks, which Typst sets without a warning. Table 1 of `example-1-de` has eleven decimal numbers
    in three decimal columns; pdf.js reads each as two runs, the second starting with the decimal comma, and those runs
    start at one place per column (the decimal point is the _Tables_ row's). `example-1` and `example-1-de` build in
    every variant under the default `--pdf-standard ua-1`, Typst's own PDF/UA-1 check (it fails, for example, on an equation or image
    without alt text, or on a skipped heading level), and declare the standard in their metadata. veraPDF, the full
    PDF/UA-1 check, is not part of the suite: it is run by hand on such a build (`pnpm sheetsmith build example-1 --root
    fixtures/content`, then `verapdf --flavour ua1` on its PDFs).
  - **Footer** (same file): the footer of `spring` on every page, in every variant: the expanded credits template,
    the variant's name in `solution` and `key` only, the revision stamp and "Page n / N".
  - **A part's prompt never splits from its first field** (same file): in `ramp`'s `write`, the prompt of 1 c) is on
    page 2, not at the foot of page 1, where it would fit without its first field.
    In `test/print.render.test.ts`, a starter in `compact` lines up with a gap label even when
    a labelled table follows. In `write`, a shorter exercise would fit alone. It moves to the next page
    with the part beside it. Both grids begin level below a fraction and use the label gutter.
    The marks and their singular or plural units end at each column's right edge.
  - **A part's result stays with the end of its solution** (same file, the same table): in `ramp`'s `solution`, the
    last paragraph of the solution of 2 b) and the first and last sentences of its four-line result are on page 2.
    Only the paragraph and the first two lines of the result would fit at the foot of page 1.
  - **Same input, same bytes** (same file): `ramp` built a second time gives byte-identical PDFs in every variant.
    The PDF's dates come from `--creation-timestamp` (the revision stamp's date), which was checked once by hand in
    the PDF (`/CreationDate`, `xmp:CreateDate`).
  - **Page counts, budgets and paper** (same file, lab slice C2): every PDF of the fixture content root has as many
    pages as its layout reports, all A4. `ramp`, built on Letter in a content root of its own with a budget of one page
    for `write` and `compact`, fails in `write` with `layout/page-budget` at the number and leaves no PDF there; every
    other page is 612 × 792 pt. `pages.json` holds the counts, also that of `write`, the only one with `built: false`,
    then only `compact` after a build of `compact`, and is gone once the document fails its check. In `oversize`
    (below) `write` is not `built` either, and in `missing-font`, which Typst cannot lay out, a `pages.json` that the
    test writes first is removed.
  - **Nothing silently lost** (same file): `fixtures/render/missing-font/` is a content root whose theme names
    font families its `fonts/` does not hold; its build fails with `typst/warning` at the font token in the theme's
    `tokens.json` and leaves no PDF. A math font Typst cannot use is caught before Typst runs, by `sheetsmith check` too:
    `src/render/math.test.ts` (logic layer) has one row per case on the default theme's real font files - Libertinus
    Math passes, Source Sans 3 has no MATH table, an unknown family is not in `fonts/` - each `render/missing-font` at
    the `font.math` token. More rows put a temporary copy of the math font without its MATH table before the real
    one. A regular or medium copy fails every worksheet with a formula, a bold or italic one only those whose formulas
    stand in such text ([P-06](specs/print.md#decisions)). `render/missing-package` (mitex not vendored) has no test: the repository always holds
    mitex. `fixtures/render/refused/` holds `oversize`, a part whose prompt with its first
    field is taller than a page (`layout/oversize` at the part in `write`, which leaves no PDF, while its other
    variants build), `widegap`, a text gap and a math gap 300 mm wide (`layout/oversize` at the prompt and
    at the field's label, each in `write` and `compact`, which keeps a label with a gap; `solution` and `key`
    build), `tall`, a table row, a table head and a note each taller than a page (slice B4: `layout/oversize` at the
    row's cells, at the head and at the note in `write`, `compact` and `solution`, and not at the one-line row the
    tall head pushes down; `key` prints none of them and builds), `narrow` (slice B4), a gap in a caption wider than
    the page, a gap wider than its cell, and a transposed series of fourteen decimal numbers too wide for their cells
    with a gap wider than its cell after a gap cell, and a table whose `widths` (`[0.5, 0.5, auto]`) leave its auto
    column no room (`layout/oversize` at the caption, at each gap's cell in `write` and `compact`, once for the
    decimal numbers of each head entry, at their first cell, and once for the auto column, at its head entry, in
    `write`, `compact` and `solution`; #34: at the gap cell's answer and at the word beside the other gap in
    `solution`: a column narrower than its numbers fails instead of printing each number on two lines, and a column
    without room instead of being set in the margin; the gaps are matched to the cells in the order Typst draws
    them, caption first, a transposed table head entry by head entry). Lab slice C2 adds to `oversize` a part whose
    prompt fits on a page, but not with the least height of its `fill` field. Slice B5 adds to `tall` a figure taller than a page (`layout/oversize` at the
    figure in `write`, `compact` and `solution`) and a side block whose part's lines make it so (at the block, in
    `write` only); to `narrow` a gap wider than the items column of a side block and one in a caption wider than its
    column of a figure row (at the prompt and at the caption, in `write` and `compact`; each column is marked with
    its width); `wideword` (#34, `lang: de`), pieces no line break can split, wider than their column: a word in a
    table's head, a word, a fraction and inline code in its cells, and beside a side block's figure a word in a
    prompt's list and in the figure's caption (`layout/oversize` at each head entry, cell and field in `write`,
    `compact` and `solution`), the values of a transposed table's head entry (once, at the first), and a gap cell's
    answer, a word in a solution's block and one in a result (in `solution` only), while text that breaks (a formula
    with operators, a numbered list among it) and gaps that take the rest of their line are not reported; and
    `foreign`, a figure with `styled: false` whose label names only fonts the theme lacks, which Typst would set in
    the body font without a warning (`render/missing-font` at the family in the SVG, before Typst runs, no PDF, also
    none of an earlier build); and `broken`, a figure whose SVG is not well-formed (`render/figure-file` at the
    place Typst's SVG reader names in it, no PDF either). Lab slice C1a adds `widecode`, a starter line wider than its
    row although it could break at its spaces (`layout/oversize` at the field in `write` and `compact`), and two axis
    labels without room, one too wide and one too high (at the field, in `write` only). Lab slice C1b adds
    `widechoice`, a word wider than its option's column, a formula wider than its statement's and statements taller
    than a page (at the entry in `write`, `compact` and `solution`, the last at the part in the same variants), while a longer
    option that wraps is not reported.
    Plots, canvases, matching, word banks, listings and tables to fill in each have such a document (`wideplot`,
    `widecanvas`, `widematch`, `widebank`, `widelisting`, `worktable`). `widetext` covers the [width check](specs/print.md#decisions)
    for body text, prompts, solutions, results and captions, including a figure alone and a figure in a row.
    Each error is expected at its field in the variants that print it.
  - **Ruled areas and code rows** (same file, lab slice C1a): in `plot`'s `write`, the layout markers at the corners of
    each ruled area give 32 × 8 cells of 5 mm for `squares: 40mm`, 32 × 16 for `graph: 80mm`, whose axes cross at
    column 16 and row 8, and 32 × 18 for `dots: fill`. The code field prints rows 1 to 6 with the starter on row 1 in
    `write`, the starter alone in `compact` and neither in `solution`. The look, and the break of a field taller than
    120 mm between two rows, is checked by hand.
  - **Plot scales** (`test/print.render.test.ts`): with numbers at the axes, the distance between ticks in the PDF
    follows the full column width of the theme or the explicit width of the canvas. A clipped wave uses
    π/2 labels. Its expression stays out of the student IR and PDF, including the PDF bytes.
  - **Fields of size `fill`** (same file, lab slice C2): in the `write` of `plot` and `rest`, on A4 and on Letter, the
    markers at the corners of each `fill` field (`lines`, `box`, `dots` and `squares`) show it at least 40 mm tall and
    ending at most one pitch above the text area's bottom edge. `rest` has nine pages, none of them blank: a part moves
    whole when less than the minimum is left, two follow each other, and a `fill` field moves alone after fields that
    leave it no room on a page with them, or with them and the problem's header. A part below the
    document's given values, with `problems` and with `items`, breaks between its fields when it only fits on a page
    without them, and does not leave them on a page of their own. After a long run of short texts (L-20), only the last
    ones move to page 2 with a part, whose options (`compact`) or `fill` field (`write`) stay with it. That no hairline
    opens a page after a `fill` field, and that the field shows no seam at its minimum, is checked by hand.
  - **Problem introductions** (`test/print.render.test.ts`, [page structure](specs/core.md#structure)):
    on A4, a figure, heading, given values and note start at the margin. A word wider than the space after
    the label fits before the first part. A part beside a figure keeps room for its label and ends the
    introduction inside and below the block. The next problem starts at the margin again.
  - **Dividers, results, introductions, short tables and sources** (`test/print.render.test.ts`, [print details](specs/print.md)):
    in `solution` on A4 and Letter, no hairline opens or closes a page, wherever a problem ends, and one rule underlines a
    whole result with formulas. A part that would leave its heading alone on a page fails with `layout/oversize`. A `page_break`, a
    long text or a field that can split allows it. On A4, a short table stays on one page with its caption and heading,
    also transposed in a solution, and a long one splits and repeats its head. Not covered are a table just above a
    quarter of the text area, and a heading before a tall figure, note or side block.
    In `write` on both papers, a long source stands below its problem's title and a short one beside it. A title or
    source taller than a page prints every word once and in order. A title of several lines beside its source is
    still checked by hand.
  - **Headings and key entries** (same file, P-10): a title, unit, topic, problem title or source wider than its room
    fails at its field where printed. This includes the inset of a title in a pill. A running title wraps beside
    a logo and name on two pages. A taller one fails once. A name without room points to the theme.
    An oversized logo without a `header.logo-size` points to the line that sets `space.problem`.
    In `key`, wide gap answers, a table label joined to its answer and a correct option fail at their fields.
    The incorrect option has no effect. A narrow label gutter and an oversized header band point to the
    corresponding theme tokens in `write` and `key`. A key label that fits the double gutter passes.
  - **Footers** (same file, P-09): read the text and positions on each accepted page, including the tenth page
    of the longer copies. The credits, revision, variant where printed and page numbers fit or the build reports
    `layout/oversize`. The trials cover both papers and a smaller bottom margin on A4.
  - **Plots and listings** (`test/build.render.test.ts`): in `slopes`, the numbers at the axes stand one square cell apart.
    At five widths, each line's name is nearest to its own line. In `schleifen`, a listing keeps its indentation and
    blank lines. The empty rows of `walk`'s open tables are counted from the layout markers.
  - **Labels of blanks** (`test/blanks.render.test.ts`, [spec](specs/blanks.md)): in English and German, the tags of
    `write` and `compact` name each gap once at its place in the reading order, in text, cells, labels and formulas.
    `solution` has the answers there, with grouping braces in formulas and no internal answer command. The page
    itself shows no such label. No screen reader was tried.
  - **Answer key** (`test/key-coverage.render.test.ts`): `check --require-key` reports exactly the parts that the printed key
    leaves out. The answers of a table are listed by row and column, or in a flat list when a label cannot name them.
    Whether an answer is right is not checked.
  - **Photos** (`test/photos.render.test.ts`): no private metadata of a synthetic photo reaches a PDF, as a figure, inside an
    SVG or as a canvas. The picture stays readable and the right way up. What the picture shows is
    [for the author to check](public/figures.md#photos-and-private-data).
  - **Watch** (`test/watch.render.test.ts`): each round ends with a build of the latest sources, also after a draft, a
    broken file, an edit during a build or `build/busy`. Moving the worksheet away after only some
    variants built clears their PDFs. Stopping leaves no lock.
  - **Overlapping builds** (`test/lock.render.test.ts`): a second `build` or `check` is refused, and the first still writes
    every PDF. If a variant throws, the lock is released only after the others have finished.
  - **Shared build files** (`test/lock.render.test.ts`). A second build preserves the PDF of the
    `theme-assets` worksheet. A failed check leaves the theme intact and a failed build removes
    the worksheet's PDF. An old folder with IRs, a PDF and unrelated assets stays intact
    on a failed check or build and moves to a private backup on the first write.
    A link cannot redirect shared files into a worksheet. The logic tests in `test/theme.test.ts`
    also check that a second build replaces nested read-only theme assets, preserves links and
    refuses to erase the theme's source assets if a link puts them inside the staging folder.
    An occupied theme path leaves the occupant intact and reports no fresh PDF
    (`test/build-report.render.test.ts`).
  - **New worksheets** (`test/new.render.test.ts`): the English and German samples of `sheetsmith new`, created in a
    fresh folder with a space in its path, build in every variant on one page of A4 and Letter. No answer is in the
    student copies or the student IR, and the solution and key show theirs.
  - **Handout** (`test/handout.render.test.ts`): `sheetsmith handout` on a copy of the leak fixture whose teacher PDFs in
    `build/` have the names of the student files. The new folder holds fresh student PDFs only, without a sentinel in
    text, tags or bytes, and the same search finds them in the teacher PDFs. No run changes an earlier handout, takes
    another worksheet's slug as its folder name or accepts an `--out` that exists or lies in `build/`, `documents/` or
    an earlier handout. A failed or refused run leaves no handout. An unfinished draft of another worksheet is a note and
    never enters the handout. With `--png`, the review pages of the selected variants stay in `build/<slug>/` and are
    listed as private, and the handout still holds PDFs only. Not guarded: file systems that ignore case.
  - **Build report** (`test/build-report.render.test.ts`): `build --format json` on copies of `ramp` and `rope`, with one
    variant over its budget and Typst's death simulated after it wrote its files. The report has both errors as
    diagnostics and names exactly the PDFs and PNGs on disk; text mode ends with the runner's error alone. A later run
    names only its own file. A `handout` whose second variant is killed reports the error and creates no folder.
    Swapping student and teacher suffixes and building a third variant removes the previous files
    of both renamed variants, preserving the key and an unrelated file. A folder in place of
    a PDF triggers `build/output-names` while the report still names the other variant's PDF.
    [Overflow pages](public/commands.md#see-what-does-not-fit) appear only when the page budget is the variant's sole error,
    and the document's next build or handout removes them. For a limit of one page, a box shortened by the
    [height in the hint](public/commands.md#how-much-is-too-much) fits, and one 0.15 mm taller does not. Where shortening alone
    does not help, or no sure height is known, the hint gives no number.
  - **Leak test** (`test/leak.render.test.ts`): `fixtures/render/leak/` is a document whose solution, result,
    answer, hints and mistakes carry sentinel words (`QX…`). Each variant's PDF must contain none of those it may not
    show (spec: _Rules of the arc_) - not in the text layer (pdf.js through the fonts' ToUnicode maps, whitespace
    removed) and not in the bytes (the file and every inflated stream, searched as ASCII, UTF-16BE and both in hex) -
    and the staged student IR none at all. Typst writes page text as glyph ids, which only the text layer reads;
    the outline, the tags, the metadata and link targets are PDF strings, literal for ASCII and UTF-16BE hex
    otherwise. So the last test shows that the searches work where the sentinels belong: the solution's text and
    result in the `solution` text layer, its two headings in its bytes (one ASCII literal, one UTF-16BE hex), the
    result in the `key`. A formula in the solution and one in the result carry sentinels too (`QXSOLMATH`,
    `QXRESMATH`): each equation's LaTeX is its alt text, a PDF string, so they are found in the `solution` bytes as
    well. Every gap's answer is a sentinel as well (`QXGAP…`): text gaps with and without a size, before the first
    part, in a prompt and in a field label, math gaps with and without a width, inline and in display math, and (slice
    B4) gap cells of a table: a whole cell, one with a size, a gap after text and a math gap. A table and a note in a
    solution carry sentinels of the solution (`QXSOLTABLE`, `QXSOLNOTE`), and so do (slice B5) a figure in a solution,
    its caption and its alt text, which is a PDF string (`QXSOLFIGCAPTION`, `QXSOLFIGALT`, found in the `solution`
    text layer and bytes), and the solution and the result of a part beside a side block's figure (`QXSOLSIDE`,
    `QXRESSIDE`); a gap in a figure's caption, in the caption of a figure in a row and one beside a side block's figure
    are gaps like any other (`QXGAPCAPTION`, `QXGAPFIGROW`, `QXGAPSIDE`). None may
    reach `write` or `compact`, in the text layer or in the bytes, where a math gap's answer would be the alt text of
    its equation; the positive control finds them in the `solution` text layer (also the label's, as a
    [label with a gap](specs/blanks.md#decisions) stays there and in `compact`), the math gaps' in its bytes, and all in
    the `key`. Plots, listings and tables to fill in carry sentinels of the same kinds, and a canvas appears in
    `write` only.

    A change to the projection, the leak rules, the gap resolution or the variant templates needs a
    [mutation probe](../test/AGENTS.md#leak-probe). That includes which labels `compact` and `solution` keep and how
    blanks are named. The probe puts an answer into a student variant, and the leak test must fail for that answer. Report
    both results and never commit the mutation. The headers of the leak and blanks tests list earlier probes.

    Reference example 1 (slice B6) is held to the same rules in both languages, built in a temporary content root of
    its own. Its answers are plain words, so the test names each by a phrase only that answer holds, written from the
    fixtures by hand and long enough not to match by chance in the bytes: solution texts (a heading and a table cell
    among them), results, text gaps' answers, the answer spec, a hint and a mistake, found in the text layer, and the
    LaTeX of the solution's formula and of math gaps' answers, found in the bytes (the alt text). No variant holds a
    needle it may not show, the student IR holds none, and the positive controls find the solution's, the results' and
    the gaps' needles in `solution`, the results' and the gaps' in `key`, and the answer spec's, the hint's and the
    mistake's in the full IR. Its mutation probes are recorded in the test file.

    Choices and true/false statements (lab slice C1b) need another test, as a crossed box is no word to search for: a
    document in English and in German is built twice outside git with the same stamp, the second time with every
    `correct` inverted and another value in `params`. The student IR and the PDFs of `write` and `compact` must be byte-identical. As the positive
    control, the boxes are read from the PDF's structure tree, by their alt text and in reading order with the texts
    beside them: in `solution` each is crossed or empty as its own entry says, for the document and for the inverted
    one, and in `write` all are empty. The lines of the `key` change with the answers. The same reading holds the order
    in `solution`: a solution stands where the removed field between two others was, or after the options, and a prompt
    moves to the next page with its options. In `test/build.render.test.ts`, a prompt and a long list of statements in
    `compact` and `solution` fail with `layout/oversize` at the part when they do not fit on one page (L-21), but not when
    a solution stands between them. If they fit only without the heading and text before them, the build fails too, as
    these would stand alone on a page ([P-05](specs/print.md#decisions)). A further test reads from the texts' positions how the options are divided
    among the columns. The look of the boxes is checked by hand.

    Matching and word banks are tested in the same way. With other pairs, other gap answers or another order of the
    listed words, the student IR and PDFs stay byte-identical. The solution and key are the positive control.

- **Archive** (`test/installed.archive.test.ts`, only with `just bundle-test`): unpacks a finished archive below
  `build/`, into a path with a space, and makes it read-only. The listed files are exactly those in it, and
  `sha256sum` or `shasum` confirms them. The data files are those of the checkout, and the packages those that E-15
  names. Every part and every font has its licence. The copy goes from `new` to `handout` and `inspect` with an empty
  environment through a relative link. It does so again with a foreign `node`, a `git` that records its calls and
  `NODE_OPTIONS` set. It also builds a worksheet with formulas, a plot and code. A hook in its Node records sockets,
  name lookups and modules from outside the copy, and must find none. Typst is not Node, so the hook does not see it.
  It gets a proxy that does not exist, and a build that needed the network would fail. With its Typst removed, emptied
  or changed by one bit, the copy prints the command that repairs its version. `setup` also does so for its Node or a
  locale. So does every command if a source file that they all load is gone.
- **Installer** (`test/installer.archive.test.ts`, only with `just bundle-test`): runs `install.sh` in home folders below
  `build/`, and refuses to start it with any other. Only the cases without a valid `HOME` have none, and a missing
  archive stops them before any change. The finished archive is installed, updated while `watch` runs, repaired and
  removed. A new build after the update still runs with the project's pin. A running `watch` leaves the PDFs
  alone after a change of pin. `update --check` looks up the
  release without an archive download. `update` uses local files in place of downloads, including broken and
  interrupted transfers. The other cases use a copy of a few small files with the real launcher. They install, update and
  remove in every shell of the system that a `sh` can be, from a file and through a pipe. A `curl` and a `wget` that serve
  local files record their arguments. After a cut-off, changed or refused download, a full disk, a new copy that does not
  start and a signal, the home folder is byte for byte as before. A script cut off at any point does nothing.
  Only `sheetsmith` is added to `~/.local/bin`. The user's own links, a foreign `sheetsmith` and a linked or read-only
  profile stay in place. The user's files in a version folder stay too, even if `grep` or `sed` fails.
  A false `uname` stands for the other systems. Not covered: a download from
  GitHub, the real `curl` and `wget`, the progress bar, signals during `--uninstall` and a profile on a full disk.
  The same workflow also checks `install.sh` and the launcher with ShellCheck as POSIX `sh`.
- **Guides** (`test/guide.archive.test.ts`, only with `just bundle-test`): follows [the first worksheet](public/index.md),
  the [agent guide](public/agent-guide.md), [the first lesson](public/first-lesson.md) and [handouts](public/handout.md)
  from top to bottom in one home folder below `build/`, without Node on the `PATH`. Each line of an `sh` block runs as
  printed. A person's shell finds `sheetsmith` through the profile, an agent's calls the full path. The YAML of the pages
  goes into the files they name. The output they show is compared with the real one, and every path in the text has to
  come from a command. In the install line, `install.sh` gets the archive under test in place of the download. `watch`
  does not run, as it waits for Ctrl-C. The test lists both, so a new command runs. A new block that is no command fails
  until the test says what to do with it, and so does one that is gone. Not covered: commands within a sentence, such
  as `sheetsmith list 'physics forces'`, the paper size Letter in the first lesson, what the pages say about the look
  of a PDF, and the other pages.

## Test contract

What users rely on, and what costs rights or data when wrong:

| Contract | Layer |
| --- | --- |
| Every author error names file, line, column, code and hint | Logic (Vitest): negative fixtures |
| No error sends a control character from a file or an argument to the terminal | Logic: an argument, as text and as JSON |
| No answer in a student variant (text, alt text, PDF bytes); no solution in `key` | Render (Vitest + pinned Typst): leak test with sentinels; mutation probe |
| The PDF shows the document's text in order | Render: tree-equals-PDF |
| Same input, same bytes | Render: two builds |
| Nothing silently lost: oversize units, pieces wider than their room, warnings, unknown placeholders, missing fonts and glyphs fail | Render: fixtures; Logic: font files and Typst's messages |
| Page counts, page budgets and paper size match the PDF | Render: PDF pages |
| The height in the hint for a one-page budget is enough, and there is no number where none is sure | Render: rebuilt sheets |
| No divider opens or closes a page, no heading is left alone before a part, a short table stays whole | Render: drawn lines and page position |
| A problem's source and title are not printed over each other | Render: text positions |
| The whole footer fits clear of the edge or the build reports the first affected page | Render: footer text and positions, layout diagnostic |
| A part's prompt never splits from its first field | Render: page position |
| A part's result stays with the end of its solution | Render: page position |
| Gap sizes and the gap line pitch | Render: layout markers |
| Theme switch restyles text and figures | Render: staged SVG and font checks |
| Each gap is named in the tags of a student PDF, never with its answer | Render: tagged reading order; mutation probe |
| No private metadata of a photo reaches a PDF | Logic: cleaned bytes; Render: PDF bytes |
| `check --require-key` reports exactly the parts missing from the printed key | Render: the key's text |
| An empty `--root` stops the command with status 2 before any writes | Logic: command line inside a content root |
| `sheetsmith new` creates a worksheet that builds, or changes nothing | Logic: temporary folders; Render: both samples |
| `new --from` copies the text and named images unchanged, or creates nothing | Logic: temporary folders |
| An unfinished draft stops the whole root and its own slug, never another worksheet | Logic: `check`; Render: `handout` |
| `list` prints metadata only, names what it skipped and writes nothing | Logic: a temporary root with a held lock |
| `watch` ends with a build of the latest sources and leaves no lock | Render: a real `watch` process, and a simulated interruption |
| `--version` prints the default version. `<command> --help` prints help and does nothing else. Option values never trigger help | Logic: every command in an empty folder |
| The examples in `<command> --help` run as printed, starting from an empty folder | Logic: `new`, `list`, `check`, `upgrade`. Archive: `update`. Render: examples that need Typst |
| A handout is a new folder with student PDFs only, also with `--png`, or nothing is created | Render: the command on the leak fixture |
| `sheetsmith inspect` shows what a PDF holds and names what it could not read | Logic: hand-written PDFs, one without tags and one with nested marked content; Render: a teacher PDF and a handout of the leak fixture |
| `build --format json` names exactly the files its own run wrote, and every error | Render: a budget failure and a killed Typst |
| The pinned runner never uses another Typst | Logic |
| Project commands run offline with the exact installed pin or stop before touching output. Management commands keep using the default | Logic: two versions with a recording launcher. Archive: build after switching the default |
| `upgrade` changes only the chosen project's version. It never downgrades or writes on preview or failure | Logic: temporary configs and folders |
| Only `update` looks for updates. A check leaves the installation alone. An update verifies the new release and keeps the previous one | Archive: installed command with local releases |
| An archive runs where nothing is set up, works offline and holds every licence | Archive: the unpacked copy |
| An installed copy never downloads Typst and keeps worksheets out of its own folder | Logic: the source with a list of files; Archive: the unpacked copy |
| `install.sh` installs only the `sheetsmith` command, leaves a working copy or what was there before, and never changes or removes a file that is not its own | Archive: homes below `build/`, with small copies and the finished one |
| `install.sh` installs the tool version | Logic: its marked line |
| The first guides lead from the installation to a handout, for a person and for an agent, as printed | Archive: their commands and YAML with an installed copy |
| `git` is started only below a folder that holds `.git` | Logic: a recording `git` |
| One writer per content root: overlapping commands never damage a build, a crash does not block the next command, and a lock that may be held is never removed | Logic: a second process; render: overlapping builds |

Not guarded: the look (manual page review, E-19), configuration files, constants.
