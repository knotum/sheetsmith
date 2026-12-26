# Spec: plots drawn from numbers

> This [lab amendment](lab.md#second-lab-run) extends [core](core.md).
> Facts marked (verified) were run with Typst 0.15.1.

A trial with an author showed that graphs were the hardest part of a maths sheet: every change meant editing an SVG by
hand. A plot holds the numbers of a graph in the document, so an agent or a teacher changes a slope by changing one
number. How to write one is in the [user guide](../public/plots.md).

## Contract

```yaml
figure:
  plot:
    x: { from: -4, to: 6, step: 1, label: $x$ }
    y: { from: -3, to: 5, step: 1, label: $y$ }
    lines:
      - { slope: 0.5, intercept: -1, label: $g$ }
      - { through: [[0, 4], [4, 0]] }
      - { connect: [[0, 1.2], [1, 1.9], [2, 3.1]] }
    points:
      - { at: [2, 0], label: N }
  alt: A coordinate system with …
```

- [x] A figure has exactly one of `src` and `plot`. `id`, `alt`, `caption`, `width`, numbering, references, rows, side
  blocks and solutions are those of every figure. `styled`, `source` and `license` belong to `src`.
- [x] Every numeric input is a finite number between −1,000,000 and 1,000,000. Numeric fields reject `1/2`.
  Only `function` accepts [arithmetic](#function-grammar).
- [x] Each axis has its own `step` and optional `unit: pi`. With this unit, author coordinates on that axis,
  including the range, step, intercept and rise or run of a slope, are multiples of π.
- [x] `step` is above 0 with at most 3 decimals; `from` and `to` are multiples of it, `from` below `to`, at most 50
  steps apart. At most 6 lines, 50 points in a `connect` and 50 `points`.
- [x] `points` and the corners of `connect` lie in the plot or on its edge. A straight line may be given by points
  outside, but must cross the plot; it is cut at the edges.
- [x] A `function` draws the visible pieces of one curve, under one label and in one series. It must have a
  visible stretch. Neither the full nor student IR carries its expression.
- [x] Labels are inline text without gaps (`lint/gap-in-plot`; in a solution `lint/gap-in-solution`).
- [x] Student variants hold no plot of a solution: not in the IR, the text layer, the numbers at the axes or the alt text.

| Code | Reported at |
| --- | --- |
| `schema/plot-axis` | `from`, `to` or `step` |
| `schema/plot-expression` | `function` with invalid syntax, a forbidden divisor or a value beyond a limit |
| `schema/outside-plot` | the point, line or function that misses the plot |
| `schema/missing-field` | the line whose `slope` has no `intercept`, or the figure without `src` and `plot` |
| `schema/several-types` | the second of `src` and `plot`, or of two forms of a line |
| `lint/gap-in-plot` | the gap |
| `schema/wrong-type` | `through` or `connect` whose points are all the same |
| `layout/oversize` | `step` for cells below 2 mm or an axis with room for fewer than two numbers; `label` for one without room, or a line's without a place clear of the other lines |

## Function grammar

Only `plot.lines[].function` is parsed as arithmetic. The normaliser reads the entire string by recursive
descent. This grammar never runs on text, labels, alt text, math, numeric fields or a part's `answer.expr`.

```text
sum     = term { ("+" | "-") term }
term    = signed { ("*" | "/") signed }
signed  = ("+" | "-") signed | atom [ "^" digit0to8 ]
atom    = number | "x" | "(" sum ")" | ("sin" | "cos") "(" sum ")"
number  = digits [ "." digits ] | "." digits
```

Spaces may separate tokens. Operators of the same precedence associate to the left. A divisor must have
no `x` and must be nonzero. A power takes a single digit from 0 to 8. The argument to sine and cosine is in
radians. The function always maps actual x to actual y. For `unit: pi` on x, multiply the axis coordinate
by π before computing the function. For `unit: pi` on y, divide the result by π before placing it on the grid.

Each expression has at most 192 characters and 64 tokens, including parentheses. Each intermediate result
and each reciprocal must have a finite absolute bound of at most 10⁹. Non-finite samples and non-finite
derivative bounds fail validation.

## Geometry

`src/plot/geometry.ts` turns axis units into cells and knows neither YAML, the IR nor Typst. In the IR a figure with a
plot has the type `plot`. Its axes give the first grid line in steps from 0 (`first`), the number of cells
(`cells`), the printed `numbers`, an optional `label` and, on a π scale, `major`, the interval in cells
between successive grid lines at multiples of π/2. Fractions of π are reduced using integer thousandths.
Lines and points are in cells from the lower left corner of the grid, lines already cut.
Typst (`typst/src/plot.typ`) scales the cells and places the text, which it alone can measure.

`src/plot/functions.ts` bounds the absolute value and the first two derivatives over the whole x range.
If the second derivative has bound M, linear interpolation on length h misses the curve by at most
M h² / 8. Choose a whole number of segments per cell to limit that error to 0.005 vertical cells,
up to 2,048 segments per curve. Use the largest required count for every curved function on the plot,
so equal functions described differently have comparable paths. A straight line needs only its ends.
Clip the sampled segments to the grid before rounding their coordinates for the IR. At the edge allow
for floating-point roundoff. Estimate absolute error through each operation using first derivatives
and the magnitude before cancellation. This avoids tearing a curve on the border into pieces.
Refuse an estimate over 0.005 vertical cells. This is a drawing tolerance, not a guarantee of
numerical accuracy near the edge. Features at or below
the interpolation tolerance can disappear or look flat, including small excursions beyond an edge.
The first visible stretch becomes `path`. A sampled function also has `pieces`, empty for an unbroken
curve or holding the remaining stretches. A move begins each stretch in Typst. Only visible segments
take part in placing the line's label.

## Decisions

| # | Decision | Tradeoff and way back |
| --- | --- | --- |
| P-01 | **A figure with `plot`, not a block of its own.** Numbering, references, captions, rows, side blocks and solutions work without a second path. | One more level of indentation. A `plot` item could become a shorthand for it. |
| P-02 | **Typst draws natively**, no generated SVG. Text keeps `figure.font-size` whatever the width, labels are measured, formulas work, and no answer lies in a staged file. | No image to reuse elsewhere. The IR holds all a writer of SVG would need. |
| P-03 | **`from` and `to` are multiples of `step`.** 0 is always a grid line and each printed number is exact. | `from: 0.5` with `step: 1` is refused. Can be loosened later without breaking a document. |
| P-04 | **Independent axis scales on square paper cells.** Each `step` and optional `unit: pi` sets the value of one cell along its axis. This accommodates trig functions alongside ordinary y values and keeps `width` sufficient for sizing. | A rise of one for a run of one looks like 45° only at equal scales. Choose steps and ranges to change the shape. A separate height could be added later. |
| P-05 | **Numbers stand outside by default.** Left and below the grid there is no overlap with a line. With `figure.numbers: "axes"` the grid takes the whole width, so students can use a ruler. Ticks stay clear of the crossing and edges. A white halo keeps the numbers legible. | A short piece of a curve behind a number disappears. Check the preview where a task depends on that piece. Both scales stand outside again if either axis lacks two interior numbers clear of the marked points or both arrows would share a corner. |
| P-06 | **Thin the numbers and keep every grid line.** Label every 2nd, 5th, 10th, 20th or 50th step from 0 where neighbours would touch. On a π scale, first try the `major` interval and its doubles. At the axes, allow room to write and omit an all-zero fractional part. Outside, decimals follow `step` and 0 is "0". Negative numbers have a minus sign. No grouping of thousands. | The author does not choose the spacing. A key could be added. |
| P-07 | **Where 0 is not in the range**, the axis stands at the first grid line, beside its numbers. | No mark shows the break. |
| P-08 | **Labels find their places.** Try eight around a point and the same at nine places along a line. The first with the least overlap wins, so the result is the same in every build. Count a sampled curve once per candidate, independent of sample density. | In a crowded plot a label may touch a line. A key for the side could be added. |
| P-09 | **Lines differ in colour and dashes**: `color.figure-series` in turn, and solid, dashed, dotted, dash-dotted. No new token. | With three colours no two of six lines look alike, but a grey copy may need labels. |
| P-10 | **`slope` needs `intercept`.** A forgotten one would silently draw another line. | One more key for a line through the origin. |
| P-11 | **One `figure` element with alt text** in the tagged PDF, which PDF/UA-1 accepts (verified). | Its numbers are in the text layer, but a screen reader gets the author's `alt`, which has to be good. |
| P-12 | **A line's label is never ambiguous.** It stands at most 4 pt from a spot on its line and at least 6 pt from every other line, or the build fails with `layout/oversize`: a name beside the wrong line makes an answer wrong. Where only a place on its own straight line is left, the label interrupts it. Only lines that lie on each other from end to end may share a place; a common stretch, or a line that is a piece of another, gives no exception. A sampled piece counts as straight only if every sample lies on the chord between its ends. | A small plot with close lines needs more width or fewer labels. A line that lies wholly on a longer one cannot have a label. A leader line could replace the refusal, but would cross the other lines of a narrow bundle. |
| P-13 | **An x axis label stands below the numbers** when it is long, or so tall that it could meet a long last number or the y axis's label. | A tall label moves down in a few plots where it would just have fitted, as the size of a cell is not known yet. |
| P-14 | **One grid style per theme.** `figure.grid-style` chooses `lines` or `dots` for plots, plot canvases and the grid in `graph`. A plot keeps its colour and dots three times `stroke.hairline`, a graph its field grid. | Intersections leave more room to write but can be harder to count. The existing `ruling: squares` still requests lines on a graph. |
| P-15 | **Parse a function only in its own field.** A closed grammar allows editing curves in YAML and keeps the text rule of [E-05](core.md#decisions). No code evaluation, package or expression in the IR. | Restricting divisors to constants and powers to small integers prevents poles between samples. A graph with discontinuities still needs separate measured paths or an image. |
| P-16 | **Bound the error and cost before drawing.** A fixed number of samples could miss oscillations. The second derivative bounds the interpolation error even between samples. | Conservative bounds can refuse a curve that would fit, especially after cancellation or with long stretches outside the plot. A local bound could admit more curves. |

## Later

- Done: a coordinate system to draw in, as the [canvas](canvas.md) of a part's work.
- References to `params`: they would be resolved to numbers before the geometry runs, which stays as it is.

## Tests

- `src/plot/geometry.test.ts`: numbers in both languages, π scales, both kinds of clipping, vertical lines,
  missing lines, operator precedence, restrictions on divisors and the sampling budget.
- `test/print.render.test.ts`: a curve on a canvas with π labels and no source in the student IR or PDF.
- `fixtures/invalid/schema-plot-*.yaml`, `schema-figure-src-and-plot.yaml`, `schema-figure-plot-styled.yaml` and
  `lint-gap-in-plot.yaml`: one refusal each, with its place.
- `fixtures/content/documents/maths/slopes`: a German sheet with plots in tasks and solutions. It builds as PDF/UA-1 in
  every variant, and the distances between its numbers show that the cells are square.
- `fixtures/render/refused/documents/physics/wideplot`: what has no room, a line too close to its neighbours, and a
  vertical one that is a piece of another. A densely sampled shallow curve stays distinct from its chord.
- `test/build.render.test.ts`: four close lines at five widths and lines that part after a common stretch, each name
  nearest to its own line; two lines on each other, and a tall axis label.
- `test/leak.render.test.ts`: a plot in a solution. Its header records the mutation probe.

## Limits

- A plot with 6 lines of 50 points and 50 labelled points takes about 7 s for its four PDFs, an
  ordinary one about 2.5 s with the start of the tool. The search for the labels' places is what costs time.
- A solution may break between its text and its plot, as with any figure in a solution.
- A point's label avoids other points, but a point with others close on all sides is not refused.
- Nothing checks that `alt` describes the plot, or that the lines of a worksheet and its solution agree.
