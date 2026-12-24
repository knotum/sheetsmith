// The answer key (docs/specs/core.md, Output variants, Key layout): after the title block, one line per part with
// something to show: the part's `printed` form from the IR, "1 a)" ("a)" in a document written with items), composed
// once in src/ir/references.ts as a reference to the part prints it; then its result and the answers of the gaps it
// owns, in document order, and what is correct in its fields to tick (choices.typ). A problem that owns gaps of its own (before its first part) gets a line before its parts,
// under its number from the IR; in a document written with items that line has no label. The key never shows a prompt, a solution, an answer spec, hints or mistakes. A part beside a side
// block's figure is listed like any other, where the block is read (slice B5: the left column first).
//
// Visual details no token covers (decided in slice B2): the result and the answers follow each other on the line,
// separated by semicolons (a middle dot read as a product beside formulas); a math gap's answer is set as a formula,
// a text gap's as text.
//
// Breaks and page_break apply to the key as to every variant: a break or a part listing key starts the key's next line
// on a new page, also when that part has no line of its own. A break before a problem's first gap of its own starts
// the problem's line on a new page.

#import "tokens.typ": size
#import "text.typ": inline-text
#import "math.typ": formula
#import "choices.typ": correct-entries, is-ticked

/// The figure and the items of a side block in reading order: the left column, then the right.
#let reading-order(side) = if side.position == "left" { (side.figure,) + side.items } else { side.items + (side.figure,) }

/// A problem's items with each side block replaced by its figure and its items, in reading order.
#let flat-items(items) = items.map(item => if item.type == "side" { reading-order(item) } else { (item,) }).join(())

/// The answers of the gaps in `value` (any part of the IR), in document order, by owner: `(owner: (answer, …))`, a
/// text gap's answer as `(text: …)`, a math gap's as `(tex: …)`. The IR's objects keep the document's order (a part's
/// prompt comes before its fields' labels), so a walk over them meets the gaps as the document has them; a table is
/// walked as it is printed, a side block as it is read. Answers sit only where gaps are allowed: the normaliser refuses a gap in a solution, a result, hints or mistakes.
#let gap-answers(value, found: (:)) = {
  let add(found, owner, answer) = {
    found.insert(owner, found.at(owner, default: ()) + (answer,))
    found
  }
  if type(value) == array {
    for entry in value { found = gap-answers(entry, found: found) }
  } else if type(value) == dictionary {
    if value.at("type", default: none) == "gap" {
      found = add(found, value.owner, (text: value.answer))
    } else if value.at("type", default: none) in ("math", "math_display") {
      for gap in value.at("gaps", default: ()) { found = add(found, gap.owner, (tex: gap.answer)) }
    } else if value.at("type", default: none) == "table" {
      // As the table is printed (src/ir/walk.ts): its caption above it first, then its cells row by row; transposed,
      // each head entry's values. The head holds no gap (lint/gap-in-table-head).
      // A part's open table (docs/specs/tables.md) has a number of empty rows: nothing to list.
      let rows = if type(value.rows) == int { () } else { value.rows }
      let printed = if value.transpose {
        range(value.head.len()).map(entry => rows.map(row => row.at(entry)))
      } else { rows }
      found = gap-answers((value.at("caption", default: ()), printed), found: found)
    } else if value.at("type", default: none) == "side" {
      // As the block is read (src/ir/walk.ts): the left column first, so the figure after the items by default.
      found = gap-answers(reading-order(value), found: found)
    } else {
      for entry in value.values() { found = gap-answers(entry, found: found) }
    }
  }
  found
}

/// The key's lines, as `(label, shown, new-page)`: what a line shows, and whether it starts a new page.
#let key-lines(ir, theme) = {
  let answers = gap-answers(ir.problems)
  let answer-content(answer) = if "tex" in answer { formula(answer, theme) } else { answer.text }
  let lines = ()
  // A break waiting for the next line: the page_break of a part without a line is not lost.
  let pending = false
  for problem in ir.problems {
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
      lines.push((label: label, shown: owned.map(answer-content), new-page: pending))
      pending = false
    }
    for item in flat-items(problem.items).slice(before) {
      if item.type == "break" {
        if "key" in item.variants { pending = true }
      } else if item.type == "part" {
        if "key" in item.page_break { pending = true }
        let shown = if "result" in item { (inline-text(item.result, theme),) } else { () }
        shown += answers.at(item.id, default: ()).map(answer-content)
        shown += item.work.filter(is-ticked).map(field => correct-entries(field, ir.labels, theme)).join(default: ())
        if shown.len() > 0 {
          lines.push((label: item.printed, shown: shown, new-page: pending))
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
  for (index, line) in key-lines(ir, theme).enumerate() {
    if line.new-page { pagebreak(weak: true) }
    block(
      above: size(if index == 0 { theme.space.block } else { theme.space.paragraph }),
      grid(
        columns: (2 * size(theme.space.label-gutter), 1fr),
        text(weight: "semibold", line.label), line.shown.join("; "),
      ),
    )
  }
}
