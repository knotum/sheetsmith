// Work fields (docs/specs/core.md, Work fields): writing lines and an empty box, each with an optional bold label.
// The geometry comes from tokens only: field.line-pitch, stroke.field, color.field-line and radius.box. Documents
// never set any of it.
//
// A field that extends to the bottom margin (`fill`) comes with slice C2; the CLI refuses it before Typst runs.

#import "tokens.typ": rule, size
#import "text.typ": inline-text, not-implemented

/// Page breaking (spec): a field up to this height is unbreakable; a taller one keeps only its first `kept` with
/// what comes before it and then breaks between writing lines, or anywhere in a box. Spec values, not tokens.
#let unbreakable-max = 120mm
#let kept = 30mm

/// A label of `lines` wider than this share of the column is set above the first line instead of on it.
#let inline-share = 1 / 2

/// The bold lead-in of a field, if it has one.
#let field-label(field, theme) = if "label" in field { text(weight: "bold", inline-text(field.label, theme)) }

/// A label on its own above a field, as a box always has it.
#let label-above(label, theme) = if label != none { block(below: size(theme.space.paragraph) / 2, label) }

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

/// A field as `(head, tail)`: the head is what belongs to the field's unbreakable unit, the tail (`none` for a field
/// up to `unbreakable-max`) follows it and breaks freely.
#let field-parts(field, theme) = {
  let stroke = rule(theme.stroke.field, theme.color.field-line)
  let label = field-label(field, theme)
  if field.type == "lines" {
    if field.lines == "fill" { not-implemented("lines: fill") }
    let pitch = size(theme.field.line-pitch)
    let rows = (line-row(pitch, stroke, none),) * field.lines
    let tall = field.lines * pitch > unbreakable-max
    let count = if tall { calc.max(1, calc.floor(kept / pitch)) } else { field.lines }
    // A short label sits on the first line; a longer one would wrap inside a row one pitch high and run up over the
    // prompt, so it goes above the lines. The column's width decides, so the head is laid out in it.
    let head = layout(region => {
      if label != none and measure(label).width <= region.width * inline-share {
        stack(line-row(pitch, stroke, label), ..rows.slice(1, count))
      } else {
        label-above(label, theme)
        stack(..rows.slice(0, count))
      }
    })
    (head, if tall { rows.slice(count).join() })
  } else if field.type == "box" {
    if field.box == "fill" { not-implemented("box: fill") }
    let height = size(field.box)
    let radius = size(theme.radius.box)
    let above = label-above(label, theme)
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
  } else {
    not-implemented(field.type)
  }
}
