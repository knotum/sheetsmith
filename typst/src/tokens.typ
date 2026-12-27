// Design tokens as Typst values. The theme's tokens.json is the one source of every colour, font, size and space
// (staged as build/.sheetsmith/theme.json); its values are JSON strings, and these helpers convert them where they are used, so
// no token value is ever written into Typst code.

/// A token length such as "11pt", "3mm" or "1.5cm".
#let size(value) = {
  let match = value.match(regex("^(\d+(?:\.\d+)?)(pt|mm|cm)$"))
  assert(match != none, message: "sheetsmith: not a token length: " + value)
  let (number, unit) = match.captures
  float(number) * (pt: 1pt, mm: 1mm, cm: 1cm).at(unit)
}

/// A token colour such as "#1f5fbf", or with alpha "#1f5fbf80".
#let paint(value) = rgb(value)

/// A stroke from a token width and a token colour.
#let rule(width, colour) = size(width) + paint(colour)

/// The width and the height of the text area. Needs a context.
#let text-area(theme) = {
  let margin = theme.page.margin
  (
    width: page.width - size(margin.left) - size(margin.right),
    height: page.height - size(margin.top) - size(margin.bottom),
  )
}

/// The lead size is shared by the body and its width check.
#let lead-size(theme) = if theme.title.at("muted", default: false) { 1.09em } else { 1em }
