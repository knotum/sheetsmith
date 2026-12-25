// The page frame (docs/specs/core.md, Page layout and breaking, Structure): the running header, the footer with
// the theme's templates and the revision stamp, the fill-in line of page 1 and the title block. What appears in
// which variant follows the spec's table Output variants; the visual details that no token covers are listed in
// the pull request that adds them and settled in the page review of phase C.

#import "markers.typ": footer-marker, too-wide
#import "tokens.typ": paint, rule, size

/// The subject's name in the document's language, which the CLI puts into the labels.
#let subject-name(ir) = ir.labels.subject

/// The running header: subject · topic at the right, a hairline below (token header.rule).
#let page-header(ir, theme) = {
  set text(size: size(theme.size.small), fill: paint(theme.color.text-muted))
  align(right, subject-name(ir) + " · " + ir.meta.topic)
  if theme.header.rule {
    v(-0.4em)
    line(length: 100%, stroke: rule(theme.stroke.hairline, theme.color.line))
  }
}

/// An expanded token template (src/theme/template.ts): text segments and the two page counters.
#let segments(template) = {
  let segment-content(segment) = if "text" in segment {
    segment.text
  } else if segment.counter == "page" {
    counter(page).display()
  } else {
    str(counter(page).final().first())
  }
  template.map(segment-content).join()
}

/// The least distance between the footer's last line and the paper's edge (docs/specs/print.md, P-09).
#let footer-clearance = 3mm

/// The footer: the left and right templates, and between them the variant's name (solution and key only) and the
/// revision stamp (token footer.revision; absent without a revision).
///
/// The middle is centred. When a side then has no room, the middle moves: the first arrangement that fits wins. When
/// none fits, a marker fails the build, as Typst drops the lines below the paper's edge without a warning (P-09).
#let page-footer(ir, mode, theme, revision, date) = {
  set text(size: size(theme.size.small), fill: paint(theme.color.text-muted))
  layout(region => {
    let middle = ()
    if mode in ("solution", "key") {
      middle.push(text(weight: "semibold", fill: paint(theme.color.text), ir.labels.at("variant." + mode)))
    }
    if theme.footer.revision and revision != "" {
      middle.push(revision + " · " + date)
    }
    let gutter = size(theme.space.block)
    let cells = (segments(theme.footer.left), middle.join(" · "), segments(theme.footer.right)).map(cell => [#cell])
    let row(widths) = grid(columns: widths, column-gutter: gutter, align: (left, center, right), ..cells)

    let (left-width, middle-width, right-width) = cells.map(cell => measure(cell).width)
    let middle-width = calc.min(middle-width, region.width - 2 * gutter)
    let free = region.width - 2 * gutter - middle-width
    // Centred; then one side on one line and the rest for the other; then both by the length of their text.
    let shared = free * (left-width / calc.max(left-width + right-width, 1pt))
    let arrangements = (free / 2, free - right-width, left-width, shared).map(left => (left, middle-width, free - left))

    let fits(widths) = {
      let columns-fit = cells.zip(widths).all(((cell, width)) => {
        width >= 0pt and (measure(cell).width == 0pt or (width > 0pt and too-wide(cell, width) == none))
      })
      if not columns-fit { return false }
      let height = measure(width: region.width, row(widths)).height
      height == 0pt or height <= region.height - footer-clearance
    }
    let fitting = arrangements.find(fits)
    if fitting == none { footer-marker }
    row(if fitting == none { arrangements.first() } else { fitting })
  })
}

/// The fill-in line of page 1: "Name ____ Date ____", in write and compact only. The name gets the remaining width.
#let header-fields(ir, theme) = {
  let fields = ir.meta.at("header_fields", default: theme.header.fields)
  if fields.len() == 0 { return }
  let stroke = rule(theme.stroke.field, theme.color.field-line)
  let widths = (name: 1fr, date: 45mm, class: 30mm)
  block(
    below: size(theme.space.problem),
    grid(
      columns: fields.map(field => widths.at(field)),
      column-gutter: size(theme.space.problem),
      ..fields.map(field => box(width: 100%)[
        #text(fill: paint(theme.color.text-muted), ir.labels.at("header." + field))
        #box(width: 1fr, stroke: (bottom: stroke))
      ]),
    ),
  )
}

/// The title block: the eyebrow (kind · subject · unit, or the variant's name in solution and key) and the title.
#let title-block(ir, mode, theme) = {
  let meta = ir.meta
  if theme.title.eyebrow {
    let eyebrow = if mode in ("solution", "key") {
      (ir.labels.at("variant." + mode),)
    } else {
      (ir.labels.at("kind." + meta.kind), subject-name(ir), meta.at("unit", default: none)).filter(part => part != none)
    }
    block(
      below: size(theme.space.paragraph),
      text(
        size: size(theme.size.eyebrow),
        weight: "semibold",
        fill: paint(theme.color.accent),
        upper(eyebrow.join(" · ")),
      ),
    )
  }
  // Not sticky, unlike other headings: the title stays on the first page, even when the body's first unit moves to
  // the next one with the sticky blocks before it (problem header, given values, a short text).
  show heading: set block(sticky: false)
  heading(level: 1, meta.title)
}
