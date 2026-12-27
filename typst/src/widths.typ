// The width check of text outside side blocks and word banks (docs/specs/print.md, P-03): the lead, given values, texts,
// headings, prompts, field labels, solutions, results, notes and captions. The key checks its own entries. Typst sets a word,
// a formula or inline code wider than its column over the margin or the next column without a warning; each such piece
// gets a marker (markers.typ, `wide-piece`), and the CLI fails it with layout/oversize at its field (src/render/layout.ts).
//
// Nothing here is drawn. The texts are measured once, after the body, in the width that the body gives them, and only
// one that does not fit leaves a marker. So the check cannot move a page that builds: a marker beside the text could, as
// it stays behind where a block breaks before its first line. The price is that the widths below repeat the insets of
// body.typ, part.typ, note.typ, figure.typ, listing.typ and key.typ; a change there needs one here.

#import "frame.typ": title-headings
#import "body.typ": pill-inset, problem-headings
#import "tokens.typ": lead-size, size, text-area
#import "text.typ": block-pieces, heading-pieces, inline-text, measurable
#import "gaps.typ": highlighted-result
#import "figure.typ": figure-caption
#import "part.typ": column-width, content-inset, field-inset, in-row, is-kept, keeps-label, mark-label, part-label, stays-in-solution
#import "markers.typ": gutter-marker, placed, wide-piece

/// The markers of the texts of `ir` that hold a piece wider than their room in the variant `mode`.
#let text-widths(ir, mode, theme) = context {
  let area = text-area(theme).width
  let gutter = size(theme.space.label-gutter)
  let inset = size(theme.space.paragraph)

  let blocks(root, width) = for (index, node) in root.children.enumerate() {
    for (pieces, args) in block-pieces(node, theme, index) { wide-piece(root, pieces, width, ..args) }
  }
  // A figure's caption, or a table's or a code listing's, which look alike. The lines of a listing carry markers of
  // their own (listing.typ).
  let caption(item, width) = if "caption" in item {
    wide-piece(item.caption, figure-caption(item, theme, drawn: measurable), width)
  }
  let given(entries, width) = for entry in entries {
    wide-piece(entry.label, [#inline-text(entry.label, theme, boxed: true):], width)
    wide-piece(entry.value, inline-text(entry.value, theme, boxed: true), width)
  }
  // An item or a block of a solution. A side block and a word bank carry markers of their own, and so do table cells.
  let entry(item, width) = {
    if item.type == "text" { blocks(item.content, width) }
    if item.type == "heading" { wide-piece(item.content, heading-pieces(item.content, theme), width) }
    if item.type in ("figure", "plot", "table", "code") { caption(item, width) }
    if item.type == "figures" {
      let count = item.figures.len()
      for figure in item.figures { caption(figure, (width - (count - 1) * size(theme.space.block)) / count) }
    }
    if item.type == "note" {
      if "title" in item {
        wide-piece(item.title, text(weight: "semibold", measurable(item.title.children, theme)), width - 2 * inset)
      }
      blocks(item.text, width - 2 * inset)
    }
  }
  let part(item, column) = {
    let width = column - gutter
    blocks(item.prompt, width - measure(mark-label(item, ir.labels, theme)).width)
    for field in item.work {
      let printed = if mode == "solution" { stays-in-solution(item, field) } else { mode == "write" or is-kept(field) }
      if "label" in field and (printed or keeps-label(field)) {
        wide-piece(field.label, text(weight: "bold", measurable(field.label.children, theme)), column - field-inset(field, theme))
      }
    }
    for block in item.at("solution", default: ()) { entry(block, width - inset) }
    if "result" in item {
      let shown = highlighted-result(item.result.children, inline-text(item.result, theme), theme)
      wide-piece(item.result, shown.line, width - inset)
    }
  }

  // The title block and problem headings hold plain fields, without text roots to carry their places.
  let heading(key, body, block: (), width: area) = if body != none {
    wide-piece((place: (block: block, path: (key,))), body, width)
  }
  let (title, eyebrow) = title-headings(ir, mode, theme)
  heading("title", title)
  if eyebrow != none {
    for (field, part) in eyebrow.parts { heading(field, part) }
  }
  if mode == "key" { return }
  if "lead" in ir.meta {
    set text(size: lead-size(theme))
    context blocks(placed(ir.meta.lead, (), path: ("lead",)), area)
  }
  given(placed(ir.meta.at("given", default: ()), (), path: ("given",)), area)
  for (index, problem) in ir.problems.enumerate() {
    // A word that cannot fit beside the source already moves it below the title (P-08).
    if not ir.meta.shorthand {
      let (name, badge, source) = problem-headings(problem, theme)
      heading("title", name, block: (index,))
      heading("title", badge, block: (index,), width: area - 2 * pill-inset.to-absolute())
      heading("source", source, block: (index,))
    }
    given(placed(problem.at("given", default: ()), (index,), path: ("given",)), area - content-inset(theme))
    for (item-index, item) in problem.items.enumerate() {
      let item = placed(item, (index, item-index))
      // Each part label has the same gutter, including beside a side block's figure.
      for inner in if item.type == "side" { item.items } else { (item,) } {
        if inner.type == "part" { gutter-marker(part-label(inner, theme), gutter) }
      }
      if item.type == "part" {
        part(item, if in-row(item, problem, mode) { column-width(area, theme) } else { area })
      } else {
        let full = item.type in ("text", "heading", "table", "figure", "figures", "plot")
        entry(item, area - if full { content-inset(theme) } else { gutter })
      }
    }
  }
}
