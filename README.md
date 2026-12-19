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

A document is YAML: `schema: 1`, `kind: worksheet`, `title`, `subject` (a key of the config's `subjects`, equal to the
subject folder), `level`, `topic`, and either `problems` (numbered problems, each `{ id, items }`) or `items` (the
blocks and parts of one problem without a header). Items are `text`, `heading`, `break`, `part`, `figure`, `figures`,
`side`, `table` and `note`; a part has an `id`, a `prompt`, and optionally `work` (`{ lines: 4 }`, `{ box: 40mm }`),
`solution` and `result`. Lengths are written in `mm` or `cm`. [`schema/document.v1.json`](schema/document.v1.json)
describes every key; start a document with `# yaml-language-server: $schema=<relative path to it>` for completion in
editors. Blocks and fields that later versions add (code listings, further work fields, the page budget `max_pages`) are
reported as `schema/not-in-this-slice`.

A table is `{ head, rows }`: `head` names the columns, and every row holds one cell per head entry
(`schema/column-count` otherwise). Cells are inline text, written as strings (`'1.0'`, since YAML reads `1.0` as the
number 1), and never empty (write `–` for a value that was not measured). Optional are an `id` (a table with one is a reference target, "Table 2"), a `caption`, `align` per column
(`left`, the default, `center`, `right` or `decimal`, which stacks the cells' first `.` or `,`), `widths` per column
(a share of the text column, at most 1 together, or `auto`, which needs some of the width left) and `transpose: true`, which prints each head entry as a
row with its values across (and takes no `widths`, `schema/widths-and-transpose`). A cell that is exactly one gap,
`{{2.0 s}}`, prints as an empty cell to fill in; a head holds no gap (`lint/gap-in-table-head`), since it is printed
again on every page a long table spans. A number of a decimal column is never broken across lines, so the column must
be wide enough for it; a transposed table has a column per row, so a long series is better split into two tables. A
note is `{ kind, text }` with an optional `title` and `id`: `kind` is `definition`, `rule`, `formula`, `example` or
`warning`, printed as its label. A part's `solution` may hold tables and notes too, without an id.

A figure is `{ src, alt, source, license }` with an optional `id`, `caption`, `width` and `styled`: `src` is an `.svg`,
`.png` or `.jpg` beside the document, `alt` the text a screen reader reads (it is in every PDF, so it states no
answer), `width` a share of the column (default 0.6; in a row or a side block 1, the figure's whole column) or a
length, at most the column's width. A figure stands centred with "Figure n" and its caption below it. `figures` is a row
of two or three figures (with the same keys) side by side, bottom-aligned, each column an equal share of the width with
its caption below; `side` is `{ figure, items }` with an optional `ratio` (the figure column's share of the width, 0.2
to 0.8, default 0.35) and `position` (`right`, the default, or `left`): the figure in one column, the items - `text`,
`heading` and `part` - in the other. A part beside the figure is lettered and owns gaps like any other; the figure's
caption holds no gap (`lint/gap-in-side-caption`), as its owner would change with `position` alone. A solution may hold
a figure or a row, without an id and unnumbered; a side block it may not.

An SVG takes its colours and fonts from the theme: it writes sentinels, matched in any case, which the build replaces
by the theme's values - `#ff00f1` the text colour, `#ff00f2`, `#ff00f3` and `#ff00f5` the figure series 1 to 3,
`#ff00f4` the grid colour, and the font families `SS-Body` and `SS-Math`. Besides them a figure may only write `none`,
`#ffffff`, `inherit` and a reference `url(#…)` to a gradient or pattern of its own (`fill`, `stroke`, `stop-color`,
`flood-color`, `lighting-color`, `color`, `font-family` and `font`, as attributes, in `style` attributes and in a
`<style>` sheet); anything else is a `lint/sentinel` error at the value in the SVG, once per file. A figure with
`styled: false` (a photo, or a diagram that must keep its colours) is not linted, and its sentinels are still
replaced. A styled SVG declares no entity (`<!ENTITY …>`), whose text the lint could not see. The SVG files are never
changed: the build writes the replaced copies below `build/<slug>/figures/`. Typst reads a figure as one file, so an
SVG refers only to its own elements (`#id`) and to embedded `data:` URIs; an `href` or `url(…)` to another file is a
`lint/figure-file` error at the reference.

Text fields follow a small, closed grammar: paragraphs separated by a blank line, flat lists (`- ` or `1. ` at the
start of a line), `**strong**`, `*emphasis*`, `` `code` ``, `$math$` in LaTeX, display math (a line `$$ … $$`, or the
lines between two lines that are exactly `$$`), gaps `{{answer}}` and `{{answer | width=l}}` (`s`, `m`, `l`, `line` or
a length), references `[@id]` and links `[text](https://…)`. A backslash makes ASCII punctuation literal (`\$`, `\*`,
`\{`, `\\`); every other `$` delimits math. `result`, `heading`, captions, field labels and `given` hold one paragraph:
no blank line, list or display math. Anything else from Markdown or Typst (headings, HTML, tables, images, `#`
code, `_emphasis_`) is a `text/*` error at its line and column, and so is `{{` inside math, where a text gap would
print its answer (a gap in a formula is a math gap, `\gap{…}`). Write text with more than one
paragraph, a list or display math in a literal block scalar (`|`): a folded (`>`), plain or quoted scalar joins its
lines, so a blank line there, or a line that would start a list item, display math or a construct outside the grammar,
is a `text/folded-scalar` error.

Formulas are LaTeX. Every formula is checked with KaTeX in strict mode, so that print and a later web view render it
alike: an unknown command or an unbalanced brace is a `math/katex` error at its line and column. Besides LaTeX, a
formula knows `\unit{m/s}` (a thin space and the unit set upright, `\unit{\sqrt{m}}` included) and `\num{2.50}`, a
decimal number always written with a point, which prints with the decimal separator of the document's language
(`math/num` for anything else in it). `µ` and `μ` in a formula become `\mu`. No formula defines a macro (`\def`,
`\newcommand`, …: `math/macro-definition`) and holds no comment: `%` is a `math/comment` error, a percent sign is `\%`.
In a language with a decimal comma, a comma between two digits is a `math/decimal-comma` error, and so is `2{,}50`
(write `\num{2.50}`; a list keeps a space after its comma, `x_{1, 2}`).

A math gap is `\gap{answer}` or `\gap[width]{answer}` inside a formula, the answer in LaTeX and in braces, its width
`s`, `m` (the default), `l` or a length (`math/gap-answer`, `math/gap-width`; `line` belongs to text gaps). A gap
belongs to the nearest part before it in its problem, or to the problem when it comes before the first part; the IR
stores that owner on each gap. The document's `lead` and its own `given` belong to no problem and hold no gap
(`lint/gap-outside-problem`); a problem's `given` may. A `solution`, `result`, `hints` or `mistakes` holds no gap either
(`lint/gap-in-solution`): they hold the answers themselves or are never printed. A field printed as written, such as
`title`, `topic`, `tags`, `authors`, a figure's `alt` or `source`, is no text field, so `{{` or `\gap{` there is a
`lint/gap-in-string` error rather than an answer printed in every variant.

Formulas print through mitex, which sets most of what KaTeX accepts but not all of it, so the check also holds a
formula to what prints. Text in a formula (`\text{…}`, `\textrm{…}`, `\textbf{…}`, `\emph{…}` and the other
text commands) is plain: letters, digits, spaces and `. , ; : ! ? ( ) ' / + - =`, not starting with `= `, `- ` or
`+ `, and no command, brace, `<`, `>`, `µ` or `\num` inside (`math/text`; write the math outside it, as in
`\text{if } x > 0`). A command or environment mitex does not set, such as `\href`, `\verb`, `\rule`, `\kern`, `\not`
or `dcases`, a switch such as `\bf` or a fraction such as `\over` with nothing after it in its group, a length in
`\hspace{…}` or `\raisebox{…}` in another unit than pt, mm, cm, in or em, a `\mathscr` of anything but letters and
an `array` without a column `l`, `c` or `r` are `math/unsupported` errors. Inside text, `µ` and `\num` are left as
written, so such an error names what the author typed. A formula sets no colour and no font size: `\color`,
`\textcolor`, `\colorbox`, `\fcolorbox`, KaTeX's colour macros such as `\blue` and the size switches from `\tiny`
to `\Huge` are `math/style` errors, since the theme sets colours and sizes.

`sheetsmith check [slug]` finds the content root (the nearest directory upwards with `sheetsmith.config.yaml`, or
`--root <dir>`), loads the config and every document, and prints each error as `path:line:col code message` with a
`hint:` line below; `--format json` prints the same as JSON. It exits with 1 on any error, else 0. Besides the schema
and the text grammar it checks that ids are unique (`main` is reserved for the problem of an `items` document), that
figure files exist and carry `source` and `license`, that every part has a `solution` unless it owns a gap
(`lint/missing-solution`), and that every reference `[@id]` names a problem, part, figure or table of the document
(`lint/unknown-reference`, at the id; `main`, notes and, once they exist, code listings cannot be referred to). It
also loads the config's theme and reports the fonts a document needs that the theme's `fonts/` lacks, as the build
does (`render/missing-font`: the `font.math` family for a document with formulas, and a figure's font family, see
below); it reads files only and never runs Typst. A check without errors writes each document's intermediate representation (IR) to
`build/<slug>/ir.json` in the content root (`--format json` names each file): the document after defaults, numbering and
parsing, as the renderer reads it. A check with errors removes the IR an earlier check left for the documents it
checked. [`schema/ir.v1.json`](schema/ir.v1.json) describes it; it is no stable interface before the web phase.

`sheetsmith build [slug] [--root <dir>] [--variant <v>]… [--paper a4|letter] [--png] [--pdf-standard ua-1|none]` checks
first, then renders each document in four variants - `write` (with writing space), `compact`, `solution` and `key` -
into `build/<slug>/<slug><suffix>.pdf`, with the config's `suffixes` (`--variant` picks some, `--paper` overrides the
config's `paper`). `--png` also writes every page as a PNG at 144 ppi for review. Typst holds every PDF to PDF/UA-1,
the standard for accessible PDF, and fails the build on what it finds, unless `--pdf-standard none` says otherwise;
check a PDF with veraPDF (`verapdf --flavour ua1 <pdf>`) for the full verdict. Every PDF is tagged: equations and figures carry their
alt text, and its headings - the title, the problems, headings inside a problem and inside a solution - form an
outline without a skipped level. It renders only with the pinned Typst.
The build stages what a render needs below the content root's `build/`: the Typst package, the theme's tokens
(`build/theme.json`), and per document its IR, the student form of its IR (`ir.student.json`), the expanded footer
and its figures with the theme's values in place of their sentinels (`figures/`); the package reads nothing else.
`write` and `compact` are given the student form, which holds no solution, result, answer, hint or mistake and no
answer of a gap: a text gap keeps its width, and a formula with gaps keeps only `tex_blank`, its LaTeX with a numbered slot in place of each answer, and the gaps' widths. Every page shows a running
header (subject · topic), the title block (kind · subject · unit and the title, or the variant's name in `solution` and
`key`), and a footer from the theme's templates with the revision stamp: the short hash and date of the last commit that
touched the document's folder, with `+` for uncommitted changes (a folder no commit has touched yet gets `HEAD` with
`+`), or `SHEETSMITH_REVISION` and `SHEETSMITH_DATE` outside git. The fill-in line (`header_fields`) is on page 1 of
`write` and `compact`.

This version draws text, lists, strong, emphasis, code and links, formulas, gaps, references, headings, breaks, problem
headers, given values, parts and their work fields, tables, notes and figures. What a variant shows: `write` the prompts
and the writing space - `lines` (rows one `field.line-pitch` apart) and `box` (an empty, rounded box), each with its
bold `label` (above a box; on the first line, or above the lines when wider than half the column); `compact` the prompts
only; `solution` the prompts, each followed by its solution and its `result`, highlighted; `key` the title block and one
line per owner with something to list, "1 a)" (or "a)" in a document written with `items`): a part's `result`, then the
answers of the gaps it owns in document order, separated by semicolons; a problem that owns gaps gets a line "1" before
its parts (unlabelled in a document written with `items`). `answer`, `hints` and `mistakes` are printed in no variant.
`break` and `page_break` apply to every variant they list, the key included: there the next line starts a new page, also
when the part with the `page_break` has no line of its own.

Gaps print as a blank in `write` and `compact` and as their answer, highlighted, in `solution`. A text gap is a line of
its width (`field.gap-s`, `-m`, `-l`, or the length written); `line` takes the rest of the line, at least `field.gap-s`,
and what follows starts the next line (in a given value, which is set as one piece, it is as long as `field.gap-s`). A math gap is an empty slot of its width, never smaller than `field.gap-math-min`
(12 × 8 mm), in a fraction and an exponent too. A paragraph or list with a gap has lines at least `space.gap-line-pitch`
(8 mm) apart. An equation's alt text in the PDF is its LaTeX: with slots in place of the answers in `write` and
`compact`, with the answers in `solution` and `key`. A field of size `fill` fails with `render/not-implemented` at the
field (it comes with the page budget); such a document leaves no PDF of an earlier build. A gap is never broken across
lines, so one wider than the text column, or than its column in a side block or a figure row, would run past it: it
fails the build with `layout/oversize` at its field.

A reference `[@id]` prints its target's number, the same in every variant: "Problem 1", "1 b)" for a part ("b)" in a
document written with `items`), "Figure 2" and "Table 1", with the words from the locale and a no-break space inside,
so a form never breaks across lines. It may point forward. Problems are numbered from 1, parts lettered from a in each
problem, and figures and tables each numbered from 1 across the document in the order they stand; a figure or table in
a solution has no number, since the solution is printed in one variant only. The normaliser decides every number and
form once and writes them into the IR as `printed`: on each reference, beside its `kind`, and on each numbered target
itself, whose header, caption or key line prints it, so a reference and its target always print alike; a part also
carries `printed_label`, the "b)" beside its prompt. Typst composes none of these forms. A figure in a row or a side
block is numbered like any other, a row's from left to right.

Formulas are set by the Typst package [mitex](https://github.com/mitex-rs/mitex) 0.2.8 (Apache-2.0), which the tool
vendors in `vendor/preview/mitex/0.2.8/` and never downloads, in the theme's math font (`font.math`), with the LaTeX
as the equation's alt text. A document with formulas fails before Typst runs when mitex is not vendored
(`render/missing-package`, at its first formula) or when the theme's `fonts/` has no file of the math font with an
OpenType MATH table (`render/missing-font`, at the token); documents without formulas need neither. Display math is
centred on the column it stands in.

A part's prompt and its first field are never split across pages (only the first 30 mm of a field taller than 120 mm
stay with the prompt), and a further field up to 120 mm is never split either; a taller field breaks between its writing
lines, or anywhere in a box. A problem header, a heading, given values and a short text item (up to a sixth of the text
area high) move to the next page with what follows them instead of staying alone at the foot of a page; a longer text
breaks between its lines. A table breaks between its rows, never inside one, and prints its head again at the top of
each further page; its caption stays with it, and a note is never split, nor a figure with its caption, a figure row or
a side block. Each variant is laid out first (`typst eval`) and only then compiled: a part whose prompt and first field
are taller than a page fails with `layout/oversize` at the part, and so does a table row at its cells, a table's head at
its `head`, a note, a figure, a figure row or a side block at the block (a unit inside a block that does not fit is
not reported again), a gap or the numbers of a decimal column wider than their table cell, at the cell, and a table
column that `widths` leave no room or that runs past the text column, at its first cell (a long word or a formula wider
than its column is not caught yet); any Typst warning with `typst/warning` (a font family that the theme's `fonts/` does
not hold is reported at its font token in `tokens.json`); the failed variant leaves no PDF. Typst sets the text of an SVG
whose font family is not in the theme's `fonts/` in the body font without a warning, so such a figure fails before
Typst runs, and in `sheetsmith check` already, with `render/missing-font` at the family in the SVG (a styled figure names only `SS-Body` and `SS-Math`;
text that names no family is set in `font.body`). A figure file that Typst cannot read fails too: the check refuses a
PNG or JPEG without its format's first bytes, an SVG that is not UTF-8 and an SVG that refers to another file
(`lint/figure-file`), and the build lets Typst read each figure on its own first, so an SVG that is not well-formed
fails with `render/figure-file` at the place Typst names in it. The PDF's creation date is the stamp's date (or 1970-01-01 without a stamp), never the
clock, so two builds of the same input give the same bytes.

The theme is `themes/<name>/`: `tokens.json` (every colour, font, size and space), `fonts/` and `assets/`.
`default` is built in: Source Sans 3 and Source Code Pro for text and Libertinus Math 7.051 for formulas, all under
the SIL Open Font License 1.1 (licence files beside the fonts). `_test` is the tool's own synthetic second theme for
the render tests, with other colours and Source Code Pro for text; it borrows the default theme's `fonts/` through a
link until themes can extend each other. A theme sets every token; Typst uses only the fonts
in the theme's `fonts/`, so a font family that is not there fails the build. The footer's tokens are templates:
`{page}`, `{pages}`, `{title}`, `{topic}`, `{subject}`, `{license}`, `{authors}`, `{variant}` and `{t.<key>}` for a
string of the locale; an unknown placeholder fails the build.

Fixed strings come from the locale of the document's `lang` - [`locales/en.yaml`](locales/en.yaml) and
[`locales/de.yaml`](locales/de.yaml) - and so does the language's decimal separator (`decimal`), with which `\num{…}`
prints a number (`9,81` in German); a table's decimal column aligns on `.` or `,` alike, as the cells are written. A tag
with a region uses its language's locale (`de-CH` and `de-AT` use `de`), and Typst gets the region for the language's
typesetting rules; a `lang` whose language has no locale is an error at the `lang` line. Quotes are printed as typed,
so a German document types „…“. Every locale holds every key: a new key goes into each of them. `part` is the form of
a part's label, with `{label}` for its letters: `"{label})"` prints "a)" beside the prompt, and "1 b)" in the key and
in a reference to part b of problem 1 ("b)" in a document written with `items`).
[`fixtures/content/documents/physics/example-1/`](fixtures/content/documents/physics/example-1/) is reference
example 1, a worksheet that uses much of the format of this version together, and `example-1-de` the same in German.

YAML is read as YAML 1.2 and linted: no control characters other than line feeds (tabs only inside a block scalar),
no backslash or `$` in double quotes, no comment after unquoted text, no anchors, aliases or tags. Text with colons,
`#`, quotes or LaTeX belongs in a block scalar (`|`).
