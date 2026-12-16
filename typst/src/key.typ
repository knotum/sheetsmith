// The answer key (docs/specs/core.md, Output variants, Key layout): after the title block, one line per part with
// something to show: "1 a)" ("a)" in a document written with items), then what the part has. In phase A that is
// its result; the gap answers come with slice B2 and the texts of correct choices with slice C1. The key never shows
// a prompt, a solution, an answer, hints or mistakes.
//
// Breaks and page_break apply to the key as to every variant: a break or a part listing key starts the key's next line
// on a new page, also when that part has no line of its own.

#import "tokens.typ": size
#import "text.typ": inline-text

/// "1 a)", or "a)" in a document written with items.
#let key-label(problem, item, ir) = {
  if ir.meta.shorthand { item.label + ")" } else { str(problem.number) + " " + item.label + ")" }
}

/// The key's lines; the labels take a column twice the label gutter wide. The first line keeps the space of a block
/// from the title, the others that of a paragraph from each other.
#let key(ir, theme) = {
  let first = true
  // A break waiting for the next line: the page_break of a part without a line is not lost.
  let pending = false
  for problem in ir.problems {
    for item in problem.items {
      if item.type == "break" {
        if "key" in item.variants { pending = true }
      } else if item.type == "part" {
        if "key" in item.page_break { pending = true }
        if "result" not in item { continue }
        if pending { pagebreak(weak: true) }
        pending = false
        block(
          above: size(if first { theme.space.block } else { theme.space.paragraph }),
          grid(
            columns: (2 * size(theme.space.label-gutter), 1fr),
            text(weight: "semibold", key-label(problem, item, ir)), inline-text(item.result),
          ),
        )
        first = false
      }
    }
  }
}
