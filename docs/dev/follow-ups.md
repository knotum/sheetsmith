# Check the printed worksheets

After [setup](../../README.md#development), make two student copies from the checkout.
The arch tests a table and a blank graph. The fractions lesson tests small type and writing space.

```sh
pnpm sheetsmith handout example-2 --root fixtures/content --png
pnpm sheetsmith handout brueche-addieren --root fixtures/content --png
```

Open the PDFs in the two folders that `handout` prints. Each should have one page.
**Only share the handout PDFs.** The private [reference pages](../testing.md#review-reference-pages)
show the teacher variants too.

## Print and listen

1. Print at actual size in greyscale. On the arch, follow each thin grid line to its tick and
   check that the axis labels stay clear. On the fractions sheet, read the smallest denominators
   and try writing a calculation in a grid and a sentence on the lines.
2. Open each tagged PDF with a screen reader. For the arch, follow the table by column. Check
   whether each blank is associated with the right position. Listen for the grid description
   before the last prompt. On the fractions sheet, check whether you can tell the numerator
   from the denominator. Formula alt text uses LaTeX.
3. Compare what you heard with the [inspection report](../public/handout.md#read-what-is-inside-the-pdf).
   The first run uses the paths below. On later runs use the new paths printed by `handout`.

```sh
pnpm sheetsmith inspect fixtures/content/handout/example-2/example-2.pdf
pnpm sheetsmith inspect fixtures/content/handout/brueche-addieren/brueche-addieren.pdf
```

In the arch's tagged reading order, look for five blanks after the row label, then the
drawing prompt and the blank grid description. The report lists alt texts separately too.
Check each PDF's text, alt texts and metadata against its teacher copy. A report cannot
judge how a screen reader speaks or how a print looks.

The maintainer records the paper, theme, page and any problems in the
[manual review](https://github.com/knotum/sheetsmith/issues/82) before signing off
[the reference pages](../specs/core.md#phase-c---remaining-fields-themes-page-review).

## Related checks

The [tracking issue](https://github.com/knotum/sheetsmith/issues/75) shows the current status.

| Area | What to check |
| --- | --- |
| [Reference set](https://github.com/knotum/sheetsmith/issues/76) | Compare all four variants under both themes on A4 and Letter. |
| [Build folders](https://github.com/knotum/sheetsmith/issues/77) | A later build preserves another worksheet's PDF, including one named `theme-assets`. |
| [Linked build folder](https://github.com/knotum/sheetsmith/issues/87) | A failed check reports skipped cleanup when `build/` is a symbolic link. |
| [Root selection](https://github.com/knotum/sheetsmith/issues/78) | An empty `--root` leaves the current folder untouched. |
| [Print limits](https://github.com/knotum/sheetsmith/issues/79) | Long headings, running headers and keys either fit or identify what needs shortening. |
| [Lesson layouts](https://github.com/knotum/sheetsmith/issues/80) | Inspect the tariff comparison in `lineare-funktionen` and the graph in `widerstand` under `_test`. |
| [Field validation](https://github.com/knotum/sheetsmith/issues/81) | Compare generated schemas and the diagnostics for word banks and millimetre ruling. |
