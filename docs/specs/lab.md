# Spec amendment: Classroom worksheets and print decisions

This amendment records the implemented additions to the [core spec](core.md). Core applies where
this document is silent. The [second lab run](#second-lab-run) and the specs it links take precedence
over earlier decisions when they cover the same behaviour. The [integration notes](#integration)
cover the project workflow and release checks. Page sign-off stays with the maintainer.

The sections from _Scope_ to _Left open_ record the first run on `sheetsmith-lab` on 2026-12-23.
Facts marked (verified) were run with the pinned Typst 0.15.1.

## Scope

One coherent classroom worksheet that prints: squared and dotted writing areas, a plotting grid, rows for handwritten
code, a last field that takes the rest of the page, a page budget, A4 or Letter, and a theme that changes a few tokens
of `default`. The amendment gives slices C1 to C3 of core's [requirements](core.md#requirements) testable definitions
for that subset and settles only the [open questions](core.md#open-questions) it needs.

Out of scope: open table, canvas, matching, word bank, the code listing block (they stay `schema/not-in-this-slice`),
theme functions, header bar, logo and accent mark, theme assets, C4 reference pages and every sign-off, phase D.

## Lab rules

The first run used a session brief and a local report. Checked boxes record verified results for that run.
The format stayed at `schema: 1` (E-04). The [project guide](../../AGENTS.md) now defines how to work locally.

## Decisions

| # | Decision |
| --- | --- |
| L-01 | **Grid tokens.** Grids use `field.grid`, `stroke.field` and `color.field-line`. A graph also reads `figure.grid-style` ([P-14](plots.md#decisions)). Code rows use `field.line-pitch`, `font.mono` and `size.small`. Axes use `stroke.rule` and `color.text`. A dot's diameter is three times `stroke.field`. |
| L-02 | **One grid geometry** for `dots`, `squares` and `graph`: whole cells of `field.grid`, left-aligned. Columns = floor(column width / pitch), rows = floor(height / pitch), at least one each. Squares draw every line, dots every intersection, both including the border. A height is at most 2000 mm (`schema/wrong-type`), so a slip never prints a ream. Cells keep their size: a column narrower than one cell fails with `layout/oversize`. |
| L-03 | **Graph.** With no `ruling` the [theme](plots.md#decisions) chooses lines (default) or dots. An explicit `ruling: squares` keeps the lines. `mm` stays `schema/not-in-this-slice`, as the stroke minimum is unsettled. `origin`: `bottom-left` (default: axes on the grid lines one cell in from the left and bottom edge) or `center` (grid lines floor(columns / 2) from the left and floor(rows / 2) from the bottom); a graph has at least two cells each way. `ticks`: `false` (default) or `true`, a tick on every grid line inside the grid along both axes, never numbered. `x`, `y`: optional axis labels of one line at the arrow ends, inside the grid, in `size.small`, on white: `y` right of its arrow, `x` below its arrow or, when too tall for the cells there, above it. A label without room fails with `layout/oversize`. A graph never breaks across pages and takes no `fill`. |
| L-04 | **Code rows.** `code: n` is n numbered rows at `field.line-pitch`, at most 200; the numbers are in `size.small` and `color.text-muted`. `starter` prints one source line per row from row 1, in `font.mono` at the size of inline code, and never wraps; spaces at a line's end are dropped. A blank `starter` is `schema/wrong-type`. The options of `graph` and `code` are `schema/unknown-key` beside another type. `language` is kept in the IR and printed nowhere: no highlighting, as a highlighter's colours are no tokens. |
| L-05 | **`fill` is a minimum plus the rest.** A `fill` field is at least 40 mm, rounded up to whole rows or cells, a label above it not counted; that minimum is unbreakable with what forms its unit. A block of fractional height gets the rest of the page (verified), and content after it that still fits on the page would shrink it (verified), so a weak page break follows the field. No hairline follows a problem that ends its page this way or with a `break`: it would open the next page. For a `break` this holds in every variant the `break` names, not only in `write`. |
| L-06 | **`fill` where it has a meaning.** On `lines`, `box`, `dots` and `squares`, only in `write`. A part inside a `side` block refuses it (`schema/misplaced-fill`): the block is one unbreakable unit. Fields without a size take none. |
| L-07 | **Page report.** `build/<slug>/pages.json` is `{ paper, variants: { <variant>: { pages, max?, built } } }` for every variant laid out in the run, also one that then failed. `built` is `true` only when the run wrote the variant's PDF and every PNG asked for; it is `false` for a variant over budget, with an oversize unit or refused by the compile. Each PDF line on stdout ends with its page count. |
| L-08 | **`extends`.** `null`, a built-in name (`^[a-z0-9_-]+$`) or a path relative to the directory of the `tokens.json` that names it. A theme that extends may omit any token; the theme at the end of the chain is complete. A path is never absolute, and from a theme inside the content root it leads, links followed, to a theme inside it. Cycles are found by real path. |
| L-09 | **Print lint** runs when a theme is loaded, so in `check` and `build`. Blackness is compared unrounded, with room only for floating-point error (10⁻¹²): `#999999`, exactly 0.40, passes, `#9a9999` (0.399) fails. Lengths compare in points the same way. **Departure from core:** `color.text` is held to the same blackness, so white text on white paper fails; `lint.allow` accepts it like any other. Apart from the lint, and not to be allowed, `field.grid` and `field.line-pitch` are at least 1 mm (`theme/wrong-type`): a tiny pitch would draw lines without end. |
| L-10 | **Letter** stays a build input (config `paper`, `--paper`), never a token or document field. |
| L-11 | **True/false in the key** (C1b) lists the locale's words (`choice.true`, `choice.false`) in statement order, not "correct texts only": no text marks a statement as false. |
| L-12 | **Column widths** are checked as the branch `column-oversize` does it, taken over ahead of C1a: see [Words wider than their column](#words-wider-than-their-column). |
| L-13 | **What moves with a `fill` field.** Core moves the part. So the prompt, all earlier fields and the minimum are one unit when they fit on a page together with the headings, given values (also the document's, before the first problem) and short texts that move with them. When they do not, the part breaks as any other does (prompt with first field, then field by field) and the `fill` field moves alone; otherwise a part that is legal without `fill`, such as `lines: 30` before the last field, could not be built. A single field whose minimum does not fit with its prompt fails with `layout/oversize`. Reversible: it changes page breaks only. |
| L-14 | **Box.** A square of `field.grid` beside the text's first line, an image with alt text rather than a font glyph. Beside a first line made taller by a formula, such as a fraction, it sits at the top of that line, not at its middle or baseline. Its edge is `stroke.field` in `color.text`, not `color.field-line`: it is a control to find, and grey at the print lint's limit has a contrast below 3 : 1. The cross is `stroke.rule` in `highlight.color`; its shape, not its colour, carries the mark. |
| L-15 | **Accessible structure.** Options are a PDF list with the box as the item's label, statements a table with the head "Statement, True, False", so each box is announced with its text or word. The alt text says only "Empty box" or "Crossed box", the same for every entry, and comes from the locale (`choice.empty`, `choice.crossed`). The boxes are for print: no form fields. |
| L-16 | **Order.** Entries are printed as written, never shuffled. With `columns` they run down each column, so each column is one list and is read as it looks. There are as many columns as asked for, but never more than options, and they share the width equally; when the options do not divide evenly, the first columns hold one more (5 in 4 columns: 2 + 1 + 1 + 1; 6: 2 + 2 + 1 + 1). In the key, texts are separated by semicolons and the words of one `truefalse` field by commas, so the field stays one group. |
| L-17 | **`multiple` is a rule, not a mark.** It only decides how many entries may be correct; it is printed nowhere and stays out of the IR, so the prompt has to say how many crosses to make. |
| L-18 | **No gap in the label of these fields.** `compact` prints this label but no other field's; the refusal keeps one rule for the whole field and can be lifted later. |
| L-19 | **Solution after the options. Departure from core:** its _Solution placement_ puts the solution after the prompt when no field is removed. A part whose fields are all `choices` or `truefalse` prints solution and result after the last of them. The prompt so stays with its boxes, as in the student variants, and a long solution still breaks across pages; before the options, it could leave the boxes alone on the next page. With a removed field, core's rule holds unchanged. |
| L-20 | **Which texts move with a part.** Short texts before a part move to the next page with it only while they are together at most one sixth of the text area high, counted back from the part with the headings between them; earlier ones stay behind. The limit used to hold for each text alone: a long run of short texts moved as a whole and left the title alone on page 1, or, when it fit on no page with the part, parted the prompt from its options. The same rule decides what counts towards the page of a `fill` part (L-13). A long text ends the run, as does any item other than a text, a heading or a `break` the variant does not print. |
| L-21 | **Prompt and first field to tick are one unit** in `compact` and `solution` too, when the field stands right after the prompt there, whatever its place among the part's fields; core asks for this unit without naming variants. A sticky prompt alone stayed behind when heading, short text, prompt and field did not fit on one page together. A prompt and field taller than a page now fail with `layout/oversize` at the part, as in `write`, instead of parting without a word. Before a starter or a solution, which may break, the prompt stays sticky. |

## Reference fixture

`fixtures/content/documents/maths/plot/document.yaml`, synthetic, grows with the slices and takes two pages in
`write`, in German. With the default theme its part column is 162 mm wide on A4 (210 − 22 − 18 − 8) and 167.9 mm on Letter.

```yaml
max_pages: { write: 2, compact: 1 }
# … one part each:
work: { squares: 40mm, label: Rechnung }
work: { graph: 80mm, x: $x$, y: $y$, origin: center, ticks: true }
work:
  - code: 6
    language: python
    starter: |
      def y(x):
work: { dots: fill }
```

## Words wider than their column

This adds to core's [page breaking](core.md#page-layout-and-breaking) on this branch. Source: commits `650b96c`,
`4a87adf` and `d4df511` of the same repository's branch `column-oversize`, based on `f208d0a` and adapted to the page
budgets of `4980b8a`. Core does not contain these rules here.

- In a table's cells and head and in the columns of a `side` block, a piece that no line break can split (a word, an
  inline formula between two of its operators, inline code, a gap) and that is wider than its room fails with
  `layout/oversize` at its cell or field. Typst's own line breaker decides what a piece is.
- The room of a cell is its column's width inside the cell's insets, as for decimal numbers. The room of text in a
  `side` block is the width of its column less what stands beside it there: the label gutter of a part, the insets of a
  solution or a note, the marker of a list item.
- The values of a head entry of a transposed table are reported once, at the first that does not fit.
- The check moves nothing on a page that builds. A variant that fails it still has its page count in `pages.json`, and
  a budget it exceeds is reported as well.
- Not checked in the first lab run: the captions of a figure row outside a `side` block and text as wide as the page's
  text column. Decision P-03 in the [print details](print.md#decisions) closes this gap.

## Requirements

Order: C1a → C2 → C3 → C1b. C3 depends on none of the others. Shared by the field slices (C1a, C2, C1b):
`src/schema/fields.ts`, `src/ir/schema.ts`, `src/ir/student.ts`, `typst/src/fields.typ`.

**C1a - Dots, squares, graph and code rows.**

- _Technique:_ move the four types from `LATER_FIELDS` to `types` (`dots`, `squares`: length or `fill`; `graph`:
  length with `x`, `y`, `ruling`, `origin`, `ticks`; `code`: integer ≥ 1 with `language`, `starter`); IR field union;
  the student projection names each field's keys instead of spreading them; `fields.typ` draws them (L-01 to L-04);
  `walkIr` visits `x` and `y`; `unsupported.ts` also refuses `dots: fill` and `squares: fill` until C2.
- _Rules:_
  - Variants follow core's [matrix](core.md#output-variants): drawn in `write`; absent in `compact` and `key`; removed
    in `solution`, where the solution takes the first removed field's place. `compact` prints a code field's `starter`
    as plain lines without rows or numbers.
  - Breaking: `dots` and `squares` follow `box` (unbreakable up to 120 mm; taller keeps its first 30 mm in whole rows
    and breaks between rows); `code` follows `lines`; a label sits above every area and above code rows.
  - `starter` with more lines than `code` fails with `schema/starter-too-long`. A starter line wider than its row
    fails with `layout/oversize` at the field, in `write` and `compact`. `{{` in `starter` is `lint/gap-in-string`,
    as in every string field.
  - `x` and `y` hold no gap (`lint/gap-in-axis-label`): `compact` drops the field, and the gap with it.
- _Check:_ `--png` of the reference fixture in all variants.
- _Tests:_ negative fixtures for the two new codes, `ruling: mm` (`schema/not-in-this-slice`) and `graph: fill`
  (`schema/wrong-type`); a render fixture for the wide starter line; grid corners read from layout markers; the starter text in the PDF text of
  `write` and `compact` only. Leak probe for the changed student projection.
- _Acceptance criteria:_
  - [x] On A4, `squares: 40mm` draws 32 × 8 cells and a field `dots: 62mm` 32 × 12, within 0.5 mm. (The fixture's
        dots are `fill` since C2.)
  - [x] The graph of the fixture has its axes on grid lines 16 and 8 and prints both labels; no graph splits.
  - [x] `code: 6` prints rows 1 to 6 with the starter on row 1; `compact` shows `def y(x):` and no row.
  - [x] The student IR validates against its closed schema, and the leak probe fails for the planted answer.

**C2 - `fill`, `max_pages` and the page report.** _(after C1a)_

- _Technique:_ remove `unsupported.ts`, whose only entry is `fill`; `field-parts` returns the minimum as head and a block of height
  `1fr` as tail, then the weak page break (L-05); the fill area's corners become layout markers; `max_pages` leaves
  `LATER_DOCUMENT_FIELDS` (map variant → integer ≥ 1); `layout-report()` takes the page count from an end marker
  (`typst eval` has no context for `counter(page).final()`, verified); budget check and `pages.json` in
  `src/render/build.ts` (L-07).
- _Rules:_
  - The minimum is 5 rows for `lines` at a 9 mm pitch, 8 rows for a 5 mm grid, 40 mm for a `box`. With less room
    the part moves to the next page, or the field alone (L-13).
  - A `box` ends at the bottom of the text area; rows and cells end at most one pitch above it, never below.
  - A page count above its budget fails that variant with `layout/page-budget` at its `max_pages` entry, naming both
    numbers. Only variants built in the run are checked; `check` validates the map's shape only.
- _Check:_ `--png` of the reference fixture in `write`.
- _Tests:_ fill corners from layout markers, also after a move to the next page; a render fixture over budget;
  `pages.json` against the PDF's page count; negative fixtures for `max_pages: { write: 0 }` and `fill` beside a
  figure.
- _Acceptance criteria:_
  - [x] `dots: fill` in the fixture ends within one pitch above the text area and is at least 40 mm tall.
  - [x] A `fill` field with less than its minimum left starts on the next page and fills it.
  - [x] `max_pages: { write: 1 }` on the fixture fails with `layout/page-budget`; the committed budget passes.
  - [x] `pages.json` lists `paper` and every laid-out variant with its page count and `built`; two builds give the same
        bytes.

**C3 - Letter, theme inheritance and print lint.** _(independent)_

- _Technique:_ `src/theme/load.ts` follows `extends`, validates each file as a closed partial schema and the merge as
  the complete one (deep merge, arrays and `null` replace), and remembers which file set each token; fonts come from
  every theme of the chain, nearest first; `build/theme.json` holds the merged tokens with `extends: null`;
  `schema/tokens.v1.json` from `just schema` (the partial form, as it sees one file: only the tool knows whether a chain
  is complete); the print lint in `src/theme/` (L-09); `themes/_test` shrinks to what
  differs from `default`. Letter needs no renderer change: the package already maps `letter`.
- _Rules:_
  - `theme/not-found` at an `extends` that names no theme; `theme/extends-cycle` at the `extends` that closes a cycle.
    A schema or lint error names the file, line and column of the theme that set the value.
  - `theme/print-safety`: blackness below 0.40 for `color.text` (L-09), `color.text-muted`, `color.line`, `color.field-line`,
    `figure.grid`, `highlight.color`; a stroke (`stroke.*`, `figure.stroke`) below 0.4 pt; `size.body` below 10 pt;
    any other `size.*` length or `figure.font-size` below 7 pt. The message gives the value and the minimum.
  - `lint.allow` lists token paths (`color.line`). A listed finding is skipped and printed as a `note:` line, in
    `check --format json` as an entry of `notes`; the exit code stays. An entry that names no linted token fails with
    `theme/unknown-key`. The list replaces an inherited one.
  - On Letter every page is 612 × 792 pt; margins, the oversize check, `fill` and the budget use its text area.
- _Check:_ `--png` of the reference fixture with `--paper letter` and with `_test`.
- _Tests:_ rows in `test/theme.test.ts` for merge, cycle, missing parent, a child's unknown key at the child's
  position, one finding per lint rule and an allowed one; one render row for Letter (page size, `fill` end).
- _Acceptance criteria:_
  - [x] The merged tokens of the shrunk `_test` equal today's file; the theme-switch tests pass unchanged.
  - [x] `default` and `_test` pass the print lint with `lint.allow: []`.
  - [x] A theme of three lines (`extends`, one colour) builds the fixture; its unsafe colour fails until allowed.
  - [x] With `--paper letter` the fixture has 33 grid columns and its `fill` ends between 256.4 and 261.4 mm.

**C1b - Choices and true/false.** _(after C2)_

- _Technique:_ `choices` and `truefalse` move from `LATER_FIELDS` to `types`; the rule on correct entries joins the
  part's field rules; the IR's two forms differ in the entries (`correct` in the full form only); `studentIr` names
  `text` alone; `typst/src/choices.typ` draws both fields, `part.typ` places them, `key.typ` lists them; the locale
  group `choice` holds the words and the boxes' alt texts.
- _Format:_
  - `choices`: 2 to 8 entries `{ text, correct }`, `correct` defaults to `false`; `multiple` (default `false`);
    `columns` 1 to 4 (default 1). Exactly one entry is correct, with `multiple` at least one, else
    `schema/wrong-type` at `choices`.
  - `truefalse`: at least one `{ text, correct }`; `correct` is required, so a forgotten one is no "false".
  - Entry texts are inline text. They and the field's `label` hold no gap (`lint/gap-in-choice`), references do work.
  - Either field exempts its part from `lint/missing-solution`. Neither takes `fill`.
- _Rules:_
  - Variants: `write` and `compact` draw the field with its label and empty boxes. `solution` crosses the correct box,
    or for a statement the box of the correct word, and highlights a correct choice text. `key` lists, after the
    result and the gap answers, each field in order: its correct choice texts or its words (L-11, L-16).
  - Mixed fields: the fields a variant draws stay in the author's order. In `solution` the solution and result stand
    once where the first removed field was; without a removed field they follow the last field to tick (L-19).
  - Breaking: a field never splits, however tall; one taller than a page fails with `layout/oversize`. The prompt
    is one unit with a field right after it (L-21) and otherwise stays with the start of what follows.
  - Width: a word, formula or inline code wider than its option's or statement's room fails with `layout/oversize` at
    the field, naming the entry, in every variant that draws it. Longer texts wrap beside their box.
- _Check:_ `--png` of `fixtures/content/documents/maths/quick-check` in all variants.
- _Tests:_ a negative fixture per rule; the byte test below in German and English; the words and marks in `solution`
  and `key` as its positive control; the order in a part with mixed fields; a render fixture for a wide word and a
  field taller than a page.
- _Acceptance criteria:_
  - [x] With a fixed revision, `ir.student.json` and the `write` and `compact` PDFs stay byte-identical when every
        `correct` is inverted, while `solution` and `key` differ. The fixture has a single choice of two options, a
        multiple choice of mixed ones and statements, so the inverted document is valid too.
  - [x] The leak probe makes that test fail: `correct` passed through the projection and the student schema, so that
        `write` crosses the boxes. (Changing the template alone proves nothing: its data has no answer.)
  - [x] `solution` and `key` show the marks and lines above in both languages.
  - [x] Every variant passes Typst's PDF/UA-1 check; the boxes are figures with alt text in a list or a table.

## New error codes

`schema/starter-too-long`, `lint/gap-in-axis-label`, `theme/extends-cycle`, `theme/print-safety`, and with C1b
`lint/gap-in-choice`, after core's [error codes](core.md#error-codes). `layout/page-budget` and
`schema/misplaced-fill` exist.

## Left open

Millimetre ruling and numbered ticks; a dot or tick token; `fill` in a `side` block; whether `language` prints;
whether a stale `lint.allow` entry is an error; the header of a problem that stays behind alone when the prompt of
its first part with a single field nearly fills a page (as with fields of any size); the look of every new field (the
maintainer's page review, E-19).

## Second lab run

The second run on 2026-12-25 built on the first. Each row points to the rules, details and limits.
**Departure from core** marks a change to the original design. **Extends core** marks an addition.
Decision numbers on the linked pages count per page, so W-01 exists for both `watch` and the word bank.
Where a later decision changes an earlier one, the later row says so.

Documents stay at `schema: 1`, and no key was renamed or removed. Some worksheets that used to build now need a change:

- **The build now refuses** some figure files (L-29), text too wide for its room (L-48), an introduction that would
  stand alone on a page (L-49), some theme fonts with bold or italic formulas (L-52), a prompt that does not fit
  on one page with a label kept after it (L-54), a footer that cannot fit clear of the edge (L-59),
  gap openers in inline code (L-60), suffixes that differ only by case (L-63) and folded code
  starters (L-65).
- **More pages** can come from the longer key (L-35), short tables that move whole (L-51) and kept labels in `compact`
  and `solution` (L-54). A tight `max_pages` can then fail.

| # | Decision | Reason | Tradeoff | Way back |
| --- | --- | --- | --- | --- |
| L-22 | **`params` stay out of the student IR.** The projection does not copy them, and the closed student schema rejects them. The full IR and the public document format keep `params` unchanged. | No template reads them, and a named value can be the answer to a part. | The student schema is stricter under the same IR version, `ir: 1`: an `ir.student.json` from an earlier build that holds `params` no longer validates. A fresh build writes a valid one; documents need no change. | List `params` in `PLAIN_META_KEYS` (`src/ir/student.ts`), stop omitting it in `studentIrSchema` (`src/ir/schema.ts`) and run `just schema`. The leak test then fails until its contract is changed too. To print a single value, resolve it into the text before the projection instead. |
| L-23 | **One writer per content root.** `build`, `check` and `handout` hold a lock on `build/`; a second command stops with `build/busy`. The next command clears a crashed one's lock only when its process has certainly ended. See [the lock and recovery](../dev/architecture.md#one-writer-per-content-root). | The commands share staged files, so two at once could remove what the other is rendering. | Nothing waits or queues: the caller runs the command again, and parallel builds need separate content roots. A lock from another container or from before a restart is removed by hand. | Drop the `lockBuild` calls in `src/cli/`. Callers then have to keep the commands apart themselves. |
| L-24 | **`new` comes forward from core's phase D.** It writes one complete sample worksheet and, for a new content root, the config. It never replaces a file. See [creating worksheets](authoring.md). | The first printable page needs no file written by hand, and the sample passes the document check before it is written. | One sample per language for every subject. A subject missing from an existing config is added by hand. | Remove the command. What it wrote are ordinary files and stay valid. |
| L-25 | **`handout` makes the folder to share.** It builds `write`, `compact` or both afresh and copies only those PDFs to a new folder, all or none. **Departure from core:** E-12 lets only variants in `publish` leave the build; `handout` ignores `publish`. See [handing out copies](../public/handout.md). | `build/` holds answers beside the student PDFs, so picking files by hand risks a leak. Naming the worksheet in the command is the choice to share it; `publish` stays for phase D. | Each run adds a folder, and old ones are deleted by hand. The command cannot tell an answer typed into a prompt, alt text or title, so someone still reads the pages. | Remove the command, or make it refuse variants missing from `publish`. Existing handouts are plain folders. |
| L-26 | **`build --format json` reports this run only:** every requested variant with its pages and the files written, or `null`. `pages.json` (L-07) stays. See the [build report](build-report.md). | An agent finds its files and errors without parsing text or taking an earlier build's PDF for a new one. | A second report beside `pages.json`. An error names its variant only in the message. | Drop the flag. Text output and exit codes did not change. |
| L-27 | **Print marks hold without colour and across pages.** The hairline belongs to the problem before it and never opens a page. A result with a formula has one rule below all of it. L-05 still holds. L-50 narrows the hairline further. See [print details](print.md). | After a natural page break the hairline doubled the header's rule, and the underline skipped formulas, so a grey print did not mark the answer. | No hairline follows a problem that ends right at the foot of a page. The words of a result with a formula are not bold. | Two functions, `divider` in `typst/src/body.typ` and `highlighted-result` in `typst/src/gaps.typ`. |
| L-28 | **Plots are numbers in the YAML,** drawn by Typst as a kind of figure. **Departure from core:** its [non-goals](core.md#non-goals) exclude declarative plots without Python. See the [plot spec](plots.md) and [guide](../public/plots.md). | In an author trial, graphs were the hardest part: each change meant editing an SVG by hand. Now a new slope is one number, checked at its place in the file, and needs neither Python nor a new dependency. | Sheetsmith owns a small plotting format with straight and connected lines and points only. It evaluates no expressions, and nothing compares a plot with its alt text or solution. | Replace each `plot` by an SVG in `src`, which still works, then remove the key. Python figures of phase D remain possible. |
| L-29 | **Camera and editor metadata stay out of PDFs.** The build cleans a copy of each JPEG and leaves the source alone. What it cannot read for certain is refused with `lint/figure-file`. See [private data in photos](photos.md). | Typst copies a JPEG's bytes into the PDF, with position, device, names and a preview that can show a cropped-out answer. | Some files that used to build must be exported again. The colour profile's own texts stay, and so does whatever the picture shows. PDFs built earlier keep their metadata. | Accept a refused case in `src/image/jpeg.ts` or `src/svg/embedded.ts` once it is understood. Without the cleaning, the metadata would reach students again. |
| L-30 | **`watch` comes forward from core's phase D.** It rebuilds one worksheet after each save. **Departure from core:** variants are chosen with `--variant`, as in `build`, not as a second argument. See the [guide](../public/commands.md#rebuild-while-you-edit) and [reasons](watch.md). | Someone revising a sheet sees the new pages without typing a command. | Files are polled, which costs a little idle CPU. A PDF is missing while its source has an error. Sources outside the worksheet's folder, config and theme start no build. | Remove the command. `build` does the same work once. |
| L-31 | **`work.table` puts a table under the prompt,** with given values and gaps or with a number of empty rows. `''` is a free cell in any table. This settles core's [open question](core.md#open-questions) about empty cells. See the [guide](../public/authoring.md#tables-to-fill-in) and [spec](tables.md). | A table block after the part was printed after the worked solution, and measurements had no form without a fixed answer. | The table never splits across pages, so it has at most 20 empty rows. An open table still needs a `solution`. | Remove the field and refuse `''` again. Documents that use them then have to change. |
| L-32 | **The field reference is generated** from the input schemas by `just schema`. It brings this part of core's slice D4 forward. See the [reference](../public/fields.md) and [reasons](field-reference.md). | An author finds every key without reading JSON, and the page cannot drift from the validation. | Its wording is that of the schema descriptions. Rules between fields and theme tokens are not in its columns. | Take the file out of `src/schema/generate.ts` and edit it by hand. |
| L-33 | **An over-budget build shows what to shorten.** With `--png` it writes the last allowed and the first extra page for review. For a budget of one page, the hint gives the height to lose. See the [guide](../public/commands.md#how-much-is-too-much) and [R-08 to R-11](build-report.md#decisions). | Page counts alone do not show where the limit falls. In a trial, fitting one page took four edits by eye. | The measurement costs a second layout in this failing case. Larger budgets and forced page breaks get no number. | Drop the pages, the second layout and the hint's number. The budget check stays. |
| L-34 | **`check --require-key` reports parts without a key entry.** It is opt-in. See the [guide](../public/commands.md#require-a-complete-answer-key) and [reasons](key-coverage.md). | In a trial, a part with a solution but no `result` was missing from the key, and only the PDF showed it. | Open tasks are reported too. One entry is enough, and nothing judges whether it is right. | Remove the option. Documents and the default `check` do not change. |
| L-35 | **The key names table answers** by row and column. **Departure from core:** its [key layout](core.md#output-variants) has one line per part with bare answers. Now each row of a work table can have its own line. See [K-06 to K-09](key-coverage.md#decisions). | Eight bare prices did not say which tariff or time they meant. | The key gets longer and can exceed a tight budget. One unsuitable label puts the whole table back to the flat list, without a note. | List the answers flat again in `typst/src/key.typ`. |
| L-36 | **Three complete German lessons are fixtures,** on [fractions](../../fixtures/content/documents/maths/brueche-addieren/document.yaml), [linear functions](../../fixtures/content/documents/maths/lineare-funktionen/document.yaml) and [resistance](../../fixtures/content/documents/physics/widerstand/document.yaml). The [first lesson guide](../public/first-lesson.md) starts from the first. All content is synthetic. L-46 brings the list to five. | The path from brief to handout is judged with a realistic sheet, and a tutor can start from a finished one. | They are in German only, have to be kept correct by hand and add render time to the tests. | Delete them together with the guide, examples and tests that name them. |
| L-37 | **`canvas` is a prepared area to draw on,** a numbered coordinate system or an image. **Extends core:** its [canvas](core.md#work-fields) takes only an image. See the [guide](../public/authoring.md#canvases-to-draw-on) and [spec](canvas.md). | A figure stands outside the part and is printed in every variant, and `graph` has no numbers. | Only `write` prints it. A plot in the solution repeats the axes, and nothing checks that they agree. An answer drawn on the canvas is printed for students. | Remove the field. A `figure` before the part and a `box` come closest. |
| L-38 | **`pnpm inspect:pdf` prints what a local PDF holds,** including its text, reading order, alt texts and metadata. See the [guide](../public/handout.md#read-what-is-inside-the-pdf). | The leak tests cover fixtures, not a new handout, and some of its text is not visible on the page. | It needs a checkout with development dependencies. It does not search for answers, read text in images or replace a screen reader test. | Remove the script, its tests and its guide sections. Building and `handout` do not use it. |
| L-39 | **`matching` letters its candidates** in an order that depends only on their text and the `seed`. **Departure from core:** the key lists letters, such as `1: C`, not the correct texts. See the [guide](../public/authoring.md#matching) and [spec](matching.md). | The order cannot give the pairs away, and it is the same on every machine. Letters are quicker to mark by. | Pairs can line up by chance, and the tool does not say so. There are 3 to 8 pairs, no extra candidates and no repeated ones. | Remove the field. A new order would change sheets already printed. |
| L-40 | **A word bank prints only the words listed in it.** **Departure from core:** `auto` and `extra` from its [blocks](core.md#blocks) are refused, so gap answers are never collected. See the [guide](../public/authoring.md#word-bank) and [spec](wordbank.md). | Collecting would carry answers into the student IR on purpose, and no leak rule could tell a wanted one from a mistake. | The author writes each word twice. Nothing warns about an answer missing from the bank. | Accept `auto` again, with a leak rule for wanted answers. Listed words stay valid. |
| L-41 | **`new --from` copies a worksheet** with the images its figures name and leaves the text unchanged. See the [guide](../public/commands.md#copy-a-worksheet) and [reasons](authoring.md#copying-a-worksheet). | A new sheet can start from a fixture or an earlier one without copying files by hand. | Subject and language must stay the same, and the title is changed by hand. The copy takes the theme, paper and licence of its own root. | Remove the flag and `src/new/source.ts`. Copies are ordinary files and stay valid. |
| L-42 | **Gaps have a text label in the tags of student PDFs,** `[blank]` or `[Lücke]` in the document's language. **Departure from core:** the [alt text](core.md#gaps) of a formula with a gap is no longer `tex_blank` as it is. See the [spec](blanks.md). | The alt text held the internal command `\gapslot`, and gaps in text and cells had no tag. | The alt text is no longer LaTeX to compile. Every gap has the same label. It was not tested with a screen reader. | Pass `tex_blank` as alt text again and remove `gap-area` in `typst/src/gaps.typ`. |
| L-43 | **`list` finds worksheets** by words from their metadata and prints the path that `new --from` takes. **Extends core:** its [CLI](core.md#cli) has no such command. See the [guide](../public/commands.md#find-a-worksheet) and [reasons](list.md). | `check` knows only slugs and paths, needs the lock and fonts, and writes the IR with its answers. | Every run reads all worksheets. One with errors is named but not found by its title. An answer written into a title or tag is shown. | Remove the command. It writes nothing. |
| L-44 | **`--help` after a command shows that command only,** with its options and examples. See the [guide](../public/commands.md#commands-and-output) and [reason](authoring.md#command-help). | Whoever asks for help often has a wrong command line already, so help comes before the other arguments are judged. | Options and examples are kept in the code as well as in the guide. After an option without its value, help can still end as a usage error. | Remove `stopForHelp` and the `options` and `examples` in `src/cli/main.ts`. |
| L-45 | **A `code` block prints a program to read,** in a problem or a solution, exactly as written. **Departure from core:** its [code block](core.md#blocks) has highlighting, this one has none, as in L-04. See the [guide](../public/authoring.md#code-listings) and [spec](listings.md). | Computing tasks had rows for writing code but no form for the program they ask about. Highlighting would need colours outside the theme and a dependency. | A listing has at most 40 lines, never splits and never wraps. Gap syntax such as `{{` is refused, which excludes some valid code. Nothing runs the program or checks its printed output. | Refuse the block again. Documents that use it then have to change. |
| L-46 | **Five German lessons are offered to adapt.** [Loops in Python](../../fixtures/content/documents/computing/schleifen/document.yaml) is new, and the [tenses](../../fixtures/content/documents/english/tenses/document.yaml) sheet of L-40 joins the three of L-36. The [README](../../README.md#adapt-a-finished-lesson) lists them with an exercise to change first. | A tutor finds a start by subject and sees which change stays local. The loops lesson tries listing, trace table and code rows together. | As in L-36. The list in the README is kept by hand. | Take a lesson out of the list. Deleting its fixture also means changing the tests that name it. |
| L-47 | **An unfinished draft does not stop another worksheet.** With a slug, `check`, `build`, `watch` and `handout` turn `config/missing-document` for another name into a note. See the [guide](../public/commands.md#unfinished-worksheets-beside-it) and [N-21 and N-22](authoring.md#working-beside-unfinished-drafts). | An empty draft folder blocked the handout of a finished worksheet. | This covers only a missing or misplaced `document.yaml`. Config errors and a slug used twice still stop all four commands, and a run over the whole root still fails. | Drop `isNote` in `src/check.ts`. |
| L-48 | **Text wider than the page or a caption's column fails the build** with `layout/oversize` at its field. This closes most of the gap that the first run left in [its width check](#words-wider-than-their-column). See [P-03](print.md#decisions). | Cut-off text was noticed only on paper. | Titles, a problem's `source`, the running header and footer are not checked. In `key` only results are. | Remove the call of `text-widths` in `typst/src/sheet.typ`. |
| L-49 | **An introduction never takes a page by accident.** Headings, given values and short texts that do not fit on one page with the first unit of their part now fail with `layout/oversize`. **Overrides L-21** in this case. Its unit of prompt and field stays, but the introduction may no longer stay behind alone. See [P-05](print.md#decisions). | A page with only a heading costs a sheet per copy, and no page break can help. The message says how many millimetres to lose. | The author has to shorten something. `page_break` on the part keeps such a page on purpose. Introductions to other blocks, or to a prompt before a starter or solution, are not checked. | Drop `introductionDiagnostics` in `src/render/layout.ts`. |
| L-50 | **A hairline stands only between two problems on the same page.** **Narrows L-27,** where it could still close a page. **Departure from core:** its [structure](core.md#structure) has a hairline between all problems. See [P-01](print.md#decisions). | At the foot of a page, reviewers took it for one more writing line. | Nothing marks that a problem ends above blank space. The page break and the next header separate the two. | `divider` in `typst/src/body.typ`. |
| L-51 | **A short table block stays on one page with its caption.** Short means at most a quarter of the text area high. **Departure from core:** its [page breaking](core.md#page-breaking) allows a break after any row. See [P-07](print.md#decisions). | Four paired measurements split over two pages make students turn the sheet. | The page before can end with blank space, and a sheet can need one more page. A slightly taller table can still leave a single row behind. | `short-share` in `typst/src/table.typ`. |
| L-52 | **`check` also tests the math font for bold and italic formulas.** It fails with `render/missing-font` when a theme file without math support would be chosen for them. See [P-06](print.md#decisions) and the [theme guide](../public/themes.md#what-a-theme-inherits). | `check` passed, and the build then stopped with a warning that named no file. | The check repeats Typst's choice of a file and can differ from it in rare ties. A formula that only the solution prints also stops the student variants. | Drop the emphasis from `formulaFace` in `src/theme/fonts.ts`. |
| L-53 | **A missing character is named, with its code point and font.** The code stays `typst/error`. See the [guide](../public/commands.md#characters-the-theme-cannot-print) and [P-04](print.md#decisions). | The old hint blamed Sheetsmith and asked for the whole worksheet, which holds answers. | Only `build` finds it, without a line number, and not with `--pdf-standard none`. | Remove `MISSING_GLYPH` in `src/render/diagnostics.ts`, but keep asking for a made-up example. |
| L-54 | **A label of writing space with a gap is a question** and stays in `compact` and `solution` without its field. **Departure from core:** its [variant matrix](core.md#output-variants) drops the label with the field. See the [guide](../public/authoring.md#writing-space-and-page-breaks) and [B-06](blanks.md#decisions). | The question was lost while the key listed its answer. | Only a gap marks a question, so “Why?” still disappears. A kept label that mentions the lines below it reads wrongly. | Remove `keeps-label` as B-06 describes. |
| L-55 | **`handout --png` adds review images from the same build.** They stay in `build/<slug>/` and are listed apart from the student PDFs. The new folder still holds PDFs only, as in L-25. See the [guide](../public/handout.md#review-images). | The pages of the handout's own build can be inspected without a second one. | The images lie beside files with answers and must not be shared from there. The next build can replace them. They show no alt text or metadata. | Remove the flag. Without it, output and JSON stay as they were. |
| L-56 | **The hint for an unknown key suggests the likely spelling,** such as `lines` for `liens`, before the list of allowed keys. It does so only if exactly one allowed key is a single edit away, is not in the map yet and suits the field's type. See the [guide](../public/commands.md#check-content). | An author sees the fix without searching a long list. | It stays silent for keys under four characters, for two mistakes in one key and when several keys are close. A suggestion can still be wrong, so the file is never changed. | Remove `likelyKey` and its use in `src/schema/validate.ts`. Error code, place and list of keys stay. |
| L-57 | **A problem's source never runs into its title.** A source that leaves the title too little room goes below it. Both wrap between words. See the [guide](../public/authoring.md#documents-problems-and-parts) and [P-08](print.md#decisions). | An ordinary source and a German compound were printed over each other, and the build succeeded. | Page breaks can move, also where the two did not touch. As in L-48, a single word wider than the text area still runs over the margin without an error. | Restore the fixed two columns of `problem-header` in `typst/src/body.typ`. The overlap then returns. |
| L-58 | **Alt texts in teacher PDFs show a gap's answer in plain braces,** `A(t) = {2t + 4}`. **Departure from core:** the [alt text](core.md#gaps) of a formula with a gap is no longer `tex` as it is. See [B-07](blanks.md#decisions). | It held the internal command `\gapanswer`, which says nothing to a person. | The alt text no longer marks the answer. It is still LaTeX, and how a screen reader speaks it was not tested. | Pass `node.tex` as the alt text again in `typst/src/math.typ`. The IR did not change. |
| L-59 | **A footer must fit with at least 3 mm to the paper's edge.** The variant and revision move to the side when that makes room for the credits. A footer that still cannot fit fails with `layout/oversize`. See [P-09](print.md#decisions). | The end of an ordinary list of credits disappeared from a key even though the build succeeded. | The revision can move between pages. Even a single line can fail with a small bottom margin. The four arrangements can miss a fit. | Restore the centred grid in `typst/src/frame.typ` and remove the footer marker and diagnostic together. Check the last line by hand again. |
| L-60 | **Inline code refuses the gap openers of a listing**, including in a solution. See [the text guide](../public/text-math.md#yaml-and-text) and [listings](listings.md#contract). | Formatting a gap as code printed the answer on both student sheets and lost its entry in the key. | `text/gap-in-code` also excludes literal adjacent opening braces in some programs. | Remove the check in the inline scanner and review every code span by hand. |
| L-61 | **`new` checks the draft name and the spelling of image paths.** See [N-23 and N-24](authoring.md#working-beside-unfinished-drafts). | A new worksheet could fail its first check. A copied figure could still read the original image. | Use another name or fix the path before copying. Ordinary builds can still use the longer path. | Revert the extra checks or revise L-41 to rewrite paths. |
| L-62 | **A missing source clears identifiable output.** A watch notices an empty folder with the same slug, including its removal. See [W-09](watch.md#decisions). | The last PDF could survive a file rename, and the watch could miss the end of a naming conflict. | A cold lookup cannot infer ownership from a name alone. Damaged staging can leave old files. | Drop the watch history and the missing-folder cleanup. |
| L-63 | **Output suffixes must differ even ignoring case.** See the [config fields](../public/fields.md#suffixes). | On some systems a student's file could share a name with a solution. | This also refuses such a pair on a case-sensitive disk. Change one suffix. | Restore exact comparison and limit the content root to case-sensitive disks. |
| L-64 | **A renamed variant loses its old files** when the next build reaches that worksheet, even with another variant selected. See [R-12](build-report.md#decisions). | An old teacher PDF could keep a name reassigned to a student variant. | This needs one private file per built worksheet. A missing record cannot identify old names. | Remove the record and rebuild in a fresh output folder on each change of suffixes. |
| L-65 | **A multiline code starter follows the same rule as a listing.** Use a literal block for several non-empty lines. See [C-09](listings.md#contract). | Two assignments in a folded starter printed as one invalid statement in both student variants. | The check also refuses folded blocks where a particular line break would have survived. Change the marker to `starter: \|`. | Drop the starter call to `refuseFoldedCode` and check these lines manually again. |

**Still planned.** Core also describes publishing with its manifest and thumbnails, the
template repository, `migrate`, the `figures` command and the Python figure library. Theme functions, millimetre ruling and the reference page review remain open. The [page frame options](core.md#page-frame-options) cover the bar, logo and accent mark.

Leak probe for L-22, in `test/leak.render.test.ts`, each mutation reverted afterwards: passing `params` through the
projection and the student schema fails the inversion test at the student IR in both languages (2 failed, 20 passed).
Dropping `params` from the full IR fails the positive control of the same test in both languages (2 failed, 20 passed).

Leak probe for L-54 (B-06), in the same file. Adding the answer of a field label's gap to the label in the student form
(`workField` in `src/ir/student.ts`) made the leak test fail and name `QXGAPLABEL` in `write`, `compact` and the student
IR (3 failed, 26 passed). With the original code restored, all 29 passed.

Leak probe for L-58 (B-07), in the same file. Adding `+` and the answer in braces after each slot in `tex_blank`
(`src/math/gaps.ts`) made it fail and name the math gaps' answers in `write`, `compact` and the student IR (10 failed,
19 passed). With the original code restored, all 29 passed.

Leak probe for L-60. Adding the answer of a text gap to a code span in the student form made the same
test name `QXGAPTEXT` in both student PDFs and their IR (3 failed, 26 passed). After restoration all 29 passed.

Leak probe for L-64. In the sentinel fixture only, copying the solution over the writing PDF after rendering
exposed `QXSOLTEXT` in the text layer and `QXSOLFIGALT` in the bytes. The sentinel and canvas tests failed
(2 failed, 27 passed). The original renderer was restored byte for byte and all 29 passed.

Leak probe for the revised gap examples. Appending the answer of the sized text gap after its blank in
`src/ir/student.ts` made `test/leak.render.test.ts` report `QXGAPSIZED` in the student IR and in the text
of both student PDFs (3 failed, 26 passed). After restoring the file byte for byte, all 29 passed.

## Integration

The [project guide](../../AGENTS.md) replaces the temporary lab charter. These choices keep the
local work loop while preserving the maintainer's control over shared changes.

| # | Decision | Reason and tradeoff | Way back |
| --- | --- | --- | --- |
| L-66 | A session brief can cover a local change or a complete outcome. Reversible choices stay with the implementer. Keep independent review for consequential changes. | A local run can follow evidence across several parts of the product. Its scope and remaining risks must be clear in the handoff. | Ask for a bounded task, a plan or a tracked workflow in the session. |
| L-67 | Keep the [project permissions](../../.claude/settings.json) for local source edits, tests and selected fixture builds. Preserve existing denials. Require explicit permission for GitHub writes and CI reruns. | Local checks can run quietly. Even an authorised push can still need a tool confirmation. In an unattended run the coordinator leaves that action pending, reports it and continues independent local work. | Remove individual local allowances without weakening denials or changing the product. |
| L-68 | Keep one set of guides in `docs/public/`, including the generated field reference. Use the existing [release mechanism](../dev/releasing.md) for pins. | Readers and agents follow the same examples. New versioned examples and fixtures need a marker. | The [manifest](../public/manifest.json) controls which pages appear on the site independently of the generator. |
