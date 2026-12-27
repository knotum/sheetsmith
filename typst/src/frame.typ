// The page frame (docs/specs/core.md, Page layout and breaking, Structure): the running header, the footer with
// the theme's templates and the revision stamp, the fill-in line of page 1 and the title block. What appears in
// which variant follows the spec's table Output variants; the visual details that no token covers are listed in
// the pull request that adds them and settled in the page review of phase C.

#import "markers.typ": footer-marker, too-wide
#import "tokens.typ": paint, rule, size

/// The subject's name in the document's language, which the CLI puts into the labels.
#let subject-name(ir) = ir.labels.subject

/// The band belongs to the paper background, independent of the margins and running text.
#let band(theme) = {
  let bar = theme.header.bar
  if bar == none { return none }
  align(top + left, stack(
    dir: ttb,
    rect(width: 100%, height: size(bar.height), fill: paint(bar.color), stroke: none),
    rect(width: 100%, height: size(bar.line), fill: gradient.linear(..bar.line-colors.map(paint)), stroke: none),
  ))
}

/// A name above a smaller tagline, or a subject above a short title.
#let lockup(name, detail, theme, side) = {
  set align(side)
  stack(
    dir: ttb,
    spacing: 0.18em,
    if name != none { text(font: theme.font.heading, weight: "bold", fill: paint(theme.color.text), size: 1.12em, name) },
    if detail != none { text(size: calc.max(7pt, 0.82 * size(theme.size.small)), detail) },
  )
}

#let custom-header(theme) = {
  let header = theme.header
  header.logo != none or header.name != none or header.tagline != none or header.at("right", default: "inline") != "inline"
}

#let page-header(ir, theme) = {
  set text(size: size(theme.size.small), fill: paint(theme.color.text-muted))
  let header = theme.header
  let subject = subject-name(ir)
  let topic = ir.meta.topic
  if not custom-header(theme) {
    align(right, subject + " · " + topic)
    if header.rule {
      v(-0.4em)
      line(length: 100%, stroke: rule(theme.stroke.hairline, theme.color.line))
    }
    return
  }
  let style = header.at("right", default: "inline")
  let logo = if header.logo != none {
    let edge = size(header.at("logo-size", default: theme.space.problem))
    box(width: edge, height: edge, radius: edge / 4, clip: true,
      image(theme.logo, format: "png", width: edge, height: edge, fit: "contain", alt: header.name))
  }
  let gap = size(theme.space.block)
  let left-side = lockup(header.name, header.tagline, theme, left)
  let right-side = if style == "inline" { subject + " · " + topic } else {
    lockup(subject, if style == "title" { ir.meta.title } else { topic }, theme, right)
  }
  grid(
    columns: if logo == none { (1fr, auto) } else { (auto, 1fr, auto) },
    column-gutter: gap,
    align: (col, _) => horizon + if col == (if logo == none { 1 } else { 2 }) { right } else { left },
    ..if logo == none { () } else { (logo,) },
    left-side, right-side,
  )
  if header.rule {
    block(above: gap, width: 100%, height: 0pt, stroke: (top: rule(theme.stroke.hairline, theme.color.line)))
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
    } else if "eyebrow" in meta {
      (meta.eyebrow,)
    } else {
      (ir.labels.at("kind." + meta.kind), subject-name(ir), meta.at("unit", default: none)).filter(part => part != none)
    }
    let muted = theme.title.at("muted", default: false)
    block(
      below: size(theme.space.paragraph),
      text(
        size: size(theme.size.eyebrow),
        weight: if muted { "bold" } else { "semibold" },
        tracking: if muted { 0.12em } else { 0pt },
        fill: paint(if muted { theme.color.text-muted } else { theme.color.accent }),
        upper(eyebrow.join(" · ")),
      ),
    )
  }
  // Not sticky, unlike other headings: the title stays on the first page, even when the body's first unit moves to
  // the next one with the sticky blocks before it (problem header, given values, a short text).
  show heading: set block(sticky: false)
  if theme.title.at("muted", default: false) {
    show heading.where(level: 1): set text(tracking: -0.025em)
    heading(level: 1, meta.title)
  } else { heading(level: 1, meta.title) }
  let mark = theme.title.accent-mark
  if mark != false {
    let bar = theme.header.bar
    let fill = if bar == none { paint(theme.color.accent) } else { gradient.linear(..bar.line-colors.map(paint)) }
    let height = size(mark.height)
    block(above: size(theme.space.part), width: size(mark.width), height: height, radius: height / 2, fill: fill)
  }
}
