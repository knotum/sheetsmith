// Tables (docs/specs/core.md, Blocks, Table keys; slice B4): a themed table whose head repeats on every page it spans,
// with per-head-entry alignment (left, center, right, or decimal: on the first "." or ","), column widths, and
// `transpose`, which prints each head entry as a row label with its values across.
//
// Gap cells: a cell that is exactly one text gap is an empty cell in write and compact - the student IR holds only the
// gap's width, so there is nothing else to draw - and its answer, highlighted, in solution; any other gap in a cell is
// drawn inline as in a paragraph (gaps.typ). Cells are set like a given value (`boxed`): a gap of width `line` has no
// line to end there and is as wide as the size class s. The head holds no gap (the normaliser refuses one,
// lint/gap-in-table-head): it is laid out again on every page, and a gap there would be drawn, and counted by the CLI's
// layout check, once per page.
//
// A `blank` cell (docs/specs/tables.md) is empty in every variant and as high and wide as one to write in. The table of
// a part's work is drawn here too (`work-table`), with a grid or inner lines and equal value columns by default. One whose
// `rows` is a number, an open table, has as many blank rows. part.typ keeps it on one page.
//
// Page breaking (spec): a table breaks between rows, never inside one, and a short table block not at all
// (docs/specs/print.md, P-07). Every cell is an unbreakable unit with the
// layout markers of its printed row (markers.typ), so the CLI fails a row taller than the text area with
// layout/oversize at that row (src/render/layout.ts); Typst would let it run off the page without a warning. The
// repeated head carries its markers on every page; the CLI pairs a unit's markers in order. A cell's markers also
// give its column, so the CLI fails a gap, a decimal number, or a word, formula or inline code (markers.typ,
// `too-wide`) wider than its cell (layout/oversize at the cell): Typst would set it over the next cell or off the page.
//
// Visual details no token covers (decided in slice B4, settled in the phase C page review): the table stands at the
// start of the column, not centred; the head row (with transpose, the label column) is semibold on color.surface;
// a stroke.rule line in color.line below the head and a stroke.hairline line below every other row, no vertical
// lines; cells are inset by half of space.paragraph above and below and by space.paragraph at the sides; cells are
// centred vertically in their row. "Table n" (semibold) and the caption stand above the table in size.caption and
// keep to it across a page break; a numbered table without a caption still shows "Table n", so a reference to it can
// be followed. A row with a gap cell is at least field.table-row high, the height of a row to write in; in solution an
// answer longer than its column wraps and makes the row taller. Decimal cells of one head entry share one width, the
// separators one above the other, and the block of them is centred.
//
// Decimal alignment reads plain text only: a cell of a decimal head entry that holds a formula, a gap, code or
// emphasis is no number to align and is centred as a whole (decided in slice B4: a slot of a math gap would otherwise
// count as the integer part of every number in its column).

#import "tokens.typ": paint, rule, size, text-area
#import "text.typ": inline-text
#import "gaps.typ": gap-area, gap-width, highlighted, marked
#import "markers.typ": piece-marker, unit

/// Whether the cell `root` is exactly one text gap: an empty cell to fill in.
#let is-gap-cell(root) = root.type != "blank" and root.children.len() == 1 and root.children.first().type == "gap"

/// A cell that is exactly one gap, at least `height` high: an empty box of the gap's width, at most the column's, with
/// the gap's markers (write, compact), or its answer, highlighted (solution). An answer longer than the column wraps,
/// and its box grows with it: a box of a fixed height would let the lines run over the rows below, and the row's
/// layout markers, which measure the box, would not see it.
#let gap-cell(node, theme, height) = layout(region => {
  if "answer" in node {
    let answer = highlighted(theme, node.answer)
    let needed = measure(width: region.width, answer).height
    return box(height: calc.max(height, needed), align(horizon, answer))
  }
  let width = gap-width(if node.width == "line" { "s" } else { node.width }, theme)
  box(width: calc.min(width, region.width), height: height, marked("text") + gap-area(theme))
})

/// A cell that stays empty, at least `height` high and as wide as a gap of the size class `s`, at most the column's. It is
/// no gap: it has no markers, no answer and no label (docs/specs/blanks.md).
#let blank-cell(theme, height) = layout(region => box(
  width: calc.min(gap-width("s", theme), region.width),
  height: height,
))

/// Whether the cell `root` is plain text, which decimal alignment can split: no formula, gap, code or emphasis.
#let is-plain(root) = root.type != "blank" and root.children.all(node => node.type == "text")

/// The plain text of the cell `root` split before its first "." or ",", as `(before, after)`: an integer is all
/// `before`.
#let split-decimal(root) = {
  let value = root.children.map(node => node.value).join()
  let found = value.position(regex("[.,]"))
  if found == none { (value, "") } else { (value.slice(0, found), value.slice(found)) }
}

/// How a head entry's cells are aligned in their column; decimal cells share one width and are centred.
#let alignments = (left: left, center: center, right: right, decimal: center)

/// The table `item` (an item, a solution block or a part's work field); `key` names it in the layout markers (markers.typ).
/// `grid` is the stroke between cells of a table to fill in, none for a table block.
#let table-block(item, theme, key, grid: none) = context {
  let inner = grid != none and theme.field.at("table-style", default: "grid") == "inner"
  let inset = (x: size(theme.space.paragraph), y: size(theme.space.paragraph) / 2)
  let gap-height = size(theme.field.table-row) - 2 * inset.y
  let entries = range(item.head.len())
  let rows = if type(item.rows) == int { (item.head.map(_ => (type: "blank")),) * item.rows } else { item.rows }
  let values(entry) = rows.map(row => row.at(entry))
  let aligns = item.at("align", default: entries.map(_ => if inner { "center" } else { "left" }))

  // Per decimal head entry, the widest part before and after the separator among its plain cells.
  let decimal = entries.map(entry => if aligns.at(entry) == "decimal" {
    let parts = values(entry).filter(is-plain).map(split-decimal)
    let widest(index) = calc.max(0pt, ..parts.map(part => measure(part.at(index)).width))
    (before: widest(0), after: widest(1))
  })

  // A printed cell: its content (`body`) and what of it must fit the cell: content whose lines break (`pieces`: each
  // piece no break can split) or the width of content that never breaks (`least`: a decimal cell's halves). A gap
  // cell's blank is no wider than its cell; its answer is content like any other.
  let value(entry, cell) = {
    if cell.type == "blank" { return (body: blank-cell(theme, gap-height)) }
    if is-gap-cell(cell) {
      let node = cell.children.first()
      return (
        body: gap-cell(node, theme, gap-height),
        ..if "answer" in node { (pieces: highlighted(theme, node.answer)) },
      )
    }
    let widths = decimal.at(entry)
    if widths == none or not is-plain(cell) {
      let body = inline-text(cell, theme, boxed: true)
      return (body: body, pieces: body)
    }
    let (before, after) = split-decimal(cell)
    // A stack, not two boxes in a line: a line could break between two boxes, and a column narrower than the number
    // would print its halves on two lines. A stack never breaks; one wider than its cell fails with layout/oversize
    // (`least`, markers.typ).
    (
      body: stack(
        dir: ltr,
        box(width: widths.before, align(right, before)),
        box(width: widths.after, align(left, after)),
      ),
      least: widths.before + widths.after,
    )
  }
  let head(entry) = {
    let label = inline-text(item.head.at(entry), theme, boxed: true)
    let body = if inner { text(size: size(theme.size.small), weight: "bold", label) } else { text(weight: "semibold", label) }
    (body: body, pieces: body)
  }

  // The printed rows, the head row first unless transposed.
  let printed = if item.transpose {
    entries.map(entry => (head(entry), ..values(entry).map(cell => value(entry, cell))))
  } else {
    (entries.map(head),) + rows.map(row => row.enumerate().map(((entry, cell)) => value(entry, cell)))
  }
  // With inner lines only, keep every row at least as high as a writing row, including the header
  // and a row of given values. One cell sets that minimum. Longer content can still grow the row.
  let padded(column, body) = {
    let cell = pad(..inset, body)
    if inner and column == 0 {
      layout(region => {
        let extra = size(theme.field.table-row) - measure(width: region.width, cell).height
        pad(y: calc.max(0pt, extra / 2), cell)
      })
    } else { cell }
  }
  let cells = printed
    .enumerate()
    .map(((index, row)) => row
      .enumerate()
      .map(((column, cell)) => unit(
        (..key, row: index),
        padded(column, cell.body),
        column: column,
        inset: inset.x,
        least: cell.at("least", default: none),
        pieces: cell.at("pieces", default: none),
      )))

  // A table to fill in keeps its columns in every variant, whatever stands in them.
  let column = if grid != none { 1fr } else { auto }
  let columns = if item.transpose {
    let share = if grid != none { theme.field.at("table-head-width", default: "auto") } else { "auto" }
    (if share == "auto" { auto } else { share * 100% },) + (column,) * rows.len()
  } else if "widths" in item {
    item.widths.map(width => if width == "auto" { auto } else { width * 100% })
  } else {
    (column,) * item.head.len()
  }
  let in-head(x, y) = if item.transpose { x == 0 } else { y == 0 }
  let hairline = rule(theme.stroke.hairline, theme.color.line)

  set table.cell(breakable: false)
  let body = table(
    columns: columns,
    inset: 0pt,
    align: (x, y) => horizon + if item.transpose {
      if x == 0 { left } else { alignments.at(aligns.at(y)) }
    } else { alignments.at(aligns.at(x)) },
    fill: (x, y) => if in-head(x, y) { paint(theme.color.surface) },
    stroke: (x, y) => if inner { (
      top: if y > 0 { grid },
      left: if x > 0 { grid },
    ) } else if grid != none { grid } else { (
      top: if y == 0 and item.transpose { hairline },
      bottom: if y == 0 and not item.transpose { rule(theme.stroke.rule, theme.color.line) } else { hairline },
    ) },
    ..if item.transpose { cells.flatten() } else { (table.header(..cells.first()), ..cells.slice(1).flatten()) },
  )
  if inner {
    // The whole work table stays on one page. Round just the two outside corners of its header,
    // with the radius limited to the inset so all cell content stays visible.
    let radius = calc.min(size(theme.radius.box), inset.x)
    let corners = if item.transpose { (top-left: radius, bottom-left: radius) } else {
      (top-left: radius, top-right: radius)
    }
    block(breakable: false, radius: corners, clip: true, body)
  } else { body }
}

/// "Table 1" and the caption above the table: "Table n" only for a numbered table (an item), the caption if any.
#let table-caption(item, theme) = {
  let label = if "printed" in item { text(weight: "semibold", item.printed) }
  let caption = if "caption" in item { inline-text(item.caption, theme) }
  if label == none and caption == none { return }
  let line = text(size: size(theme.size.caption), (label, caption).filter(part => part != none).join(h(0.6em)))
  if "caption" in item { piece-marker(item.caption, line) }
  block(below: size(theme.space.paragraph), sticky: true, line)
}

/// A table block with its caption stays on one page while it is at most this share of the text area high.
#let short-share = 1 / 4

/// The table `item` with its caption, `above` the space before it; `at` names it in the layout markers. A short one
/// (`short-share`) moves to the next page as a whole, a taller one breaks between rows (docs/specs/print.md, P-07).
#let table-with-caption(item, theme, at, above) = block(above: above, width: 100%, layout(region => {
  let body = {
    table-caption(item, theme)
    table-block(item, theme, (block: at))
  }
  let short = measure(width: region.width, body).height <= text-area(theme).height * short-share
  block(width: 100%, breakable: not short, body)
}))

/// The table of the work field `field`, without its label; `key` names the field, `(part: id, field: n)`.
#let work-table(field, theme, key) = table-block(
  field,
  theme,
  key,
  grid: rule(theme.stroke.field, theme.color.field-line),
)
