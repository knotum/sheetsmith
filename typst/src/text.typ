// The text AST of the IR (src/text/nodes.ts) as Typst content. Text arrives as strings and becomes text elements,
// never markup, so nothing an author writes is read as Typst (E-05): quotes stay as typed, `#` and `*` stay
// characters.
//
// Formulas are drawn by math.typ, gaps by gaps.typ; both need the theme, so every function here takes it. A reference
// arrives resolved (src/ir/references.ts): its `printed` form ("Problem 1", "1 b)", "Figure 2") is the same in every
// variant and the same as its target's, set as plain text like the words around it. The schemas hold no
// node the package cannot draw; the panic below only guards that promise.

#import "tokens.typ": size
#import "math.typ": formula
#import "gaps.typ": block-has-gap, pitched, text-gap
#import "markers.typ": piece-marker

#let not-implemented(type) = panic(
  "sheetsmith: render/not-implemented: " + type + " (the schema should have refused this document)",
)

/// One inline node. `boxed` is true where the node is set in a box (a given value): a gap of width `line` cannot end
/// the line there (gaps.typ).
#let inline-node(node, theme, boxed: false) = {
  let type = node.type
  let inlines(nodes) = nodes.map(child => inline-node(child, theme, boxed: boxed)).join()
  if type == "text" {
    node.value
  } else if type == "strong" {
    strong(inlines(node.children))
  } else if type == "emph" {
    emph(inlines(node.children))
  } else if type == "code" {
    raw(node.value)
  } else if type == "link" {
    link(node.url, inlines(node.children))
  } else if type == "math" {
    formula(node, theme)
  } else if type == "gap" {
    text-gap(node, theme, boxed: boxed)
  } else if type == "ref" {
    node.printed
  } else {
    not-implemented(type)
  }
}

/// Whether `node` is a gap of width `line`, after which the next line starts (gaps.typ).
#let ends-line(node) = node.type == "gap" and node.width == "line"

/// Inline nodes in a row: the content of a paragraph, a list item or an inline value. Text right after a gap that
/// ends its line loses its leading space, which would otherwise indent the next line; in a box (`boxed`) no gap ends
/// its line.
#let inlines(nodes, theme, boxed: false) = {
  let shown(index, node) = if (
    not boxed and index > 0 and node.type == "text" and ends-line(nodes.at(index - 1))
  ) {
    node.value.trim(at: start)
  } else { inline-node(node, theme, boxed: boxed) }
  nodes.enumerate().map(((index, node)) => shown(index, node)).join()
}

/// `nodes` to measure rather than to draw (markers.typ, `too-wide`): a gap of width `line`, which takes the rest of
/// its line and would make every line look full, is as wide as its blank must be at least.
#let measurable(nodes, theme) = {
  let shown(node) = inline-node(node, theme, boxed: true) + if ends-line(node) { linebreak() }
  nodes.map(shown).join()
}

/// The look of a heading inside a problem or a solution, and the heading `root` to measure in it: outside a `heading`
/// element, whose show rule sets the font (sheet.typ), so the font is set here.
#let heading-style(theme, body) = text(size: size(theme.size.label), weight: "semibold", body)
#let heading-pieces(root, theme) = {
  set text(font: theme.font.heading)
  heading-style(theme, measurable(root.children, theme))
}

/// A heading inside a problem or a solution at `level` of the document's outline, which body.typ decides from the
/// structure around it (PDF/UA-1 lets no level be skipped). It is set in size.label and semibold at every level, so
/// its look does not change with its level: the content's own text style overrides the heading's show rules.
#let sub-heading(level, root, theme) = {
  piece-marker(root, heading-pieces(root, theme))
  heading(level: level, heading-style(theme, inlines(root.children, theme)))
}

/// A value of the text class `inline`: one paragraph's content; `boxed` where it is set in a box (inline-node).
#let inline-text(root, theme, boxed: false) = inlines(root.children, theme, boxed: boxed)

/// The block `node`, a paragraph, a flat list of inline items or display math, its inline nodes set by `inlines`; `lead`
/// is set at the start of a paragraph.
#let set-block(node, theme, inlines, lead: none) = if node.type == "paragraph" {
  par(lead + inlines(node.children, theme))
} else if node.type == "list" {
  let items = node.items.map(item => inlines(item, theme))
  if node.ordered { enum(..items) } else { list(..items) }
} else if node.type == "math_display" {
  formula(node, theme, block: true)
} else {
  not-implemented(node.type)
}

/// What of the block `node`, the text's block `index`, must fit the column, each as the arguments of `wide-piece`
/// (markers.typ) after the root: `(body, (beside: …, within: …))`.
///
/// Each item of a list is measured alone, in the room its marker leaves it, not the list as a whole: a list is a grid
/// with an automatic column for the markers and one for the items. Typst measures the items in the width of both
/// columns and then shrinks their column to the rest, so a list measures the full width, as if a piece did not fit, as
/// soon as an item's line would have been a little longer without the marker (verified with Typst 0.15.1).
#let block-pieces(node, theme, index) = if node.type == "list" {
  // The list without its items' content: as wide as its markers with the space around them.
  let markers = set-block(node, theme, (nodes, theme) => [])
  node.items.enumerate().map(((item-index, item)) => (
    measurable(item, theme),
    (beside: markers, within: (index, item-index)),
  ))
} else { ((set-block(node, theme, measurable), (within: (index,))),) }

/// One block of a text. A block with gaps gets the gap line pitch. `lead` is set at the start of a paragraph (a part's
/// label, part.typ). `root` is the text the block belongs to and `index` its place among the text's blocks: where a
/// piece wider than the column is reported.
#let block-node(node, theme, root, index, lead: none) = {
  let body = set-block(node, theme, inlines, lead: lead)
  if block-has-gap(node) { body = pitched(theme, body) }
  let markers = block-pieces(node, theme, index).map(((pieces, args)) => piece-marker(root, pieces, ..args)).join()
  // A list first: a layout marker before it would move it away from a paragraph (markers.typ, `piece-marker`).
  if node.type == "list" { body + markers } else { markers + body }
}

/// A value of the text class `text`: its blocks in order; `lead` starts the first block when it is a paragraph.
#let text-blocks(root, theme, lead: none) = {
  let drawn(index, node) = block-node(node, theme, root, index, lead: if index == 0 { lead })
  root.children.enumerate().map(((index, node)) => drawn(index, node)).join()
}
