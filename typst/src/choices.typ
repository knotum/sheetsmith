// Fields to tick (docs/specs/lab.md, slice C1b, L-14 to L-16): the options of a choice and true/false statements.
//
// Whether a box is crossed follows from the data alone: write and compact read the student IR, whose entries hold only
// their text; in solution an entry's `correct` crosses its box. Every box is an image with alt text ("Empty box"), so
// the tagged PDF announces it: beside an option as the label of a list item, beside a statement as a table cell under
// the word it stands for.

#import "tokens.typ": paint, rule, size
#import "text.typ": inline-text, measurable
#import "gaps.typ": highlighted
#import "markers.typ": misfit-marker, too-wide

/// Whether `field` is one of the fields drawn here, which every variant but the key prints.
#let is-ticked(field) = field.type in ("choices", "truefalse")

/// A box of field.grid, crossed or empty, centred on the first line of the text beside it. It takes the height of that
/// line (1em, sheet.typ) only; `overhang` is what it needs above and below.
#let tick-box(crossed, labels, theme) = {
  let side = size(theme.field.grid)
  let edge = size(theme.stroke.field)
  let line(width, colour) = "stroke='" + paint(colour).to-hex() + "' stroke-width='" + str(width / side) + "'"
  let square = {
    let (at, length) = (str(edge / side / 2), str(1 - edge / side))
    "<rect x='" + at + "' y='" + at + "' width='" + length + "' height='" + length + "' fill='none' "
    line(edge, theme.color.text)
    "/>"
  }
  let cross = if crossed {
    "<path d='M.22 .22L.78 .78M.78 .22L.22 .78' " + line(size(theme.stroke.rule), theme.highlight.color) + "/>"
  }
  let svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'>" + square + cross + "</svg>"
  pad(y: (1em - side) / 2, image(
    bytes(svg),
    format: "svg",
    alt: labels.at(if crossed { "choice.crossed" } else { "choice.empty" }),
    width: side,
    height: side,
  ))
}

/// How far a box reaches above and below its line. Needs a context.
#let overhang(theme) = calc.max(0pt, (size(theme.field.grid) - text.size) / 2)

/// The markers of the entries that hold a piece wider than `room`; `bodies` are the entries' texts as `(body, measured)`.
#let entry-misfits(bodies, room, key) = {
  // Boxes may leave no room at all in a narrow column; `too-wide` measures only in some.
  let room = calc.max(room, 1pt)
  for (index, (_, measured)) in bodies.enumerate() {
    let piece = too-wide(measured, room)
    if piece != none { misfit-marker(key, "entry", piece, room, nth: index + 1) }
  }
}

/// The options in `field.columns` columns, but never more than there are options. Each column is a list of its own, filled
/// one after the other; when the options do not divide evenly, the first columns hold one more (L-16).
#let choices-area(field, key, labels, theme) = layout(region => {
  let side = size(theme.field.grid)
  let (gutter, indent) = (size(theme.space.block), size(theme.space.paragraph))
  let entries = field.choices
  let correct(entry) = entry.at("correct", default: false)
  let bodies = entries.map(entry => {
    let styled = if correct(entry) { highlighted.with(theme) } else { body => body }
    (styled(inline-text(entry.text, theme)), styled(measurable(entry.text.children, theme)))
  })
  let columns = calc.min(field.columns, entries.len())
  let width = (region.width - (columns - 1) * gutter) / columns
  entry-misfits(bodies, width - side - indent, key)
  let (rows, longer) = (calc.quo(entries.len(), columns), calc.rem(entries.len(), columns))
  // The index of the first option of `column`; that of the column after the last is the number of options.
  let first-of(column) = column * rows + calc.min(column, longer)
  let list(column) = enum(
    start: first-of(column) + 1,
    // The number of an item only finds its box; nothing prints it.
    numbering: number => tick-box(correct(entries.at(number - 1)), labels, theme),
    number-align: start + top,
    indent: 0pt,
    body-indent: indent,
    spacing: indent + 2 * overhang(theme),
    ..bodies.slice(first-of(column), first-of(column + 1)).map(((body, _)) => body),
  )
  pad(y: overhang(theme), grid(
    columns: (width,) * columns,
    column-gutter: gutter,
    ..range(columns).map(list),
  ))
})

/// The statements as a table: each with a box under the word for true and one under the word for false.
#let truefalse-area(field, key, labels, theme) = layout(region => {
  let inset = (x: size(theme.space.paragraph), y: size(theme.space.paragraph) / 2)
  let head(name) = text(weight: "semibold", labels.at("choice." + name))
  let words = ("true", "false").map(head)
  let word-width = calc.max(size(theme.field.grid), ..words.map(word => measure(word).width)) + 2 * inset.x
  let bodies = field.truefalse.map(entry => (
    inline-text(entry.text, theme),
    measurable(entry.text.children, theme),
  ))
  entry-misfits(bodies, region.width - 2 * word-width - inset.x, key)
  let row(entry, (body, _)) = {
    // No `correct` in the student IR: neither box is crossed.
    let correct = entry.at("correct", default: none)
    (body, tick-box(correct == true, labels, theme), tick-box(correct == false, labels, theme))
  }
  table(
    columns: (1fr, word-width, word-width),
    align: (x, _) => horizon + if x == 0 { left } else { center },
    // The statements start at the edge of the column, as every other field does.
    inset: (x, y) => (
      left: if x == 0 { 0pt } else { inset.x },
      right: inset.x,
      y: inset.y + if y > 0 { overhang(theme) },
    ),
    stroke: (_, y) => (
      bottom: if y == 0 { rule(theme.stroke.rule, theme.color.line) } else {
        rule(theme.stroke.hairline, theme.color.line)
      },
    ),
    table.header(head("statement"), ..words),
    ..field.truefalse.zip(bodies).map(((entry, body)) => row(entry, body)).flatten(),
  )
})

/// The options or the statements of `field`, without its label. `key` names the field in its layout markers.
#let ticked-area(field, key, labels, theme) = {
  let area = if field.type == "choices" { choices-area } else { truefalse-area }
  area(field, key, labels, theme)
}

/// What the key lists for `field` (L-16): the text of each correct option, or the statements' words as one entry.
#let correct-entries(field, labels, theme) = if field.type == "choices" {
  field.choices.filter(entry => entry.correct).map(entry => inline-text(entry.text, theme))
} else {
  (field.truefalse.map(entry => labels.at(if entry.correct { "choice.true" } else { "choice.false" })).join(", "),)
}
