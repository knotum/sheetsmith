// The body of a sheet in write, compact and solution: the lead, the given values and the problems with their items.
// Each problem starts at the left edge. Only parts and what follows them need the label gutter.
// The key has no body (key.typ).
//
// Tables and notes (slice B4) are drawn by table.typ and note.typ, figures, figure rows and side blocks (slice B5) by
// figure.typ. Each item gets its place in the IR, `(problem index, item index)`, which names its layout markers
// (markers.typ), so the CLI can report a block that does not fit at its place in the document. A side block's items
// are drawn as a problem's are, in their column, each with its index among them after the block's place.

#import "tokens.typ": lead-size, paint, rule, size, text-area
#import "text.typ": inline-text, not-implemented, sub-heading, text-blocks
#import "fields.typ": is-fill
#import "part.typ": content-inset, in-row, part, part-row
#import "table.typ": table-with-caption
#import "note.typ": note-block
#import "figure.typ": figure-block, figure-row, side-block
#import "wordbank.typ": wordbank-block, wordbank-body
#import "listing.typ": listing-block
#import "markers.typ": introduction-marker, too-wide

/// The given values of the document or of a problem start at the margin and move with the next block.
#let given-row(given, ir, theme) = block(
  above: size(theme.space.block),
  sticky: true,
  [
    #text(weight: "semibold", ir.labels.given)
    #h(size(theme.space.paragraph))
    #given.map(entry => box[#inline-text(entry.label, theme, boxed: true): #inline-text(entry.value, theme, boxed: true)]).join(h(size(theme.space.block)))
  ],
)

/// Drawing, page breaking and width checks share the same left edges. A part beside a figure also ends
/// the opening for the items below the figure. A page break or a heading never starts a new opening.
#let item-insets(items, theme, opening: true) = {
  let insets = ()
  for item in items {
    let aligned = item.type in ("text", "heading", "table", "figure", "figures", "plot")
    let left = if opening { 0pt } else if aligned { content-inset(theme) } else { size(theme.space.label-gutter) }
    insets.push((left: left, opening: opening))
    if item.type == "part" or (item.type == "side" and item.items.any(entry => entry.type == "part")) {
      opening = false
    }
  }
  insets
}

/// Short texts keep to the block after them while they are together at most this share of the text area high
/// (`sticky-items`).
#let sticky-share = 1 / 6

/// The space above a text item and above a heading item.
#let text-above(theme) = size(theme.space.block)
#let heading-above(theme) = size(theme.space.part) + size(theme.space.paragraph)

/// A text item and a heading item as they are set, without the space above them.
#let text-body(item, theme, indent) = pad(left: indent, text-blocks(item.content, theme))
#let heading-body(item, level, theme, indent) = pad(
  left: indent,
  sub-heading(level, item.content, theme),
)

/// Which of a problem's `items` move to the next page with the item after them, one boolean per item: every heading,
/// and the short texts that introduce what follows, so neither stays alone at the foot of a page. A break that `mode`
/// does not print counts as moving along, as it separates nothing.
///
/// A sticky block moves as a whole, with every sticky block before it. So a text is sticky only while it and the texts
/// and headings after it, up to the next other item or long text, are together at most `sticky-share` high (lab spec,
/// L-20). A long text, or a long run of short ones, would leave most of a page blank; and Typst gives up a run of
/// sticky blocks that does not fit on a page of its own, which would part a prompt from its options too. Heights are
/// measured at the width of the text area, each item once, from the last to the first. A word bank introduces the
/// exercise after it and counts as a text (docs/specs/wordbank.md). Needs a context.
#let sticky-items(items, ir, mode, theme, insets) = {
  let area = text-area(theme)
  let limit = area.height * sticky-share
  let height-of(body) = measure(width: area.width, body).height
  // The height of the run from the item after this one, with the space above that item; 0pt when no run follows.
  let run = 0pt
  let sticky = ()
  // The last sticky word bank in the run: its index in `sticky`, and the run's height from it on.
  let bank = none
  for (index, item) in items.enumerate().rev() {
    let indent = insets.at(index).left
    if item.type == "heading" {
      // The level changes nothing in how a heading looks (text.typ, `sub-heading`).
      run += height-of(heading-body(item, 2, theme, indent)) + heading-above(theme)
      sticky.push(true)
    } else if item.type in ("text", "wordbank") {
      let height = height-of(if item.type == "text" { text-body(item, theme, indent) } else {
        // Its place names only markers, which measuring leaves out.
        wordbank-body(item, ir, theme, (), indent)
      })
      let short = height <= limit
      if bank != none and short and height + run > limit {
        // Too much for one run: the bank parts from what follows it rather than from what introduces it.
        sticky.at(bank.index) = false
        run -= bank.run
        bank = none
      }
      let keeps = short and height + run <= limit
      run = if short { run + height + text-above(theme) } else { 0pt }
      bank = if not short { none } else if item.type == "wordbank" and keeps {
        (index: sticky.len(), run: run)
      } else { bank }
      sticky.push(keeps)
    } else if item.type == "break" and mode not in item.variants {
      sticky.push(true)
    } else {
      (run, bank) = (0pt, none)
      sticky.push(false)
    }
  }
  sticky.rev()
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
/// `levels` are the outline levels of headings at its place (`levels-after`), `sticky` is whether a text or word bank
/// keeps to the item after it (`sticky-items`; no matter in a side block, which never breaks), `before` is what
/// introduces a part (`introduction`).
#let problem-item(item, ir, mode, theme, at, figure-bytes, levels, inset, sticky: false, before: () => none) = {
  let indent = inset.left
  if item.type == "text" {
    // Full width: without it, display math in a text item was centred over the width of the item's text rather than
    // over the column, as it is in prompts and solutions (seen in the review pages of slice B1).
    block(width: 100%, above: text-above(theme), sticky: sticky, text-body(item, theme, indent))
  } else if item.type == "heading" {
    // A heading introduces the parts after it: more space above it than below, so it sits closer to what follows.
    // The heading's own stickiness ends at the pad around it, so the wrapping block carries it.
    block(above: heading-above(theme), sticky: true, heading-body(item, levels.item, theme, indent))
  } else if item.type == "break" {
    if mode in item.variants { pagebreak(weak: true) }
  } else if item.type == "part" {
    part(item, ir, mode, theme, at, figure-bytes, levels.solution, before)
  } else if item.type in ("figure", "plot") {
    figure-block(item, theme, at, figure-bytes, size(theme.space.block), indent: indent)
  } else if item.type == "figures" {
    figure-row(item, theme, at, figure-bytes, size(theme.space.block), indent: indent)
  } else if item.type == "side" {
    let nested = item-insets(item.items, theme, opening: inset.opening)
    let draw-item(entry, index) = problem-item(
      entry,
      ir,
      mode,
      theme,
      at + (index,),
      figure-bytes,
      levels-after(levels, item.items.slice(0, index)),
      nested.at(index),
    )
    side-block(item, theme, at, figure-bytes, draw-item, indent)
  } else if item.type == "table" {
    pad(left: indent, table-with-caption(item, theme, at, size(theme.space.block)))
  } else if item.type == "note" {
    note-block(item, ir, theme, at, size(theme.space.block), indent: indent)
  } else if item.type == "wordbank" {
    wordbank-block(item, ir, theme, at, text-above(theme), indent: indent, sticky: sticky)
  } else if item.type == "code" {
    listing-block(item, theme, at, size(theme.space.block), indent: indent)
  } else {
    not-implemented(item.type)
  }
}

/// The three texts of a problem header, also measured in widths.typ before a pill gets its inset.
#let pill-inset = 1em
#let problem-headings(problem, theme) = {
  let pill = "title" in problem and theme.at("problem", default: (:)).at("title", default: "inline") == "pill"
  let title = heading(level: 2)[
    #problem.printed#if not pill and "title" in problem [ · #text(weight: "regular", problem.title)]
  ]
  // A pill uses the space reserved for the source. When both are present the source follows on its own line.
  let badge = if pill { text(size: size(theme.size.small), weight: "bold", problem.title) }
  let attribution = if "source" in problem {
    text(size: size(theme.size.small), fill: paint(theme.color.text-muted), problem.source)
  }
  (title, badge, attribution)
}

/// "Problem 1 · Title" with the source right-aligned in muted text: the problem's `printed` form from the IR
/// (composed in src/ir/references.ts, as a reference to the problem prints it), then its title; no header in a
/// document written with items, whose problem carries no printed form.
/// The source stands beside the title when the title fits on one line there, or when at least half of the text area is
/// left for it and each of its words fits; else it goes below the title (docs/specs/print.md, P-08).
/// The heading's own stickiness ends at the grid around it, so the header is a sticky block: it moves to the next
/// page with the problem's first unit instead of staying alone at the foot of a page. It does not break, so a source
/// below stays with its title, unless it is taller than a page: Typst would cut off the rest without a warning.
#let problem-header(problem, theme) = context {
  let (title, badge, attribution) = problem-headings(problem, theme)
  let pill = badge != none
  let source = if pill {
    block(fill: paint(theme.color.surface), radius: 50%, inset: (x: pill-inset, y: 0.4em), badge)
  } else { attribution }
  let gutter = size(theme.space.block)
  let (width, height) = text-area(theme)
  let room = width - gutter - measure(source).width
  let beside = source == none or measure(title).width <= room or (room >= width / 2 and too-wide(title, room) == none)
  let middle = if pill { horizon } else { bottom }
  let header = grid(
    columns: if beside { (1fr, auto) } else { 1fr },
    column-gutter: gutter,
    row-gutter: size(theme.space.paragraph) / 2,
    align: if beside { (left + middle, right + middle) } else { (_, row) => if row == 0 { left } else { right } },
    title,
    source,
    ..if pill and attribution != none {
      (grid.cell(colspan: if beside { 2 } else { 1 }, align: right, attribution),)
    },
  )
  let tall = measure(width: width, header).height > height
  // Typst cuts off a sticky block that breaks in a grid cell, so a tall title must not be one.
  show heading: set block(sticky: not tall)
  block(sticky: true, breakable: tall, header)
}

/// What moves to the next page with the item at `index` of `items` because it is sticky (`sticky`, from
/// `sticky-items`): the headings and short texts right before it, drawn by `draw(item, index)`, and `opening`, what
/// stands before the first item, when nothing else comes before them.
#let introduction(items, index, opening, draw, sticky) = {
  let start = index
  while start > 0 and sticky.at(start - 1) { start -= 1 }
  if start == 0 { opening }
  for at in range(start, index) { draw(items.at(at), at) }
}

/// The marker of the introduction (`introduction`) that starts at the item `index` of `items`, when a part follows it
/// and does not start on a new page by its own `page_break` in `mode`. Needs `sticky` as `introduction` does.
#let introduces(items, index, mode, sticky) = {
  let next = range(index, items.len()).find(at => not sticky.at(at))
  if next == none { return }
  let item = items.at(next)
  if item.type == "part" and mode not in item.page_break { introduction-marker(item.id) }
}

/// Whether `problem` ends its last page in `mode`: with a page break, or with a part whose last field takes the rest of
/// the page (part.typ, `write-part`).
#let ends-page(problem, mode) = {
  let last = problem.items.filter(item => item.type != "break" or mode in item.variants).last(default: none)
  if last == none { return false }
  let fills = last.type == "part" and last.work.len() > 0 and is-fill(last.work.last())
  last.type == "break" or (mode == "write" and fills)
}

/// The space and the hairline between two problems (docs/specs/print.md, P-01). The hairline is placed below the end of
/// the problem before it, and only when the next problem's header, the next heading of level 2, is on the same page.
/// So it neither opens a page, as a second rule below the running header's, nor closes one, where it would look like
/// one more writing line. The space is that of a block, which Typst drops at the end of a page. The hairline takes no
/// room of its own, so whether it is drawn moves nothing and the layout settles, however many problems a sheet has.
#let divider(theme) = {
  let space = size(theme.space.problem)
  if not theme.at("problem", default: (:)).at("rule", default: true) {
    return v(space, weak: true)
  }
  // The space the problem's last block wants below it would push the anchor away from the problem's end.
  v(0pt, weak: true)
  block(width: 100%, height: 0pt, above: 0pt, below: space + size(theme.space.block), place(
    top + left,
    dy: space,
    context {
      // Empty in Typst's first pass, before any heading has its place.
      let next = query(selector(heading.where(level: 2)).after(here())).at(0, default: none)
      if next != none and next.location().page() == here().page() {
        line(length: 100%, stroke: rule(theme.stroke.hairline, theme.color.line))
      }
    },
  ))
}

/// The lead, the document's given values and every problem, with a divider between problems, but none after a problem
/// that ends its page.
#let body(ir, mode, theme, figure-bytes) = {
  let meta = ir.meta
  if "lead" in meta {
    if theme.title.at("muted", default: false) {
      set text(size: lead-size(theme), fill: paint(theme.color.text-muted))
      block(above: size(theme.space.part), text-blocks(meta.lead, theme))
    } else {
      block(above: size(theme.space.block), text-blocks(meta.lead, theme))
    }
  }
  let given = if "given" in meta { given-row(meta.given, ir, theme) }
  let first-space = v(size(theme.space.problem), weak: true)
  for (index, problem) in ir.problems.enumerate() {
    if index > 0 and not ends-page(ir.problems.at(index - 1), mode) { divider(theme) }
    let insets = item-insets(problem.items, theme)
    let keeps() = sticky-items(problem.items, ir, mode, theme, insets)
    // The first problem's introduction includes the document's given values.
    context introduces(problem.items, 0, mode, keeps())
    if index == 0 {
      given
      first-space
    }
    let header = {
      if not meta.shorthand { problem-header(problem, theme) }
      if "given" in problem { given-row(problem.given, ir, theme) }
    }
    header
    // The document's given values are sticky too, so they move with the first problem.
    let opening = if index == 0 and given != none { given + first-space + header } else { header }
    // The problem's header is level 2, below the title; a document written with items has none, and its headings
    // stand right below the title.
    let first = if meta.shorthand { 2 } else { 3 }
    let draw(item, item-index, ..before) = {
      let levels = levels-after((item: first, solution: first), problem.items.slice(0, item-index))
      problem-item(item, ir, mode, theme, (index, item-index), figure-bytes, levels, insets.at(item-index), ..before)
    }
    context {
      let sticky = keeps()
      let skip = false
      for (item-index, item) in problem.items.enumerate() {
        if skip {
          skip = false
          continue
        }
        let before() = introduction(problem.items, item-index, opening, draw, sticky)
        if item-index > 0 and sticky.at(item-index) and not sticky.at(item-index - 1) {
          introduces(problem.items, item-index, mode, sticky)
        }
        if in-row(item, problem, mode) {
          let next = problem.items.at(item-index + 1, default: none)
          skip = next != none and in-row(next, problem, mode) and mode not in next.page_break
          let row = if skip { (item, next) } else { (item,) }
          part-row(row, ir.labels, mode, theme, (index, item-index), figure-bytes, before)
        } else {
          draw(item, item-index, sticky: sticky.at(item-index), before: before)
        }
      }
    }
  }
}
