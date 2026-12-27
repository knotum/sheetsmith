// Gaps (docs/specs/core.md, Gaps): what a variant shows of a gap. The normaliser has resolved every gap (E-07): write
// and compact read the student IR, whose gaps hold only their width, so they can draw nothing but a blank; solution
// and key read the full IR, whose gaps hold their answer. Whether an answer is printed follows from the data alone.
//
// - A text gap is a blank on a writing line in write and compact, and its answer, highlighted, in solution.
// - A math gap is an empty slot in write and compact, and its answer, highlighted, in solution (math.typ binds both
//   to the formula's \gapslot and \gapanswer).
// - The key lists the answers per part (key.typ).
//
// Widths come from tokens: field.gap-s, -m, -l for the size classes, the rest of the line for `line`, the length as
// written otherwise; a math slot is at least field.gap-math-min wide and high, in exponents and fractions too (its
// lengths are absolute). Every blank and slot carries layout markers at its corners, which the CLI reads back after
// layout (src/render/layout.ts), so a test can measure it. A gap to fill in also has a label in the tagged PDF,
// `gap-area`.
//
// Visual details no token covers (decided in slice B2, settled in the phase C page review): a text blank is a line in
// the field stroke at the bottom edge of the text line, so handwriting rests on it as on a writing line; a math slot
// is a box in the field stroke with the box radius, centred on the maths axis.

#import "tokens.typ": paint, rule, size

/// The width of a gap of the size class or length `width`: a fraction of the line for `line`.
#let gap-width(width, theme) = {
  if width == "line" { 1fr } else if width in ("s", "m", "l") { size(theme.field.at("gap-" + width)) } else {
    size(width)
  }
}

/// The layout markers of a blank or slot, for the CLI's layout report: the start at the top left corner of the box
/// it is placed in, the end at the bottom right. Metadata prints nothing, so the markers change no layout.
#let start-marker(kind) = place(top + left, [#metadata((edge: "start", kind: kind))<sheetsmith-gap>])
#let end-marker(kind) = place(bottom + right, [#metadata((edge: "end", kind: kind))<sheetsmith-gap>])
#let marked(kind) = start-marker(kind) + end-marker(kind)

/// The area of a gap to fill in for the tagged PDF (docs/specs/blanks.md): an image as large as the box it is placed in,
/// with the gap's label as alt text, that paints nothing and takes no room. Typst tags strokes and empty boxes as
/// artifacts, and a `figure` around them stays a tag without content (verified with Typst 0.15.1). In a formula the
/// image gets no tag of its own, but gives the tag of a formula made of slots alone some content.
#let gap-area(theme) = place(top + left, image(
  bytes("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'/>"),
  format: "svg",
  alt: theme.gap-label,
  width: 100%,
  height: 100%,
  fit: "stretch",
))

/// The highlight of an answer (tokens highlight.weight, highlight.color and highlight.underline), as a result has it.
#let highlighted(theme, body) = {
  let styled = text(weight: theme.highlight.weight, fill: paint(theme.highlight.color), body)
  if theme.highlight.underline { underline(styled) } else { styled }
}

/// Whether the inline nodes `nodes` hold a formula, at any depth.
#let has-formula(nodes) = nodes.any(node => (
  node.type == "math" or ("children" in node and has-formula(node.children))
))

/// How far the formulas in `line` reach below its line box. Typst lets a formula in a line, such as a fraction, stand
/// out of the box by part of the leading; without leading the box holds all of it (verified with Typst 0.15.1). The
/// strut is higher than any formula in a line, so the two heights differ by what is below the baseline alone. Needs a
/// context.
#let overhang(line, leading: none) = {
  let strutted = box(height: 20em) + line
  measure({ set par(leading: 0pt); strutted }).height - measure({
    set par(leading: leading) if leading != none
    strutted
  }).height
}

/// A result as a paragraph with the highlight of an answer: `(line, body)`, the line as it is set, to measure, and the
/// paragraph. `nodes` are the result's inline nodes and `line` their content.
///
/// The text decoration `underline` skips formulas, and formulas have no bold (`math-answer`), so in a result with a
/// formula both would mark only the words and commas around it (docs/specs/print.md, P-02). Such a result is set in one
/// weight with one rule below all of it instead, as wide as the result. `math.underline` on each formula would leave
/// gaps between them and keep a long formula from breaking.
#let highlighted-result(nodes, line, theme) = {
  if not (theme.highlight.underline and has-formula(nodes)) {
    let line = highlighted(theme, line)
    return (line: line, body: par(line))
  }
  let line = text(fill: paint(theme.highlight.color), line)
  let stroke = rule(theme.stroke.rule, theme.highlight.color)
  // Outset, not inset: the rule takes no room, so it moves nothing after it.
  let body = context block(
    stroke: (bottom: stroke),
    outset: (bottom: overhang(line) + size(theme.stroke.rule) * 2),
    par(line),
  )
  (line: line, body: body)
}

/// A blank of `width`, its line at the bottom edge of the text line (the body's bottom-edge, 0.2em below the baseline).
#let blank(width, theme, body) = box(
  width: width,
  height: 1em,
  baseline: 0.2em,
  stroke: (bottom: rule(theme.stroke.field, theme.color.field-line)),
  body,
)

/// A text gap: its answer, highlighted, where the IR holds one (solution); else a blank of its width on the line.
///
/// `line` is the rest of the line, and what follows starts the next one, in every variant. Its blank is at least as
/// long as the size class `s`, or it starts on the next line: a box of that width joined without a break (a word
/// joiner) to a box that takes the rest of the line (decided in slice B2; without the minimum, a `line` gap at the
/// end of a full line would be a few millimetres long, and two in a row would share one line).
///
/// In a box (`boxed`: a given value, which body.typ sets as one unbreakable entry of its row) there is no line to end:
/// a `line` gap is a blank of the size class `s` there (decided in slice B2; its 1fr and line break would put the
/// label, the blank and the value on three lines).
#let text-gap(node, theme, boxed: false) = {
  let line = node.width == "line" and not boxed
  let width = if node.width == "line" { "s" } else { node.width }
  let shown = if "answer" in node {
    highlighted(theme, node.answer)
  } else if line {
    // One gap in two boxes: only the first has the label.
    let least = blank(gap-width("s", theme), theme, start-marker("text") + gap-area(theme))
    least + sym.wj + blank(1fr, theme, end-marker("text"))
  } else {
    blank(gap-width(width, theme), theme, marked("text") + gap-area(theme))
  }
  if line { shown + linebreak() } else { shown }
}

/// The empty slot of a math gap of `width`: at least field.gap-math-min, centred on the maths axis (0.25em above the
/// baseline). Its lengths are absolute, so it keeps its size in an exponent or a fraction.
#let math-slot(width, theme) = {
  let (min-width, min-height) = theme.field.gap-math-min.map(size)
  let height = min-height
  box(
    width: calc.max(gap-width(width, theme), min-width),
    height: height,
    baseline: height / 2 - 0.25em,
    stroke: rule(theme.stroke.field, theme.color.field-line),
    radius: size(theme.radius.box) / 4,
    marked("math") + gap-area(theme),
  )
}

/// The answer of a math gap in a formula: the highlight's colour, and underlined in the maths sense when the highlight
/// is. Not its weight (decided in slice B2): maths has no weight of its own, and `math.bold` sets other letters, bold
/// ones, which in physics are vectors, and which the text layer no longer reads as the letters the author wrote.
#let math-answer(body, theme) = {
  let styled = text(fill: paint(theme.highlight.color), body)
  if theme.highlight.underline { math.underline(styled) } else { styled }
}

/// Whether the inline nodes `nodes` hold a gap, a text gap or a formula with gaps, at any depth.
#let has-gap(nodes) = nodes.any(node => (
  node.type == "gap" or "gaps" in node or ("children" in node and has-gap(node.children))
))

/// Whether a block (a paragraph, a list or display math) holds a gap.
#let block-has-gap(node) = {
  if node.type == "paragraph" { has-gap(node.children) } else if node.type == "list" {
    node.items.any(has-gap)
  } else { "gaps" in node }
}

/// `body`, a block that holds gaps, with a line pitch of at least the token space.gap-line-pitch: room to write in
/// the blanks. The pitch is the distance between baselines, the line box being 1em (sheet.typ), so the leading is the
/// pitch less 1em; the spacing between list items gets the same.
#let pitched(theme, body) = context {
  let wanted = size(theme.space.gap-line-pitch) - text.size
  let leading = calc.max(par.leading.to-absolute(), wanted)
  set par(leading: leading)
  set list(spacing: calc.max(list.spacing.to-absolute(), leading))
  set enum(spacing: calc.max(enum.spacing.to-absolute(), leading))
  body
}
