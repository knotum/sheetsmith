// A part in write, compact and solution (docs/specs/core.md, Part fields, Output variants, Page breaking); the key
// lists parts in key.typ. What a variant shows follows the spec's table:
//
// - write: the prompt and the work fields with their labels;
// - compact: the prompt, the starter of a code field as plain lines, the fields to tick (choices.typ) and the tables to
//   fill in, an open one with a single row;
// - solution: the prompt, the fields to tick with their correct boxes crossed, the tables with their answers, the solution
//   and the result, highlighted; of an open table only the head, and nothing beside a solution with a table
//   (docs/specs/tables.md);
// - compact and solution: the label of a removed field when it holds a gap (docs/specs/blanks.md, B-06);
// - answer, hints and mistakes: in no variant.
//
// write and compact read the student form of the IR (E-07), which holds no solution, result or correct box, so nothing
// here decides whether an answer is printed in a student variant: the data has none.
//
// The part label sits in the gutter (space.label-gutter) beside the prompt; fields, solution and result sit in the
// column beside the gutter unless the theme moves writing space to the margin.

#import "tokens.typ": paint, rule, size, text-area
#import "text.typ": block-node, inline-text, inlines, not-implemented, sub-heading, text-blocks
#import "fields.typ": field-parts, is-fill, label-above, starter-block
#import "choices.typ": is-ticked
#import "gaps.typ": block-has-gap, has-formula, has-gap, highlighted-result, overhang, pitched
#import "markers.typ": column-marker, piece-marker, unit
#import "table.typ": table-with-caption
#import "note.typ": note-block
#import "figure.typ": figure-block, figure-row
#import "listing.typ": listing-block

/// The marks and the space before them form one box. The width check reserves exactly the same space.
#let mark-label(item, labels, theme) = if "marks" in item {
  let unit = labels.at(if item.marks == 1 { "marks.one" } else { "marks.other" })
  let label = str(item.marks) + "\u{a0}" + unit
  box(
    inset: (left: size(theme.space.paragraph)),
    text(size: size(theme.size.small), fill: paint(theme.color.text-muted), label),
  )
}

/// The label as drawn and measured, before its box gives it the gutter's width.
#let part-label(item, theme) = text(size: size(theme.size.label), weight: "semibold", item.printed_label)

/// The prompt with its `printed_label` from the IR ("a)", composed in src/ir/references.ts from the locale's part form)
/// in the gutter beside its first line. A prompt that starts with a paragraph gets the label at
/// the start of that paragraph, moved back into the gutter, so the label sits on the first line's baseline even when
/// the line is taller than the text, as one with a math gap's slot or a fraction is (decided in slice B2: in a grid
/// cell of its own, the label stayed at the top of such a line). Any other prompt has the label beside its top.
#let labelled(item, labels, theme) = {
  let gutter = size(theme.space.label-gutter)
  let label = box(width: gutter, part-label(item, theme))
  let prompt = if item.prompt.children.first().type == "paragraph" {
    // Full width, as the grid column was: display math is centred on the column, not on the prompt's text.
    block(width: 100%, pad(left: gutter, text-blocks(item.prompt, theme, lead: h(-gutter) + label)))
  } else {
    grid(columns: (gutter, 1fr), label, text-blocks(item.prompt, theme))
  }
  if "marks" in item {
    grid(columns: (1fr, auto), align: top, prompt, mark-label(item, labels, theme))
  } else { prompt }
}

/// An inline formula can reach below its line box by part of the leading (P-02). Reserve that depth once
/// for the final paragraph or list item so the first grid line clears even a nested fraction. Display math
/// already occupies its full height. A paragraph with gaps uses the larger leading of `pitched`.
#let prompt-depth(item, theme) = {
  let last = item.prompt.children.last()
  let nodes = if last.type == "paragraph" { last.children } else if last.type == "list" { last.items.last() } else { () }
  if not has-formula(nodes) { return 0pt }
  let wanted = size(theme.space.gap-line-pitch) - text.size
  let leading = if block-has-gap(last) { calc.max(par.leading.to-absolute(), wanted) }
  overhang(inlines(nodes, theme, boxed: true), leading: leading)
}

/// A prompt above a field, measured at the same width as it is drawn. In a row both columns use the
/// same total height with any field labels so the writing areas line up. Even with very tight paragraph spacing leave half an em.
#let before-field(item, labels, theme) = {
  let body = labelled(item, labels, theme)
  if "prompt-height" in item {
    block(width: 100%, height: item.prompt-height, body)
  } else {
    context pad(bottom: prompt-depth(item, theme), body)
  }
}
#let clearance(theme) = calc.max(size(theme.space.paragraph), size(theme.size.body) / 2)

/// With page alignment, text, figures and tables after a part use the whole column, as do writing areas.
/// Worked solutions, code, options and matching keep their inset.
#let content-inset(theme) = if theme.field.at("align", default: "text") == "page" {
  0pt
} else { size(theme.space.label-gutter) }
#let field-inset(field, theme) = if field.type in ("lines", "box", "dots", "squares", "graph", "canvas", "table") {
  content-inset(theme)
} else { size(theme.space.label-gutter) }
#let in-column(theme, body) = pad(left: size(theme.space.label-gutter), body)
#let writing(field, theme, body) = pad(left: field-inset(field, theme), body)

/// A whole row already has one pair of layout markers. Only full-width parts have separate units for fields.
#let work-unit(item, key, body, before: none, ..style) = if "prompt-height" in item {
  block(..style, body)
} else { unit(key, before: before, ..style, body) }

/// write: the prompt with the first field is one unbreakable unit (for a field taller than 120 mm only its first
/// 30 mm), every further field up to 120 mm another (spec: Page breaking). `parts` are the fields as `field-parts`
/// returns them. Of a last field of size `fill`, `filled`, only the minimum is set here, a unit at any height. `before`
/// is what introduces the part (`write-part`).
#let field-units(item, parts, labels, theme, before, filled: false) = {
  let space = size(theme.space.paragraph)
  for (index, (head, tail)) in parts.enumerate() {
    let key = (part: item.id, field: index)
    let field = item.work.at(index)
    let below = if tail == none { auto } else { 0pt }
    let fills = filled and index == parts.len() - 1
    if index == 0 {
      work-unit(item, key, before: before, above: size(theme.space.part), below: below, {
        before-field(item, labels, theme)
        block(above: clearance(theme), writing(field, theme, head))
      })
    } else if tail == none or fills {
      work-unit(item, key, above: space, below: below, writing(field, theme, head))
    } else {
      // A tall further field is no unit: it breaks anyway, and its first 30 mm need not stay with what comes before
      // it. Its label and its first 30 mm still keep together, so the field never starts with a label alone.
      block(breakable: false, above: space, below: 0pt, writing(field, theme, head))
    }
    if tail != none and not fills { block(above: 0pt, writing(field, theme, tail)) }
  }
}

/// The prompt and the fields `parts` as they follow each other, a last field of size `fill` with its minimum only.
#let whole-part(item, parts, labels, theme) = {
  let space = size(theme.space.paragraph)
  before-field(item, labels, theme)
  for (index, (head, tail)) in parts.enumerate() {
    let field = item.work.at(index)
    block(
      above: if index == 0 { clearance(theme) } else { space },
      below: if tail == none { auto } else { 0pt },
      writing(field, theme, head),
    )
    if tail != none and index < parts.len() - 1 { block(above: 0pt, writing(field, theme, tail)) }
  }
}

/// write: the prompt and the work fields; a part without work is its prompt only.
///
/// A part whose last field has the size `fill` is one unit with the field's minimum, so with less room than that the
/// whole part moves to the next page (spec: Work fields). Only a part that would not fit on a page that way breaks
/// between its fields as any other does, and the field alone moves. The rest of the field is a block of fractional
/// height, which Typst gives what the page has left. Content after it on the page would take from that, so the page
/// ends there; the page break is weak, so no blank page follows at the end of the sheet or before another break.
///
/// `before()` is what moves to the next page with the part, such as its problem's header (body.typ, `introduction`): it
/// counts towards the page, or it would stay behind alone.
#let write-part(item, labels, theme, figure-bytes, before) = {
  let fields = item.work
  if fields.len() == 0 {
    block(above: size(theme.space.part), labelled(item, labels, theme))
    return
  }
  let parts = fields
    .enumerate()
    .map(((index, field)) => {
      field-parts(field, (part: item.id, field: index), labels, theme, figure-bytes: figure-bytes)
    })
  if not is-fill(fields.last()) {
    field-units(item, parts, labels, theme, before)
    return
  }
  context {
    let area = text-area(theme)
    let whole = whole-part(item, parts, labels, theme)
    let introduced = { before(); block(above: size(theme.space.part), whole) }
    if measure(width: area.width, introduced).height <= area.height {
      unit((part: item.id, field: 0), above: size(theme.space.part), below: 0pt, whole)
    } else {
      field-units(item, parts, labels, theme, before, filled: true)
    }
  }
  let (_, rest) = parts.last()
  block(breakable: false, width: 100%, height: 1fr, above: 0pt, below: 0pt, writing(fields.last(), theme, rest))
  pagebreak(weak: true)
}

/// Whether `field` is printed in compact and solution too: a field to tick or a table to fill in.
#let is-kept(field) = is-ticked(field) or field.type == "table"

/// The part `item` with `rows` empty rows in each of its open tables.
#let with-open-rows(item, rows) = (
  ..item,
  work: item.work.map(field => if field.type == "table" and type(field.rows) == int { (..field, rows: rows) } else { field }),
)

/// Whether compact and solution print the label of `field` without the field: that of writing space when it holds a gap,
/// which makes it a question (docs/specs/blanks.md, B-06).
#let keeps-label(field) = not is-kept(field) and "label" in field and has-gap(field.label.children)

/// A field that compact and solution keep, with its label, or a label they keep alone (`keeps-label`), as one unit;
/// `prompted` with the part's prompt before it (`prompt-with`), which `before` introduces. It is `sticky` when something
/// that may break follows it.
#let kept-field(item, index, labels, theme, prompted: false, before: none, sticky: false) = {
  let key = (part: item.id, field: index)
  let field = item.work.at(index)
  let head = if keeps-label(field) { pitched(theme, label-above(field, theme)) } else {
    field-parts(field, key, labels, theme).first()
  }
  let space = size(theme.space.paragraph)
  if prompted {
    work-unit(item, (..key, prompt: true), before: before, above: size(theme.space.part), sticky: sticky, {
      before-field(item, labels, theme)
      block(above: clearance(theme), writing(field, theme, head))
    })
  } else {
    work-unit(item, key, above: space, sticky: sticky, writing(field, theme, head))
  }
}

/// The prompt in compact and solution. A kept field right after it, at `index` of the part's work, is one unit with it, as the first field is in write (lab spec, L-21): a sticky prompt alone would stay behind when it fits on no page
/// with the field and what introduces the part. That unit, or without such a field (`none`) the prompt, is `sticky` when
/// something that may break follows it.
#let prompt-with(item, index, labels, theme, before, sticky: false) = if index != none {
  kept-field(item, index, labels, theme, prompted: true, before: before, sticky: sticky)
} else {
  block(above: size(theme.space.part), sticky: sticky, labelled(item, labels, theme))
}

/// The first of these fields, even a label with a gap or a starter, determines the offset in a pair.
#let compact-field(field) = "starter" in field or is-kept(field) or keeps-label(field)

/// compact: the prompt, then the kept fields, the kept labels and the starter of each code field, below its label; the
/// prompt keeps to the first of them across a page break, and a label to its starter.
#let compact-part(item, labels, theme, before) = {
  let item = with-open-rows(item, 1)
  let is-unit(field) = is-kept(field) or keeps-label(field)
  let drawn = item.work.enumerate().filter(((index, field)) => compact-field(field))
  let joined = if drawn.len() > 0 and is-unit(drawn.first().last()) { drawn.first().first() }
  let sticky = if joined == none { drawn.len() > 0 } else { "starter" in item.work.at(joined) }
  let prompt = prompt-with(item, joined, labels, theme, before, sticky: sticky)
  // When the starter is first there is no kept field to reserve the shared prompt height.
  let first-starter = if joined == none and drawn.len() > 0 and "prompt-height" in item { drawn.first().first() }
  if first-starter != none {
    block(width: 100%, height: item.prompt-height, prompt)
  } else { prompt }
  for (index, field) in drawn {
    if is-unit(field) and index != joined { kept-field(item, index, labels, theme, sticky: "starter" in field) }
    if "starter" in field {
      let key = (part: item.id, field: index)
      let space = if index == first-starter { clearance(theme) } else { size(theme.space.paragraph) }
      block(above: space, in-column(theme, starter-block(field, key, theme)))
    }
  }
}

/// One block of a worked solution. Its headings are at `level` of the outline (body.typ, `levels-after`). `at` is its
/// place in the IR, the part's place with the block's index after it, which names the layout markers of a table, a
/// note, a figure or a figure row; `figure-bytes` reads a staged figure (figure.typ).
#let solution-block(entry, ir, theme, at, figure-bytes, level) = {
  let space = size(theme.space.paragraph)
  if entry.type == "text" {
    text-blocks(entry.content, theme)
  } else if entry.type == "heading" {
    sub-heading(level, entry.content, theme)
  } else if entry.type == "table" {
    table-with-caption(entry, theme, at, space)
  } else if entry.type == "note" {
    note-block(entry, ir, theme, at, space)
  } else if entry.type in ("figure", "plot") {
    figure-block(entry, theme, at, figure-bytes, space)
  } else if entry.type == "figures" {
    figure-row(entry, theme, at, figure-bytes, space)
  } else if entry.type == "code" {
    listing-block(entry, theme, at, space)
  } else {
    not-implemented(entry.type)
  }
}

/// Keep the last paragraph, list, display formula or other solution block with the entire result. A sticky
/// block alone would keep only the first lines of a multi-line result. Measure the pair at its actual width
/// before disabling breaks: a pair taller than a page must still break or Typst can silently clip it.
#let solution-end(entry, result, ir, theme, at, figure-bytes, level) = {
  let space = size(theme.space.paragraph)
  // A list, a display formula or a heading is a block of its own: made sticky as it is, it keeps the spacing Typst
  // gives it.
  let as-it-is(body) = {
    set block(sticky: true)
    body
  }
  // A paragraph is no block, and the units of a table, note or figure must not stick to each other: either is set in
  // a sticky block as wide as the column, with the paragraph spacing that every block of a solution has.
  let kept(body) = block(width: 100%, sticky: true, above: space, below: space, body)
  let end = none
  if entry.type == "text" {
    let (..before, last) = entry.content.children
    text-blocks((..entry.content, children: before), theme)
    let keep = if last.type == "paragraph" { kept } else { as-it-is }
    end = keep(block-node(last, theme, entry.content, before.len()))
  } else {
    let keep = if entry.type == "heading" { as-it-is } else { kept }
    end = keep(solution-block(entry, ir, theme, at, figure-bytes, level))
  }
  end
  layout(region => {
    let available = page.height - size(theme.page.margin.top) - size(theme.page.margin.bottom)
    let whole = block(width: 100%, above: space, breakable: false, result)
    if measure(width: region.width, end + whole).height <= available { whole } else { result }
  })
}

/// The solution, then the result, with a rule in the accent colour at the left that sets them apart from the prompt; the
/// result keeps to the end of the solution across a page break.
#let answer-block(item, ir, theme, at, figure-bytes, level) = {
  let solution = item.at("solution", default: ())
  block(
    above: size(theme.space.paragraph),
    in-column(theme, block(
      width: 100%,
      stroke: (left: rule(theme.stroke.rule, theme.color.accent)),
      inset: (left: size(theme.space.paragraph)),
      {
        let result = if "result" in item {
          let (line, body) = highlighted-result(item.result.children, inline-text(item.result, theme), theme)
          piece-marker(item.result, line)
          body
        }
        for (index, entry) in solution.enumerate() {
          if result != none and index == solution.len() - 1 {
            solution-end(entry, result, ir, theme, at + (index,), figure-bytes, level)
          } else {
            solution-block(entry, ir, theme, at + (index,), figure-bytes, level)
          }
        }
        if solution.len() == 0 { result }
      },
    )),
  )
}

/// Whether `field` of the part `item` is printed in solution. An open table is removed when the solution holds a table
/// block, whatever is in it.
#let stays-in-solution(item, field) = {
  let open = field.type == "table" and type(field.rows) == int
  is-kept(field) and not (open and item.at("solution", default: ()).any(entry => entry.type == "table"))
}

/// solution: the prompt, the kept fields and labels in their order, and the solution once, where the first removed field
/// was (spec: Solution placement), below the label kept of that field, or after them all when none is removed (lab spec,
/// L-19). The prompt, or that label, keeps to what follows it across a page break.
#let solution-part(item, ir, theme, at, figure-bytes, level, before) = {
  let item = with-open-rows(item, 0)
  let answered = "solution" in item or "result" in item
  let stays(field) = stays-in-solution(item, field)
  let kept = item.work.enumerate().filter(((_, field)) => stays(field) or keeps-label(field)).map(((index, _)) => index)
  // The first removed field. When `kept` holds its index, its label stays.
  let place = item.work.position(field => not stays(field))
  if place == none { place = item.work.len() }
  // What stands right after the prompt: the first one kept, unless the solution stands between the two.
  let joined = kept.find(index => index <= place or not answered)
  let keeps-to-answer(index) = answered and index == place
  let draw(indices) = for index in indices.filter(index => index != joined) {
    kept-field(item, index, ir.labels, theme, sticky: keeps-to-answer(index))
  }
  let sticky = if joined == none { answered } else { keeps-to-answer(joined) }
  prompt-with(item, joined, ir.labels, theme, before, sticky: sticky)
  draw(kept.filter(index => index <= place))
  if answered { answer-block(item, ir, theme, at, figure-bytes, level) }
  draw(kept.filter(index => index > place))
}

/// A part in `mode` (write, compact or solution); it starts on a new page in the variants of its `page_break`. `at` is
/// its place in the IR (body.typ); `figure-bytes` reads the figures of its solution, whose headings are at `level`;
/// `before` is what introduces it (`write-part`), nothing after such a page break.
#let part(item, ir, mode, theme, at, figure-bytes, level, before) = {
  if mode in item.page_break { pagebreak(weak: true) }
  let before = if mode in item.page_break { () => none } else { before }
  if mode == "write" {
    write-part(item, ir.labels, theme, figure-bytes, before)
  } else if mode == "solution" {
    solution-part(item, ir, theme, at, figure-bytes, level, before)
  } else {
    compact-part(item, ir.labels, theme, before)
  }
}

/// Two columns apply only to consecutive top-level parts of a student copy. A fill field needs the
/// whole page below it, so it always uses the ordinary full-width flow, as does a part with span: full.
#let in-row(item, problem, mode) = (
  item.type == "part" and mode in ("write", "compact") and problem.at("columns", default: 1) == 2
    and "span" not in item and not item.work.any(is-fill)
)

/// Older standalone themes have no column token. Use two block spaces in that case.
#let column-space(theme) = if "column" in theme.space { size(theme.space.column) } else { 2 * size(theme.space.block) }
#let column-width(width, theme) = calc.max(0pt, (width - column-space(theme)) / 2)

/// Each grid cell contains its whole part, so the PDF and the gap markers keep reading order. Even
/// an unpaired last part keeps its column. The entire row moves with what introduces its first part.
#let part-row(items, labels, mode, theme, at, figure-bytes, before) = {
  let first = items.first()
  if mode in first.page_break { pagebreak(weak: true) }
  let key = (part: first.id, field: 0, through: items.last().id)
  let before = if mode not in first.page_break { before }
  unit(key, above: size(theme.space.part), before: before, layout(region => {
    let width = column-width(region.width, theme)
    // A label above the writing area takes room. A short label on a writing line takes none.
    // Ask the field itself so this stays true if a label wraps or moves off the line.
    let label-height(item) = {
      let work = if mode == "write" { item.work } else { item.work.filter(compact-field) }
      let field = work.first(default: none)
      if field == none or "label" not in field { return 0pt }
      // A standalone label with a gap or a starter is itself the first thing to align.
      if mode == "compact" and not is-kept(field) { return 0pt }
      let head-height(field) = {
        let key = (part: item.id, field: 0)
        let head = field-parts(field, key, labels, theme, figure-bytes: figure-bytes).first()
        measure(width: width, writing(field, theme, head)).height
      }
      let (label, ..plain) = field
      head-height(field) - head-height(plain)
    }
    let offsets = items.map(label-height)
    let total = calc.max(..items.enumerate().map(((index, item)) => {
      measure(width: width, before-field(item, labels, theme)).height + offsets.at(index)
    }))
    let cell(index, item) = block(width: 100%, {
      place(top + left, column-marker((at.first(), at.last() + index), "part"))
      let item = (..item, prompt-height: total - offsets.at(index))
      if mode == "write" {
        write-part(item, labels, theme, figure-bytes, none)
      } else {
        compact-part(item, labels, theme, none)
      }
    })
    grid(
      columns: (1fr, 1fr),
      column-gutter: column-space(theme),
      align: top,
      ..items.enumerate().map(((index, item)) => cell(index, item)),
    )
  }))
}
