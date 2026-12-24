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
// Metadata prints nothing, so markers change no page.

#import "tokens.typ": size

/// An unbreakable unit with its markers. `key` names it for the CLI: `(part: id, field: n)` for a part's units, the
/// part's prompt with its first field being field 0; `(block: at)` for a note, a figure, a figure row and a side block,
/// and `(block: at, row: n)` for the cells of a table's printed row n (from 0, the head row first unless transposed),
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
/// (table.typ), so the marker stays on the block's page. Further arguments go to the block (its spacing).
#let unit(key, body, column: none, inset: 0pt, least: none, ..args) = {
  if column != none {
    place(top + left, layout(region => {
      let cell = (column: column, inset: inset / 1pt, room: (region.width - 2 * inset) / 1pt)
      if least != none { cell.least = least / 1pt }
      [#metadata((edge: "start", ..key, ..cell))<sheetsmith-unit>]
    }))
  }
  block(breakable: false, ..args, layout(region => {
    let height = measure(width: region.width, body).height
    if column == none { [#metadata((edge: "start", ..key))<sheetsmith-unit>] }
    place(top + left, dy: height, [#metadata((edge: "end", ..key))<sheetsmith-unit>])
    body
  }))
}

/// The top left corner and the width of a column of a side block (`column`: "items" or "figure") or of a figure row
/// (`column`: the figure's index), placed at the start of the column; `at` is the block's place in the IR. The CLI fails
/// a gap that runs past its column (src/render/layout.ts): Typst would set it over the next column without a warning.
#let column-marker(at, column) = layout(region => place(top + left, [
  #metadata((block: at, column: column, room: region.width / 1pt))<sheetsmith-column>
]))

/// The bottom and right edges of the text area in points from the top and the left of the page, once per sheet: the
/// line no unit may cross, and where a gap of width `line` ends.
#let area-marker(theme) = context [
  #metadata((
    bottom: (page.height - size(theme.page.margin.bottom)) / 1pt,
    right: (page.width - size(theme.page.margin.right)) / 1pt,
  ))<sheetsmith-area>
]

/// The end of the sheet: its page is the page count, as `typst eval` has no context for `counter(page).final()`. After
/// a weak page break at the end it stays on the page before, so it adds no page (both verified with Typst 0.15.1).
#let end-marker = [#metadata(none)<sheetsmith-end>]

/// What `typst eval` hands the CLI after layout: the page count, the text area's edges, every unit marker with its page
/// and its distance from the left and the top of the page, every gap marker (gaps.typ: the top left and bottom right
/// corner of each blank and slot, in document order) and every column marker with its page and position, in points.
#let layout-report() = (
  pages: query(<sheetsmith-end>).first().location().page(),
  area: query(<sheetsmith-area>).first().value,
  units: query(<sheetsmith-unit>).map(marker => (
    ..marker.value,
    page: marker.location().page(),
    x: marker.location().position().x / 1pt,
    y: marker.location().position().y / 1pt,
  )),
  gaps: query(<sheetsmith-gap>).map(marker => (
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
