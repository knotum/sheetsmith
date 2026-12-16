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

/// The bottom edge of the text area in points from the top of the page, once per sheet: the line no unit may cross.
#let area-marker(theme) = context [
  #metadata((bottom: (page.height - size(theme.page.margin.bottom)) / 1pt))<sheetsmith-area>
]

/// What `typst eval` hands the CLI after layout: the text area's bottom edge and every marker with its page and its
/// distance from the top of the page, in points.
#let layout-report() = (
  area: query(<sheetsmith-area>).first().value,
  units: query(<sheetsmith-unit>).map(marker => (
    ..marker.value,
    page: marker.location().page(),
    y: marker.location().position().y / 1pt,
  )),
)
