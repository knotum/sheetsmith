// The page frame (docs/specs/core.md, Page layout and breaking, Structure): the running header, the footer with
// the theme's templates and the revision stamp, the fill-in line of page 1 and the title block. What appears in
// which variant follows the spec's table Output variants; the visual details that no token covers are listed in
// the pull request that adds them and settled in the page review of phase C.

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

/// The footer: the left and right templates, and between them the variant's name (solution and key only) and the
/// revision stamp (token footer.revision; absent without a revision).
#let page-footer(ir, mode, theme, revision, date) = context {
  set text(size: size(theme.size.small), fill: paint(theme.color.text-muted))
  let middle = ()
  if mode in ("solution", "key") {
    middle.push(text(weight: "semibold", fill: paint(theme.color.text), ir.labels.at("variant." + mode)))
  }
  if theme.footer.revision and revision != "" {
    middle.push(revision + " · " + date)
  }
  grid(
    columns: (1fr, auto, 1fr),
    column-gutter: size(theme.space.block),
    align: (left, center, right),
    segments(theme.footer.left), middle.join(" · "), segments(theme.footer.right),
  )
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
