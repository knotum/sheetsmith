// Formulas (docs/specs/core.md, Math, Gaps; E-06): the LaTeX of a `math` or `math_display` node, which the normaliser
// has already normalised, linted with KaTeX and resolved into its gap forms, rendered by the vendored mitex.
//
// math.json is written beside typst.toml when the CLI stages this package (src/render/stage.ts): the import spec of
// the vendored mitex, the macros as \newcommand lines (the shared \unit, and \gapslot and \gapanswer of resolved gaps)
// and the Typst functions that carry the gap macros, all from their one source in the CLI (src/math/latex.ts). mitex
// is imported inside `formula`, so a document without formulas never loads it; the CLI refuses a document with
// formulas before Typst runs when mitex is not vendored or the theme has no math font (src/render/math.ts). The math
// font is set where equations are shown (sheet.typ), for the same reason: a font family is looked up when its set
// rule runs.
//
// Which form is drawn follows from the data (E-07): the full IR (solution, key) has `tex`, with each gap's answer in
// \gapanswer; the student IR (write, compact) has only `tex_blank` for a formula with gaps, with each gap as
// \gapslot{n}, and the gaps' widths. The form drawn is also the equation's alt text (PDF/UA-1 wants one on every
// equation; spec: Gaps, Alt text), so a student PDF holds no answer there either.

#import "gaps.typ": math-answer, math-slot

#let config = json("/math.json")

/// mitex's output for `tex`, evaluated as an equation, with the gap carriers bound to Sheetsmith's own drawing:
/// `\gapslot{n}` arrives as a call of the slot carrier with its prefix and n, `\gapanswer{…}` as a call of the answer
/// carrier with the answer as maths. `gaps` are the formula's gaps, whose widths the slots take.
#let equation(tex, gaps, theme, block) = {
  import config.package: mitex-convert, mitex-scope
  let carriers = config.gaps
  let slot(path, ..rest) = {
    assert(
      type(path) == str and path.starts-with(carriers.slot.prefix) and rest.pos().len() == 0,
      message: "sheetsmith: a formula used the gap slot's carrier itself",
    )
    math-slot(gaps.at(int(path.slice(carriers.slot.prefix.len())) - 1).width, theme)
  }
  let scope = mitex-scope
  scope.insert(carriers.slot.function, slot)
  scope.insert(carriers.answer.function, body => math-answer(body, theme))
  let code = mitex-convert(config.macros + tex, mode: "math")
  math.equation(block: block, alt: tex, eval("$" + code + "$", scope: scope))
}

/// One formula from the fields of its node (or a key's answer, `(tex: …)`); `block` for display math.
#let formula(node, theme, block: false) = {
  if "tex" in node {
    equation(node.tex, node.at("gaps", default: ()), theme, block)
  } else {
    equation(node.tex_blank, node.gaps, theme, block)
  }
}
