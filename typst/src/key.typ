// The answer key (docs/specs/core.md, Output variants, Key layout): after the title block, one line per part with
// something to show: the part's `printed` form from the IR, "1 a)" ("a)" in a document written with items), composed
// once in src/ir/references.ts as a reference to the part prints it; then its result and the answers of the gaps it
// owns, in document order, and what is correct in its fields to tick (choices.typ). A problem that owns gaps of its own (before its first part) gets a line before its parts,
// under its number from the IR; in a document written with items that line has no label. The key never shows a prompt, a solution, an answer spec, hints or mistakes. A part beside a side
// block's figure is listed like any other, where the block is read (slice B5: the left column first).
//
// Visual details no token covers (decided in slice B2): the result and the answers follow each other on the line,
// separated by semicolons (a middle dot read as a product beside formulas); a math gap's answer is set as a formula,
// a text gap's as text. The answers of a part's work table stand on a line per printed row, with the table's own labels,
// "Row: column → answer; …", when these can name every answer; answers in one column of several rows share one line,
// "Corner → column: row → answer; …" (docs/specs/key-coverage.md, K-06 to K-09).
//
// Breaks and page_break apply to the key as to every variant: a break or a part listing key starts the key's next line
// on a new page, also when that part has no line of its own. A break before a problem's first gap of its own starts
// the problem's line on a new page.

#import "tokens.typ": size, text-area
#import "markers.typ": gutter-marker, placed, wide-piece, too-wide
#import "text.typ": inline-text
#import "math.typ": formula
#import "choices.typ": correct-entries, is-ticked
#import "gaps.typ": has-gap
#import "table.typ": is-gap-cell

/// The figure and the items of a side block in reading order: the left column, then the right.
#let reading-order(side) = if side.position == "left" { (side.figure,) + side.items } else { side.items + (side.figure,) }

/// A problem's items with each side block replaced by its figure and its items, in reading order.
#let flat-items(items) = items.map(item => if item.type == "side" { reading-order(item) } else { (item,) }).join(())

/// The label `cell` as a string to compare, or `none` for one that cannot name an answer: an empty cell, or anything
/// but text and formulas without gaps. A ";" or an arrow would read as the key's own. Labels that print alike, such as
/// `2` and `$2$`, give one string.
#let label-text(cell) = {
  if cell.type == "blank" or has-gap(cell.children) { return none }
  if cell.children.any(node => node.type not in ("text", "math")) { return none }
  let plain = cell.children.map(node => if node.type == "text" { node.value } else { node.tex }).join()
  if plain.contains(regex("[;→]")) { return none }
  plain.replace(regex("\\\\mathord|[{}\\s]"), "").replace("-", "−")
}

/// The answers of a part's work table by printed row (docs/specs/key-coverage.md, K-06 to K-09): for each row with gaps
/// `(row: label, answers: ((label, cell), …))`, or `none` when the table's labels cannot name every answer.
/// Several rows with all their answers in one column give one such group instead, named by that column, with the
/// corner as `corner` when it can be a label (K-09). The answers keep their order: there is one per row.
/// `printed` is the table as it is printed, so its first row and column are the labels, transposed or not.
#let answers-by-row(printed) = {
  let ((corner, ..columns), ..rows) = printed
  for labels in (columns, rows.map(row => row.first())) {
    let texts = labels.map(label-text)
    if none in texts or texts.dedup().len() < texts.len() { return none }
  }
  let is-complex(cell) = cell.type != "blank" and has-gap(cell.children) and not is-gap-cell(cell)
  if rows.any(row => row.any(is-complex)) { return none }
  let answered = rows.filter(row => row.any(is-gap-cell))
  let used = range(columns.len()).filter(index => answered.any(row => is-gap-cell(row.at(index + 1))))
  if answered.len() > 1 and used.len() == 1 {
    let index = used.first()
    return ((
      row: columns.at(index),
      ..if label-text(corner) != none { (corner: corner) },
      answers: answered.map(row => (row.first(), row.at(index + 1))),
    ),)
  }
  rows
    .map(((label, ..cells)) => {
      let answers = columns.zip(cells).filter(((_, cell)) => is-gap-cell(cell))
      (row: label, answers: answers)
    })
    .filter(row => row.answers.len() > 0)
}

/// The answers of the gaps in `value` (any part of the IR), in document order, by owner: `(owner: (answer, …))`, a
/// text gap's answer as `(text: …)`, a math gap's as `(tex: …)`, those of a row of a work table as `answers-by-row` has
/// them. The IR's objects keep the document's order (a part's prompt comes before its fields' labels), so a walk over
/// them meets the gaps as the document has them; a table is walked as it is printed, a side block as it is read.
/// Answers sit only where gaps are allowed: the normaliser refuses a gap in a solution, a result, hints or mistakes.
/// `in-work` is whether `value` is a part's work, the only place where a table's answers are grouped.
#let gap-answers(value, found: (:), in-work: false, root: none) = {
  let add(found, owner, answer) = {
    found.insert(owner, found.at(owner, default: ()) + (answer,))
    found
  }
  if type(value) == array {
    for entry in value { found = gap-answers(entry, found: found, in-work: in-work, root: root) }
  } else if type(value) == dictionary {
    // A gap can stand in a text following its owner. Keep its actual field for the width check.
    if "place" in value { root = value }
    if value.at("type", default: none) == "gap" {
      found = add(found, value.owner, (root: root, text: value.answer))
    } else if value.at("type", default: none) in ("math", "math_display") {
      for gap in value.at("gaps", default: ()) { found = add(found, gap.owner, (root: root, tex: gap.answer)) }
    } else if value.at("type", default: none) == "table" {
      // As the table is printed (src/ir/walk.ts): its caption above it first, then its cells row by row; transposed,
      // each head entry's values. The head holds no gap (lint/gap-in-table-head).
      // A part's open table (docs/specs/tables.md) has a number of empty rows: nothing to list.
      let rows = if type(value.rows) == int { () } else { value.rows }
      let printed = if value.transpose {
        value.head.enumerate().map(((entry, head)) => (head, ..rows.map(row => row.at(entry))))
      } else { (value.head, ..rows) }
      let grouped = if in-work { answers-by-row(printed) }
      if grouped != none {
        for row in grouped { found = add(found, row.answers.first().last().children.first().owner, row) }
      } else {
        found = gap-answers((value.at("caption", default: ()), printed), found: found)
      }
    } else if value.at("type", default: none) == "side" {
      // As the block is read (src/ir/walk.ts): the left column first, so the figure after the items by default.
      found = gap-answers(reading-order(value), found: found)
    } else {
      for (key, entry) in value { found = gap-answers(entry, found: found, in-work: key == "work", root: root) }
    }
  }
  found
}

/// Keep the separator with its entry when measuring: the semicolon can be the last glyph over the margin.
/// A row of a work table occupies a line of its own.
#let joined(shown) = {
  let pieces = ()
  for (index, entry) in shown.enumerate() {
    let next = shown.at(index + 1, default: none)
    let separate = next != none and ("row" in next or "row" in entry)
    if "row" in entry {
      pieces += entry.row
    } else {
      let suffix = if next != none and not separate { "; " } else { "" }
      pieces.push((root: entry.root, body: entry.body + suffix))
    }
    if separate { pieces.push((body: linebreak())) }
  }
  pieces
}

/// The key's lines, as (label, shown, new-page). Each piece keeps the text root it came from.
#let key-lines(ir, theme) = {
  let problems = ir.problems.enumerate().map(((index, problem)) => (
    ..problem,
    given: placed(problem.at("given", default: ()), (index,), path: ("given",)),
    items: problem.items.enumerate().map(((i, item)) => placed(item, (index, i))),
  ))
  let answers = gap-answers(problems)
  let row-content(group) = {
    let arrow = sym.space.nobreak + "→" + sym.space.nobreak
    let pair(label, root, value) = {
      let prefix = if label != none { inline-text(label, theme) + arrow }
      (root: root, label: label, prefix: prefix, body: prefix + value)
    }
    let heading = pair(group.at("corner", default: none), group.row, inline-text(group.row, theme) + ": ")
    let pieces = (heading,)
    for (index, (label, cell)) in group.answers.enumerate() {
      let suffix = if index + 1 < group.answers.len() { "; " } else { "" }
      pieces.push(pair(label, cell, cell.children.first().answer + suffix))
    }
    pieces
  }
  let answer-content(answer) = if "row" in answer { (row: row-content(answer)) } else {
    (root: answer.root, body: if "tex" in answer { formula(answer, theme) } else { answer.text })
  }
  let lines = ()
  // A break waiting for the next line: the page_break of a part without a line is not lost.
  let pending = false
  for problem in problems {
    let owned = answers.at(problem.id, default: ())
    // The items before the problem's first gap of its own: their breaks come before the problem's line.
    let before = 0
    if owned.len() > 0 {
      if gap-answers(problem.at("given", default: ())).len() == 0 {
        for item in flat-items(problem.items) {
          if item.type == "part" or gap-answers(item).len() > 0 { break }
          if item.type == "break" and "key" in item.variants { pending = true }
          before += 1
        }
      }
      let label = if ir.meta.shorthand { [] } else { str(problem.number) }
      lines.push((label: label, shown: joined(owned.map(answer-content)), new-page: pending))
      pending = false
    }
    for item in flat-items(problem.items).slice(before) {
      if item.type == "break" {
        if "key" in item.variants { pending = true }
      } else if item.type == "part" {
        if "key" in item.page_break { pending = true }
        let shown = if "result" in item { ((root: item.result, body: inline-text(item.result, theme)),) } else { () }
        shown += answers.at(item.id, default: ()).map(answer-content)
        shown += item.work.filter(is-ticked).map(field => correct-entries(field, ir.labels, theme)).join(default: ())
        if shown.len() > 0 {
          lines.push((label: item.printed, shown: joined(shown), new-page: pending))
          pending = false
        }
      }
    }
  }
  lines
}

/// The key's lines; the labels take a column twice the label gutter wide. The first line keeps the space of a block
/// from the title, the others that of a paragraph from each other.
#let key(ir, theme) = {
  let lines = key-lines(ir, theme)
  let gutters = 2
  let gutter = gutters * size(theme.space.label-gutter)
  let label = text.with(weight: "semibold")
  for (index, line) in lines.enumerate() {
    if line.new-page { pagebreak(weak: true) }
    block(
      above: size(if index == 0 { theme.space.block } else { theme.space.paragraph }),
      grid(
        columns: (gutter, 1fr),
        label(line.label), line.shown.map(entry => entry.body).join(),
      ),
    )
  }
  // Measure after the last line so no marker can affect a page break (P-03). A table's arrow joins its
  // label to its answer. Name the label when that alone is too wide.
  context {
    let room = text-area(theme).width - gutter
    for line in lines {
      gutter-marker(label(line.label), gutter, gutters: gutters)
      for entry in line.shown {
        if "root" not in entry { continue }
        let label = entry.at("label", default: none)
        let root = if label != none and too-wide(entry.prefix, room) != none { label } else { entry.root }
        wide-piece(root, entry.body, room)
      }
    }
  }
}
