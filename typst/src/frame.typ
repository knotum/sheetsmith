// The page frame (docs/specs/core.md, Page layout and breaking, Structure): the running header, the footer with
// the theme's templates and the revision stamp, the fill-in line of page 1 and the title block. What appears in
// which variant follows the spec's table Output variants; the visual details that no token covers are listed in
// the pull request that adds them and settled in the page review of phase C.

#import "markers.typ": footer-marker, header-marker, too-wide, width-tolerance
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

/// A name above a smaller tagline, or a subject above a short title. Keep each field for the line-break check.
#let lockup-fields(theme, name, detail) = {
  let fields = (:)
  let (name-key, name) = name
  let (detail-key, detail) = detail
  if name != none {
    let strong = text(font: theme.font.heading, weight: "bold", fill: paint(theme.color.text), size: 1.12em, name)
    fields.insert(name-key, strong)
  }
  if detail != none {
    fields.insert(detail-key, text(size: calc.max(7pt, 0.82 * size(theme.size.small)), detail))
  }
  fields
}

#let lockup(fields, side) = {
  set align(side)
  stack(dir: ttb, spacing: 0.18em, ..fields.values())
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
  let inline = subject + " · " + topic
  layout(region => {
    // Typst aligns the header to the bottom of its region. An extra line can put the first one off the paper.
    let bar = header.bar
    let height = region.height - if bar == none { 0pt } else { size(bar.height) + size(bar.line) }
    if bar != none and height <= 0pt {
      header-marker(if size(bar.height) >= size(bar.line) { "header.bar.height" } else { "header.bar.line" })
      return
    }
    let culprit(fields, width) = {
      let wide = fields.keys().find(field => too-wide(fields.at(field), width) != none)
      if wide != none { wide } else { fields.keys().sorted(key: field => measure(fields.at(field)).width).last() }
    }
    if not custom-header(theme) {
      let body = {
        align(right, inline)
        if header.rule {
          v(-0.4em)
          line(length: 100%, stroke: rule(theme.stroke.hairline, theme.color.line))
        }
      }
      if too-wide(inline, region.width) != none or measure(width: region.width, body).height > height {
        header-marker(culprit((subject: subject, topic: topic), region.width))
      }
      body
      return
    }

    let gap = size(theme.space.block)
    let room = height - if header.rule { gap } else { 0pt }
    let (logo-field, logo-size) = if "logo-size" in header {
      ("header.logo-size", header.logo-size)
    } else {
      ("space.problem", theme.space.problem)
    }
    let edge = if header.logo == none { 0pt } else { size(logo-size) }
    let free = region.width - gap - if header.logo == none { 0pt } else { edge + gap }
    if room <= 0pt or free + edge <= 0pt {
      header-marker("space.block")
      return
    }
    if edge > room or free <= 0pt {
      header-marker(logo-field)
      return
    }
    let style = header.at("right", default: "inline")
    let names = lockup-fields(theme, ("header.name", header.name), ("header.tagline", header.tagline))
    let titles = if style == "inline" { (subject: subject, topic: topic) } else {
      lockup-fields(theme, ("subject", subject), (style, ir.meta.at(style)))
    }
    let left-side = lockup(names, left)
    let right-side = if style == "inline" { inline } else { lockup(titles, right) }
    let fits(fields, side, width) = fields.len() == 0 or (
      width > 0pt and fields.values().all(value => too-wide(value, width) == none)
        and measure(width: width, side).height <= room
    )

    // Keep the right side at its natural width while the left fits. Otherwise try the name at full width.
    // If both must wrap, find the least room the left needs without losing its first line above the page.
    let start = calc.max(0pt, free - measure(right-side).width)
    if not fits(names, left-side, start) {
      let high = calc.min(free, measure(left-side).width)
      if not fits(names, left-side, high) {
        header-marker(culprit(names, high))
        return
      }
      if not fits(titles, right-side, free - high) {
        let low = start
        while high - low > width-tolerance {
          let middle = (low + high) / 2
          if fits(names, left-side, middle) { high = middle } else { low = middle }
        }
      }
      start = high
    }
    if not fits(titles, right-side, free - start) {
      // When both fit alone, point to the side that needs over half the available width.
      let left-limits = start > free / 2 and fits(titles, right-side, free)
      header-marker(if left-limits { culprit(names, start) } else { culprit(titles, free - start) })
      return
    }
    let logo = if header.logo != none {
      box(width: edge, height: edge, radius: edge / 4, clip: true,
        image(theme.logo, format: "png", width: edge, height: edge, fit: "contain", alt: header.name))
    }
    grid(
      columns: if logo == none { (start, 1fr) } else { (edge, start, 1fr) },
      column-gutter: gap,
      align: (col, _) => horizon + if col == (if logo == none { 1 } else { 2 }) { right } else { left },
      ..if logo == none { () } else { (logo,) },
      left-side, right-side,
    )
    if header.rule {
      block(above: gap, width: 100%, height: 0pt, stroke: (top: rule(theme.stroke.hairline, theme.color.line)))
    }
  })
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

/// Both texts of the title block, shared with the width check. Only the printed fields need room.
#let title-headings(ir, mode, theme) = {
  let meta = ir.meta
  let muted = theme.title.at("muted", default: false)
  let title = {
    // The title stays on the first page even when the body's first unit moves to the next one.
    show heading: set block(sticky: false)
    if muted {
      show heading.where(level: 1): set text(tracking: -0.025em)
      heading(level: 1, meta.title)
    } else { heading(level: 1, meta.title) }
  }
  let eyebrow = if theme.title.eyebrow {
    let parts = if mode in ("solution", "key") {
      (kind: ir.labels.at("variant." + mode))
    } else if "eyebrow" in meta {
      (eyebrow: meta.eyebrow)
    } else {
      (kind: ir.labels.at("kind." + meta.kind), subject: subject-name(ir), ..if "unit" in meta { (unit: meta.unit) })
    }
    let style(label) = text(
      size: size(theme.size.eyebrow),
      weight: if muted { "bold" } else { "semibold" },
      tracking: if muted { 0.12em } else { 0pt },
      fill: paint(if muted { theme.color.text-muted } else { theme.color.accent }),
      upper(label),
    )
    (body: style(parts.values().join(" · ")), parts: parts.pairs().map(((key, label)) => (key, style(label))))
  }
  (title, eyebrow)
}

/// The title block: eyebrow, title and optional accent mark.
#let title-block(ir, mode, theme) = {
  let (title, eyebrow) = title-headings(ir, mode, theme)
  if eyebrow != none { block(below: size(theme.space.paragraph), eyebrow.body) }
  title
  let mark = theme.title.accent-mark
  if mark != false {
    let bar = theme.header.bar
    let fill = if bar == none { paint(theme.color.accent) } else { gradient.linear(..bar.line-colors.map(paint)) }
    let height = size(mark.height)
    block(above: size(theme.space.part), width: size(mark.width), height: height, radius: height / 2, fill: fill)
  }
}
