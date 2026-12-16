// Formulas (docs/specs/core.md, Math; E-06): the LaTeX of a `math` or `math_display` node, which the normaliser has
// already normalised and linted with KaTeX, rendered by the vendored mitex.
//
// math.json is written beside typst.toml when the CLI stages this package (src/render/stage.ts): the import spec of
// the vendored mitex and the shared macros (\unit) as \newcommand lines, from their one source in the CLI. mitex is
// imported inside `formula`, so a document without formulas never loads it; the CLI refuses a document with formulas
// before Typst runs when mitex is not vendored or the theme has no math font (src/render/math.ts). The math font is
// set where equations are shown (sheet.typ), for the same reason: a font family is looked up when its set rule runs.

#let config = json("/math.json")

/// One formula; `block` for display math. The LaTeX is also the equation's alt text (PDF/UA-1 wants one on every
/// equation): in a student variant it holds no answer, since a formula with a gap does not reach Typst before slice B2.
#let formula(tex, block: false) = {
  import config.package: mi, mitex
  set math.equation(alt: tex)
  let source = config.macros + tex
  if block { mitex(source) } else { mi(source) }
}
