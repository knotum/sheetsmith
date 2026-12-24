# Spec amendment: Complete answer keys

> Status: Experimental, second lab run, 2026-12-24. Applies to the local branch `sheetsmith-lab` only and is not signed
> off by the maintainer. Where it is silent, [core](core.md) and the [lab amendment](lab.md) apply.

Goal: an agent asked for a complete worksheet learns from `check` that the key leaves a part out. In a tutoring trial,
a part with a solution but no `result` was missing from the key, and only opening the PDF showed it. The user guide has
the [behaviour](../user/commands.md#require-a-complete-answer-key). This page has the reasons.

## Decisions

| # | Decision | Reason and tradeoff | Way back |
| --- | --- | --- | --- |
| K-01 | `check --require-key` is opt-in. Plain `check`, `build`, `watch` and `handout` do not change. | An open task may have no short answer, and existing worksheets stay valid. An agent must know the option. | Make it a config or document field. |
| K-02 | A part counts as covered by `result`, a gap it owns, or a `choices`, `truefalse` or [`matching`](matching.md) field. | These are what `typst/src/key.typ` lists. Asking for a `result` as well would repeat answers. | None needed. |
| K-03 | The check reads the IR: its parts, also in side blocks, and the gap owners `lint/missing-solution` uses. | No Typst run and no second text parser. The rule is stated twice, in TypeScript and in Typst, so a render test compares it with a printed key. | Report the listed parts from Typst. |
| K-04 | It is an ordinary error, `lint/missing-key-entry`, at the part. | Exit status, JSON shape and removal of the IR stay as for every error. A part without a solution too gets both errors. | Report it under `notes`. |
| K-05 | Open tasks are reported too. The hint suggests expected points or a sample answer. | The tool cannot tell an open task from a forgotten result. Without a marker, a worksheet with a task left out on purpose cannot pass with the option. | Add a marker for open tasks to the format. |
| K-06 | The key groups the answers of a part's work table by printed row, with the table's own labels: “Tarif A: 1 h → 6 €; 2 h → 8 €”, each row on its own line. K-09 has the exception. | Eight bare prices did not say which tariff or time they meant. There is no field to fill in, so nothing can drift from the table. The key gets longer, which can exceed a tight `max_pages`. | List them flat again. |
| K-07 | The labels are the first row and column as printed, the same rule with `transpose`. A label is text or a formula without a gap. Given cells and rows without a gap are not printed, nor is the corner, except under K-09. | One rule for both directions cannot swap them. A quantity or unit that stands only in the corner is missing from a key grouped by row. | Print the corner there too. |
| K-08 | The whole table is listed flat, as before, if a row or column label is empty, holds a gap, repeats, or contains other markup, `;` or `→`, or if a gap is not alone in its cell as `{{…}}`. | No guess and no lost gap. One bad label costs the names of the whole table, and nothing reports it. | Fall back row by row, or add a note. |
| K-09 | If all gaps of several rows lie in one printed column, they form one group on one line: “Speed in m/s → Distance in m: 0.8 → 8; 2.0 → 20”. The corner is left out if it could not be a label under K-07 and K-08. | The column's name is not repeated in every row. Each row has one answer, so the order stays as printed. Tables with gaps in more columns stay grouped by row, as turning them would change the order. | Group these by row too. |

## Table fields

A gap in a cell of a part's [`table` field](tables.md) belongs to the part, so it counts as an entry like any other
gap. An open table, with a number of empty rows, has nothing to list: its part is reported unless it has another
entry, even with a worked solution. A `result` with the expected readings covers it.

K-06 changes only how the answers are printed, not whose they are, their order or what counts as covered. A table
block between parts keeps the flat list.

## New field types

- **Answers written as gaps:** covered without a change here, if `walkIr` visits the field's text and the builder
  gives its gaps the part as owner, as for table fields. The key finds gaps the same way.
- **Answers stored otherwise,** as the letters of a matching field are: add the type to `hasTickedField` in
  `src/document/lint.ts` together with its entry in the key (`is-ticked` and `correct-entries` in
  `typst/src/choices.typ`). Until then its part is reported, not silently accepted.

Add a part with the new field to `fixtures/render/key/` in both cases.

## Tests of the grouped answers

- `fixtures/render/key/documents/maths/table-rows`: a sparse table in both directions, the order around grouped rows,
  reasons for the flat list, a table block, and one answer column under a corner that cannot be a label.
- `fixtures/content/documents/physics/walk`: the whole key of a sheet with both directions, word by word.

## Limits

- One entry is enough. A part with two questions and one gap passes, and nothing checks that an answer is right.
- Only parts are checked, not a problem without parts.
- Like other lint rules, it runs once the document parses. Text and schema errors come first.
