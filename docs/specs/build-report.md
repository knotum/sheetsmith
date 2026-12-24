# Spec amendment: Build report

> Status: Experimental, second lab run, 2026-12-24. Applies to the local branch `sheetsmith-lab` only and is not signed
> off by the maintainer. Where it is silent, [core](core.md) and the [lab amendment](lab.md) apply.

Goal: an agent runs one command and knows which files it got, what failed and where to fix it. The user guide has the
[format and an example](../user/commands.md#machine-readable-build-report). This page has the reasons.

## Decisions

| # | Decision | Reason and tradeoff | Way back |
| --- | --- | --- | --- |
| R-01 | `build --format json` has the shape of `check --format json`: `root`, `documents`, `errors`, `notes`, with paths relative to the working directory. | One reader handles both commands. As in `check`, `root` is `null` if the command ends before it reads the content, also for an unknown slug. | Drop the flag. |
| R-02 | Every requested variant of every selected document has an entry, and `pdf` is `null` unless this run wrote it. | A missing variant cannot be overlooked. | List only what was built. |
| R-03 | The report comes from the build's own results. It never reads `build/` or `pages.json`. | Files of earlier builds can lie beside new ones. | None needed. |
| R-04 | A runner or revision error that ends the build is reported with what was written before it. The variant it hit keeps no file. | Earlier PDFs would otherwise go unmentioned. `buildContent` returns such an error as `stopped`, also in `diagnostics`, and no longer throws it. Direct callers must look at `diagnostics`, as they do for every other error. | Throw it again. |
| R-05 | Text output and exit codes stay the same, but for the lines of R-08. A build that ends early prints its error on stderr only. | Scripts may depend on it. | Print the outputs there too. |
| R-06 | The report has no titles, exercises or answers, and does not name the IR. | It can go to a log. Messages are those of the text output, though, and can quote a short piece of the source. | Add fields. |
| R-07 | `check` names the IR file in text if it wrote exactly one. | The path can be opened. Several documents keep the pattern `build/<slug>/ir.json`. The JSON is unchanged. | Restore the pattern. |
| R-08 | `build --png` writes two overflow pages for a variant whose only error is its page budget: `build/<slug>/overflow/<variant>/page-<max>.png` and `page-<max + 1>.png`. The next build of the document that holds the lock removes the whole `overflow` folder first, also a `handout`. | Someone has to see where the limit falls to shorten the right thing, and raised a budget they wanted to keep just for that. Page numbers alone do not show it, and layout markers do not name what moved. The pages come from the same Typst arguments and the same IR as any other render, and a Typst warning on them is an error as usual. Two pages bound the cost: one Typst run in place of the PDF's and PNGs'. A budget exceeded by several pages shows only the first extra one. | Drop the pages. |
| R-09 | In JSON the variant gets `overflow` with the two paths, in page order, only if they were written. `pdf` stays `null`, `pngs` empty, and `pages.json` is unchanged. | Every other report keeps its exact shape, and no reader takes the pages for output. A reader has to allow for the missing field. | Always list it, empty by default. |

## Left open

- PDF/UA-1 is checked while the PDF is written, so not for a variant over budget. Such an error appears once the pages fit.

- A variant field in `errors`. Layout and Typst messages name the variant in their text only.
- Unexpected failures, such as a full disk, are treated as bugs: a stack on stderr, exit code 1 and no JSON. `check`
  does the same.
