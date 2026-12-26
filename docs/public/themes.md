# Making a theme

A theme sets the colours, fonts, sizes and spacing of every worksheet in a content
folder. Extend the built-in `default` theme and write down only what differs.

## Start from default

Save this as `themes/school/tokens.json` in your content folder, beside `documents/`:

```json
{
  "extends": "default",
  "color": { "accent": "#0f766e", "field-line": "#6b7a90" },
  "field": { "grid": "10mm" }
}
```

Name it in `sheetsmith.config.yaml`, then build as usual:

```yaml
theme: ./themes/school
```

Squared, dotted and graph grids now have 10 mm cells. `field.grid` also sizes the
[boxes to tick](authoring.md#choices-and-truefalse-statements), so these grow to
10 mm too. Grid and writing lines are blue-grey, and the accent colour is teal.

To keep the default grid and box sizes with these colours, use this shorter `tokens.json`
in the same folder.

```json
{
  "extends": "default",
  "color": { "accent": "#0f766e", "field-line": "#6b7a90" }
}
```

`color.field-line` colours the writing lines, grid, borders of tables to fill in and the
lines for name, date and class together. Everything else still comes from
[default](../../themes/default/tokens.json), which lists every token.

The [token schema](../../schema/tokens.v1.json) describes the allowed values and can
be assigned to `tokens.json` in your editor's settings. Do not add a `$schema` key:
unknown keys are errors.

`color.accent` does not colour the answers. It is for the small line above the title, the name
of a note such as “Rule”, the bar beside a solution and links. Results, filled gaps and ticked
boxes in the solution use `highlight.color`, which stays blue here. To change both, add
`"highlight": { "color": "#0f766e" }`.

## Coordinate systems

To print dots at grid intersections and place numbers at the axes, add these groups
to `tokens.json`. Merge them with any settings you already have under `figure` and `field`.

```json
{
  "extends": "default",
  "figure": { "grid-style": "dots", "numbers": "axes" },
  "field": { "canvas-width": 1 }
}
```

- `figure.grid-style` selects `lines` (default) or `dots` for [plots](plots.md),
  including plots on [canvases](authoring.md#canvases-to-draw-on), and for
  [graph fields](authoring.md#writing-space-and-page-breaks). The colour is
  `figure.grid` for plots and `color.field-line` for graphs.
- `figure.numbers` places plot numbers `outside` the grid (default) or at the
  `axes` with white around each number. At the axes the grid uses the whole width.
  Both scales go outside and take part of that width if either scale lacks
  room for two interior numbers clear of marked points, or if both arrows
  end at the same corner.
- `field.canvas-width` is the share of the column a plot canvas uses, above 0 and
  at most 1 (default 0.6). A `width` in the canvas takes precedence. Figures keep
  their own widths.

For 5 mm cells in a 100 mm wide drawing, choose 20 steps across and put the
numbers at the axes. For example, try this `work` in a part and print at 100%.

```yaml
work:
  canvas:
    plot:
      x: { from: -5, to: 5, step: 0.5 }
      y: { from: -2, to: 2, step: 0.5 }
    width: 100mm
    alt: A blank coordinate system with half units on each axis.
```

Omit `width` to fill the column with the theme above. For 5 mm cells, divide
the column width in millimetres by 5 to find the required number of steps.
`field.grid` sets the pitch of graph fields, while a plot's pitch follows its width.

## What a theme inherits

`extends` takes a built-in name, or a relative path such as `../base`, read from the
directory of the theme that says it. The other theme may extend a third.

- Maps merge key by key. A list, such as `figure-series`, or a `null` replaces the
  inherited one.
- A bare name means a built-in theme. For one beside this one, write `../base`, not `base`.
- Setting a key twice in the same map fails with `theme/syntax`.
- With `"extends": null` a theme stands alone and must set every token.
- A theme inside the content folder can extend by path only themes inside it.
- A chain that comes back to itself fails with `theme/extends-cycle`; a missing
  theme fails with `theme/not-found`.

Fonts are TTF or OTF files in the theme's `fonts/`. The fonts of every extended theme
stay available. If two themes ship the same family, the nearest one wins style by
style, so supply all the weights and italics you use: a missing bold would come from
the other theme's files. This holds for the math font too: a file without an OpenType
MATH table that hides the inherited one fails with `render/missing-font`. `assets/` is not inherited; no token uses it yet.

A bold math file hides the inherited one only for formulas inside `**…**`, and an italic
one only for formulas inside `*…*`. `check` and `build` then name the file and refuse only
the worksheets with such a formula. Remove that file, replace it with one that has a MATH
table, or move the formula out of the emphasis. A formula with a gap also needs the file for
plain formulas, because the key prints its answer without the emphasis. Headings and
`\mathbf` do not need a bold math file.

Avoid two equally good matches for a formula in one font folder. Sheetsmith and Typst can
pick different files in a tie or when a font gives conflicting information about its style.
Then `check` can reject a font that would work, or a build can still stop with a Typst warning.

### Characters a font lacks

If a build names a [character it could not display](commands.md#characters-the-theme-cannot-print), put a font file
with that character into the theme's `fonts/`. No token has to change: Typst takes a character that the named font
lacks from any other font there. To use the new font for all text of a kind, name its family in `font.body`,
`font.heading` or `font.mono`. Only fonts in `fonts/` count, not those installed on your computer.

## Footer

`footer.left` and `footer.right` are text templates. The variant's name and the revision stamp stand centred between
them, and move aside when one side needs more room. The text must end at least 3 mm above the paper's edge, or the build
fails with `layout/oversize`. The default bottom margin of 18 mm holds two lines. For more, raise
`page.margin.bottom` or shorten the templates. A larger margin leaves less room for the exercises.

## Print safety

Pale lines vanish on a copier. `check` and `build` therefore refuse a theme with
`theme/print-safety` when one of these tokens is below its minimum:

| Tokens | Minimum |
| --- | --- |
| `color.text`, `color.text-muted`, `color.line`, `color.field-line`, `figure.grid`, `highlight.color` | Blackness 0.40, as `#999999` has |
| `stroke.*`, `figure.stroke` | 0.4 pt |
| `size.body` | 10 pt |
| Other `size.*` lengths, `figure.font-size` | 7 pt |

White has a blackness of 0, black of 1; an alpha channel counts as printed on white.
If a pale line is what you want, accept it by its token path:

```json
{
  "extends": "default",
  "color": { "field-line": "#b8c4d0" },
  "lint": { "allow": ["color.field-line"] }
}
```

The finding is then printed as a `note:` and the build succeeds. The list replaces an
inherited one. Print a page on your own printer first: the check knows only the
numbers. `field.grid` and `field.line-pitch` must be at least 1 mm in any case.

For black and white printing, keep `highlight.underline: true`. A result in words is
then bold and underlined; a result with a formula has one rule below the whole answer,
`stroke.rule` thick, and no bold type. With `false`, only the colour marks a formula.

Paper size is not part of a theme: set `paper: letter` in the config or use
[`--paper`](commands.md#build-pdfs).
