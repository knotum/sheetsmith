/**
 * `lint/figure-file` for an SVG (spec: _Figures_, _Rules of the arc_: "Errors belong to the author's file"): Typst
 * reads a figure as the bytes of one file, so an SVG may refer only to its own elements (`#id`) and to data it embeds
 * (`data:`). An `<image href="photo.png">` fails the render with an error inside the package, and a `<use>` or a
 * `url(…)` that names another file draws nothing, without a warning (verified with Typst 0.15.1). A link's `href`
 * (`<a>`) loads nothing and is not checked.
 */
import type { Finding } from "../errors.ts";
import { elementsOf } from "./scan.ts";

/** The `lint/figure-file` findings of the SVG text `svg`: one per reference to another file, at its target. */
export function referenceFindings(svg: string): Finding[] {
  return elementsOf(svg)
    .flatMap((element) => element.references)
    .filter(
      ({ kind, target }) =>
        kind !== "link" && !/^(?:#|data:|$)/i.test(target.trim()),
    )
    .map(({ target, offset }) => ({
      code: "lint/figure-file",
      offset,
      message: `the figure refers to the file "${target}"`,
      hint: "Typst reads a figure as one file: embed an image as a data: URI, or draw it in the SVG, and refer only to elements of the same file (#id).",
    }));
}
