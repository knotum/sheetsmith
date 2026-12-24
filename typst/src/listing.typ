// The code listing (docs/specs/listings.md): the caption, then a thin frame with the lines of code, numbered on request.
// The lines arrive as strings, tabs already written as spaces (src/schema/listing.ts), and are set as raw text without a language, so nothing is highlighted, parsed or run. One
// unbreakable unit with layout markers. A line never wraps: one wider than its room gets a marker of its own, and the CLI
// fails the build at that line (src/render/layout.ts, `widePieceDiagnostics`).

#import "tokens.typ": paint, rule, size
#import "text.typ": inline-text
#import "markers.typ": piece-marker, unit

/// The lines of the listing `item` in a column as wide as `region`; `at` is its place in the IR. Needs a context.
#let code-lines(item, theme, at, region) = {
  let number(value) = text(
    font: theme.font.mono,
    size: size(theme.size.small),
    fill: paint(theme.color.text-muted),
    str(value),
  )
  let gutter = size(theme.space.paragraph)
  let numbers = if item.numbers { measure(number(item.body.len())).width + gutter } else { 0pt }
  let room = region.width - numbers
  for (index, line) in item.body.enumerate() {
    let width = measure(raw(line)).width
    // No tolerance, unlike elsewhere: a line that is wider by a hair would wrap.
    if width > room {
      place(top + left, [
        #metadata((
          block: at,
          path: ("body", index),
          within: (),
          piece: width / 1pt,
          room: room / 1pt,
        ))<sheetsmith-piece>
      ])
    }
  }
  show raw.line: line => {
    if item.numbers { box(width: numbers, { h(1fr); number(line.number); h(gutter) }) }
    line.body
  }
  raw(item.body.join("\n"), block: true)
}

/// The listing `item` (an item or a solution block) as a unit, `above` the space before it and `indent` its left inset;
/// `at` names it in the layout markers.
#let listing-block(item, theme, at, above, indent: 0pt) = unit(
  (block: at),
  above: above,
  pad(left: indent, {
    if "caption" in item {
      let caption = text(size: size(theme.size.caption), inline-text(item.caption, theme))
      piece-marker(item.caption, caption)
      block(below: size(theme.space.paragraph), caption)
    }
    block(
      width: 100%,
      stroke: rule(theme.stroke.hairline, theme.color.line),
      radius: size(theme.radius.box),
      inset: size(theme.space.paragraph),
      layout(region => code-lines(item, theme, at, region)),
    )
  }),
)
