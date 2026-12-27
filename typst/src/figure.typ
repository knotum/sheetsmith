// Figures (docs/specs/core.md, Blocks, Figures; slice B5): a numbered figure, centred, with its caption below it; a
// row of two or three figures side by side; and a side block, a figure in one column beside items in the other (E-08:
// no text wrap; E-18: two columns only inside these blocks).
//
// The package cannot read a file of the document it renders, so `sheet` receives `figure-bytes`, a function of the
// staged render.typ that reads a figure by its path from the content root (src/render/stage.ts). The CLI has staged
// every figure there with the theme's values in place of its sentinel colours and fonts (src/render/figures.ts), so
// Typst only ever sees the theme's colours and the theme's fonts, and sets an SVG's text in them. A figure drawn from
// numbers (type `plot`, docs/specs/plots.md) has no file: plot.typ draws it, wherever a figure may stand.
//
// Page breaking (spec): a figure with its caption, a figure row and a side block are each one unbreakable unit with
// layout markers (markers.typ), so the CLI fails one taller than the text area with layout/oversize at its place in the
// document. A side block's parts keep the units they have elsewhere; the CLI reports the block alone when it does not
// fit. Each column of a row or a side block is marked with its width, so the CLI fails a gap wider than its column.
//
// Visual details no token covers (decided in slice B5, settled in the phase C page review): a figure stands centred
// in the column after the label gutter, a block's space above it; its caption is centred below it, a paragraph's space
// apart, in size.caption: "Figure n" semibold, then the caption, as above a table. A numbered figure without a caption
// still shows "Figure n", so a reference to it can be followed; a figure in a solution shows its caption only. A row
// gives each figure an equal share of the width, a block's space apart, its figures standing on one line at their
// bottom edge and the captions in a second row, each at the top of its cell. A side block sets its figure column
// (`ratio` of the width after the label gutter) a block's space from the items column, both starting at the top; the
// items keep the label gutter of a problem, so a part's label stands beside its prompt as elsewhere. A width given as a
// length that is wider than its column is set to the column's width: a figure is made smaller, never cut off.

#import "tokens.typ": size
#import "text.typ": inlines
#import "markers.typ": column-marker, misfit-marker, piece-marker, placed, unit
#import "plot.typ": plot-area

/// The image format of a staged file, from its extension: svg, png or jpg.
#let format-of(src) = lower(src.split(".").last())

/// The figure `item` itself, an image file or a plot, at its width in the column it is set in: a share of the column, or
/// a length. `at` names it in the layout markers of a plot (markers.typ, `plot-misfit`).
#let figure-image(item, theme, figure-bytes, at) = layout(region => {
  let width = if type(item.width) == str { calc.min(size(item.width), region.width) } else { item.width * region.width }
  if item.type == "plot" { return plot-area(item, width, theme, at) }
  image(figure-bytes(item.src), format: format-of(item.src), alt: item.alt, width: width)
})

/// What the canvas `item` of the work field `key` shows (docs/specs/canvas.md), at the left of the column as every
/// writing area is: a plot as a figure draws it, or an image at its height. An image wider than the column at that
/// height, or a plot whose `width` is a length wider than the column, is reported, not just made smaller: the student
/// would get less room to draw than the author asked for.
#let canvas-area(item, key, theme, figure-bytes) = layout(region => align(left, if item.type == "plot" {
  let item = if "width" in item { item } else {
    (..item, width: theme.field.at("canvas-width", default: 0.6))
  }
  if type(item.width) == str { misfit-marker(key, "plot", size(item.width), region.width) }
  figure-image(item, theme, figure-bytes, key)
} else {
  let picture = image(
    figure-bytes(item.src),
    format: format-of(item.src),
    alt: item.alt,
    height: size(item.height),
  )
  misfit-marker(key, "image", measure(picture).width, region.width)
  picture
}))

/// "Figure n" and the caption: a numbered figure's `printed` form from the IR (composed in src/ir/references.ts, as a
/// reference to the figure prints it), the caption if there is one; none without either. `drawn` sets
/// the caption's nodes: `measurable` (text.typ) where the caption is only measured (widths.typ).
#let figure-caption(item, theme, drawn: inlines) = {
  let label = if "printed" in item { text(weight: "semibold", item.printed) }
  let caption = if "caption" in item { drawn(item.caption.children, theme) }
  if label == none and caption == none { return none }
  text(size: size(theme.size.caption), (label, caption).filter(part => part != none).join(h(0.6em)))
}

/// A figure with its caption below it, centred in the column. The block takes the column's full width: without it,
/// the alignment would only centre the caption under the image, in a box as wide as both.
#let figure-body(item, theme, figure-bytes, at) = block(width: 100%, align(center, {
  figure-image(item, theme, figure-bytes, at)
  let caption = figure-caption(item, theme)
  if "caption" in item { piece-marker(item.caption, caption) }
  if caption != none { block(above: size(theme.space.paragraph), caption) }
}))

/// A figure `item` (an item or a solution block) as one unit; `at` names it in the layout markers, `above` is the space
/// before it and `indent` its left inset.
#let figure-block(item, theme, at, figure-bytes, above, indent: 0pt) = unit(
  (block: at),
  above: above,
  pad(left: indent, figure-body(item, theme, figure-bytes, (block: at))),
)

/// A row of two or three figures (an item or a solution block) as one unit: the figures on one line at their bottom
/// edge, the captions below them in a second grid row. Each caption cell is marked as its figure's column.
#let figure-row(item, theme, at, figure-bytes, above, indent: 0pt) = {
  let figures = item.figures
  let captions = figures
    .enumerate()
    .map(((index, figure)) => block(width: 100%, {
      column-marker(at, index)
      let caption = figure-caption(figure, theme)
      if "caption" in figure { piece-marker(figure.caption, caption) }
      caption
    }))
  unit((block: at), above: above, pad(left: indent, grid(
    columns: (1fr,) * figures.len(),
    column-gutter: size(theme.space.block),
    row-gutter: size(theme.space.paragraph),
    align: (x, y) => center + if y == 0 { bottom } else { top },
    ..figures
      .enumerate()
      .map(((index, figure)) => figure-image(figure, theme, figure-bytes, (block: at, within: index))),
    ..captions,
  )))
}

/// A side block as one unit: its figure in a column of `ratio` of the width after the label gutter, on the side
/// `position` names, its items in the other column, each drawn by `draw-item(entry, index)` as in a problem. The
/// figure column starts after the gutter when it is on the left, so it lines up with the problem's content.
#let side-block(item, theme, at, figure-bytes, draw-item) = unit(
  (block: at),
  above: size(theme.space.part),
  layout(region => {
    let item = placed(item, at)
    let gutter = size(theme.space.label-gutter)
    let space = size(theme.space.block)
    let figure-width = item.ratio * (region.width - gutter)
    let figure = block(width: 100%, {
      column-marker(at, "figure")
      figure-body(item.figure, theme, figure-bytes, (block: at, within: "figure"))
    })
    let items = block(width: 100%, {
      column-marker(at, "items")
      for (index, entry) in item.items.enumerate() { draw-item(entry, index) }
    })
    if item.position == "left" {
      grid(
        columns: (gutter, figure-width, 1fr),
        column-gutter: (0pt, space),
        align: top,
        [], figure, items,
      )
    } else {
      grid(columns: (1fr, figure-width), column-gutter: space, align: top, items, figure)
    }
  }),
)
