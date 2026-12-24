# Developer context

The [README](../../README.md#development) covers setup. The
[core specification](../specs/core.md) records decisions and future slices. The
[lab amendment](../specs/lab.md), an experimental draft for the `sheetsmith-lab`
branch, defines the further work fields, page budgets and theme inheritance, and
where they depart from core. [Testing](../testing.md) describes the checks. This
page describes the implemented pipeline, not a separate contract.

## Pipeline and intermediate representation

The CLI loads YAML, validates config and document schemas, parses text and math,
and normalises defaults, numbering, references and gap ownership into IR. `check`
writes that IR to `build/<slug>/ir.json`. The normaliser composes each printed form,
such as “Figure 2”, once and stores it as `printed` on the numbered target and on
every reference to it. A part also carries `printed_label`, the “b)” beside its
prompt. Typst prints these fields as they are, so a reference matches its target
in every variant.

`check` also loads the theme and compares its fonts with those the documents need,
as `build` does. It only reads files and never runs Typst.

`build` stages inputs beneath the content root's `build/`: the local Typst package,
`theme.json`, each document's full and student IR, expanded footer and processed
figures. The package reads staged inputs only and calls `sheet` to render them.
Each variant is evaluated for layout markers before it is compiled; the same
evaluation counts its pages for `max_pages` and `pages.json`. `max_pages` is not part
of the IR: the document loader hands it to the build beside the IR. See
[the render pipeline](../specs/core.md#render-pipeline) and
[layout diagnostics](../user/commands.md#layout-errors-and-limits).

The runner uses only the release in [toolchain.json](../../toolchain.json).
`setup` verifies its SHA-256 before extraction and caches it in `.cache/`.
Typst runs without network access and uses packages in `vendor/`.

## Student output

`write` and `compact` receive `ir.student.json`. The projection strips solutions,
results, answer specs, hints, mistakes, gap answers and the `correct` of options and
statements before rendering. Text gaps
keep their widths; formulas with gaps keep only `tex_blank`, containing numbered
slots, plus gap widths. Equation alt text uses this blank LaTeX in student PDFs
and answer-bearing LaTeX in solution and key.

Full IR and teacher PDFs still contain answers. A build directory is not a student
distribution folder. Follow the [leak rules](../specs/core.md#rules-of-the-arc) and
[mutation-probe guidance](../../test/AGENTS.md#leak-probe) when changing variant or
gap logic. Keep answer material out of plain strings, metadata and figure alt text.

## Themes and packages

A theme directory contains `tokens.json`, `fonts/` and `assets/`. Every colour,
font, size and spacing value comes from tokens. A theme may
[extend another](../user/themes.md#what-a-theme-inherits): [load.ts](../../src/theme/load.ts)
checks each file, merges the chain into complete tokens for `theme.json` and keeps the
place of every token in the file that set it. [print.ts](../../src/theme/print.ts) then
checks the merged tokens for print safety.
The built-in [default theme](../../themes/default/) uses Source Sans 3, Source Code
Pro and Libertinus Math 7.051 under SIL Open Font License 1.1, with licences beside
the fonts. The synthetic `_test` theme changes colours and uses Source Code Pro
for body text; it extends `default` and has no fonts of its own.
Typst sees only the fonts of the theme chain, nearest first, and missing families fail the build.

Footer templates support `{page}`, `{pages}`, `{title}`, `{topic}`, `{subject}`,
`{license}`, `{authors}`, `{variant}` and `{t.<key>}` locale strings. Unknown
placeholders fail the build. Figure copies substitute theme values for
[SVG sentinels](../user/figures.md#svg-styling).

LaTeX is rendered by mitex 0.2.8, vendored with its Apache-2.0 licence in
[vendor/preview/mitex/0.2.8/](../../vendor/preview/mitex/0.2.8/). Formulas use
`font.math`; display math is centred in its column. Documents containing formulas
fail before Typst runs if mitex is missing (`render/missing-package`, at the first
formula) or if the theme lacks its math font with an OpenType MATH table
(`render/missing-font`, at the token). Documents without formulas need neither.

## Locales

[English](../../locales/en.yaml) and [German](../../locales/de.yaml) provide fixed
labels and decimal separators. Region tags fall back to their language (`de-CH`
and `de-AT` use `de`), while Typst receives the region for typesetting. Unsupported
languages fail at `lang`. Every new locale key must be added to all locales.

`\num{2.50}` uses the locale separator; decimal table columns align on `.` or `,`
as written. Quotes are preserved as typed, so German fixtures use „…“.
The locale's `part` template, such as `"{label})"`, sets part labels: “a)” beside the
prompt, and “1 b)” in the key and in references (“b)” in an `items` document).

## Revision and reproducibility

The revision stamp comes from the last commit touching the document folder, with
a dirty marker when needed. Outside git, `SHEETSMITH_REVISION` and
`SHEETSMITH_DATE` supply the stamp. Set both, with a date in `YYYY-MM-DD` form,
or neither for no stamp; [revision.ts](../../src/render/revision.ts) defines
validation and fallback behaviour. PDF creation dates use the stamp date,
or 1970-01-01 without one, rather than the current clock. Identical inputs produce
identical PDF bytes; the render suite checks this.

## Current limits

Only `worksheet` documents and the three CLI commands `setup`, `check` and `build`
are implemented. Code listings, word banks, open tables, canvas and matching fields,
theme functions and publishing remain planned work. Layout checks find words and formulas
wider than their column in table cells and side blocks only, not in figure row
captions. PDF/UA-1 validation with veraPDF and visual review are manual checks; see
[test coverage](../testing.md#test-contract).
