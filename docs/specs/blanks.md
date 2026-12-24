# Spec: gaps for screen readers

> Status: experimental, lab branch only, 2026-12-24. It adds to the [core spec](core.md) and the
> [lab amendment](lab.md); where it is silent, they apply. Facts marked (verified) were run with the pinned Typst 0.15.1.

In a student PDF the alt text of a formula with a gap was `A(t) = \gapslot{1}`, and the tags held nothing for gaps in
text and in table cells. Now the tagged PDF holds the alt text `[blank]` or `[Lücke]` at the place of every gap to fill
in. What a screen reader says for it was not tested.

## Contract

- [x] In `write` and `compact` each gap has the label `[…]` with the word of the document's language (locale key `gap`).
- [x] In a formula the label replaces `\gapslot{n}` in the equation's alt text: `A(t) = [Lücke]`. All other LaTeX and
  its spacing stay as they are.
- [x] A gap in a text and a cell that is one gap are images with the label as alt text, at the gap's place in the tagged
  reading order. A gap of width `line` has one label.
- [x] Nothing more is printed, the text layer has no label, and nothing on the page moves.
- [x] Space without a set answer has no label: a cell written `''`, the rows of an open table, writing lines, boxes and
  the fill-in line of the header.
- [x] `solution` and `key` have no label. The IR keeps its form; only its `labels` have one word more.

## Decisions

| # | Decision | Reason | Tradeoff | Way back |
| --- | --- | --- | --- | --- |
| B-01 | **The alt text names the slots.** **Departure from core:** [Gaps](core.md#gaps), _Alt text_, makes it `tex_blank` as it is. | `\gapslot` is an internal command. It says nothing to a person, and its number restarts in every formula. | The alt text is no longer LaTeX to compile: after `\sqrt` or a line break `[` would start an option. `tex_blank` in the IR still is what core says. | Pass `tex_blank` as `alt` again, in `typst/src/math.typ` |
| B-02 | **An image that paints nothing** fills the box of a gap and carries the label. | Typst tags strokes and empty boxes as artifacts, `box` takes no alt text, and a `figure` or an equation around them stays a tag without content (verified). White text would get into the text layer, search and copies. | The gap is an image in the PDF, not a form field. | Remove `gap-area` in `typst/src/gaps.typ` |
| B-03 | **The same image in a slot of a formula.** It gets no tag of its own there (verified). | Without a letter or sign a formula, such as one gap or a fraction of two, was a tag without content. | The file holds the label once more per slot, beside the formula's alt text. | As B-02 |
| B-04 | **One word for every gap**, without a number, width or hint. | The width is a size to write in and says nothing about the answer. | Gaps in one formula are told apart by their place alone. | Add a number to the label |
| B-05 | **A cell left empty on purpose stays without a label.** | A label would promise an answer that the key does not list. It stays a table cell without content in the tags. | On paper it looks like a gap; the tags hold no label for it. | A second locale key |

## Limits

- The order is read from the tags, not checked with a screen reader. Typst's own PDF/UA-1 check passes; no other
  validator was run.
- How a screen reader speaks a label, or the LaTeX around it in a formula, was not tested.
- A formula has one alt text for all its gaps. A gap within it has no tag of its own.

## Tests

`test/blanks.render.test.ts` compares the tagged reading order of a document in English and German, in `write`, `compact`
and `solution`. Its header lists the mutation probes. `test/leak.render.test.ts` searches the alt texts of its own
documents for answers. Adding `+` and the answer after each slot in `tex_blank` (`src/math/gaps.ts`) makes it fail for
both languages of example 1 and for the sentinels (9 failed, 16 passed), with the answers found in the bytes. The coil
fixture in `test/build.render.test.ts` measures the gaps.
