// The body of a sheet in write, compact and solution: the lead, the given values and the problems with their items.
// Problem content is inset by the token space.label-gutter; part labels sit in that inset, problem headers start at
// the edge. The key has no body (key.typ).
//
// Tables and notes (slice B4) are drawn by table.typ and note.typ, figures, figure rows and side blocks (slice B5) by
// figure.typ. Each item gets its place in the IR, `(problem index, item index)`, which names its layout markers
// (markers.typ), so the CLI can report a block that does not fit at its place in the document. A side block's items
// are drawn as a problem's are, in their column, each with its index among them after the block's place.

#import "tokens.typ": paint, rule, size
#import "text.typ": inline-text, not-implemented, sub-heading, text-blocks
#import "part.typ": part
#import "table.typ": table-with-caption
#import "note.typ": note-block
#import "figure.typ": figure-block, figure-row, side-block

/// "Given  Wavelength: 600 nm   Slit width: 0.1 mm": the given values of the document or of a problem, indented by
/// `indent`. Like every block that introduces what follows, it is sticky: it moves to the next page with the next
/// block instead of staying alone at the foot of a page (spec: Page breaking).
#let given-row(given, ir, theme, indent: 0pt) = block(
  above: size(theme.space.block),
  sticky: true,
  pad(left: indent, [
    #text(weight: "semibold", ir.labels.given)
    #h(size(theme.space.paragraph))
    #given.map(entry => box[#inline-text(entry.label, theme, boxed: true): #inline-text(entry.value, theme, boxed: true)]).join(h(size(theme.space.block)))
  ]),
)

/// A text item at most this share of the text area high keeps to the block after it (`context-text`).
#let sticky-share = 1 / 6

/// A text item: the context of the parts after it. A short one is sticky like a heading, so it moves to the next page
/// with the part it introduces instead of staying alone at the foot of a page. A long one is not: a sticky block moves
/// as a whole, so a long text would leave most of a page blank and drag the headers before it along, where the spec
/// wants long text to break between lines (Page breaking). Its height is measured at the width of the text area.
#let context-text(item, theme) = context {
  let body = pad(left: size(theme.space.label-gutter), text-blocks(item.content, theme))
  let margin = theme.page.margin
  let width = page.width - size(margin.left) - size(margin.right)
  let area = page.height - size(margin.top) - size(margin.bottom)
  let short = measure(width: width, body).height <= area * sticky-share
  // Full width: without it, display math in a text item was centred over the width of the item's text rather than
  // over the column, as it is in prompts and solutions (seen in the review pages of slice B1).
  block(width: 100%, above: size(theme.space.block), sticky: short, body)
}

/// The outline levels of the headings in a problem after `items` (slice B6; PDF/UA-1 lets no level be skipped, so a
/// heading is one level below the heading it belongs to): a heading item stays at `levels.item`, one below the
/// problem's header; a solution's headings are one below the last heading before their part - the heading item once
/// one came before it (also in a side block's column), the problem's header until then.
#let levels-after(levels, items) = {
  let heading-in(item) = (
    item.type == "heading" or (item.type == "side" and item.items.any(entry => entry.type == "heading"))
  )
  if items.any(heading-in) { (item: levels.item, solution: levels.item + 1) } else { levels }
}

/// One item of a problem, or of a side block's column; `at` is its place in the IR, `(problem index, item index)`,
/// with its index among the side block's items after them; `figure-bytes` reads a staged figure (figure.typ);
/// `levels` are the outline levels of headings at its place (`levels-after`).
#let problem-item(item, ir, mode, theme, at, figure-bytes, levels) = {
  let gutter = size(theme.space.label-gutter)
  if item.type == "text" {
    context-text(item, theme)
  } else if item.type == "heading" {
    // A heading introduces the parts after it: more space above it than below, so it sits closer to what follows.
    // The heading's own stickiness ends at the pad around it, so the wrapping block carries it.
    block(
      above: size(theme.space.part) + size(theme.space.paragraph),
      sticky: true,
      pad(left: gutter, sub-heading(levels.item, item.content, theme)),
    )
  } else if item.type == "break" {
    if mode in item.variants { pagebreak(weak: true) }
  } else if item.type == "part" {
    part(item, ir, mode, theme, at, figure-bytes, levels.solution)
  } else if item.type == "figure" {
    figure-block(item, theme, at, figure-bytes, size(theme.space.block), indent: gutter)
  } else if item.type == "figures" {
    figure-row(item, theme, at, figure-bytes, size(theme.space.block), indent: gutter)
  } else if item.type == "side" {
    let draw-item(entry, index) = problem-item(
      entry,
      ir,
      mode,
      theme,
      at + (index,),
      figure-bytes,
      levels-after(levels, item.items.slice(0, index)),
    )
    side-block(item, theme, at, figure-bytes, draw-item)
  } else if item.type == "table" {
    pad(left: gutter, table-with-caption(item, theme, at, size(theme.space.block)))
  } else if item.type == "note" {
    note-block(item, ir, theme, at, size(theme.space.block), indent: gutter)
  } else {
    not-implemented(item.type)
  }
}

/// "Problem 1 · Title" with the source right-aligned in muted text: the problem's `printed` form from the IR
/// (composed in src/ir/references.ts, as a reference to the problem prints it), then its title; no header in a
/// document written with items, whose problem carries no printed form.
/// The heading's own stickiness ends at the grid around it, so the header is a sticky block: it moves to the next
/// page with the problem's first unit instead of staying alone at the foot of a page.
#let problem-header(problem, theme) = block(sticky: true, grid(
  columns: (1fr, auto),
  column-gutter: size(theme.space.block),
  align: (left + bottom, right + bottom),
  heading(level: 2)[
    #problem.printed#if "title" in problem [ · #text(weight: "regular", problem.title)]
  ],
  if "source" in problem {
    text(size: size(theme.size.small), fill: paint(theme.color.text-muted), problem.source)
  },
))

/// The lead, the document's given values and every problem; space and a hairline between problems.
#let body(ir, mode, theme, figure-bytes) = {
  let meta = ir.meta
  if "lead" in meta {
    block(above: size(theme.space.block), text-blocks(meta.lead, theme))
  }
  if "given" in meta { given-row(meta.given, ir, theme) }
  for (index, problem) in ir.problems.enumerate() {
    if index > 0 {
      // Not sticky: when the next problem moves to a new page, the hairline closes the page it is on; carried along,
      // it would sit as a second rule right below the running header's.
      block(
        above: size(theme.space.problem),
        below: size(theme.space.block),
        line(length: 100%, stroke: rule(theme.stroke.hairline, theme.color.line)),
      )
    } else {
      v(size(theme.space.problem), weak: true)
    }
    if not meta.shorthand { problem-header(problem, theme) }
    if "given" in problem { given-row(problem.given, ir, theme, indent: size(theme.space.label-gutter)) }
    // The problem's header is level 2, below the title; a document written with items has none, and its headings
    // stand right below the title.
    let first = if meta.shorthand { 2 } else { 3 }
    for (item-index, item) in problem.items.enumerate() {
      let levels = levels-after((item: first, solution: first), problem.items.slice(0, item-index))
      problem-item(item, ir, mode, theme, (index, item-index), figure-bytes, levels)
    }
  }
}
