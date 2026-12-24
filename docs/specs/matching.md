# Spec: matching

> Status: experimental, lab branch only, 2026-12-24. It adds to the [core spec](core.md) and the
> [lab amendment](lab.md); where it is silent, they apply. It settles matching, the shuffle seed and its form in
> `solution` and `key` from core's [open questions](core.md#open-questions).

A tutor writes one list of pairs. Students get numbered prompts, each with a box for a letter, and lettered candidates
in another order. How to write it is in the [user guide](../user/authoring.md#matching).

## Contract

```yaml
work:
  matching:
    - [Steigung, $m$]
    - [Achsenabschnitt, $b$]
    - [Nullstelle, $x_0$]
  seed: 2 # optional: another order
```

- [x] 3 to 8 pairs `[prompt, candidate]` of inline text, each candidate used once. `seed` is a whole number of at least
  0, default 0. `label` works as on every field. A wrong count is `schema/wrong-type` at the list or the pair.
- [x] No text and no `label` holds a gap (`lint/gap-in-matching`).
- [x] Two prompts that read the same, or two candidates, are `lint/duplicate-match` at the second one. Compared is what is
  printed: emphasis, links, spacing and the braces around a single character in a formula do not count; upper and
  lower case do, and so does formula against text (`$m$`, m).
- [x] Prompts are numbered 1, 2, 3 in the author's order. Candidates are lettered A, B, C in the order of M-02.
- [x] Such a part needs no `solution`. A written one is placed as beside choices (lab amendment, L-19).
- [x] The field is one unit with its label, and with the prompt when it is the first field printed. It never splits. A
  field taller than a page, or a piece wider than its room, is `layout/oversize`, the piece at its text in the pair.
  A candidate is named by its printed letter.

| | `write`, `compact` | `solution` | `key` |
| --- | --- | --- | --- |
| Matching | prompts with an empty box, candidates | the same, the letter in each box, highlighted | `1: C, 2: A, 3: B` |
| `label` | yes | yes | no |

The full IR holds `prompts: [{ number, text, match }]`, where `match` is a candidate's letter, and
`candidates: [{ label, text }]` as printed. The student IR has the same without `match`. Neither holds the seed.

## Decisions

| # | Decision | Tradeoff and way back |
| --- | --- | --- |
| M-01 | **Duplicates are refused** rather than accepted as equally right. | The key stays one letter per prompt. Two prompts with one answer need a different task, such as choices. Equal values written differently (`0.5`, `1/2`) are not found; the guide tells the author to look. |
| M-02 | **Candidates are sorted by the SHA-256 digest** of the seed and the candidate's normalised text (Unicode NFC, UTF-8), as hexadecimal digits. Nothing else enters: not the prompts, the pairs or their order in the file. | The order is the same on every machine and in every locale. Alphabetical order was rejected: prompts and answers often both rise (`2 · 1`, `2 · 2`), so it would line them up. Changing one candidate moves only that one among the others. |
| M-03 | **A match in the same row is left as it is**, without a warning. | Avoiding it would tell students that 1 is never A. The tool does not see it at all. An author may pick a seed when every letter falls in line, which rules out one order of many. The guide advises against seeds that avoid single matches. |
| M-04 | **The box stands before the prompt**, `field.table-row` wide and high (8 mm), and both columns are always equally wide. Each column has its own row heights. | No line or row joins a prompt to a candidate, and no width follows from the texts. Long definitions beside short symbols waste some room. An option for the ratio could be added. |
| M-05 | **Capital letters and a colon in the key.** | Part labels are small letters. Without the colon, `1 A` and `1 C` read as quantities in physics. Core's table says “correct texts only”; letters are quicker to mark by. |
| M-06 | **Two lists, one after the other,** in the tagged PDF: prompts with their boxes, then candidates. The boxes share the alt text of the boxes to tick. | A screen reader reads each column whole. No new locale string. |
| M-07 | **3 to 8 pairs, no extra candidates.** | Two pairs are one decision. More than 8 crowd a page. The last pair follows by elimination; distractors would need a new key. |
| M-08 | **A pair is a list of two texts,** checked as a list of length 2, as the points of a plot are. | The generated JSON Schema has `minItems` and `maxItems`, which editors check, and the field reference needs no support for tuples. |

## Tests

- `fixtures/invalid/`: two pairs, a pair of three (a comma without quotes), a repeated prompt, a repeated candidate that
  differs only in its spelling, and a gap.
- `fixtures/content/documents/maths/match`: a German sheet in all variants. `test/ir.test.ts` holds its letters, with
  and without a seed, so that a sheet already printed keeps its order.
- `test/leak.render.test.ts`: only the associations change, and the student IR and PDFs stay equal byte by byte. The
  solution and the key are read as the positive control. Its header records the mutation probes.
- `fixtures/render/refused/documents/physics/widematch`: a word too wide on either side, and a field taller than a page.
