# Figures

A figure shows an image file or a coordinate system. To draw straight lines, function
curves, measured values and points, see [plots](plots.md). For an image that
students draw on, see [canvases](authoring.md#canvases-to-draw-on).

Keep image files within the content root, normally in the document's folder or
its `figures/` subfolder. For example, put the [pendulum drawing](../../fixtures/content/documents/physics/sketches/figures/pendulum.svg)
in `figures/` beside `document.yaml`. Add this item under `items`.

```yaml
- figure:
    src: figures/pendulum.svg
    alt: A bob marked m hangs from a string marked l, pulled a little to the right.
    source: Drawn for the Sheetsmith fixtures
    license: MIT
```

Each image needs `src` and `alt`. Use a relative path to an `.svg`, `.png` or `.jpg` for
`src`. Include `source` and `license` unless a Python file with the same basename sits
beside the image. Sheetsmith does not run that file.

The figure's `source` and `license` record the credit in the source files. To print a
credit below the picture, put it in `caption` too. A licence in the footer belongs to
the worksheet. Student PDFs include `alt`, so describe what students can see without
giving away the answer. Here the starting position is given. Ask which way the bob
will move when released. Asking which way it was pulled would put the answer in `alt`.

Optional keys are `id`, `caption`, `width` and `styled`. An id makes the figure a
reference target. Width is a share of the column or a length, at most the column
width. The default is 0.6, or 1 (the whole column) in a row or side block. Figures
are centred with their number and caption below.

**Check labels at print size.** In a narrow column a drawing shrinks along with its
lettering. Compare the smallest label with the text beside it. If the label is hard
to read, trim empty space in the image or give it a wider column. Use line styles
or labels as well as colour so the figure still works in greyscale.

## Rows and side blocks

`figures` takes a list of two or three figures, images or plots, with the same keys. They share the
width equally, align at the bottom, and each has a caption below.

`side` takes `figure` and `items`. Items can be `text`, `heading` or `part`.
`ratio` sets the figure column's share, from 0.2 to 0.8 (default 0.35).
The figure uses the same width before and after the first part. In the introduction,
the space normally reserved for the [part label](themes.md#writing-space) goes to the items.

`position` is `right` (default) or `left`. Reading order is left column first,
including part numbering and gap ownership. The figure's caption cannot contain a
gap (`lint/gap-in-side-caption`), because its owner would change with `position`.
The whole block stays on one page.

Solutions can contain single figures and rows, without ids or numbers, but cannot
contain side blocks. See the [sketches fixture](../../fixtures/content/documents/physics/sketches/document.yaml)
for examples of these layouts.

## Photos and private data

A photo from a phone or camera often stores where, when and with which device it
was taken, and a small preview that can still show parts you cropped away. The
build removes this from every `.jpg` and from every JPEG embedded in an SVG, so it
does not reach the PDF. It keeps the picture without loss, its colours and which way
up it is. Your own file stays as it is, private data included: do not share it.

**Sheetsmith does not look at the picture.** Before you hand out a sheet, check:

- Faces, names, addresses, screens and number plates in the photo itself.
- Content you cannot see. Transparent, white, covered or off-canvas text in an SVG
  can still be copied out of the PDF. A photo that an SVG crops, covers or makes
  transparent is in the PDF as a whole. Delete such content instead of hiding it,
  and crop photos in an image editor before you embed them.
- `alt` and `caption`, which are in the student PDFs.

If the build could not remove the private data for certain, `check` and `build` stop
with `lint/figure-file`:

| Message | What to do |
| --- | --- |
| The JPEG “ends too early”, “has unknown data in it”, “is of a kind that is not supported” or “has a broken colour profile” | Open it in an image editor and export it again as an ordinary JPEG or as a PNG. |
| “has Exif data whose orientation cannot be read” | The same. Check that the exported photo is the right way up. |
| The figure embeds an image “whose data: URI cannot be read” | Embed the image again as a base64 `data:` URI. |
| The figure embeds an SVG that “is compressed, nested too deeply or may hold a photo with private metadata” | Move the photo from the inner SVG to the outer one, or use it as a figure of its own. |
| The figure “holds a data: URI in a place that cannot be checked for private metadata” | Delete the image if it is in a comment or another unused part. Otherwise save the figure again as a plain SVG. |
| The figure “declares an entity that could hide a photo's private metadata” | Write the entity's content where it is used and remove the `<!ENTITY …>`. |

A `.jpg` figure is turned as its orientation says. Inside an SVG it is not: rotate
the photo in an image editor before you embed it.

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
