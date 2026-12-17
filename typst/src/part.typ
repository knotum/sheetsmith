// A part in write, compact and solution (docs/specs/core.md, Part fields, Output variants, Page breaking); the key
// lists parts in key.typ. What a variant shows follows the spec's table:
//
// - write: the prompt and the work fields with their labels;
// - compact: the prompt only;
// - solution: the prompt, then the solution and the result, highlighted;
// - answer, hints and mistakes: in no variant.
//
// write and compact read the student form of the IR (E-07), which holds no solution or result at all, so nothing
// here decides whether an answer is printed in a student variant: the data has none.
//
// The part label sits in the gutter (space.label-gutter) beside the prompt; fields, solution and result sit in the
// column beside the gutter.

#import "tokens.typ": rule, size
#import "text.typ": inline-text, not-implemented, sub-heading, text-blocks
#import "fields.typ": field-parts
#import "gaps.typ": highlighted
#import "markers.typ": unit
#import "table.typ": table-with-caption
#import "note.typ": note-block
#import "figure.typ": figure-block, figure-row

/// A part's label beside its prompt, in the locale's form (`part` in locales/<lang>.yaml): "{label})" prints "a)". The
/// CLI checked that the form holds {label} once. A reference to the part and the key print the part's `ref_text`
/// instead ("1 a)"), composed in src/ir/references.ts.
#let part-label(item, ir) = ir.labels.part.replace("{label}", item.label)

/// The prompt with "a)" in the gutter beside its first line. A prompt that starts with a paragraph gets the label at
/// the start of that paragraph, moved back into the gutter, so the label sits on the first line's baseline even when
/// the line is taller than the text, as one with a math gap's slot or a fraction is (decided in slice B2: in a grid
/// cell of its own, the label stayed at the top of such a line). Any other prompt has the label beside its top.
#let labelled(item, ir, theme) = {
  let gutter = size(theme.space.label-gutter)
  let label = box(width: gutter, text(size: size(theme.size.label), weight: "semibold", part-label(item, ir)))
  if item.prompt.children.first().type == "paragraph" {
    // Full width, as the grid column was: display math is centred on the column, not on the prompt's text.
    block(width: 100%, pad(left: gutter, text-blocks(item.prompt, theme, lead: h(-gutter) + label)))
  } else {
    grid(columns: (gutter, 1fr), label, text-blocks(item.prompt, theme))
  }
}

/// `body` in the column beside the gutter.
#let in-column(theme, body) = pad(left: size(theme.space.label-gutter), body)

/// write: the prompt with the first field is one unbreakable unit (for a field taller than 120 mm only its first
/// 30 mm), every further field up to 120 mm another (spec: Page breaking). A part without work is its prompt only.
#let write-part(item, ir, theme) = {
  let fields = item.work
  let space = size(theme.space.paragraph)
  if fields.len() == 0 {
    block(above: size(theme.space.part), labelled(item, ir, theme))
    return
  }
  for (index, field) in fields.enumerate() {
    let (head, tail) = field-parts(field, theme)
    let key = (part: item.id, field: index)
    let below = if tail == none { auto } else { 0pt }
    if index == 0 {
      unit(key, above: size(theme.space.part), below: below, {
        labelled(item, ir, theme)
        block(above: space, in-column(theme, head))
      })
    } else if tail == none {
      unit(key, above: space, in-column(theme, head))
    } else {
      // A tall further field is no unit: it breaks anyway, and its first 30 mm need not stay with what comes before
      // it. Its label and its first 30 mm still keep together, so the field never starts with a label alone.
      block(breakable: false, above: space, below: 0pt, in-column(theme, head))
    }
    if tail != none { block(above: 0pt, in-column(theme, tail)) }
  }
}

/// One block of a worked solution. Its headings are at `level` of the outline (body.typ, `levels-after`). `at` is its
/// place in the IR, the part's place with the block's index after it, which names the layout markers of a table, a
/// note, a figure or a figure row; `figure-bytes` reads a staged figure (figure.typ).
#let solution-block(entry, ir, theme, at, figure-bytes, level) = {
  let space = size(theme.space.paragraph)
  if entry.type == "text" {
    text-blocks(entry.content, theme)
  } else if entry.type == "heading" {
    sub-heading(level, entry.content, theme)
  } else if entry.type == "table" {
    table-with-caption(entry, ir, theme, at, space)
  } else if entry.type == "note" {
    note-block(entry, ir, theme, at, space)
  } else if entry.type == "figure" {
    figure-block(entry, ir, theme, at, figure-bytes, space)
  } else if entry.type == "figures" {
    figure-row(entry, ir, theme, at, figure-bytes, space)
  } else {
    not-implemented(entry.type)
  }
}

/// solution: the solution is printed once where the part's first field would be, or after the prompt when it has
/// none (spec: Solution placement); in phase A every field follows the prompt, so both places are the same. The
/// result follows it. A rule in the accent colour at the left sets them apart from the prompt; the prompt keeps
/// to the start of its solution across a page break.
#let solution-part(item, ir, theme, at, figure-bytes, level) = {
  let solution = item.at("solution", default: ())
  let shown = solution.len() > 0 or "result" in item
  block(above: size(theme.space.part), sticky: shown, labelled(item, ir, theme))
  if not shown { return }
  block(
    above: size(theme.space.paragraph),
    in-column(theme, block(
      width: 100%,
      stroke: (left: rule(theme.stroke.rule, theme.color.accent)),
      inset: (left: size(theme.space.paragraph)),
      {
        for (index, entry) in solution.enumerate() {
          solution-block(entry, ir, theme, at + (index,), figure-bytes, level)
        }
        if "result" in item { par(highlighted(theme, inline-text(item.result, theme))) }
      },
    )),
  )
}

/// A part in `mode` (write, compact or solution); it starts on a new page in the variants of its `page_break`. `at` is
/// its place in the IR (body.typ); `figure-bytes` reads the figures of its solution, whose headings are at `level`.
#let part(item, ir, mode, theme, at, figure-bytes, level) = {
  if mode in item.page_break { pagebreak(weak: true) }
  if mode == "write" {
    write-part(item, ir, theme)
  } else if mode == "solution" {
    solution-part(item, ir, theme, at, figure-bytes, level)
  } else {
    block(above: size(theme.space.part), labelled(item, ir, theme))
  }
}
