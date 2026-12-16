/**
 * What this version of the renderer cannot draw yet (spec: _Requirements_, "an IR node the renderer cannot draw yet
 * fails with `render/not-implemented`"). The text grammar and the schema accept the whole phase-A format, so
 * `sheetsmith check` passes a document with math, gaps, references, figures or a field of size `fill`;
 * `sheetsmith build` refuses it here, in Node and before Typst runs, rather than leaving the node out of the PDF.
 * Each slice that draws a node removes it from `LATER`.
 *
 * The IR keeps no source positions, so a finding names the field that holds the node, as the author wrote it: its
 * path in the document file. A part's `answer`, `hints` and `mistakes` are never rendered (spec: _Part fields_) and
 * are not looked at. Work fields, their labels, solutions and results are drawn since slice A6.
 */
import type { Path } from "../schema/validate.ts";
import type { InlineNode, InlineRoot, TextRoot } from "../text/nodes.ts";
import { problemPath } from "../ir/paths.ts";
import type { Ir, IrItem, IrSolutionItem } from "../ir/schema.ts";

/** A node type this renderer cannot draw, with what the author calls it and the slice that draws it. */
const LATER: Readonly<Record<string, { what: string; slice: string }>> = {
  math: { what: "inline math ($…$)", slice: "B1" },
  math_display: { what: "display math ($$…$$)", slice: "B1" },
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

/** Every kind of node in `ir` that this renderer cannot draw, once per field that holds it, in document order. */
export function unsupportedNodes(ir: Ir): Unsupported[] {
  const found: Unsupported[] = [];
  const seen = new Set<string>();
  const report = (type: string, path: Path): void => {
    const later = LATER[type];
    const key = `${type} ${JSON.stringify(path)}`;
    if (later === undefined || seen.has(key)) return;
    seen.add(key);
    found.push({ ...later, path });
  };
  const inText = (root: TextRoot, path: Path): void => {
    for (const block of root.children) {
      if (block.type === "paragraph") inInlines(block.children, path);
      else if (block.type === "list") {
        for (const entry of block.items) inInlines(entry, path);
      } else report(block.type, path);
    }
  };
  const inInline = (root: InlineRoot, path: Path): void => {
    inInlines(root.children, path);
  };
  const inInlines = (nodes: readonly InlineNode[], path: Path): void => {
    for (const node of nodes) {
      report(node.type, path);
      if ("children" in node) inInlines(node.children, path);
    }
  };
  const inGiven = (given: Ir["meta"]["given"], path: Path): void => {
    given?.forEach(({ label, value }, index) => {
      inInline(label, [...path, "given", index, "label"]);
      inInline(value, [...path, "given", index, "value"]);
    });
  };
  const inItem = (item: IrItem | IrSolutionItem, path: Path): void => {
    switch (item.type) {
      case "text":
        inText(item.content, [...path, "text"]);
        return;
      case "heading":
        inInline(item.content, [...path, "heading"]);
        return;
      case "figure":
        report("figure", [...path, "figure"]);
        return;
      case "break":
        return;
      case "part": {
        const at = [...path, "part"];
        inText(item.prompt, [...at, "prompt"]);
        item.work.forEach((field, index) => {
          // A single field is written as a map, not a list: its path falls back to `work`.
          const fieldAt = [...at, "work", index];
          if (field.label !== undefined) inInline(field.label, fieldAt);
          if ((field.type === "lines" ? field.lines : field.box) === "fill") {
            report("fill", fieldAt);
          }
        });
        // A text solution and a list of solution blocks are one list in the IR; the field is the solution.
        for (const block of item.solution ?? []) {
          if (block.type === "figure") report("figure", [...at, "solution"]);
          else if (block.type === "text")
            inText(block.content, [...at, "solution"]);
          else inInline(block.content, [...at, "solution"]);
        }
        if (item.result !== undefined) inInline(item.result, [...at, "result"]);
        return;
      }
    }
  };

  if (ir.meta.lead !== undefined) inText(ir.meta.lead, ["lead"]);
  inGiven(ir.meta.given, []);
  ir.problems.forEach((problem, index) => {
    const at = problemPath(ir, index);
    inGiven(problem.given, at);
    problem.items.forEach((item, itemIndex) => {
      inItem(item, [...at, "items", itemIndex]);
    });
  });
  return found;
}
