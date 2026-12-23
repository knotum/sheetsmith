// Notes (docs/specs/core.md, Blocks; slice B4): a highlighted box with the localised name of its kind (definition,
// rule, formula, example, warning; `note.<kind>` in the locale), an optional title and text. A note is one unbreakable
// unit (spec: Page breaking) with layout markers, so the CLI fails a note taller than the text area with
// layout/oversize (src/render/layout.ts) instead of letting it run off the page.
//
// Visual details no token covers (decided in slice B4, settled in the phase C page review): the box is filled with
// color.surface, rounded by radius.note and inset by space.paragraph; its first line is the kind's name, semibold in
// color.accent, then " · " and the title, semibold; every kind looks alike apart from its name.

#import "tokens.typ": paint, size
#import "text.typ": inline-text, text-blocks
#import "markers.typ": piece-marker, unit

/// The note `item` (an item or a solution block), `above` the space before it and `indent` its left inset; `at`
/// names it in the layout markers.
#let note-block(item, ir, theme, at, above, indent: 0pt) = unit(
  (block: at),
  above: above,
  pad(left: indent, block(
    width: 100%,
    fill: paint(theme.color.surface),
    radius: size(theme.radius.note),
    inset: size(theme.space.paragraph),
    {
      let kind = text(weight: "semibold", fill: paint(theme.color.accent), ir.labels.at("note." + item.kind))
      let title = if "title" in item { text(weight: "semibold", inline-text(item.title, theme)) }
      // The kind's name is no text of the document: too wide, it is reported at the note's `kind`, beside its text.
      if "place" in item.text {
        let at = item.text.place
        piece-marker((place: (..at, path: at.path.slice(0, -1) + ("kind",))), kind)
      }
      if title != none { piece-marker(item.title, title) }
      block(below: size(theme.space.paragraph), {
        kind
        if title != none [ · #title]
      })
      text-blocks(item.text, theme)
    },
  )),
)
