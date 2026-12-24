// Work fields (docs/specs/core.md, Work fields; docs/specs/lab.md, slice C1a): writing lines, an empty box, dots,
// squares, a graph and rows for code, each with an optional bold label. The geometry comes from tokens only:
// field.line-pitch, stroke.field, color.field-line and radius.box here, field.grid in ruled.typ. Documents never set
// any of it.
//
// A field that extends to the bottom margin (`fill`) comes with slice C2; the CLI refuses it before Typst runs.

#import "tokens.typ": paint, rule, size
#import "text.typ": inline-text, measurable, not-implemented
#import "markers.typ": misfit-marker, piece-marker
#import "ruled.typ": cells, graph-area, ruled-area, ruled-rows

/// Page breaking (spec): a field up to this height is unbreakable; a taller one keeps only its first `kept` with
/// what comes before it and then breaks between writing lines, or anywhere in a box. Spec values, not tokens.
#let unbreakable-max = 120mm
#let kept = 30mm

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
  misfit-marker(key, "starter", widest, room, line: widths.position(width => width == widest) + 1)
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

/// A field as `(head, tail)`: the head is what belongs to the field's unbreakable unit, the tail (`none` for a field
/// up to `unbreakable-max`) follows it and breaks freely. `key` names the field in its layout markers (markers.typ).
#let field-parts(field, key, theme) = {
  let stroke = rule(theme.stroke.field, theme.color.field-line)
  let label = field-label(field, theme)
  if field.type == "lines" {
    if field.lines == "fill" { not-implemented("lines: fill") }
    let pitch = size(theme.field.line-pitch)
    let rows = (line-row(pitch, stroke, none),) * field.lines
    let count = kept-rows(field.lines, pitch)
    // A short label sits on the first line; a longer one would wrap inside a row one pitch high and run up over the
    // prompt, so it goes above the lines. The column's width decides, so the head is laid out in it.
    let head = layout(region => {
      if label != none and measure(label).width <= region.width * inline-share {
        stack(line-row(pitch, stroke, label), ..rows.slice(1, count))
      } else {
        label-above(field, theme)
        stack(..rows.slice(0, count))
      }
    })
    (head, if count < field.lines { rows.slice(count).join() })
  } else if field.type == "box" {
    if field.box == "fill" { not-implemented("box: fill") }
    let height = size(field.box)
    let radius = size(theme.radius.box)
    let above = label-above(field, theme)
    if height <= unbreakable-max {
      return ({ above; block(width: 100%, height: height, stroke: stroke, radius: radius) }, none)
    }
    // A tall box is drawn in two pieces that meet without a gap: its top, open at the bottom, never breaks and stays
    // with the unit; the rest, open at the top, may break across pages, and each of its pieces is closed at the bottom.
    let head = block(
      breakable: false,
      width: 100%,
      height: kept,
      below: 0pt,
      stroke: (top: stroke, left: stroke, right: stroke),
      radius: (top-left: radius, top-right: radius),
    )
    let tail = block(
      breakable: true,
      width: 100%,
      height: height - kept,
      above: 0pt,
      stroke: (left: stroke, right: stroke, bottom: stroke),
      radius: (bottom-left: radius, bottom-right: radius),
    )
    ({ above; head }, tail)
  } else if field.type == "dots" or field.type == "squares" {
    let height = field.at(field.type)
    if height == "fill" { not-implemented(field.type + ": fill") }
    let pitch = size(theme.field.grid)
    let rows = cells(size(height), pitch)
    let count = kept-rows(rows, pitch)
    let whole = count == rows
    let head = {
      label-above(field, theme)
      ruled-area(field.type, count, key, theme, ends: whole)
    }
    (head, if not whole { ruled-rows(field.type, rows - count, key, theme) })
  } else if field.type == "graph" {
    ({ label-above(field, theme); graph-area(field, key, theme) }, none)
  } else if field.type == "code" {
    let count = kept-rows(field.code, size(theme.field.line-pitch))
    let rows(start, end) = layout(region => stack(..code-rows(field, key, theme, region.width).slice(start, end)))
    let tail = layout(region => code-rows(field, key, theme, region.width).slice(count).join())
    ({ label-above(field, theme); rows(0, count) }, if count < field.code { tail })
  } else {
    not-implemented(field.type)
  }
}
