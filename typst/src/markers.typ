// Layout markers (docs/specs/core.md, Page breaking). Every unbreakable unit is one block that holds a start and an
// end marker. Typst lets an unbreakable block that is taller than the text area run off the page without a warning
// (verified), so after layout the CLI reads the markers back (`typst eval --in render.typ`, which calls
// `layout-report`) and fails the build with layout/oversize when a unit's end lies below the text area or on another
// page than its start (src/render/layout.ts).
//
// Both markers sit inside the unit's block: a metadata element between two blocks belongs to the content after it and
// can land on the next page with that content. The end marker is not simply put after the content either: a unit
// that does not fit is laid out in one region, and a breakable block or a grid row inside it is cut to that region's
// height, so a marker after it would sit at the bottom edge of the text area however far the content runs over (both
// verified with Typst 0.15.1). The unit's content is therefore measured at its width without a height limit, and the
// end marker is placed that far below the start marker. Metadata prints nothing, so markers change no page.

#import "tokens.typ": size

/// An unbreakable unit with its markers. `key` names it for the CLI: `(part: id, field: n)`, the part's prompt with
/// its first field being field 0. Further arguments go to the block (its spacing).
#let unit(key, body, ..args) = block(breakable: false, ..args, layout(region => {
  let height = measure(width: region.width, body).height
  [#metadata((edge: "start", ..key))<sheetsmith-unit>]
  place(top + left, dy: height, [#metadata((edge: "end", ..key))<sheetsmith-unit>])
  body
}))

/// The bottom and right edges of the text area in points from the top and the left of the page, once per sheet: the
/// line no unit may cross, and where a gap of width `line` ends.
#let area-marker(theme) = context [
  #metadata((
    bottom: (page.height - size(theme.page.margin.bottom)) / 1pt,
    right: (page.width - size(theme.page.margin.right)) / 1pt,
  ))<sheetsmith-area>
]

/// What `typst eval` hands the CLI after layout: the text area's edges, every unit marker with its page and its
/// distance from the top of the page, and every gap marker (gaps.typ: the top left and bottom right corner of each
/// blank and slot, in document order) with its page and position, in points.
#let layout-report() = (
  area: query(<sheetsmith-area>).first().value,
  units: query(<sheetsmith-unit>).map(marker => (
    ..marker.value,
    page: marker.location().page(),
    y: marker.location().position().y / 1pt,
  )),
  gaps: query(<sheetsmith-gap>).map(marker => (
    ..marker.value,
    page: marker.location().page(),
    x: marker.location().position().x / 1pt,
    y: marker.location().position().y / 1pt,
  )),
)
