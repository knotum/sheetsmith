// The word bank (docs/specs/wordbank.md): a thin frame with the locale's label and the entries, in the order of the IR.
// Every variant but the key prints it alike, as it holds no answer. It is one unbreakable unit with layout markers, and
// an entry with a piece wider than the frame gets a marker of its own (markers.typ, `piece-marker`).

#import "tokens.typ": rule, size
#import "text.typ": inline-text, measurable
#import "gaps.typ": overhang
#import "markers.typ": piece-marker, placed, unit

/// The frame of the word bank `item`, inset by `indent`; `at` is its place in the IR. The entries stand in columns of
/// equal width, as many as the widest entry leaves room for, row by row (W-04). Each is a paragraph (W-05).
#let wordbank-body(item, ir, theme, at, indent) = pad(left: indent, block(
  width: 100%,
  stroke: rule(theme.stroke.rule, theme.color.line),
  radius: size(theme.radius.box),
  inset: size(theme.space.paragraph),
  {
    block(below: size(theme.space.paragraph), text(weight: "semibold", ir.labels.wordbank))
    layout(region => {
      let gutter = size(theme.space.block)
      let widest = calc.max(..item.words.map(word => measure(inline-text(word, theme)).width))
      let fitting = calc.floor((region.width + gutter) / (widest + gutter))
      let columns = calc.clamp(fitting, 1, item.words.len())
      grid(
        columns: (1fr,) * columns,
        column-gutter: gutter,
        row-gutter: size(theme.space.paragraph),
        align: start + horizon,
        ..placed(item.words, at, path: ("words",)).map(word => {
          let body = inline-text(word, theme)
          piece-marker(word, measurable(word.children, theme))
          // A tall formula reaches out of its line: without its overhang it would touch the next row.
          pad(y: overhang(body), par(body))
        }),
      )
    })
  },
))

/// The word bank `item` as a unit, `above` the space before it. It is `sticky` where it introduces what follows
/// (body.typ, `sticky-items`).
#let wordbank-block(item, ir, theme, at, above, indent: 0pt, sticky: false) = unit(
  (block: at),
  above: above,
  sticky: sticky,
  wordbank-body(item, ir, theme, at, indent),
)
