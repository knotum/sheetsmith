/**
 * What this version of the renderer cannot draw yet (spec: _Requirements_, "an IR node the renderer cannot draw yet
 * fails with `render/not-implemented`"). The text grammar and the schema accept the whole phase-A format, so
 * `sheetsmith check` passes a document with gaps, references, figures or a field of size `fill`;
 * `sheetsmith build` refuses it here, in Node and before Typst runs, rather than leaving the node out of the PDF.
 * Each slice that draws a node removes it from `LATER`.
 *
 * Formulas are drawn since slice B1, except one with a math gap (`\gap{…}`): its `tex` holds the answer until slice
 * B2 writes `tex_blank`, so it has no student form (`src/ir/student.ts`) and is refused like a text gap.
 *
 * The IR keeps no source positions, so a finding names the field that holds the node, as the author wrote it: its
 * path in the document file (`src/ir/walk.ts`).
 */
import { hasMathGap } from "../math/latex.ts";
import type { Path } from "../schema/validate.ts";
import type { Ir } from "../ir/schema.ts";
import { walkIr, type IrVisit } from "../ir/walk.ts";

/** A node type this renderer cannot draw, with what the author calls it and the slice that draws it. */
const LATER: Readonly<Record<string, { what: string; slice: string }>> = {
  math_gap: { what: String.raw`a math gap (\gap{…})`, slice: "B2" },
  gap: { what: "a gap ({{…}})", slice: "B2" },
  ref: { what: "a reference ([@…])", slice: "B3" },
  figure: { what: "a figure", slice: "B5" },
  fill: { what: "a work field of size fill", slice: "C2" },
};

/** A node the renderer cannot draw, found in the field at `path` of the document file. */
export interface Unsupported {
  readonly what: string;
  readonly slice: string;
  readonly path: Path;
}

/** The key of `LATER` that `visit` falls under, if any. */
function laterKind(visit: IrVisit): string | undefined {
  switch (visit.kind) {
    case "figure":
      return "figure";
    case "field": {
      const { field } = visit;
      return (field.type === "lines" ? field.lines : field.box) === "fill"
        ? "fill"
        : undefined;
    }
    case "node": {
      const { node } = visit;
      if (node.type === "math" || node.type === "math_display") {
        return hasMathGap(node.tex) ? "math_gap" : undefined;
      }
      return node.type;
    }
  }
}

/** Every kind of node in `ir` that this renderer cannot draw, once per field that holds it, in document order. */
export function unsupportedNodes(ir: Ir): Unsupported[] {
  const found: Unsupported[] = [];
  const seen = new Set<string>();
  for (const visit of walkIr(ir)) {
    const kind = laterKind(visit);
    const later = kind === undefined ? undefined : LATER[kind];
    const key = `${kind ?? ""} ${JSON.stringify(visit.path)}`;
    if (later === undefined || seen.has(key)) continue;
    seen.add(key);
    found.push({ ...later, path: visit.path });
  }
  return found;
}
