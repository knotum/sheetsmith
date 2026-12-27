# Spec: canvases to draw on

> This [lab amendment](lab.md#second-lab-run) extends [core](core.md).
> It settles the canvas of core's
> [work fields](core.md#work-fields) and the blank coordinate system that [plots](plots.md#later) left open.

A tutor who asks for a graph, a circuit or a ray diagram wants the paper prepared: numbered axes, or a picture to draw
on, right under the prompt. A figure stands outside the part and is printed in every variant, and `graph` has no numbers.
How to write a canvas is in the [user guide](../public/authoring.md#canvases-to-draw-on).

## Contract

```yaml
work:
  canvas:
    plot:
      x: { from: -4, to: 4, step: 1, label: $x$ }
      y: { from: -3, to: 5, step: 1, label: $y$ }
    alt: An empty coordinate system, x from minus 4 to 4 and y from minus 3 to 5.
    width: 0.6
```

```yaml
work:
  canvas:
    src: figures/lens.svg
    height: 50mm
    alt: A lens on its axis with an arrow as the object. No rays are drawn.
    source: Synthetic illustration
    license: MIT
  label: 'Construction:'
```

- [x] A canvas has exactly one of `src` and `plot`, and always `alt`. `label` stands beside it, as with every work field.
- [x] With `src`: `height` is required; `styled`, `source` and `license` are those of a [figure](core.md#blocks), with its
  rules for provenance, file type, sentinels, fonts, references and private photo data.
- [x] With `plot`: the [plot](plots.md) of a figure, its `lines` and `points` included; `width` is a share of the column or
  a length no wider than it. The theme sets the default share (normally 0.6). Its cells are square, so the axes and the width give the height.
- [x] It has no `id`, number or `caption`, and no reference leads to it.
- [x] It is one unit with its label, and with the prompt when it is the first field. It never splits and cannot be `fill`.
- [x] Everything in it is printed for students. The worked drawing is a `figure` in the part's `solution`, which no student
  artifact holds. The part needs a `solution` (`lint/missing-solution`).

| | `write` | `compact` | `solution` | `key` |
| --- | --- | --- | --- | --- |
| Canvas and its label | yes | no | no, the solution stands in its place | no |

| Code | Reported at |
| --- | --- |
| `schema/missing-field` | the canvas without `src` and `plot`, `alt` or `height`, or an image without `source` or `license` |
| `schema/several-types` | the second of `src` and `plot` |
| `schema/unknown-key` | `width` beside `src`, `height` beside `plot` |
| `lint/missing-file`, `lint/figure-file`, `lint/sentinel`, `render/figure-file`, `render/missing-font` | as for a figure |
| `lint/gap-in-plot`, `lint/gap-in-string` | a gap in a label of the plot, in `alt` or in `source` |
| `layout/oversize` | the canvas whose image is wider than its column at this height; the plot's `width` when it is a length wider than the column, and its keys, as in a figure; the part or field that is taller than a page |

## Decisions

| # | Decision | Tradeoff and way back |
| --- | --- | --- |
| V-01 | **One field with the two kinds of a figure**, `src` or `plot`. Schema, geometry, drawing, staging and photo cleaning are those of figures. | One more level than `graph`. |
| V-02 | **An image is sized by `height`, a plot by `width`.** `height` is the space to draw in, as with `box`. The theme sets the default share of a plot canvas with `field.canvas-width` (0.6). A value of 1 leaves the full column available and [numbers at the axes](plots.md#decisions) let a known count of cells fill it. | Figure widths in the solution are independent. Changing the column width or putting the scales outside changes the cell size. Choose an explicit width for a fixed scale and check that the numbers fit inside. |
| V-03 | **A canvas wider than its column is refused**, an image at its height as well as a plot whose `width` is a length, not made smaller as a figure is. Less space than asked for would go unnoticed. | One more round for the author. The message gives the room, and for an image a height that fits, or the advice to crop it when that height is below 1 mm. A share as `width` always fits. Can be loosened later. |
| V-04 | **The plot takes `lines` and `points`**, for tasks such as "draw the mirror image of $g$". They are part of the task. | An answer written there is printed, as in any figure. Nothing marks a line as private: private drawings have one place, `solution`. |
| V-05 | **The solution repeats the axes.** Two `plot` maps are copied, not linked. Each drawing can be read and changed on its own, and no value crosses from the private to the public side. | Changing the axes means changing them twice, and nothing checks that they agree. YAML anchors stay refused. |
| V-06 | **Only `write` prints it**, as core says. `compact` readers draw on their own paper, so the prompt has to say what to draw and on which axes. | A picture needed to understand the task belongs in a `figure`, which every variant prints. |
| V-07 | **No number and no `id`.** A canvas is writing space; "the grid below" is enough. | Two canvases in one part are told apart by `label`. |
| V-08 | **`graph` stays**: whole cells of the theme's grid, no numbers, for tasks where students choose the scale. | Two fields draw axes. The user guide says when to take which. |

## In the IR

A field `{ type: canvas, canvas, label }`. `canvas` is `{ type: figure, src, alt, height, styled, source, license }` or
`{ type: plot, alt, width?, x, y, lines, points }`, in the forms of a figure. An omitted `width` stays absent so the
theme can set the share. The student form copies these keys by name.

## Not included

Drawing tools in YAML, variables, a scale in cm per unit, layers, and a check that `alt` or the solution matches the canvas.

## Tests

- `fixtures/invalid/`, one refusal each with its place: an image without `height`, one without attribution, an SVG with a
  colour of its own, a gap in a plot's label, a gap in an alt text.
- `fixtures/content/documents/physics/drawing`: a German sheet with a numbered grid, a given line and an image to draw on,
  each with a worked drawing and a key entry. The parts are independent, so the given line answers none of them, and
  the image is drawn 1 : 1 to be measured. It builds in every variant.
- `fixtures/render/refused/documents/physics/widecanvas`: images and a plot too wide, cells too small, a plot taller
  than a page.
- `test/print.render.test.ts` measures the distance between two numbers on a full-width grid and at an explicit width.
- `test/photos.render.test.ts`: a photo as a canvas holds no private data.
- `test/leak.render.test.ts`: the solution's drawing in no student artifact, the canvas only in `write`. Its header records
  the mutation probe.
