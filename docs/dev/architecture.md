# Developer context

The [README](../../README.md#development) covers setup. The
[core specification](../specs/core.md) records decisions and future slices;
[Testing](../testing.md) describes the checks. This page describes the implemented
pipeline, not a separate contract.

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
Each variant is evaluated for layout markers before it is compiled. See
[the render pipeline](../specs/core.md#render-pipeline) and
[layout diagnostics](../user/commands.md#layout-errors-and-limits).

The runner uses only the release in [toolchain.json](../../toolchain.json).
`setup` verifies its SHA-256 before extraction and caches it in `.cache/`.
Typst runs without network access and uses packages in `vendor/`.

## Student output

`write` and `compact` receive `ir.student.json`. The projection strips solutions,
results, answer specs, hints, mistakes and gap answers before rendering. Text gaps
keep their widths; formulas with gaps keep only `tex_blank`, containing numbered
slots, plus gap widths. Equation alt text uses this blank LaTeX in student PDFs
and answer-bearing LaTeX in solution and key.

Full IR and teacher PDFs still contain answers. A build directory is not a student
distribution folder. Follow the [leak rules](../specs/core.md#rules-of-the-arc) and
[mutation-probe guidance](../../test/AGENTS.md#leak-probe) when changing variant or
gap logic. Keep answer material out of plain strings, metadata and figure alt text.

## Themes and packages

A theme directory contains `tokens.json`, `fonts/` and `assets/`. Every colour,
font, size and spacing value comes from tokens; a theme supplies every token.
The built-in [default theme](../../themes/default/) uses Source Sans 3, Source Code
Pro and Libertinus Math 7.051 under SIL Open Font License 1.1, with licences beside
the fonts. The synthetic `_test` theme changes colours and uses Source Code Pro
for body text; it links to the default fonts until theme inheritance exists.
Typst sees only the theme's fonts, and missing families fail the build.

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

## Math support list

An author writes `$a \Cup b$`. KaTeX accepts it, but the default math font has no
such symbol, so the build would fail inside Typst without naming a line. The lint
refuses it at `\Cup` instead, because
[support.json](../../src/math/support.json) does not list it as printing. The lint
passes only what is listed there.

After updating KaTeX, mitex, Typst or the default math font, probe again
and review the changed results:

```sh
just math-support
git diff src/math/support.json
```

The run needs `pnpm sheetsmith setup` and no network. `just verify` compares the recorded
versions of KaTeX, mitex and Typst and the SHA-256 of the font file with what is in use.

The [probe](../../src/math/probe/run.ts) reads every command, environment and delimiter from
the installed KaTeX and gives each one arguments that fit. A name counts as printing when:

- KaTeX strict accepts the formula.
- The pinned Typst prints it as PDF/UA-1 with the default theme, without an error,
  a warning or a missing glyph.
- The page holds the same characters as KaTeX's rendering, with letters in the same style.
  Differences between look-alikes were reviewed by hand and are listed in
  [compare.ts](../../src/math/probe/compare.ts).
- The page changes when the command is left out, if KaTeX's rendering does.
  mitex drops `\hline` without a message, for example.
- A longer argument prints too, and a brace or an arrow over it grows with it.

A delimiter such as `\lfloor` is probed after every sizing command (`\bigl`), `\left`,
`\middle` and `\right`, and has to grow there.

Lines are not characters, so the probe also stops when two commands print alike that KaTeX
tells apart, as `\cancel` and `\xcancel` do. Look at both on the page, then add them to
`ALIKE` or the wrong one to `MISPRINTS` in `compare.ts`.

"Prints" does not mean "looks as in KaTeX". The probe does not compare positions, spacing or
the length of an arrow under its label, and it does not try combinations of commands. Look at
a new command on a review PNG before relying on it.

The list holds for the default theme's math font. A theme whose font lacks one of its symbols
still fails the build as `typst/error`, and one whose font has more symbols cannot use them.
Characters typed directly, such as `⋓`, are not probed.

If KaTeX refuses the arguments the probe chose, the probe stops and names the command.
Add a formula for it in [formulas.ts](../../src/math/probe/formulas.ts).

Three argument rules stay by hand in [mitex.ts](../../src/math/mitex.ts), since a list of
names cannot express them: the length of `\hspace`, the letters of `\mathscr` and the
columns of `array`. The probe prints examples on both sides of each rule and stops when
one no longer holds. The brackets that close `\left\lfloor` are a list in
[support.ts](../../src/math/support.ts), held to the renderer the same way.

`math/text` and `math/style` are also written by hand. They follow from the
[text grammar](../specs/core.md#decisions) and the
[rules of the arc](../specs/core.md#rules-of-the-arc), not from what mitex can print.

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
are implemented. Code listings, further work fields, page budgets, theme
inheritance and publishing remain planned work. `fill` sizes pass schema checking
but fail rendering. Long words and formulas wider than their column are not yet
covered by layout markers. PDF/UA-1 validation with veraPDF and visual review are
manual checks; see [test coverage](../testing.md#test-contract).
