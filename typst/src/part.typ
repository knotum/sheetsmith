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

#import "tokens.typ": paint, rule, size
#import "text.typ": inline-text, not-implemented, text-blocks
#import "fields.typ": field-parts
#import "markers.typ": unit

/// "a)" in the gutter, `body` beside it.
#let labelled(item, theme, body) = grid(
  columns: (size(theme.space.label-gutter), 1fr),
  text(size: size(theme.size.label), weight: "semibold", item.label + ")"), body,
)

/// `body` in the column beside the gutter.
#let in-column(theme, body) = pad(left: size(theme.space.label-gutter), body)

/// The result line: token highlight.weight, highlight.color and, with highlight.underline, underlined.
#let highlighted(theme, body) = {
  let marked = text(weight: theme.highlight.weight, fill: paint(theme.highlight.color), body)
  if theme.highlight.underline { underline(marked) } else { marked }
}

/// write: the prompt with the first field is one unbreakable unit (for a field taller than 120 mm only its first
/// 30 mm), every further field up to 120 mm another (spec: Page breaking). A part without work is its prompt only.
#let write-part(item, theme) = {
  let fields = item.work
  let space = size(theme.space.paragraph)
  if fields.len() == 0 {
    block(above: size(theme.space.part), labelled(item, theme, text-blocks(item.prompt)))
    return
  }
  for (index, field) in fields.enumerate() {
    let (head, tail) = field-parts(field, theme)
    let key = (part: item.id, field: index)
    let below = if tail == none { auto } else { 0pt }
    if index == 0 {
      unit(key, above: size(theme.space.part), below: below, {
        labelled(item, theme, text-blocks(item.prompt))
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

/// One block of a worked solution. Its headings are one level below the problem's own (level 3).
#let solution-block(entry) = {
  if entry.type == "text" {
    text-blocks(entry.content)
  } else if entry.type == "heading" {
    heading(level: 4, inline-text(entry.content))
  } else {
    not-implemented(entry.type)
  }
}

/// solution: the solution is printed once where the part's first field would be, or after the prompt when it has
/// none (spec: Solution placement); in phase A every field follows the prompt, so both places are the same. The
/// result follows it. A rule in the accent colour at the left sets them apart from the prompt; the prompt keeps
/// to the start of its solution across a page break.
#let solution-part(item, theme) = {
  let solution = item.at("solution", default: ())
  let shown = solution.len() > 0 or "result" in item
  block(above: size(theme.space.part), sticky: shown, labelled(item, theme, text-blocks(item.prompt)))
  if not shown { return }
  block(
    above: size(theme.space.paragraph),
    in-column(theme, block(
      width: 100%,
      stroke: (left: rule(theme.stroke.rule, theme.color.accent)),
      inset: (left: size(theme.space.paragraph)),
      {
        for entry in solution { solution-block(entry) }
        if "result" in item { par(highlighted(theme, inline-text(item.result))) }
      },
    )),
  )
}

/// A part in `mode` (write, compact or solution); it starts on a new page in the variants of its `page_break`.
#let part(item, mode, theme) = {
  if mode in item.page_break { pagebreak(weak: true) }
  if mode == "write" {
    write-part(item, theme)
  } else if mode == "solution" {
    solution-part(item, theme)
  } else {
    block(above: size(theme.space.part), labelled(item, theme, text-blocks(item.prompt)))
  }
}
