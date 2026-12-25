# Lab report

The lab branch prints two German classroom worksheets from YAML, each as a writing copy, a compact copy,
a worked solution and an answer key. It is an experiment on `sheetsmith-lab`, based on `f208d0a`.
The maintainer has not accepted or signed off any of it. The [core spec](specs/core.md) is unchanged and
authoritative. The [lab amendment](specs/lab.md) holds the rules for this branch.

This report records the first lab run. The [tutoring report](tutoring-report.md) covers the second.
The [lab mandate](../AGENTS.md#mandate) governs runs that the maintainer explicitly requests.

## Review it in two minutes

Complete the [quickstart setup](../README.md#quickstart) with Node 22. Then run these commands from the
repository root, one after the other. Both build in the same content root and must not overlap.

```sh
pnpm sheetsmith build plot --root fixtures/content --png
pnpm sheetsmith build quick-check --root fixtures/content --png
```

Open these files under `fixtures/content/build/`.

| File | Look for |
| --- | --- |
| `plot/plot.pdf` | A squared area and a graph with centred axes on page 1. Code rows with a starter, then dots down to the footer, on page 2 |
| `quick-check/quick-check.pdf` | One page with empty boxes in two and four columns and a true/false table |
| `quick-check/quick-check-compact.pdf` | The boxes stay, the writing space goes |
| `quick-check/quick-check-solution.pdf` | Crossed boxes, with each explanation after its options |
| `quick-check/quick-check-key.pdf` | One line per part. Part c) reads “Wahr, Falsch, Wahr, Falsch” |
| `plot/pages.json` | Two pages in `write` and one in `compact`, both within budget |

`--png` puts a 144 ppi image of each page beside its PDF. Add `--paper letter` for US paper, which replaces
the A4 files. To build only the student copies, add `--variant write --variant compact`.

**Share only the student PDFs, never the build folder.** The folder holds the answers in `ir.json`,
even after a student-only build, and may hold older solution and key files.

## What the branch adds

- Writing space can be squares, dots, a graph or numbered code rows, and `fill` takes the rest of a page.
- Multiple choice and true/false questions have their answers stripped before student rendering.
- Page budgets and a page report track length. Words too wide for a cell or side block fail the build.
- Themes can inherit from another theme. A check refuses lines and text too faint or small to print.

See the [authoring](user/authoring.md#writing-space-and-page-breaks) and [theme](user/themes.md) guides.
No dependency was added.

## Decisions to look at first

All are in the [decision table](specs/lab.md#decisions). These three matter most. None changes the YAML format.

| Decision | Effect | Why |
| --- | --- | --- |
| L-19, departs from core | With only tick fields, the solution follows the options instead of the prompt | A long solution in between could leave the options alone on the next page |
| L-21, extends core | Prompt and first tick field stay together in `compact` and `solution` too. If they exceed a page, the build fails | They used to separate without a warning |
| L-09, departs from core | The print check also covers `color.text`. A theme can accept a finding with `lint.allow` | White text on white paper would otherwise pass |

## Reviews and what they changed

Independent reviews and the final build matrix led to these corrections.

- Options stay with their prompt (`f2f2222`, `37b2365`), given values count towards a `fill` part's page
  (`3f3dc02`), and a long run of short texts no longer moves as one block (`f755794`).
- Uneven options are balanced across columns, and tests check the state of every box (`98dfafc`).
- Duplicate theme tokens and hidden math fonts are reported (`dd5f6d1`), grid height and starter errors
  explain themselves (`c42cf31`), and the page report marks failed variants (`9adb0bc`).
- The quick check now fits on one Letter page with its writing space intact (`896b4aa`).

The check for words wider than their column was adapted in `726add1` from this repository's `column-oversize`
branch, up to `d4df511`. Nothing was imported from other pull requests.

## Evidence

The checks ran at `37b2365` with Node 22.24.0, pnpm 12.25.1 and the pinned Typst 0.15.1.

| Check | Result |
| --- | --- |
| `VITEST_MAX_WORKERS=2 just check` | 389 logic and 108 render tests passed, none failed or skipped |
| All 18 fixture documents × 4 variants × 2 themes × 2 paper sizes | 288 of 288 PDFs built, page count and paper size verified. The first pass built 286 and exposed the Letter problem |
| Both samples in a separate content root | 32 of 32 PDFs built |
| Four German examples rebuilt with a fixed revision stamp | All 160 file comparisons byte-identical, page reports included |

The rebuilds used the fixed stamp `f755794` with the date 2026-12-24. That is test input for the footer and
PDF dates, not the revision under test, which was `37b2365`.

The box tests read the sequence of alt texts, “crossed” or “empty”, from the PDF tags. They do not check the
drawn marks, which were inspected by eye. Deliberate faults, all reverted, made the tests fail as intended.

- A result planted in a code starter failed 3 of 16 leak tests, and all 16 passed once restored.
- `correct` passed through to the student data failed 4 tests, and all 22 passed once restored.
- Swapping true and false, and shifting the option columns, each failed two tests.

The matrix and rebuild runs were one-offs, not in the test suite. The only warning was Node's `UNDICI-EHPA`.

## Known limits

- PDF/UA-1 was checked by Typst only, not by veraPDF. Nobody has judged the pages on paper.
- `check` does not notice when a bold font without math support hides the inherited math font. The build
  still fails with Typst's warning if a bold formula needs it.
- A code starter cannot contain `{{`, even where the language needs it.
- Words wider than the page's own text column, and in captions of figure rows, are not detected.
- If a problem's first prompt and field nearly fill a page, its heading can stay behind alone.
- Two builds at once in one content root can fail, as they share a staging folder. The baseline does this too.

## Why stop here, and what comes next

The branch now covers one complete task, from writing a worksheet to printing and marking it. Matching, word
banks, open tables, canvas and publishing wait until someone has judged these pages. Row 1 is a person's time.
The others are for an agent session with tests. Decisions and waiting are extra.

| Priority | Next step | Reason | Rough time |
| --- | --- | --- | --- |
| 1 | Print both samples on A4, write on them and copy one | Only paper shows whether pitch, boxes and greys work | 20–30 min, person |
| 2 | Run veraPDF on both samples in all variants | Closes the accessibility gap, but needs veraPDF installed | 5 min if clean |
| 3 | Keep the heading with a very tall first part | A heading alone at the foot of a page looks broken | 15–30 min |
| 4 | Report a hidden bold math font in `check` | Moves an existing build failure earlier | 5–10 min |
| 5 | Detect overwide words in full-width text | Rare on a wide column, but currently silent | 15–30 min |
| 6 | Allow a literal `{{` in starters | Needs a format decision that keeps the leak protection | 10–15 min once decided |
| 7 | Support concurrent builds in one content root | Core plans parallel builds for phase D, so adding them here would widen the scope. Sequential builds work | 10–20 min |
