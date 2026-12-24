# Spec amendment: print details from the first rehearsal

> Status: Experimental, 2026-12-24, second lab run. It applies to the branch `sheetsmith-lab` only and settles two
> details of the page that the [core spec](core.md) and the [lab amendment](lab.md) leave open. Facts marked
> (verified) were run with the pinned Typst 0.15.1.

A tutor printed a worksheet's solution and found two faults. After a natural page break, the hairline between two
problems stood right below the running header's rule. And in a result made of formulas, such as `$m = 2$, $b = -1$`,
bold type and the underline marked only the comma, so on a black and white print nothing marked the answer.

## Decisions

| # | Decision | Reason | Tradeoff | Way back |
| --- | --- | --- | --- | --- |
| P-01 | **The hairline belongs to the problem before it.** It is drawn `space.problem` below that problem's end, on the same page, and left out when that place is below the text area. | A hairline can close a page but never open one, for any content, theme or paper size. | A problem that ends within `space.problem` of the page's foot has no hairline after it; the page break separates the two. A hairline still closes a page when the next problem moves on its own, as before. | `divider` in `typst/src/body.typ` |
| P-02 | **A result with a formula gets one rule below all of it** when `highlight.underline` is set: `stroke.rule` in `highlight.color`, as wide as the result, clear of fractions. Its words have the weight of its formulas, except where the author writes `**bold**`. | The whole answer is marked without colour. Typst's underline skips formulas, and maths has no bold here, as bold letters are vectors. | `highlight.weight` does not apply to the words of such a result. A result of several lines has one rule below the last, not one per line. | `highlighted-result` in `typst/src/gaps.typ` |

No token, schema, IR or text changes. Results without a formula, gaps and the key look as before.

## How it is drawn

- **P-01.** The hairline takes no room in the flow, so whether it is drawn moves nothing. Asking for a position and
  then removing space would let each hairline move the next one, and Typst fails a layout that does not settle within
  a few passes. The space between problems is block spacing, which Typst drops at a page's end (verified). So a
  problem that opens a page starts at the top of the text area, 5 mm higher than below the old second rule in the
  default theme.
- **P-02.** The rule is a block's bottom border outside its box, so it adds no height and moves no page break. Typst
  lets a formula in a line reach out of the line box by part of the leading (verified); the rule moves down by as much
  as the result's formulas do. A break inside a formula stays possible, which `math.underline` would prevent.

## Limits

- With `highlight.underline: false`, a result with a formula is marked by colour alone, as before. A theme for black
  and white printing should keep the underline.
- The rule's distance is that of the deepest formula in the result, also when that formula is not in the last line.
- A math gap's answer keeps its own underline below each formula.

## Test

`test/print.render.test.ts` reads the lines that the `solution` PDF draws, on A4 and Letter. Problems end at every
distance from the foot of a page, in steps smaller than `space.problem`. Right above each problem's header is one
long line, never two, and each result, a fraction in it, stands whole above one rule of its own width. The look, also
in greys, is checked by hand.
