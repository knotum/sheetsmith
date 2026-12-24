# Figures

A figure shows an image file or a coordinate system. To draw straight lines, measured
values and points from numbers, without an image, see [plots](plots.md).

Keep image files within the content root, normally in the document's folder or
its `figures/` subfolder. Such a `figure` needs `src` and `alt`:

```yaml
figure:
  src: figures/pendulum.svg
  alt: A weight suspended from a fixed point by a string.
  source: Synthetic illustration
  license: MIT
```

This is a block fragment, not a complete document. `src` is a relative path to an
`.svg`, `.png` or `.jpg`. Include `source` and `license`; they may be omitted only
when a Python file with the same basename sits beside the image. Figure generation
is not a current CLI command. Keep alt text free of answers: student PDFs include it.

Optional keys are `id`, `caption`, `width` and `styled`. An id makes the figure a
reference target. Width is a share of the column or a length, at most the column
width. The default is 0.6, or 1 (the whole column) in a row or side block. Figures
are centred with their number and caption below.

## Rows and side blocks

`figures` takes a list of two or three figures, images or plots, with the same keys. They share the
width equally, align at the bottom, and each has a caption below.

`side` takes `figure` and `items`. Items can be `text`, `heading` or `part`.
`ratio` sets the figure column's share, from 0.2 to 0.8 (default 0.35);
`position` is `right` (default) or `left`. Reading order is left column first,
including part numbering and gap ownership. The figure's caption cannot contain a
gap (`lint/gap-in-side-caption`), because its owner would change with `position`.
The whole block stays on one page.

Solutions can contain single figures and rows, without ids or numbers, but cannot
contain side blocks. See the [sketches fixture](../../fixtures/content/documents/physics/sketches/document.yaml)
for examples of these layouts.

## SVG styling

Styled SVGs use these case-insensitive sentinels, replaced by theme values at build time:

| Sentinel | Theme value |
| --- | --- |
| `#ff00f1` | Text colour |
| `#ff00f2`, `#ff00f3`, `#ff00f5` | Figure series 1, 2 and 3 |
| `#ff00f4` | Grid colour |
| `SS-Body`, `SS-Math` | Body and math font families |

Other allowed paint values are `none`, `#ffffff`, `inherit` and `url(#…)`
references to the SVG's own gradients or patterns. The lint checks paint and font
properties in attributes, inline styles and style sheets: `fill`, `stroke`,
`stop-color`, `flood-color`, `lighting-color`, `color`, `font-family` and `font`.
Other values produce `lint/sentinel`, once per file at the offending value.
Styled SVGs cannot declare entities (`<!ENTITY …>`).

Set `styled: false` for an image that must retain its colours. This skips sentinel
lint, but any sentinels present are still replaced. Source images are never edited;
processed copies go to `build/<slug>/figures/`.

SVGs can refer to their own elements (`#id`) and embedded `data:` URIs, but cannot
load external files through `href` or `url(…)` (`lint/figure-file`). PNG and JPEG
signatures and SVG UTF-8 are checked before rendering. Malformed SVGs detected by
Typst produce `render/figure-file`. Fonts named by SVGs must exist in the theme;
otherwise `check` and `build` fail with `render/missing-font` rather than silently
using a fallback. Text without a font family uses the body font.

See [authoring](authoring.md) for references and [themes](themes.md)
for the source of styling values.
