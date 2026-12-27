# Spec amendment: Build report

> This [lab amendment](lab.md#second-lab-run) extends [core](core.md).

Goal: an agent runs one command and knows which files it got, what failed and where to fix it. The user guide has the
[format and an example](../public/commands.md#machine-readable-build-report). This page has the reasons.

## Decisions

| # | Decision | Reason and tradeoff | Way back |
| --- | --- | --- | --- |
| R-01 | `build --format json` has the shape of `check --format json`: `root`, `documents`, `errors`, `notes`, with paths relative to the working directory. | One reader handles both commands. As in `check`, `root` is `null` if the command ends before it reads the content, also for an unknown slug. | Drop the flag. |
| R-02 | Every requested variant of every selected document has an entry, and `pdf` is `null` unless this run wrote it. | A missing variant cannot be overlooked. | List only what was built. |
| R-03 | The report comes from the build's own results. It never reads `build/` or `pages.json`. | Files of earlier builds can lie beside new ones. | None needed. |
| R-04 | A runner or revision error that ends the build is reported with what was written before it. The variant it hit keeps no file. | Earlier PDFs would otherwise go unmentioned. `buildContent` returns such an error as `stopped`, also in `diagnostics`, and no longer throws it. Direct callers must look at `diagnostics`, as they do for every other error. | Throw it again. |
| R-05 | Text output and exit codes stay the same, except for the lines in R-08 and the note in R-13. A build that ends early prints its error on stderr only. | Scripts may depend on it. | Print the outputs there too. |
| R-06 | The report has no titles, exercises or answers, and does not name the IR. | It can go to a log. Messages are those of the text output, though, and can quote a short piece of the source. | Add fields. |
| R-07 | `check` names the IR file in text if it wrote exactly one. | The path can be opened. Several documents keep the pattern `build/<slug>/ir.json`. The JSON is unchanged. | Restore the pattern. |
| R-08 | `build --png` writes two overflow pages for a variant whose only error is its page budget: `build/<slug>/overflow/<variant>/page-<max>.png` and `page-<max + 1>.png`. The next build that holds the lock removes the document's whole `overflow` folder when it gets to that document, before it renders it or because it cannot, also a `handout`. A build of several documents that a runner or revision error ends (R-04) does not get to the later ones, whose earlier pages stay, as their PDFs do. | Someone has to see where the limit falls to shorten the right thing, and raised a budget they wanted to keep just for that. Page numbers alone do not show it, and layout markers do not name what moved. The pages come from the same Typst arguments and the same IR as any other render, and a Typst warning on them is an error as usual. Two pages bound the cost: one Typst run in place of the PDF's and PNGs'. A budget exceeded by several pages shows only the first extra one. | Drop the pages. |
| R-09 | In JSON the variant gets `overflow` with the two paths, in page order, only if they were written. `pdf` stays `null`, `pngs` empty, and `pages.json` is unchanged. | Every other report keeps its exact shape, and no reader takes the pages for output. A reader has to allow for the missing field. | Always list it, empty by default. |
| R-10 | With a budget of one page and no other error, the hint of `layout/page-budget` gives the height to lose, rounded up to 0.1 mm, also without `--png`. It comes from a second `typst eval` of the same sheet on one page tall enough for all of it: the end of its content less the bottom edge of the real text area. | In a trial, fitting one page took four edits by eye. What stands on page 2 misleads, as blocks move whole, and markers do not cover plain text. The second layout costs a Typst run, only in this failing case, and nothing is printed from it, so built sheets keep their layout. A Typst warning in it is an error as usual and then takes the place of the overflow pages. | Drop the run and the hint's number. |
| R-11 | The number is left out where it would mislead. If the tall page also breaks, the hint says that a `break`, a `page_break` or content after a `fill` field forces the page. A `fill` field at the end counts at its least height. A `break` at the end hides where the content ends, and a budget over one leaves gaps before blocks that move whole: both keep the general hint. | A wrong number costs more edits than none. The hint names no exercise to shorten, as what moved need not be the cause. | Give a number for every budget. |
| R-12 | The [private record](../dev/architecture.md#pipeline-and-intermediate-representation) holds the suffix of each variant selected for rendering or kept under its previous name. An output name change removes the old PDF and numbered previews before any variant starts. An I/O error updating the files is `build/output-names`. | An old solution can otherwise stay at the student path. An invalid or missing record cannot justify deleting old files. R-03 still applies to the report. | Remove `prepareOutputs` and start with an empty build folder whenever names change. |
| R-13 | When a symbolic link at `build/` blocks cleanup of a selected worksheet after a content error, `check` and `build` add one `build/cleanup-skipped` note. The original errors, exit status and output paths stay the same. | Deleting through a link could remove unrelated files. The note warns that previous files may remain without changing how successful runs use the link. | Keep the cleanup guard and drop the note. |

## Left open

- PDF/UA-1 is checked while the PDF is written, so not for a variant over budget. Such an error appears once the pages fit.

- A variant field in `errors`. Layout and Typst messages name the variant in their text only.
- Unexpected failures, such as a full disk, are treated as bugs: a stack on stderr, exit code 1 and no JSON. `check`
  does the same.
