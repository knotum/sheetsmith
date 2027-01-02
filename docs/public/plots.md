# Plots

Draw a coordinate system from numbers or [functions](#functions), without an image file. In your worksheet
folder from [the first worksheet](index.md), create a new one:

```sh
sheetsmith new maths/line-plot --lang en
```

Then open `documents/maths/line-plot/document.yaml` and replace everything in it with this:

```yaml
schema: 1
kind: worksheet
lang: en
title: Reading a straight line
subject: maths
level: { from: 8 }
topic: Linear functions
items:
  - figure:
      id: graph
      plot:
        x: { from: -4, to: 6, step: 1, label: $x$ }
        y: { from: -3, to: 5, step: 1, label: $y$ }
        lines:
          - { slope: 0.5, intercept: -1, label: $g$ }
        points:
          - { at: [2, 0], label: N }
      alt: >-
        A coordinate system with the straight line g. It passes through the grid
        points 0, minus 1 and 4, 1 and through the marked point N on the x axis.
      caption: The line $g$
  - part:
      id: equation
      prompt: |
        Find the slope of $g$ in [@graph] and write down its equation.
      work: { squares: 40mm }
      solution:
        - text: |
            From $(0 \mid -1)$ to $(2 \mid 0)$ the line rises by 1 over 2 units.
        - figure:
            plot:
              x: { from: -1, to: 3, step: 1, label: $x$ }
              y: { from: -2, to: 1, step: 1, label: $y$ }
              lines:
                - { slope: 0.5, intercept: -1, label: $g$ }
                - { connect: [[0, -1], [2, -1], [2, 0]], label: slope triangle }
            alt: The line g with a slope triangle, 2 to the right and 1 up.
            width: 0.4
      result: |
        $g(x) = \num{0.5}x - 1$
```

Build it and look at the pages in `build/line-plot/`.

```sh
sheetsmith build line-plot --png
```

A plot is a [figure](figures.md): `alt` is required, `id`, `caption` and `width`
are optional, and it has a number that `[@graph]` refers to. It also works in
[figure rows and side blocks](figures.md#rows-and-side-blocks). Write `plot` in
place of `src`; `styled`, `source` and `license` belong to image files only.

To change the graph, change its numbers. Nothing else in the document moves.

## Axes

`x` and `y` each take `from`, `to` and `step`, with optional `unit` and `label`.

- `step` is the distance between two grid lines. It has at most three decimals.
- `from` and `to` are multiples of `step`, with at most 50 steps between them:
  `{ from: -3, to: 3, step: 0.5 }`, not `{ from: -3.2, to: 3, step: 0.5 }`.
- Cells are square on paper. Choose the scales independently. A step of 2 on
  `x` and 0.5 on `y` makes each cell two units wide and half a unit high.
  For a flatter plot, give `y` a larger step or a shorter range. `width` sets
  the printed size, including any numbers beside the grid.
- Set `unit: pi` on either axis for multiples of π. On that axis write
  `from`, `to`, `step` and coordinates as coefficients of π. For example,
  with this unit on `x` alone, `[0.5, 2]` means (π/2, 2). A straight line's
  `slope` and `intercept` also use the axes' units.
- Every step has a grid line or dots. The [theme](themes.md#coordinate-systems)
  puts numbers outside the grid or at the axes. Where numbers would touch,
  only some steps have one. On a π scale, the labels favour multiples of
  π/2 when the steps and space permit. At the axes there is extra space
  to write, with no number at the crossing or ends.
- The axes cross at 0. If 0 is not in the range, as with years, the axis stands at
  the left or lower edge.

Write numbers with a decimal point in every language: `[2.5, 0]`. They are printed
with the document's decimal separator, such as `2,5` in German. Quote a label that
holds braces, commas or `: ` inside `{ … }`: `label: '$\frac{F}{s}$ in N/m'`.

## Lines

`lines` holds up to six entries. Each has one of these forms and an optional `label`:

| Form | Draws |
| --- | --- |
| `{ slope: 0.5, intercept: -1 }` | The straight line y = 0.5x − 1 |
| `{ through: [[-3, 1], [0, 2]] }` | The straight line through two points, such as one with the slope 1/3 |
| `{ through: [[2, 0], [2, 1]] }` | A vertical line |
| `{ connect: [[0, 1.2], [1, 1.9], [2, 3.1]] }` | Measured values, 2 to 50 points joined in order |
| `{ function: 'x^2/4 - 1' }` | A parabola cut off at the edges |

Straight lines run from edge to edge of the plot and are cut off there. `connect`
ends at its first and last point and marks none of them; add `points` for that.
Numeric fields take numbers only. For a slope of one third, use `through`.

The theme gives each line its colour and dashes, in this order. Name lines with
`label` when a task refers to them, as colours can get lost in a copy.

## Functions

Add this figure at the end of `items` in `line-plot` above. Build it again and
look at the two waves. Each cell represents π/8 horizontally and 0.5 vertically.
The solid curve reaches 2 at π/2.

```yaml
- figure:
    plot:
      x: { from: -2, to: 2, step: 0.125, unit: pi, label: $x$ }
      y: { from: -3, to: 3, step: 0.5, label: $y$ }
      lines:
        - { function: '2*sin(x)', label: $g$ }
        - { function: 'cos(x) - 1', label: $h$ }
    width: 1
    alt: Two waves on a grid marked in multiples of pi.
```

Use the same `plot` in a [canvas](authoring.md#canvases-to-draw-on) for
students to draw on. A `function` draws a curve wherever it passes through the
grid. The expression itself stays out of the PDF. Any `label` and `alt` you
supply go into the PDF.

- Quote the right-hand side of the equation. For example, write
  `function: 'x^4/32 - 3*x^2 + 3'`. Use `x`, decimal numbers, parentheses,
  `+`, `-`, `*` and `/`. Write multiplication explicitly, as in `2*x`.
- Use `^` with an integer from 0 to 8. Powers bind before a minus sign,
  so `-x^2` means `-(x^2)`. Divide only by a nonzero constant.
- `sin(x)` and `cos(x)` take radians. Functions always use the actual values
  of x and y. When `unit: pi` marks a tick as π/2, the function receives
  π/2 there.
- Keep each expression within 192 characters and 64 tokens. Each number,
  name, operator and parenthesis counts as one token. Very large intermediate
  values and curves that need over 2,048 straight segments are refused.
  Simplify large terms that cancel to avoid a loss of precision.
- Check the drawing at the plot edges. Details smaller than 0.005 of a grid
  cell can look flat or disappear. Use a smaller vertical step to enlarge them.

## Points

`points` holds up to 50 entries `{ at: [2, 0], label: N }`; `label` is optional.

Labels of points and lines are one line of inline text. Each finds its own place
near its point or line, away from other lines and labels where there is room.

A line's label is always clearly nearer to its own line than to another. If lines run
too close together for that, the build stops with `layout/oversize` at the label. Give
the figure more `width`, choose a range where the lines are further apart, shorten the
label or leave it out. Where lines share a stretch, the label goes where they have
parted. A line that lies wholly on a longer one has no such place: leave out its label
and name it in the caption. Two lines that match from end to end may both have one.
Look at the labels of points that lie close together yourself.

## Let students draw

Without `lines` and `points`, a plot is an empty coordinate system with numbers. To have
students draw in it, put it into the part's `work` as a
[canvas](authoring.md#canvases-to-draw-on): it then stands right under the prompt, in `write`
only. For a grid without numbers, use a
[`graph` field](authoring.md#writing-space-and-page-breaks).

For a complete example, [How wide is the arch?](../../fixtures/content/documents/maths/example-2/document.yaml)
uses the same axes twice. Students draw on a blank grid in `write` or on their own paper in `compact`.
Only the worked solution draws the parabola. To build it yourself, [take it over like a finished
lesson](first-lesson.md#copy-the-lesson).

## Keep answers out

Students see the plot and its labels on the page. The student PDF also contains the plot's
`alt` text. Screen readers can read it even though it is invisible on paper. Keep answers out
of both the labels and `alt` in `items` and `canvas`. Put any graph that shows the answer in
the part's `solution`.

## Fix errors

| Error | Correction |
| --- | --- |
| `schema/plot-axis` | Make `to` larger than `from`, both multiples of `step`, or choose a larger `step`. |
| `schema/plot-expression` | Check the [function syntax](#functions). For a fast-changing curve, shorten the x range or increase the y step. |
| `schema/outside-plot` | Correct the point or line, or extend the axis with `from` and `to`. |
| `schema/wrong-type` at a point | Write two numbers with decimal points: `[2.5, 0]`, not `[2,5, 0]`. |
| `schema/wrong-type` at `through` or `connect` | Give at least two different points. Mark a single point with `points`. |
| `lint/gap-in-plot` | Put the gap in the caption or a prompt. |
| `layout/oversize` | Give the figure or canvas more `width`, use a larger `step`, or shorten or leave out the label. At the `width` of a canvas: it is wider than its column, so write less, or `width: 1`. |

The colours, line widths and text size come from the [theme](themes.md):
`color.figure-series` for lines, `color.text` for axes and points, `figure.grid` for
the grid, `figure.stroke`, `stroke.rule`, `stroke.hairline` and `figure.font-size`.
