# Spec: code listings

> Status: experimental, lab branch only, 2026-12-24. It adds to the [core spec](core.md) and the
> [lab amendment](lab.md); where it is silent, they apply. It settles core's `code` block, but without highlighting.

A tutor prints a short program for students to read, trace or change, and shows the changed program in the solution.
How to write it is in the [user guide](../user/authoring.md#code-listings).

## Contract

```yaml
- code:
    id: laps # optional
    language: python # optional
    caption: Counting laps # optional
    numbers: true # optional, default false
    body: |
      laps = 0
      for day in range(1, 5):
          laps = laps + 2 * day
```

- [x] An item of a problem, or a block of a solution, there without `id`. Not an item of a side block.
- [x] `body` is a string of 1 to 40 lines. A blank one is `schema/wrong-type`, a longer one `schema/listing-too-long`.
  Over several lines it must be a literal block scalar (`|`); any other form is `text/folded-scalar`.
- [x] Nothing in `body` is parsed, evaluated or run. Indentation and blank lines are printed as written. Blank lines and
  spaces at the end are dropped, and a tab becomes spaces up to the next multiple of four columns.
- [x] `{{`, `\gap{` and `\gap[` in `body` or `language` are `lint/gap-in-string`, in a solution too.
- [x] Inline code refuses the same openers at their first character (`text/gap-in-code`), including in solutions.
  The check for all literal code skips whitespace between `\gap` and the opening brace or bracket.
- [x] `caption` is inline text above the code, without a number. In a problem it may hold gaps, as a table's may.
- [x] `id` is unique in the document (`lint/duplicate-id`) but no target: `[@laps]` is `lint/unknown-reference`.
- [x] A listing is one unit with its caption. One taller than a page is `layout/oversize` at the listing. A line wider
  than its room is `layout/oversize` at that line of the file; the message gives its number and the listing's id.
  The caption wraps. A word, formula or inline code in it wider than its room is `layout/oversize` at the caption
  ([print details](print.md#decisions), P-03).

| | `write`, `compact` | `solution` | `key` |
| --- | --- | --- | --- |
| Listing in a problem | caption and code | the same | nothing |
| Listing in a solution | nothing | caption and code | nothing |

The IR holds `{ type: code, id, language, body: [line, …], caption, numbers }`, with `numbers` always written out. The
student IR has the same keys, copied by name, and no listing of a solution.

## Decisions

| # | Decision | Tradeoff and way back |
| --- | --- | --- |
| C-01 | **No highlighting.** `language` is stored and not printed, as on a code field (lab amendment, L-04). Core planned highlighting. | A highlighter's colours are no theme tokens, differ little in a grey print and would need a dependency. `language` keeps the way open. |
| C-02 | **Gap syntax is refused, not printed.** The rule and the code are those of `starter`. | A gap written by habit would print its answer to students, and nothing could tell it from code. So `{{1, 2}, {3, 4}}` has to be written `{ {1, 2}, {3, 4} }`, and an f-string with `{{` cannot be printed. In a solution nothing would leak, but code often moves between the two, and one rule is easier to keep. An explicit opt-in such as `literal: true` could be added. `\gap` before anything else, as in a path, is allowed. |
| C-03 | **One unit of at most 40 lines.** | Students never turn a page inside a loop. 40 lines fit on A4 and Letter in the default theme with room for a caption. Longer programs must be split, which class use favours anyway. The limit can be raised, or the block allowed to break. |
| C-04 | **Lines never wrap and are never made smaller.** Every line that is too wide is reported. | A line break can change what code means, and small print is hard to read. The author shortens the line. With the default theme about 70 characters fit. |
| C-05 | **Line numbers are off by default,** muted, and count from 1 in every listing. | A program's output and short snippets need none. Tasks that say “line 3” turn them on. They are text, so a screen reader reads them, and copying a listing out of the PDF copies them too. Marking them as decoration would hide what the task refers to. |
| C-06 | **The caption has no number.** | A numbered “Listing 1” suggests that `[@id]` works, which core excludes. Tasks refer to a listing by its caption or place. Numbering could come together with references. |
| C-07 | **A thin frame** in `stroke.hairline` and `color.line`. | It survives copying and differs from a note's grey box. No token was added. |
| C-08 | **A listing does not hold on to the next item,** as a figure or a table does not. A heading or short text before it stays with it. | A question can land on the page after its program. `break` and `page_break` help. Keeping a tall listing with what follows would leave much of a page empty; short ones could later follow the rule of a word bank. |
| C-09 | **A listing `body` or work field `starter` with several non-empty source lines requires a literal block scalar.** | YAML can join statements and silently change the program. Other styles give `text/folded-scalar` at the second non-empty line. One line may have any form. |

The negative fixture that expected `schema/not-in-this-slice` for a listing is gone, as its input is now valid. Its
example lives on as `schema-listing-blank.yaml`, the first rule that listing now has to meet. The error remains for
`ruling: mm`, with its own fixture.

## Tests

- `src/schema/listing.test.ts`: the lines of a body, with tabs, blank lines and spaces at the end.
- `fixtures/invalid/`: a blank body, 41 lines, a folded body, gap syntax in a problem and in a solution, a reference to a
  listing and a repeated id.
- `fixtures/content/documents/computing/schleifen`: a German sheet with a program, a trace table and a change to the
  program. `test/build.render.test.ts` compares its text in all variants and measures indentation, blank lines and pitch.
- `test/leak.render.test.ts`: a listing in a solution, its caption, and a gap in the caption of one in the problem. Its
  header records the mutation probe.
- `fixtures/render/refused/documents/physics/widelisting`: lines too wide in a problem, in a solution and beside a figure,
  a caption too wide beside a figure, and a listing taller than a page. `widetext` beside it has captions too wide in a
  problem and in a solution, and one that fits.
