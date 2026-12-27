// `sheet`: one document in one variant (docs/specs/core.md, Render pipeline, step 3). It reads only its arguments:
// the IR (the student form in write and compact, E-07), the variant, the theme tokens with the footer's
// templates already expanded by the CLI, the paper size, the revision stamp, and `figure-bytes`, the function of the
// staged render.typ that reads a figure the CLI staged (figure.typ).

#import "tokens.typ": paint, size
#import "frame.typ": band, custom-header, header-fields, page-footer, page-header, title-block
#import "body.typ": body
#import "key.typ": key
#import "markers.typ": area-marker, end-marker
#import "widths.typ": text-widths

#let variants = ("write", "compact", "solution", "key")
#let papers = (a4: "a4", letter: "us-letter")

/// Renders `ir` in the variant `mode`. `revision` and `date` are empty strings when there is no stamp; `figure-bytes`
/// reads a figure by its path from the content root. `bottom`, in points from the top of the page, replaces the bottom
/// edge of the paper's text area: the CLI lays a sheet out on one tall page to measure how far it runs over its only
/// allowed page (src/render/pages.ts), and never prints that page.
#let sheet(ir, mode, theme, paper, revision, date, figure-bytes: none, bottom: none) = {
  assert(ir.ir == 1, message: "sheetsmith: this package reads IR version 1, not " + str(ir.ir))
  assert(mode in variants, message: "sheetsmith: unknown variant " + mode)
  let student = mode in ("write", "compact")
  // No answer in a student variant: the CLI hands write and compact the student form, which holds none. A full IR
  // here is a bug in the CLI, and rendering it could print an answer.
  assert(
    (ir.form == "student") == student,
    message: "sheetsmith: the " + mode + " variant needs the " + (if student { "student" } else { "full" }) + " IR",
  )
  let meta = ir.meta
  // What a gap to fill in is called in the tagged PDF (gaps.typ). It goes with the theme, which every text has.
  let theme = (..theme, gap-label: "[" + ir.labels.gap + "]")
  let (lang, ..rest) = meta.lang.split("-")
  let region = rest.find(part => part.len() == 2)

  set document(title: meta.title, author: meta.at("authors", default: ()))
  set page(
    paper: papers.at(paper),
    ..if bottom != none { (height: bottom * 1pt + size(theme.page.margin.bottom)) },
    margin: (
      left: size(theme.page.margin.left),
      right: size(theme.page.margin.right),
      top: size(theme.page.margin.top),
      bottom: size(theme.page.margin.bottom),
    ),
    ..if theme.header.bar != none { (background: band(theme)) },
    ..if custom-header(theme) { (header-ascent: 22%) },
    header: page-header(ir, theme),
    footer: page-footer(ir, mode, theme, revision, date),
  )
  // A line box of exactly 1em, so the token size.leading is the distance between baselines.
  set text(
    font: theme.font.body,
    size: size(theme.size.body),
    fill: paint(theme.color.text),
    lang: lang,
    region: region,
    hyphenate: theme.text.hyphenate,
    top-edge: 0.8em,
    bottom-edge: -0.2em,
  )
  set par(
    justify: theme.text.justify,
    leading: (theme.size.leading - 1) * 1em,
    spacing: size(theme.space.paragraph),
  )
  set list(spacing: size(theme.space.paragraph) / 2)
  set enum(spacing: size(theme.space.paragraph) / 2)
  // Typst sets raw text in 0.8em of the text around it, and relative sizes multiply: 1.125em makes inline code 0.9em,
  // close to the body's x-height in the default fonts.
  show raw: set text(font: theme.font.mono, size: 1.125em)
  show link: set text(fill: paint(theme.color.accent))
  // Formulas in the theme's math font. A show rule with a function, so the family is looked up only when an equation
  // is shown: a set rule looks it up at once, and a theme's missing math font would fail every document (verified).
  show math.equation: it => {
    set text(font: theme.font.math)
    it
  }
  show heading: set text(font: theme.font.heading)
  show heading: set block(above: size(theme.space.block), below: size(theme.space.paragraph))
  show heading.where(level: 1): set text(size: size(theme.size.h1), weight: theme.title.at("weight", default: 700))
  show heading.where(level: 2): set text(size: size(theme.size.h2), weight: theme.at("problem", default: (:)).at("weight", default: 700))
  // Headings inside a problem and a solution set their own size and weight (text.typ, sub-heading): their level
  // follows the structure around them, their look does not.

  area-marker(theme)
  if student { header-fields(ir, theme) }
  title-block(ir, mode, theme)
  if mode == "key" { key(ir, theme) } else { body(ir, mode, theme, figure-bytes) }
  text-widths(ir, mode, theme)
  end-marker
}
