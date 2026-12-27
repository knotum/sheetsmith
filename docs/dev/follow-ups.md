# Follow-ups for local worksheet use

Start with the [reference pages](../testing.md#review-reference-pages). These are candidates for review.
The [phase checklist](../specs/core.md#requirements) tracks the product scope.

## Keep output folders separate

- [ ] **Separate document output from shared build files.** In a disposable root, give a worksheet the
  folder name `theme-assets` by hand. Build it, then build another worksheet. Staging the theme removes
  the first worksheet's output. With `theme.json`, writing the IR can instead fail with a filesystem error.
  `_packages` also shares its folder with the renderer. Compare [discovery](../../src/config/discover.ts),
  [cleanup](../../src/check.ts) and [staging](../../src/render/stage.ts). Prefer moving shared files under
  a hidden directory that discovery cannot select. Account for old output before changing paths.
  Verify that a second build preserves the first PDF and a failing check leaves the theme intact.
- [ ] **Handle an empty `--root` consistently.** `new` and `list` reject an empty value. Other commands can
  resolve it to the working directory. Check how scripts use this before changing the CLI. Keep
  `--root .` as the explicit choice. Test with a valid config in the current folder and check that
  a mistaken empty argument writes nothing.

## Check the printed pages

- [ ] **Check the longest headings.** Try an unbroken title, a long source and a running header with a
  logo and `header.right: title`. Include a long entry in the key. Start with the [known limits](../specs/print.md#limits).
  A useful diagnostic points to the text or theme token that needs shortening and leaves ordinary wrapping alone.
- [ ] **Review the two tight lessons.** In `_test`, compare `lineare-funktionen` in `write` and
  `widerstand` in `compact` on both papers. Check the forced break before the final tariff comparison
  and the space the graph takes beside the resistance questions. Keep handwriting room and axis labels
  legible. The synthetic theme tests a different font, so matching page counts alone is a poor target.
- [ ] **Print one grey copy and listen to one tagged PDF.** Check the canvas, small fractions, row headers
  and blanks. Compare the reading order with the [inspection report](../public/handout.md#read-what-is-inside-the-pdf).
  Reserve visual sign-off for the maintainer.

## Remove old scaffolding

- [ ] **Retire unused field reservations.** Every caller of [oneKeyObject](../../src/schema/one-key.ts)
  now passes an empty `later` map. Remove its registry and the corresponding branch in
  [validation](../../src/schema/validate.ts) together. Preserve targeted hints for refused keys and the
  separate `schema/not-in-this-slice` diagnostic for millimetre ruling. Run `just schema-check` and
  the [negative fixtures](../testing.md#layers). No generated schema should change.
