# Spec amendment: print details from the first rehearsal

> This [lab amendment](lab.md#second-lab-run) covers print details left open in [core](core.md).
> Facts marked (verified) were run with the pinned Typst 0.15.1.

A tutor printed a worksheet's solution and found two faults. After a natural page break, the hairline between two
problems stood right below the running header's rule. And in a result made of formulas, such as `$m = 2$, $b = -1$`,
bold type and the underline marked only the comma, so on a black and white print nothing marked the answer.

The first lab run left a third fault open. A word, a formula or inline code wider than the text column, or than its
column in a figure row, ran over the margin or the next caption while the build succeeded.

## Decisions

| # | Decision | Reason | Tradeoff | Way back |
| --- | --- | --- | --- | --- |
| P-01 | **When enabled, a hairline stands only between two problems on one page.** It is drawn `space.problem` below a problem's end when the next problem's header is on the same page. | A hairline never opens or closes a page, for any content, theme or paper size. At the foot of a page, reviewers took it for one more writing line. | At a page break only the break and the next header separate two problems. Nothing marks that a problem ends above blank space. | `divider` in `typst/src/body.typ` |
| P-02 | **A result with a formula gets one rule below all of it** when `highlight.underline` is set: `stroke.rule` in `highlight.color`, as wide as the result, clear of fractions. Its words have the weight of its formulas, except where the author writes `**bold**`. | The whole answer is marked without colour. Typst's underline skips formulas, and maths has no bold here, as bold letters are vectors. | `highlight.weight` does not apply to the words of such a result. A result of several lines has one rule below the last, not one per line. | `highlighted-result` in `typst/src/gaps.typ` |
| P-03 | **A piece wider than the page's column fails the build** with `layout/oversize` at its field, as in table cells and side blocks. It covers the lead, given values, texts, headings, prompts, field labels, solutions, results, notes and the captions of figures, figure rows, tables and code listings, and in the key the results. | Cut-off text is noticed only on paper. | A sheet that used to print with such a piece no longer builds. The check repeats the insets of the body's templates. | The call of `text-widths` in `typst/src/sheet.typ` |
| P-04 | **A character without a glyph is the author's to fix, not a bug.** The message names it with its code point and font. The code stays `typst/error`, and there is no source position. | The old hint blamed Sheetsmith and asked for the whole worksheet, which holds answers. The hint for real bugs now asks for a minimal made-up example. | Typst gives no position in the worksheet (verified), and the character can also come from a figure, the config or the theme. So the author has to search. The message no longer names the place in Sheetsmith's package. | `MISSING_GLYPH` in `src/render/diagnostics.ts` |
| P-05 | **An introduction never takes a page by accident.** The headings, given values and short texts that move with a part fail as `layout/oversize` at the part when they do not fit on one page with its first unit, although that unit fits alone. The message names the page and the height to lose, rounded up to 0.1 mm. | No page break can help, and the page with only a heading costs a sheet per copy. The author can shorten a field or split a list, which the tool cannot decide. | A document that built with such a page now fails, also where the introduction stayed behind a prompt and its statements under [L-21](lab.md#decisions). A `page_break` on the part keeps the page on purpose. | `introductionDiagnostics` in `src/render/layout.ts` |
| P-06 | **`check` finds a math file that only bold or italic formulas need.** A file without a MATH table that hides the inherited math font fails with `render/missing-font` at `font.math`, once per file, and only worksheets with such a formula are refused. | `check` passed, then the build stopped with a Typst warning that named no file. | The check repeats Typst's choice of a file, which a new Typst version may change. A formula only in a solution also stops a build of the student variants, as for plain formulas. | `formulaFace` in `src/theme/fonts.ts` |
| P-07 | **A short table block stays on one page with its caption.** Short means at most a quarter of the text area high, measured with the caption at the width of its column. This holds for normal and transposed tables, also in solutions. | Paired values are read against each other. Split over two pages, a table of four measurements makes students turn the sheet. | The page before can end with blank space, and a sheet can need one more page. The table takes its headings and short introduction along. | `short-share` in `typst/src/table.typ` |
| P-08 | **A problem's source never runs into its title.** It stays at the right, beside the title, when the title fits there on one line, or when at least half of the text area is left for the title and each of its words fits. Else it goes below the title, still at the right. | A one-line source of ordinary length left a German compound no room. The two were printed over each other, and the build succeeded. | A long source beside a title of several lines now takes a line of its own, also where the two did not touch. That is often shorter in total, but page breaks can move. | `problem-header` in `typst/src/body.typ` |
| P-09 | **The footer prints whole or fails the build.** The variant's name and the revision stay centred while everything fits. Else they move aside and the longer text gets the spare width. When no arrangement fits, the variant fails with `layout/oversize` at `authors`. Fitting means that no word leaves its column and that the text ends at least 3 mm above the paper's edge. | Three or four ordinary German credits lost their last names in `solution` and `key`, and the build succeeded. Many printers cannot print closer to the edge. | The stamp is not centred on every sheet. A sheet whose footer printed closer than 3 mm to the edge no longer builds. | `page-footer` in `typst/src/frame.typ` |
| P-10 | **Headings, labels, the running header and key entries must fit.** A word or joined entry wider than its room fails with `layout/oversize` at its field or theme token. A running header may wrap within the top margin. | A title ran through the name beside a logo, and the first line could disappear above the paper. A table label joined to a short answer could cross the key's narrower margin. | A long running title can now take a second line. A variant that printed with clipped text can fail. | The heading checks in `widths.typ`, the entry check in `key.typ` and `page-header` in `frame.typ`. |

The input format and IR stay the same. Results without a formula, gaps and the key look as before.

## How it is drawn

- **P-01.** Each divider compares its page with that of the next level 2 heading, which is the next problem's header.
  The hairline takes no room in the flow, so whether it is drawn moves nothing. Asking for a position and
  then removing space would let each hairline move the next one, and Typst fails a layout that does not settle within
  a few passes. The space between problems is block spacing, which Typst drops at a page's end (verified). So a
  problem that opens a page starts at the top of the text area, 5 mm higher than below the old second rule in the
  default theme.
- **P-02.** The rule is a block's bottom border outside its box, so it adds no height and moves no page break. Typst
  lets a formula in a line reach out of the line box by part of the leading (verified); the rule moves down by as much
  as the result's formulas do. A break inside a formula stays possible, which `math.underline` would prevent.
- **P-03.** Typst's line breaker decides what a piece is, as in
  [words wider than their column](lab.md#words-wider-than-their-column). So long text, formulas and addresses that
  wrap, full lines and gaps of width `line` pass. A display formula never wraps and counts as one piece. The texts are
  measured once after the body, outside the flow, and leave nothing behind when they fit. Markers beside the text, as
  side blocks have them, moved pages: where a block breaks before its first line, the marker stayed on the page, and
  the problem's header with it (verified).
- **P-05.** Nothing is drawn differently. The start marker of a part's first unit carries the unit's height together
  with its introduction, and a second marker tells the page on which the introduction starts. The build fails only when
  the height exceeds the text area and the two pages differ. A part with a unit that is too tall itself is reported for
  that alone.
- **P-06.** Typst looks for weight 450 in a formula, plus 300 for each `**` around it, at most 900. Each `*` switches
  between upright and italic, and an oblique file comes second to an italic one. Style counts before width and width
  before weight. For a tie across themes, the nearest theme wins. The key sets the answer of a gap in a formula without the
  emphasis around the formula, so such a formula needs the file for plain formulas too.
  The weight of a heading or label and `\mathbf`, `\textbf`, `\textit` or `\emph` in a formula change nothing
  (verified).
- **P-07.** The table is measured in its column and set in a block that does not break when it is short. A taller
  table breaks between its printed rows as before. A normal one repeats its head, and a transposed one has a label in
  each row instead. The quarter holds the example with four measurements and leaves room for headings above it. Cells
  keep their layout markers, so a row or head too tall for a page still fails as `layout/oversize`. A caption has no
  such marker. One taller than a page wraps onto the next page without a report.
- **P-08.** Title and source are measured in the theme's fonts and sizes, and Typst's line breaker decides what a word
  is, as in P-03. The choice depends only on these sizes and the paper, never on a position, so the layout settles.
  The header is one sticky block that does not break. So a source below stays on its title's page, and P-05 measures
  the header as it is drawn. Only a header taller than the text area breaks, as Typst would cut off the rest without a
  warning. Before a part it still fails as `layout/oversize` under P-05, unless the part has a `page_break`.
- **P-09.** Typst cuts off footer lines below the paper's edge without a warning (verified). The footer therefore
  measures its three texts and takes the first arrangement that fits. It tries the centred one, then the right text on
  one line, then the left text on one line, then widths by the length of both texts. The last can set “Page 1 / 1” on two
  lines. Text size, spacing and the footer's place never change. A marker on the page reports a footer that fits in none.
- **P-10.** As in P-03, measure only what the variant prints. Check the title, its eyebrow and a problem's title
  and source at full width after allowing for the inset of a pill. P-08 already moves the source down when needed.
  In the key, measure the entries after the last line, with the same labels, nonbreaking arrows and separators the
  key prints. A gap points to the field that contains it, even when the answer appears under a preceding part.
  A label such as “a)” has one `space.label-gutter` beside a prompt. The key gives “1 a)” twice as much room.
  If a label crosses into the next column, report the minimum gutter for the widest label once per variant.
  The running header has the height Typst reserves above the text area, less the theme's band. If the band
  leaves no height, report the larger of `header.bar.height` and `header.bar.line` where the theme sets it.
  Keep the logo and rule at their sizes. If the logo does not fit, report `header.logo-size` or the
  `space.problem` token that supplies its size when `header.logo-size` is absent.
  Give the right column its natural width while the left fits.
  Otherwise try the name at its natural width. If both sides need to wrap, halve the interval between these widths until the left has
  just enough room, within 0.1 pt. A header that still does not fit fails once per variant at a document field or
  the theme token that supplied the text, spacing or logo size.

## Limits

- With `highlight.underline: false`, a result with a formula is marked by colour alone, as before. A theme for black
  and white printing should keep the underline.
- The rule's distance is that of the deepest formula in the result, also when that formula is not in the last line.
- A math gap's answer keeps its own underline below each formula.
- The message of P-03 says "a word, formula, inline code or gap", as Typst does not say which piece it was. A work
  field's text label and any gap in it are reported at the field.
- A change to an inset in the body's templates needs the same change in `typst/src/widths.typ`.
- For P-04, Typst looks for missing glyphs only while it enforces PDF/UA-1. With `--pdf-standard none` it reports none
  (verified).
- P-05 covers a part's prompt with its first field in `write`, and with the field to tick or table right after it in
  `compact` and `solution`. A heading before a tall figure, note, side block or other block is not checked, nor is one
  before a prompt that a starter or a solution follows.
- Within one directory the font check breaks ties in file name order. Typst can take the files in a different
  order. The two can also disagree on a slant when the font's name and style flags disagree. Either can leave
  a buildable worksheet failing `check`, or a worksheet that passed `check` failing to build on a Typst warning.
- P-07 does not cover a table just above a quarter of the text area, which can still leave a single row on a page.
  Answers can make a table taller in `solution`, so it can split there and not in `write`. A prompt before a separate
  table block does not move with it. Tables to fill in under a part never split, as before.
- P-09 chooses for each page. The stamp can move when the page number gains a digit. Its width also depends on
  the revision and the `+` of uncommitted changes. A footer with little room to spare can fail after a new commit.
  The four arrangements do not try every possible width. The error points to `authors` when present, even if a
  theme's own template caused the overflow.
- When several fields make a running header too tall, P-10 names the longest text on the side without room.
  In a key table, a label and answer that fit separately can be too wide together. The error then points to
  the answer. Shortening either text can help.

## Test

`test/print.render.test.ts` reads the lines that the `solution` PDF draws, on A4 and Letter. Problems end at every
distance from the foot of a page, in steps smaller than `space.problem`. Right above each problem's header is one
long line, never two. Below every long line but the running header's is a problem's header on the same page. Each
result, a fraction in it, stands whole above one rule of its own width. The look, also in greys, is checked by hand.

The first problem in `fixtures/render/refused/documents/physics/widetext` has long text, a formula, a list and
`line` gaps that fit. Other fields, including captions for figures, tables and code, hold pieces that are too wide.
`test/build.render.test.ts` expects each error at its field in the variants that print it and none in the first problem.

`src/render/diagnostics.test.ts` has a row for a character without a glyph and one for an invisible character without a
named font.

For P-05 it builds a list, and a graph before a `fill` field, that just fit with their introduction, and the same one
step taller, on both papers. Only the taller ones fail. A `page_break`, a long text and a field that may split build.

For P-07 it moves short tables past the foot of an A4 page line by line, normal ones as items and transposed ones in
solutions. Each stands on one page with its heading, its caption and all its cells. A normal table of forty rows splits
and repeats its head.

For P-08 it prints one title with a long and with a short source on both papers. The long one stands below the title,
the short one beside it, and both end at the right margin. A source and a title of 1200 numbered words each, both
taller than a page, print every word once and in order above the bottom margin.

For P-09 it tries one, four and eight German credits in every variant on both papers. The key has one page, the
others ten. Each accepted page holds the whole footer clear of the edge and without overlaps. One credit leaves the
stamp centred and four move it. Eight fail, as do four with a bottom margin of 12 mm on A4.

For P-10, the width checks report an unbroken title, unit, topic, problem title and source only in variants
that show them. A problem title that would fit without a pill fails with the pill. A running title wraps beside a logo
and name on both pages or fails once at the title. An oversized name points to the theme. In the key, a gap
before a part, a table label joined to its answer and a correct option fail at their fields. An equally wide
incorrect option is absent from the key. A narrow gutter and a band taller than the header region fail at the theme
tokens in both the key and the worksheet. A label that fits in the key's double gutter passes.
