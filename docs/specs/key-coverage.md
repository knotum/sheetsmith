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

## Table fields

A gap in a cell of a part's [`table` field](tables.md) belongs to the part, so it counts as an entry like any other
gap. An open table, with a number of empty rows, has nothing to list: its part is reported unless it has another
entry, even with a worked solution. A `result` with the expected readings covers it.

## New field types

- **Answers written as gaps:** covered without a change here, if `walkIr` visits the field's text and the builder
  gives its gaps the part as owner, as for table fields. The key finds gaps the same way.
- **Answers stored otherwise,** as the letters of a matching field are: add the type to `hasTickedField` in
  `src/document/lint.ts` together with its entry in the key (`is-ticked` and `correct-entries` in
  `typst/src/choices.typ`). Until then its part is reported, not silently accepted.

Add a part with the new field to `fixtures/render/key/` in both cases.

## Limits

- One entry is enough. A part with two questions and one gap passes, and nothing checks that an answer is right.
- Only parts are checked, not a problem without parts.
- Like other lint rules, it runs once the document parses. Text and schema errors come first.
