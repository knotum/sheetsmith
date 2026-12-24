// Work fields (docs/specs/core.md, Work fields; docs/specs/lab.md, slices C1a to C2): writing lines, an empty box, dots,
// squares, a graph, rows for code, boxes to tick (choices.typ), a table to fill in (table.typ) and a canvas to draw on (figure.typ), each with an optional bold label. The geometry comes from tokens only:
// field.line-pitch, stroke.field, color.field-line and radius.box here, field.grid in ruled.typ. Documents never set
// any of it.
//
// A field that extends to the bottom margin (`fill`, slice C2) is its minimum height and whatever the page has left
// after it (`field-parts`); part.typ places the two and ends the page.

#import "tokens.typ": paint, rule, size
#import "text.typ": inline-text, measurable, not-implemented
#import "markers.typ": grid-marker, misfit-marker, piece-marker
#import "ruled.typ": cells, graph-area, ruled-area, ruled-rows
#import "figure.typ": canvas-area
#import "choices.typ": is-ticked, ticked-area
#import "table.typ": work-table

/// Page breaking (spec): a field up to this height is unbreakable; a taller one keeps only its first `kept` with
/// what comes before it and then breaks between writing lines, or anywhere in a box. Spec values, not tokens.
#let unbreakable-max = 120mm
#let kept = 30mm

/// The least height of a `fill` field, without a label above it; rows and cells round it up to whole ones.
#let fill-minimum = 40mm

/// Whether `field` extends to the bottom margin.
#let is-fill(field) = field.at(field.type, default: none) == "fill"

/// The rows of `pitch` in the minimum of a `fill` field; a hair for a pitch that divides it evenly but for rounding.
#let fill-rows(pitch) = calc.max(1, calc.ceil(fill-minimum / pitch - 0.0001))

/// The rows of `pitch` that fit in the rest of the page below that minimum, perhaps none.
#let rest-rows(height, pitch) = cells(height, pitch, least: 0)

/// A label of `lines` wider than this share of the column is set above the first line instead of on it.
#let inline-share = 1 / 2

/// The bold lead-in of a field, if it has one.
#let field-label(field, theme) = if "label" in field { text(weight: "bold", inline-text(field.label, theme)) }

/// The label of `field` on its own above it, as a box always has it.
#let label-above(field, theme) = if "label" in field {
  piece-marker(field.label, text(weight: "bold", measurable(field.label.children, theme)))
  block(below: size(theme.space.paragraph) / 2, field-label(field, theme))
}

/// One writing line at the bottom of a row one pitch high. A short label sits on the line at its start, the line runs
/// on after it; text rests on the line with its descenders below, as handwriting would. A row never breaks, so a page
/// break in a tall field falls between two rows and every line keeps its pitch.
#let line-row(pitch, stroke, label) = block(
  breakable: false,
  height: pitch,
  width: 100%,
  above: 0pt,
  below: 0pt,
  align(bottom, if label == none {
    line(length: 100%, stroke: stroke)
  } else {
    grid(columns: (auto, 1fr), column-gutter: 0.4em, align: bottom, label, line(length: 100%, stroke: stroke))
  }),
)

/// How far printed code and the row numbers stand above their writing line, so no descender touches it.
#let code-lift = 1.5pt

/// How many of `rows` rows, one `pitch` high each, belong to the field's unbreakable unit.
#let kept-rows(rows, pitch) = if rows * pitch <= unbreakable-max { rows } else {
  calc.min(rows, calc.max(1, calc.floor(kept / pitch)))
}

/// A line of printed code, never wrapped: a box as wide as the line, with a hair for Typst's rounding. In a box of
/// automatic width, or none, a line wider than its room would wrap at its spaces. Needs a context.
#let code-line(source) = box(width: measure(raw(source)).width + 0.01pt, raw(source))

/// The marker of the widest line of `starter` when it is wider than `room`. Needs a context.
#let starter-misfit(starter, room, key) = {
  let widths = starter.map(source => measure(raw(source)).width)
  let widest = calc.max(..widths)
  misfit-marker(key, "starter", widest, room, nth: widths.position(width => width == widest) + 1)
}

/// The starter of a code field alone, as compact prints it: plain lines without rows or numbers.
#let starter-block(field, key, theme) = layout(region => {
  starter-misfit(field.starter, region.width, key)
  raw(field.starter.join("\n"), block: true)
})

/// The rows of a code field in a column `width` wide: a number, then a writing line, on which the starter's line of
/// that row stands. Needs a context.
#let code-rows(field, key, theme, width) = {
  let starter = field.at("starter", default: ())
  let number(value) = text(
    font: theme.font.mono,
    size: size(theme.size.small),
    fill: paint(theme.color.text-muted),
    str(value),
  )
  let numbers = measure(number(field.code)).width
  let gutter = size(theme.space.paragraph)
  let stroke = rule(theme.stroke.field, theme.color.field-line)
  let row(index) = block(
    breakable: false,
    height: size(theme.field.line-pitch),
    width: 100%,
    above: 0pt,
    below: 0pt,
    align(bottom, grid(
      columns: (numbers, 1fr),
      column-gutter: gutter,
      align: (right + bottom, left + bottom),
      pad(bottom: code-lift, number(index + 1)),
      {
        if index == 0 and starter.len() > 0 { starter-misfit(starter, width - numbers - gutter, key) }
        if index < starter.len() { place(bottom + left, dy: -code-lift, code-line(starter.at(index))) }
        line(length: 100%, stroke: stroke)
      },
    )),
  )
  range(field.code).map(row)
}

/// Writing lines as `field-parts` returns them: `count` rows in the head, the others in the tail.
#let line-parts(field, key, theme) = {
  let stroke = rule(theme.stroke.field, theme.color.field-line)
  let label = field-label(field, theme)
  let pitch = size(theme.field.line-pitch)
  let row = line-row(pitch, stroke, none)
  let fill = is-fill(field)
  let count = if fill { fill-rows(pitch) } else { kept-rows(field.lines, pitch) }
  // A short label sits on the first line; a longer one would wrap inside a row one pitch high and run up over the
  // prompt, so it goes above the lines. The column's width decides, so the head is laid out in it.
  let head = layout(region => {
    let on-line = label != none and measure(label).width <= region.width * inline-share
    if not on-line { label-above(field, theme) }
    block(width: 100%, {
      if fill { place(top + left, grid-marker(key, "start")) }
      stack(line-row(pitch, stroke, if on-line { label }), ..(row,) * (count - 1))
    })
  })
  let tail = if fill {
    layout(region => {
      let rows = rest-rows(region.height, pitch)
      block(width: 100%, height: rows * pitch, {
        stack(..(row,) * rows)
        place(bottom + right, grid-marker(key, "end"))
      })
    })
  } else if count < field.lines { ((row,) * (field.lines - count)).join() }
  (head, tail)
}

/// A box as `field-parts` returns it. A tall one and one of size `fill` are drawn in two pieces that meet without a
/// gap: the top, open at the bottom, never breaks and stays with the unit; the rest is open at the top. The rest of a
/// tall box may break across pages, each of its pieces closed at the bottom; that of a `fill` box ends the page.
#let box-parts(field, key, theme) = {
  let stroke = rule(theme.stroke.field, theme.color.field-line)
  let radius = size(theme.radius.box)
  let above = label-above(field, theme)
  let fill = is-fill(field)
  if not fill and size(field.box) <= unbreakable-max {
    return ({ above; block(width: 100%, height: size(field.box), stroke: stroke, radius: radius) }, none)
  }
  let head = block(
    breakable: false,
    width: 100%,
    height: if fill { fill-minimum } else { kept },
    below: 0pt,
    stroke: (top: stroke, left: stroke, right: stroke),
    radius: (top-left: radius, top-right: radius),
    if fill { place(top + left, grid-marker(key, "start")) },
  )
  let tail = block(
    breakable: not fill,
    width: 100%,
    height: if fill { 100% } else { size(field.box) - kept },
    above: 0pt,
    stroke: (left: stroke, right: stroke, bottom: stroke),
    radius: (bottom-left: radius, bottom-right: radius),
    if fill { place(bottom + right, grid-marker(key, "end")) },
  )
  ({ above; head }, tail)
}

/// Dots or squares as `field-parts` returns them, in whole rows of cells.
#let ruled-parts(field, key, theme) = {
  let pitch = size(theme.field.grid)
  let fill = is-fill(field)
  let rows = if fill { fill-rows(pitch) } else { cells(size(field.at(field.type)), pitch) }
  let count = if fill { rows } else { kept-rows(rows, pitch) }
  let whole = not fill and count == rows
  let head = {
    label-above(field, theme)
    ruled-area(field.type, count, key, theme, ends: whole)
  }
  let tail = if fill {
    layout(region => ruled-area(field.type, rest-rows(region.height, pitch), key, theme, starts: false))
  } else if not whole { ruled-rows(field.type, rows - count, key, theme) }
  (head, tail)
}

/// A field as `(head, tail)`: the head is what belongs to the field's unbreakable unit, the tail (`none` for a field
/// up to `unbreakable-max`) follows it and breaks freely. The tail of a `fill` field is never none: set in a block as
/// high as the rest of the page (part.typ), it continues the field as far as whole rows, or the box, go. `key` names
/// the field in its layout markers (markers.typ); `labels` are the locale's strings; `figure-bytes` reads the image of a
/// canvas (figure.typ), which only write draws.
#let field-parts(field, key, labels, theme, figure-bytes: none) = {
  if field.type == "lines" {
    line-parts(field, key, theme)
  } else if field.type == "box" {
    box-parts(field, key, theme)
  } else if field.type == "dots" or field.type == "squares" {
    ruled-parts(field, key, theme)
  } else if field.type == "graph" {
    ({ label-above(field, theme); graph-area(field, key, theme) }, none)
  } else if field.type == "canvas" {
    ({ label-above(field, theme); canvas-area(field.canvas, key, theme, figure-bytes) }, none)
  } else if field.type == "code" {
    let count = kept-rows(field.code, size(theme.field.line-pitch))
    let rows(start, end) = layout(region => stack(..code-rows(field, key, theme, region.width).slice(start, end)))
    let tail = layout(region => code-rows(field, key, theme, region.width).slice(count).join())
    ({ label-above(field, theme); rows(0, count) }, if count < field.code { tail })
  } else if field.type == "table" {
    ({ label-above(field, theme); work-table(field, theme, key) }, none)
  } else if is-ticked(field) {
    ({ label-above(field, theme); ticked-area(field, key, labels, theme) }, none)
  } else {
    not-implemented(field.type)
  }
}
