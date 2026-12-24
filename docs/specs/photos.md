# Spec amendment: Private data in photos

> Status: Experimental, second lab run, 2026-12-24. Applies to the local branch `sheetsmith-lab` only and is not signed
> off by the maintainer. Where it is silent, [core](core.md) and the [lab amendment](lab.md) apply. Facts marked
> (verified) were run with the pinned Typst 0.15.1 on synthetic files. Repeat them when the pin changes.

Goal: what a camera or an editor stored beside a photo reaches no PDF. The [user guide](../user/figures.md#photos-and-private-data)
has the behaviour and the messages. This page has the reasons.

## Problem

Typst writes the bytes of a JPEG into the PDF as they are (verified). An audit of `033f9a4` found Exif, XMP, IPTC and
comments in `write`, `compact` and `solution`. Exif can hold a position, a device, a name and a preview of the photo
before it was cropped, which may show an answer.

An embedded JPEG reaches the PDF in more ways than `data:image/jpeg;base64,…` (verified): without a MIME type,
percent-encoded, with a tab or line break written as a reference inside `data` or `base64`, through an entity, and inside an embedded SVG, also a gzip-compressed one.

These do not carry metadata into the PDF (verified): a PNG, on its own or in an SVG, since Typst writes its pixels; and
in an SVG a JPEG in `url(data:…)`, `<use>` or `<feImage>`, comments, `<metadata>`, `<title>` and `<desc>`.

## Decisions

| # | Decision | Reason and tradeoff | Way back |
| --- | --- | --- | --- |
| P-01 | Keep a list of segments, drop the rest. Kept: frame, tables, scans, restart interval, JFIF, ICC profile, Adobe. | An unknown maker's segment is dropped without knowing it. The compressed picture is copied, so nothing is lost or decoded. | Extend the list in `src/image/jpeg.ts`. |
| P-02 | JFIF loses its thumbnail, and Adobe's segment anything after its 12 bytes. | Both can hold more than decoding needs. | As above. |
| P-03 | The orientation is written into a new Exif segment that holds nothing else. Upright photos get none. | Typst turns a photo by it, so dropping it would turn many phone photos on the page. | None needed. |
| P-04 | The colour profile is kept if it is one whole profile, else the file is refused. | Phones use wide colour spaces, and dropping the profile would change colours. Its own texts, such as “Display P3” or a monitor's name, stay in the PDF. | Drop the profile, or allow only known ones. |
| P-05 | Data after the end marker goes, and so do further images (MPF), such as the gain map of an HDR photo. | The first image is the one that Typst draws. | None needed. |
| P-06 | A file that cannot be read for certain is refused with `lint/figure-file`: cut off, data between segments, arithmetic or lossless coding, an unreadable orientation. | A guess could leak data or turn the page. Some files that were drawn before are now refused; exporting them again helps. | Accept a case once it is understood. |
| P-07 | Embedded images are recognised by their bytes, not by the MIME type. | Typst draws a JPEG without a MIME type. | None needed. |
| P-08 | An embedded SVG is not edited. It is refused if it is compressed or holds a JPEG that would change. | Rewriting a file inside a file needs more code for a rare case. An embedded SVG without photos still works. | Clean recursively in `src/svg/embedded.ts`. |
| P-09 | An entity with markup, a reference or an external source is refused, also with `styled: false`. Entities of plain text, such as namespaces, still work. | It can hold a whole `<image>`, and resolving it needs an XML parser. | A parser as a dependency. |
| P-10 | The check refuses, the build cleans. No message says that metadata was removed. | The result is safe, so there is nothing for the user to do. | A note in the report. |
| P-11 | A text search looks for every `href="data:…"` as well. One that the scan has not read refuses the file. | The scan is no XML parser, and an image it misses would keep its metadata unnoticed. An embedded image in a comment, also a PNG, is now refused, though Typst does not draw it. | A parser as a dependency. |
| P-12 | At most four SVGs may lie inside each other below the figure. Embedded bytes that are not UTF-8 are not read as an SVG. | The limit bounds the work on a hostile file. Typst draws no SVG that is not UTF-8 (verified), so a PNG's bytes cannot cause a false finding. | Raise `DEEPEST` in `src/svg/embedded.ts`. |

The code is `src/image/jpeg.ts` and `src/svg/embedded.ts`, called by the document lint and by `stageFigures`. The staged
copy in `build/` is clean too. Source files are only read.

## Limits

- What the picture shows, and any data hidden in the picture's own coding, such as a watermark.
- Hidden content of an SVG. Text that is transparent, white, covered or off the canvas is in the PDF's text layer, and
  a cropped, covered or transparent photo is in it as a whole (both verified). Only `display="none"` and
  `visibility="hidden"` keep text out. The guide warns, no lint does.
- Typst ignores the orientation of a photo inside an SVG (verified), before this change and after it.
- PDFs built earlier keep their metadata. Build and hand them out again.
- GIF and WebP in an SVG were not examined.
- Some harmless files are refused: `<!ENTITY` in an XML comment, a colour profile with padding after its end, and an
  empty Exif segment.

## Acceptance

- [x] Two synthetic photos, one as a `.jpg` and one in an SVG, with a text in each kind of metadata, build without a
  diagnostic, and none of the texts is in `write`, `compact` or `solution` (`test/photos.render.test.ts`).
- [x] The PDF's images decode to the greys of the source, and orientation 6 puts the stored left edge at the top.
- [x] Cleaned files equal the expected bytes, and a cleaned file does not change again (`test/photos.test.ts`).
- [x] Each refusal is reported in the author's file (`fixtures/invalid/config/figure-photo/`).
