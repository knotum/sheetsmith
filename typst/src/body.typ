// The body of a sheet: the lead, the given values and the problems with their items. Problem content is inset by
// the token space.label-gutter; part labels sit in that inset, problem headers start at the edge.
//
// Work fields, solutions and results are drawn by slice A6, and figures by slice B5; the CLI refuses a figure
// before Typst runs.

#import "tokens.typ": paint, rule, size
#import "text.typ": inline-text, not-implemented, text-blocks

/// "Given  Wavelength: 600 nm   Slit width: 0.1 mm": the given values of the document or of a problem.
#let given-row(given, ir, theme) = block(
  above: size(theme.space.block),
  [
    #text(weight: "semibold", ir.labels.given)
    #h(size(theme.space.paragraph))
    #given.map(entry => box[#inline-text(entry.label): #inline-text(entry.value)]).join(h(size(theme.space.block)))
  ],
)

/// A part: its label in the gutter, its prompt beside it. Starts on a new page in the variants of `page_break`.
#let part(item, mode, theme) = {
  if mode in item.page_break { pagebreak(weak: true) }
  block(
    above: size(theme.space.part),
    grid(
      columns: (size(theme.space.label-gutter), 1fr),
      text(size: size(theme.size.label), weight: "semibold", item.label + ")"), text-blocks(item.prompt),
    ),
  )
}

/// One item of a problem.
#let problem-item(item, mode, theme) = {
  let gutter = size(theme.space.label-gutter)
  if item.type == "text" {
    block(above: size(theme.space.block), pad(left: gutter, text-blocks(item.content)))
  } else if item.type == "heading" {
    // A heading introduces the parts after it: more space above it than below, so it sits closer to what follows.
    block(above: size(theme.space.part) + size(theme.space.paragraph), pad(left: gutter, heading(level: 3, inline-text(item.content))))
  } else if item.type == "break" {
    if mode in item.variants { pagebreak(weak: true) }
  } else if item.type == "part" {
    part(item, mode, theme)
  } else {
    not-implemented(item.type)
  }
}

/// "Problem 1 · Title" with the source right-aligned in muted text; no header in a document written with items.
#let problem-header(problem, ir, theme) = grid(
  columns: (1fr, auto),
  column-gutter: size(theme.space.block),
  align: (left + bottom, right + bottom),
  heading(level: 2)[
    #ir.labels.problem #problem.number#if "title" in problem [ · #text(weight: "regular", problem.title)]
  ],
  if "source" in problem {
    text(size: size(theme.size.small), fill: paint(theme.color.text-muted), problem.source)
  },
)

/// The lead, the document's given values and every problem; space and a hairline between problems.
#let body(ir, mode, theme) = {
  let meta = ir.meta
  if "lead" in meta {
    block(above: size(theme.space.block), text-blocks(meta.lead))
  }
  if "given" in meta { given-row(meta.given, ir, theme) }
  for (index, problem) in ir.problems.enumerate() {
    if index > 0 {
      block(
        above: size(theme.space.problem),
        below: size(theme.space.block),
        line(length: 100%, stroke: rule(theme.stroke.hairline, theme.color.line)),
      )
    } else {
      v(size(theme.space.problem), weak: true)
    }
    if not meta.shorthand { problem-header(problem, ir, theme) }
    if "given" in problem { pad(left: size(theme.space.label-gutter), given-row(problem.given, ir, theme)) }
    for item in problem.items { problem-item(item, mode, theme) }
  }
}
