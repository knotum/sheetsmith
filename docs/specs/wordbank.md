# Spec: word bank

> Status: experimental, lab branch only, 2026-12-24. It adds to the [core spec](core.md) and the
> [lab amendment](lab.md); where it is silent, they apply. It replaces core's `wordbank: { auto: true, extra: […] }`.

A tutor lists the words students choose from, such as verb forms or technical terms. Every variant with exercises prints
them in one box. How to write it is in the [user guide](../user/authoring.md#word-bank).

## Contract

```yaml
- wordbank:
    words: [has eaten, went, have seen, ate, goes]
```

- [x] An item of a problem, not of a side block or a solution. `words` holds at least 2 entries of inline text: words,
  phrases, formulas. A value that is no text, such as `true`, is `schema/wrong-type` with the advice to quote it.
- [x] Everything in it is public. It has no `id`, number, title or answer, and belongs to no part.
- [x] `auto` and `extra` are `schema/unknown-key` with the reason and what to write instead.
- [x] No entry holds a gap (`lint/gap-in-wordbank`).
- [x] The entries are printed in the order of W-02, below the label “Word bank” or “Wortkasten”.
- [x] The box is one unit. One taller than a page is `layout/oversize` at the `wordbank`; a piece wider than the box is
  `layout/oversize` at `words`, naming the entry by its text.
- [x] A heading or a short text before the box stays with it, and a short box stays with what follows, under the limit
  for introducing texts (lab amendment, L-20). If all together exceed it, the box parts from what follows.

| | `write`, `compact`, `solution` | `key` |
| --- | --- | --- |
| Word bank | label and entries, the same in all three | nothing |

The full and the student IR hold the same `{ type: wordbank, words: [text, …] }`, in printed order.

## Decisions

| # | Decision | Tradeoff and way back |
| --- | --- | --- |
| W-01 | **Only listed words are printed.** `auto` and `extra` are refused. | Collecting gap answers would carry answers into the student IR on purpose, so no leak rule could tell a wanted one from a mistake. The author writes each word twice, and nothing warns about an answer missing from the bank: the guide says to check. Such a lint could be added; it must not name the answer in student files. |
| W-02 | **The entries are sorted as the candidates of [matching](matching.md#decisions) are** (M-02), with seed 0. | People and agents tend to list answers in the order of the exercises. Printed as written, that would give them away. The order depends on the entries alone, so it cannot react to answers, and one new word leaves the others in their order. Entries that read the same but differ in print, such as `went` and `*went*`, are ordered by their nodes, never by the author's list. Authors cannot choose the order; a `seed` could be added. As in M-03, a chance match with the solution is left as it is. |
| W-03 | **Repeated entries are allowed**, and stand side by side. | A word needed twice can be listed twice. A repetition by mistake is not found. |
| W-04 | **Columns of equal width**, as many as the widest entry allows, filled row by row, inside a thin frame. | Entries line up and never break while they fit. One long phrase makes fewer columns for all. The frame survives copying and differs from a note's grey box. No token was added. |
| W-05 | **Each entry is a paragraph** in the tagged PDF. | A screen reader pauses between phrases; an invisible separator would not. It is not announced as a list. |
| W-06 | **The IR drops the author's order**, so an error in one entry's width points at `words`. | The author's order can be the solution's, and has no place in a file that student variants read. The message quotes the entry. |

## Tests

- `fixtures/invalid/`: `auto`, `extra`, one word, a gap.
- `fixtures/content/documents/english/tenses`: a German sheet for English lessons, in all variants. The text layer of each
  page is compared with the IR in `test/build.render.test.ts`.
- `test/leak.render.test.ts`: only gap answers change, and the student IR and PDFs stay equal byte by byte. A list in
  another order gives the same files too, also with two entries that read the same. The solution and the key are the
  positive control. Its header records the mutation probes.
- `fixtures/render/refused/documents/physics/widebank`: an entry too wide, and a box taller than a page.
