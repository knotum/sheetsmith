# Spec amendment: Finding a worksheet

> Status: Experimental, second lab run, 2026-12-24. Applies to the local branch `sheetsmith-lab` only and is not signed
> off by the maintainer. Where it is silent, [core](core.md) and the [lab amendment](lab.md) apply.

Goal: a tutor or an agent finds last year's worksheet by what they remember of it, and gets the path that
[`new --from`](../user/commands.md#copy-a-worksheet) takes. The [command guide](../user/commands.md#find-a-worksheet) has
the usage. This page has the reasons.

`check --format json` could not do this: it knows only slugs and paths, needs the lock and the fonts, and writes the IR
with its answers.

## Contract

- [x] `sheetsmith list [query] [--root <dir>] [--format text|json]` lists the worksheets that match every word.
- [x] It writes nothing, takes no lock and needs no theme, fonts or Typst, so it also runs during `build` and `watch`.
- [x] It prints named metadata only: no exercises, answers, `lead`, `given`, `params`, `meta` or `authors`.
- [x] A worksheet with errors never hides another one. It is named with its codes, whatever the query, and the exit
  status is 1.
- [x] The order is by subject folder, then slug. Paths are relative to the working directory: in text as one word of a
  POSIX shell, in JSON raw.

## Decisions

| # | Decision | Reason and tradeoff | Way back |
| --- | --- | --- | --- |
| F-01 | **No index.** Every run reads all worksheets. | Nothing can go stale or needs a lock. The time grows with the number of worksheets. | Add a cache below `build/`; the output stays the same. |
| F-02 | **Only a worksheet without errors is listed**, by the rules of `check` except fonts and theme. | `new --from` refuses the others, and a title could hold a gap with its answer. An unfinished draft is therefore not found by its title, only named as skipped. | List it with a mark once its schema is valid. |
| F-03 | **One `list/invalid-document` per worksheet, with codes only.** | The messages and hints of `check` can quote answers. Reading the cause takes a second command. | Pass on the messages of codes known to be harmless. |
| F-04 | **Skipped files and duplicate slugs give status 1**, next to the results. | An empty draft folder is enough, so scripts must read `documents` even then. Status 0 would call an incomplete search complete. | Give draft folders a status of their own. |
| F-05 | **An invalid config lists nothing.** | The default language and the subject names come from it. | List with the subject keys and no language. |
| F-06 | **Words, not a filter language.** Every word must occur, in any field and in any case. A word of one or two letters or digits must stand alone. | `linear` finds “Lineare”, and `de` the language instead of every “Federpendel”. Level and duration are shown but not searched; tools can filter the JSON. | Add an option such as `--level 8`. |
| F-07 | **All names of a subject count**, not just the one in the worksheet's language. | “Mathematik” also finds English worksheets. Add `de` to leave them out. | Search only the name shown. |
| F-08 | **No match is status 0.** | It is a valid answer, and 1 already means errors. | Use a separate status. |

## Limits

- A title, topic or tag is printed as written. If an author puts an answer there, `list` shows it, as the student copy
  does for title and topic.
- A `document.yaml` that is a symbolic link is listed, but `new --from` refuses it. It also refuses some figures.
- A file saved during the run can be reported as invalid. Run the command again.

## Tests

`test/list.test.ts` covers selection, the exact metadata, quoted paths, skipped files and an unchanged content root with a held lock.
