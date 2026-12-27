// Ruled areas (docs/specs/lab.md, slice C1a, L-01 to L-03): dots, squares and the graph share one grid of whole cells
// of field.grid, left-aligned in their column. Squares draw every grid line, dots every intersection, both with the
// border. All strokes come from tokens: stroke.field in color.field-line for the grid, stroke.rule in color.text for the
// axes, so the axes stand out from the grid also in a grey print.
//
// Everything here is a shape, which Typst marks as an artifact in the tagged PDF, but the axis labels, which are text.

#import "tokens.typ": paint, rule, size
#import "text.typ": inline-text
#import "markers.typ": grid-marker, misfit-marker

/// Whole cells of `pitch` in `extent`, at least `least`; a hair for lengths that divide evenly but for rounding.
#let cells(extent, pitch, least: 1) = calc.max(least, calc.floor(extent / pitch + 0.0001))

/// Plot grids have their own pitch and paint, but the same dots at every intersection.
#let dotted-line(width, pitch, thickness, colour) = {
  let dash = 0.01pt
  line(length: width + dash, stroke: (
    paint: colour,
    thickness: 3 * thickness,
    cap: "round",
    dash: (array: (dash, pitch - dash), phase: 0pt),
  ))
}

/// One horizontal grid line of `kind` (dots or squares), `width` long. A row of dots is a dashed line with round ends
/// and dashes of almost no length, one shape instead of one per dot; the line is a hair longer for the last dot.
#let grid-line(kind, width, theme) = {
  let thickness = size(theme.stroke.field)
  let colour = paint(theme.color.field-line)
  if kind == "squares" {
    return line(length: width, stroke: (paint: colour, thickness: thickness, cap: "square"))
  }
  dotted-line(width, size(theme.field.grid), thickness, colour)
}

/// The vertical grid lines of squares, `height` long; dots have none.
#let verticals(kind, columns, height, theme) = if kind == "squares" {
  let stroke = (paint: paint(theme.color.field-line), thickness: size(theme.stroke.field), cap: "square")
  for column in range(columns + 1) {
    place(top + left, dx: column * size(theme.field.grid), line(angle: 90deg, length: height, stroke: stroke))
  }
}

/// `rows` rows of the grid `kind` as one unbreakable block, `over` drawn on it: a function of the number of columns.
/// `ends` is false when more rows follow it (`ruled-rows`, or the rest of a `fill` field), `starts` when it continues an
/// area above it; without rows it is only that area's end marker.
#let ruled-area(kind, rows, key, theme, starts: true, ends: true, least: 1, over: none) = layout(region => {
  let pitch = size(theme.field.grid)
  let columns = cells(region.width, pitch, least: least)
  let (width, height) = (columns * pitch, rows * pitch)
  block(breakable: false, width: width, height: height, {
    if starts {
      misfit-marker(key, "grid", width, region.width)
      place(top + left, grid-marker(key, "start"))
    }
    if ends { place(bottom + right, grid-marker(key, "end")) }
    if rows > 0 { verticals(kind, columns, height, theme) }
    // The area above has drawn the line the two share: drawn twice, it would look darker than the others.
    for row in range(if starts { 0 } else { 1 }, rows + 1) {
      place(top + left, dy: row * pitch, grid-line(kind, width, theme))
    }
    if over != none { over(columns) }
  })
})

/// `rows` further rows of the grid `kind`, which break between two rows. Each row draws the line below it; a repeated
/// header without a height draws the line above the first row of every page, so each piece is closed on all sides.
#let ruled-rows(kind, rows, key, theme) = layout(region => {
  let pitch = size(theme.field.grid)
  let columns = cells(region.width, pitch)
  let width = columns * pitch
  let edge(y) = place(top + left, dy: y, grid-line(kind, width, theme))
  let row(index) = {
    verticals(kind, columns, pitch, theme)
    edge(pitch)
    if index == rows - 1 { place(bottom + right, grid-marker(key, "end")) }
  }
  grid(
    columns: width,
    rows: (0pt,) + (pitch,) * rows,
    grid.header(repeat: true, edge(0pt)),
    ..range(rows).map(row),
  )
})

/// The arrow head of an axis, relative to the stroke of the axis: its length and half its width.
#let arrow = (length: 7, half: 2.5)

/// A tick's length on either side of its axis, as a share of a cell.
#let tick-share = 0.15

/// The space between an axis with its ticks and a label, and between a label and the edge of the grid; half of it below
/// the label of x, so one line of size.small fits the one cell below the axis with the origin at the bottom left.
#let label-gap = 2pt

/// The axes of a graph over its grid of `columns` × `rows` cells: arrows to the right and to the top edge, ticks on
/// every grid line inside the grid but the one the other axis lies on, and the labels at the arrows, inside the grid.
/// The label of y stands right of its arrow; the label of x below its arrow, or above it when it is too tall for the
/// cells below, as a fraction is with the origin at the bottom left. The labels stand on white, so no grid line runs
/// through them. One that finds no room is reported (`misfit-marker`): it would run over the axes or out of the grid.
#let axes(field, columns, rows, key, theme) = {
  let pitch = size(theme.field.grid)
  let (width, height) = (columns * pitch, rows * pitch)
  // The grid lines of the axes, counted from the left and from the bottom.
  let (column, row) = if field.origin == "center" { (calc.floor(columns / 2), calc.floor(rows / 2)) } else { (1, 1) }
  let (x, y) = (column * pitch, height - row * pitch)
  let thickness = size(theme.stroke.rule)
  let ink = paint(theme.color.text)
  let stroke = thickness + ink
  let tick = if field.ticks { pitch * tick-share } else { 0pt }
  let (length, half) = (arrow.length * thickness, arrow.half * thickness)

  place(top + left, dx: x, dy: y, grid-marker(key, "origin"))
  place(top + left, line(start: (0pt, y), end: (width - length, y), stroke: stroke))
  place(top + left, line(start: (x, height), end: (x, length), stroke: stroke))
  place(top + left, polygon(fill: ink, (width, y), (width - length, y - half), (width - length, y + half)))
  place(top + left, polygon(fill: ink, (x, 0pt), (x - half, length), (x + half, length)))
  if field.ticks {
    for at in range(1, columns).filter(at => at != column).map(at => at * pitch) {
      place(top + left, line(start: (at, y - tick), end: (at, y + tick), stroke: stroke))
    }
    for at in range(1, rows).filter(at => at != rows - row).map(at => at * pitch) {
      place(top + left, line(start: (x - tick, at), end: (x + tick, at), stroke: stroke))
    }
  }

  // A label is one line: its box is as wide as the line, with a hair for Typst's rounding. Without leading, a formula
  // is as high as it looks: Typst lets a tall one, such as a fraction, run into the leading around its line (verified).
  let label(axis) = if axis in field {
    let body = {
      set par(leading: 0pt)
      text(size: size(theme.size.small), inline-text(field.at(axis), theme, boxed: true))
    }
    let (width, height) = measure(body)
    (width: width, height: height, body: box(width: width + 0.01pt, fill: white, outset: label-gap / 4, body))
  }
  let clear = calc.max(tick, half) + label-gap
  // What the labels may take: right of the y axis, above and below the x axis.
  let right = width - x - clear - label-gap
  let (above, below) = (y - clear - label-gap, height - y - clear - label-gap / 2)
  let y-label = label("y")
  if y-label != none {
    misfit-marker(key, "y", y-label.width, right)
    misfit-marker(key, "y", y-label.height, above, side: "height")
    place(top + left, dx: x + clear, dy: label-gap, y-label.body)
    above -= y-label.height + label-gap
  }
  let x-label = label("x")
  if x-label != none {
    misfit-marker(key, "x", x-label.width, right)
    let under = x-label.height <= below or below >= above
    misfit-marker(key, "x", x-label.height, if under { below } else { above }, side: "height")
    place(
      top + left,
      dx: width - label-gap - x-label.width,
      dy: if under { y + clear } else { y - clear - x-label.height },
      x-label.body,
    )
  }
}

/// The grid of a graph with its axes, at least two cells wide and high, so each axis has an arm to either side. One
/// unbreakable block, however tall: a plot in two pieces is of no use.
#let graph-area(field, key, theme) = {
  let rows = cells(size(field.graph), size(theme.field.grid), least: 2)
  let dots = "ruling" not in field and theme.figure.at("grid-style", default: "lines") == "dots"
  let kind = if dots { "dots" } else { "squares" }
  ruled-area(kind, rows, key, theme, least: 2, over: columns => axes(field, columns, rows, key, theme))
}
