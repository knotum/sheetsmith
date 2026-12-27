// Layout markers (docs/specs/core.md, Page breaking). Every unbreakable unit is one block that holds a start and an
// end marker. Typst lets an unbreakable block that is taller than the text area run off the page without a warning
// (verified), so after layout the CLI reads the markers back (`typst eval --in render.typ`, which calls
// `layout-report`) and fails the build with layout/oversize when a unit's end lies below the text area or on another
// page than its start (src/render/layout.ts).
//
// Both markers sit inside the unit's block (a table cell's start marker inside its cell, see `unit`): a metadata
// element between two blocks belongs to the content after it and can land on the next page with that content. The end
// marker is not simply put after the content either: a unit that does not fit is laid out in one region, and a
// breakable block or a grid row inside it is cut to that region's height, so a marker after it would sit at the bottom
// edge of the text area however far the content runs over (both verified with Typst 0.15.1). The unit's content is
// therefore measured at its width without a height limit, and the end marker is placed that far below the block's top.
// Metadata prints nothing, but a marker between a paragraph and a list would move the list (see `piece-marker`).

#import "tokens.typ": size

/// A piece may be this much wider than its room: Typst's lengths are floating point, and nobody sees a hair.
#let width-tolerance = 0.1pt

/// The width of the widest piece of `body` that no line break can split (a word, a formula between two of its
/// operators, inline code between two spaces, a gap), when it is wider than `room`; else none. Needs a context.
///
/// `body` is one paragraph's content, a paragraph or a display formula, never a block that shares its width among
/// columns, such as a list or a grid (text.typ, `block-node`), nor one that fills its width. For lines of text,
/// Typst's `measure(width: w, …)` tells what fits: it returns the width of the longest line, at most `w`. The line
/// breaker sets a line longer than `w` only for a piece that is itself wider than `w`, so the result is exactly `w`
/// when a piece does not fit, and less when every line does (verified with Typst 0.15.1). So Typst's own line
/// breaker decides what a piece is, with the language, the hyphenation and the styles of the text. A justified line
/// may be set tighter than it measures, so the lines are measured unjustified, which breaks no piece. Content that
/// just fills its room, as the widest cell of an auto column does, also measures `w`; it is told apart by measuring
/// it once more, a hair wider. The width of a piece that does not fit, for the message only, is then narrowed down
/// to a hair by halving.
#let too-wide(body, room) = {
  let body = {
    set par(justify: false, linebreaks: "simple")
    body
  }
  let fills(width) = measure(width: width, body).width > width - width-tolerance / 100
  if room <= 0pt or not fills(room) or not fills(room + width-tolerance) { return none }
  let (low, high) = (room, measure(body).width)
  while high - low > width-tolerance {
    let middle = (low + high) / 2
    if fills(middle) { low = middle } else { high = middle }
  }
  high
}

/// An unbreakable unit with its markers. `key` names it for the CLI: `(part: id, field: n)` for a part's units, the
/// part's prompt with its first field being field 0 in write and `(part: id, field: n, prompt: true)` in compact and
/// solution, where n is the field to tick right after it; `(block: at)` for a note, a figure, a figure row, a side block,
/// a word bank and a code listing, and `(block: at, row: n)` for the cells of a table's printed row n (from 0, the head row first unless transposed),
/// or `(part: id, field: n, row: n)` for those of a part's table to fill in, inside the field's unit,
/// where `at` is the block's place in the IR: `(problem index, item index)`, with the block's index in its part's
/// solution after them for a solution block, and for a part beside a side block's figure the part's index among the
/// block's items before that (src/ir/paths.ts, `blockAt`). A table's head is laid out again on every page, so a key
/// may occur more than once, each time with both markers.
/// A table cell also gives its `column` (from 0, among the printed columns) and its `inset`: its start marker then
/// holds the room the cell gives its content (its width less the inset on both sides) and, for content that cannot
/// break, such as a number of a decimal column, its width (`least`). Typst sets content wider than its cell past the
/// cell's edge, over the next cell or off the page, without a warning, and `measure` cannot tell: it returns at most
/// the width it is given (verified with Typst 0.15.1). So the CLI compares `least` with the room, and each gap box in
/// the cell with the cell's edges, which it reads from the start marker's position. That marker is placed at the cell's
/// top left corner, beside the block rather than in it: the block is only as wide as its content, and the cell's
/// alignment moves it right in a right, centre or decimal column, with any marker inside it (verified with Typst
/// 0.15.1); a block as wide as the cell would widen an auto column to the text column. A table cell never breaks
/// (table.typ), so the marker stays on the block's page. `pieces` is the cell's content whose lines break; the
/// end marker gives the cell's `column` and the width of its widest piece (`piece`) only when that is wider than the
/// room (`too-wide`). Further arguments go to the block (its spacing).
/// `before()` draws what introduces the first unit of a part (body.typ, `introduction`). The start marker then gives the
/// height of both together (`introduced`), which the CLI compares with the text area (docs/specs/print.md, P-05).
#let unit(key, body, column: none, inset: 0pt, least: none, pieces: none, before: none, ..args) = {
  if column != none {
    place(top + left, layout(region => {
      let cell = (column: column, inset: inset / 1pt, room: (region.width - 2 * inset) / 1pt)
      if least != none { cell.least = least / 1pt }
      [#metadata((edge: "start", ..key, ..cell))<sheetsmith-unit>]
    }))
  }
  block(breakable: false, ..args, layout(region => {
    let (width, height) = measure(width: region.width, body)
    let introduced = if before != none {
      let above = args.named().at("above", default: auto)
      (introduced: measure(width: region.width, { before(); block(above: above, body) }).height / 1pt)
    }
    if column == none { [#metadata((edge: "start", ..key, ..introduced))<sheetsmith-unit>] }
    // Only content as wide as its cell can hold a piece that is wider: the others need no measuring of their own.
    let full = pieces != none and width > region.width - width-tolerance
    let piece = if full { too-wide(pieces, region.width - 2 * inset) }
    let wide = if piece != none { (column: column, piece: piece / 1pt) }
    place(top + left, dy: height, [#metadata((edge: "end", ..key, ..wide))<sheetsmith-unit>])
    body
  }))
}

/// The top left corner and the width of a column of a side block (`column`: "items" or "figure") or of a figure row
/// (`column`: the figure's index), placed at the start of the column; `at` is the block's place in the IR. The CLI fails
/// a gap that runs past its column (src/render/layout.ts): Typst would set it over the next column without a warning.
#let column-marker(at, column) = layout(region => place(top + left, [
  #metadata((block: at, column: column, room: region.width / 1pt))<sheetsmith-column>
]))

/// `value`, a part of the IR, with its place added to every text root in it, `(block: at, path: …)`: the keys and
/// indices that lead to the root from what stands at `at`: an item, `(problem index, item index)`, or for the given
/// values and the lead a problem, `(problem index,)`, or the document, `()`. So a marker names a text, whatever draws it.
#let placed(value, at, path: ()) = if type(value) == array {
  value.enumerate().map(((index, entry)) => placed(entry, at, path: path + (index,)))
} else if type(value) == dictionary {
  if value.at("type", default: none) == "root" { (..value, place: (block: at, path: path)) } else {
    value.pairs().map(((key, entry)) => (key, placed(entry, at, path: path + (key,)))).to-dict()
  }
} else { value }

/// A marker with the place of the text `root` (`placed`) when a piece of `body`, the root or a block of it as it is drawn,
/// is wider than its room in a column `width` wide (`too-wide`): Typst would set it over the next column or off the page
/// without a warning. Else nothing. `beside` is what takes room beside `body` (a list's markers); `within` names the
/// block of a text: its index among the text's blocks and, in a list, the item's index. Needs a context.
#let wide-piece(root, body, width, beside: none, within: ()) = {
  let room = width - measure(beside).width
  // There is nothing to measure against when the label consumes a whole column. Typst can still
  // draw the text through its neighbour. Report the missing space at the text itself.
  let piece = if room <= 0pt { measure(body).width } else { too-wide(body, room) }
  if piece != none [
    #metadata((..root.place, within: within, piece: piece / 1pt, room: room / 1pt))<sheetsmith-piece>
  ]
}

/// `wide-piece` where the text is drawn, for a `root` in a column of a side block or an entry of a word bank (`placed`;
/// nothing elsewhere). It goes in the same column as the text, before the text's block, but after a
/// list: Typst sets a list closer to a paragraph right before it, and even an empty `place` between the two ends that
/// (verified with Typst 0.15.1). Between other blocks it moves nothing inside an unbreakable unit, as those two are.
/// Never use it in a block that may break: where the text does not fit on the page, the empty `place` alone stays
/// behind, and with it the sticky header or heading before the block (verified). Such text is measured outside the
/// flow instead (widths.typ).
#let piece-marker(root, body, ..args) = if "place" in root {
  place(top + left, layout(region => wide-piece(root, body, region.width, ..args)))
}

/// The minimum space.label-gutter, in points, for a label that runs into the next column.
/// The key gives the number and letter two gutters. A problem in the items shorthand has an empty label.
#let gutter-marker(label, room, gutters: 1) = {
  let piece = if room <= 0pt { measure(label).width } else { too-wide(label, room) }
  if piece != none and piece > 0pt [#metadata(piece / gutters / 1pt)<sheetsmith-gutter>]
}

/// A corner of the ruled area, or of a `fill` area of any type, of the work field `key` (`(part: id, field: n)`, as for
/// `unit`), placed there: `edge` is "start" (top left), "end" (bottom right) or, in a graph, "origin", where the axes
/// cross. Tests read the grid from them.
#let grid-marker(key, edge) = [#metadata((..key, edge: edge))<sheetsmith-grid>]

/// Something in the work field `key` that never breaks and is larger than its room, as a marker for the CLI
/// (layout/oversize at the field, or at the text to match); nothing when it fits. `what` names it: "starter", "entry" (an
/// option or a statement), "prompt" or "candidate" (to match), with `nth`, the starter's line or the entry from 1, "x",
/// "y", "grid", or "image" or "plot" (of a canvas); `side` is the dimension compared.
#let misfit-marker(key, what, needed, room, side: "width", nth: none) = if needed > room + width-tolerance {
  let at = if nth != none { (nth: nth) }
  place(top + left, [
    #metadata((..key, what: what, side: side, needed: needed / 1pt, room: room / 1pt, ..at))<sheetsmith-misfit>
  ])
}

/// Something in a plot (plot.typ) larger than its room, as a marker for the CLI (layout/oversize at the plot). `at` names
/// the figure: `(block: at)`, with `within`, its index in a figure row or "figure" in a side block, or for the canvas of
/// a part's work `(part: id, field: n)`. `what` is "cell",
/// "x-numbers", "y-numbers", "x", "y" (an axis's label), or "point" or "line" with `nth`, whose label it is; "line-place"
/// is the label of a line that finds no place `needed` away from every other line.
#let plot-misfit(at, what, needed, room, side: "width", nth: none) = place(top + left, {
  let entry = if nth != none { (nth: nth) }
  [#metadata((..at, what: what, side: side, needed: needed / 1pt, room: room / 1pt, ..entry))<sheetsmith-plot>]
})

/// Where the introduction of the part `id` starts (body.typ, `introduction`). The marker stands before its first block
/// and lands on that block's page.
#let introduction-marker(id) = [#metadata((part: id))<sheetsmith-introduction>]

/// The top, bottom and right edges of the text area in points from the top and the left of the page, once per sheet:
/// the bottom is the line no unit may cross, the right where a gap of width `line` ends.
#let area-marker(theme) = context [
  #metadata((
    top: size(theme.page.margin.top) / 1pt,
    bottom: (page.height - size(theme.page.margin.bottom)) / 1pt,
    right: (page.width - size(theme.page.margin.right)) / 1pt,
  ))<sheetsmith-area>
]

/// The document field or theme token that needs room in the running header (frame.typ).
#let header-marker(field) = place(top + left, [#metadata(field)<sheetsmith-header>])

/// On a page whose footer has no safe arrangement (frame.typ, `page-footer`), for the CLI (layout/oversize).
#let footer-marker = place(top + left, [#metadata(none)<sheetsmith-footer>])

/// The end of the sheet: its page is the page count, as `typst eval` has no context for `counter(page).final()`. After
/// a weak page break at the end it stays on the page before, so it adds no page (both verified with Typst 0.15.1).
#let end-marker = [#metadata(none)<sheetsmith-end>]

/// What `typst eval` hands the CLI after layout: the page count, how far down its last page the sheet ends (at the foot
/// after a page break or a `fill` field), the text area's edges, every unit marker with its page and its distance from
/// the left and the top of the page, every gap marker (gaps.typ: the top left and bottom right corner of each blank and
/// slot, in document order), every piece marker (also listing.typ's), every column marker and every grid marker with
/// its page and position, and every misfit marker of a work field and of a plot, in points. `headers` lists the fields that
/// need room in the running header, `footers` the pages whose footer does not fit. `gutter` is the minimum
/// label gutter in points if a label overflows, otherwise zero.
#let layout-report() = (
  gutter: query(<sheetsmith-gutter>).fold(0, (minimum, marker) => calc.max(minimum, marker.value)),
  headers: query(<sheetsmith-header>).map(marker => marker.value),
  footers: query(<sheetsmith-footer>).map(marker => marker.location().page()),
  pages: query(<sheetsmith-end>).first().location().page(),
  end: query(<sheetsmith-end>).first().location().position().y / 1pt,
  area: query(<sheetsmith-area>).first().value,
  units: query(<sheetsmith-unit>).map(marker => (
    ..marker.value,
    page: marker.location().page(),
    x: marker.location().position().x / 1pt,
    y: marker.location().position().y / 1pt,
  )),
  introductions: query(<sheetsmith-introduction>).map(marker => (
    ..marker.value,
    page: marker.location().page(),
  )),
  gaps: query(<sheetsmith-gap>).map(marker => (
    ..marker.value,
    page: marker.location().page(),
    x: marker.location().position().x / 1pt,
    y: marker.location().position().y / 1pt,
  )),
  pieces: query(<sheetsmith-piece>).map(marker => marker.value),
  misfits: query(<sheetsmith-misfit>).map(marker => marker.value),
  plots: query(<sheetsmith-plot>).map(marker => marker.value),
  grids: query(<sheetsmith-grid>).map(marker => (
    ..marker.value,
    page: marker.location().page(),
    x: marker.location().position().x / 1pt,
    y: marker.location().position().y / 1pt,
  )),
  columns: query(<sheetsmith-column>).map(marker => (
    ..marker.value,
    page: marker.location().page(),
    x: marker.location().position().x / 1pt,
    y: marker.location().position().y / 1pt,
  )),
)
