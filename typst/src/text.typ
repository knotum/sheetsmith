// The text AST of the IR (src/text/nodes.ts) as Typst content. Text arrives as strings and becomes text elements,
// never markup, so nothing an author writes is read as Typst (E-05): quotes stay as typed, `#` and `*` stay
// characters.
//
// Formulas are drawn by math.typ. Gaps and references come with slices B2 and B3: the CLI refuses a document that holds
// them before Typst runs (render/not-implemented); the panics below only guard that promise.

#import "math.typ": formula

#let not-implemented(type) = panic(
  "sheetsmith: render/not-implemented: " + type + " (the CLI should have refused this document)",
)

/// One inline node.
#let inline-node(node) = {
  let type = node.type
  if type == "text" {
    node.value
  } else if type == "strong" {
    strong(node.children.map(inline-node).join())
  } else if type == "emph" {
    emph(node.children.map(inline-node).join())
  } else if type == "code" {
    raw(node.value)
  } else if type == "link" {
    link(node.url, node.children.map(inline-node).join())
  } else if type == "math" {
    formula(node.tex)
  } else {
    not-implemented(type)
  }
}

/// Inline nodes in a row: the content of a paragraph, a list item or an inline value.
#let inlines(nodes) = nodes.map(inline-node).join()

/// A value of the text class `inline`: one paragraph's content.
#let inline-text(root) = inlines(root.children)

/// One block: a paragraph, a flat list of inline items, or display math.
#let block-node(node) = {
  if node.type == "paragraph" {
    par(inlines(node.children))
  } else if node.type == "list" {
    let items = node.items.map(inlines)
    if node.ordered { enum(..items) } else { list(..items) }
  } else if node.type == "math_display" {
    formula(node.tex, block: true)
  } else {
    not-implemented(node.type)
  }
}

/// A value of the text class `text`: its blocks in order.
#let text-blocks(root) = root.children.map(block-node).join()
