/**
 * Walks an IR in document order and says, for every text node, figure and work field, which field of the document
 * file holds it. The IR keeps no source positions (`paths.ts`), so a check the build makes after the normaliser -
 * a node the renderer cannot draw (`src/render/unsupported.ts`), a formula whose package or font is missing
 * (`src/render/math.ts`) - names the field as the author wrote it.
 *
 * A part's `answer`, `hints` and `mistakes` are never rendered (spec: _Part fields_) and are not walked.
 *
 * Every node is visited in the order the package draws it, which is also the order in which the key lists a part's gap
 * answers and in which the layout check matches drawn gaps to the IR's (`src/render/layout.ts`): a table's caption,
 * which stands above it, first, then its head and its rows cell by cell - with `transpose`, head entry by head entry,
 * each with its values across; a note's title before its text.
 */
import type { Path } from "../schema/validate.ts";
import type {
  BlockNode,
  InlineNode,
  InlineRoot,
  TextRoot,
} from "../text/nodes.ts";
import { problemPath } from "./paths.ts";
import type {
  Ir,
  IrItem,
  IrSolutionItem,
  IrTable,
  IrWorkField,
} from "./schema.ts";

/** One thing the renderer draws, with the path of the field that holds it in the document file. */
export type IrVisit =
  | {
      readonly kind: "node";
      readonly node: InlineNode | BlockNode;
      readonly path: Path;
    }
  | { readonly kind: "figure"; readonly path: Path }
  | {
      readonly kind: "field";
      readonly field: IrWorkField;
      readonly path: Path;
    };

/** Every text node (blocks and inline nodes, nested ones too), figure and work field of `ir`, in document order. */
export function* walkIr(ir: Ir): Generator<IrVisit> {
  if (ir.meta.lead !== undefined) yield* inText(ir.meta.lead, ["lead"]);
  yield* inGiven(ir.meta.given, []);
  for (const [index, problem] of ir.problems.entries()) {
    const at = problemPath(ir, index);
    yield* inGiven(problem.given, at);
    for (const [itemIndex, item] of problem.items.entries()) {
      yield* inItem(item, [...at, "items", itemIndex]);
    }
  }
}

function* inText(root: TextRoot, path: Path): Generator<IrVisit> {
  for (const block of root.children) {
    yield { kind: "node", node: block, path };
    if (block.type === "paragraph") yield* inInlines(block.children, path);
    else if (block.type === "list") {
      for (const entry of block.items) yield* inInlines(entry, path);
    }
  }
}

function* inInline(root: InlineRoot, path: Path): Generator<IrVisit> {
  yield* inInlines(root.children, path);
}

function* inInlines(
  nodes: readonly InlineNode[],
  path: Path,
): Generator<IrVisit> {
  for (const node of nodes) {
    yield { kind: "node", node, path };
    if ("children" in node) yield* inInlines(node.children, path);
  }
}

function* inGiven(given: Ir["meta"]["given"], path: Path): Generator<IrVisit> {
  for (const [index, { label, value }] of (given ?? []).entries()) {
    yield* inInline(label, [...path, "given", index, "label"]);
    yield* inInline(value, [...path, "given", index, "value"]);
  }
}

function* inItem(
  item: IrItem | IrSolutionItem,
  path: Path,
): Generator<IrVisit> {
  switch (item.type) {
    case "text":
      yield* inText(item.content, [...path, "text"]);
      return;
    case "heading":
      yield* inInline(item.content, [...path, "heading"]);
      return;
    case "figure":
      yield { kind: "figure", path: [...path, "figure"] };
      return;
    case "table":
      yield* inTable(item, [...path, "table"]);
      return;
    case "note": {
      const at = [...path, "note"];
      if (item.title !== undefined)
        yield* inInline(item.title, [...at, "title"]);
      yield* inText(item.text, [...at, "text"]);
      return;
    }
    case "break":
      return;
    case "part": {
      const at = [...path, "part"];
      yield* inText(item.prompt, [...at, "prompt"]);
      for (const [index, field] of item.work.entries()) {
        // A single field is written as a map, not a list: its path falls back to `work`.
        const fieldAt = [...at, "work", index];
        if (field.label !== undefined) yield* inInline(field.label, fieldAt);
        yield { kind: "field", field, path: fieldAt };
      }
      // A text solution and a list of solution blocks are one list in the IR; the field is the solution. A table or a
      // note can only stand in a list, so it is named by its entry.
      for (const [index, block] of (item.solution ?? []).entries()) {
        if (block.type === "table" || block.type === "note") {
          yield* inItem(block, [...at, "solution", index]);
        } else if (block.type === "figure") {
          yield { kind: "figure", path: [...at, "solution"] };
        } else if (block.type === "text") {
          yield* inText(block.content, [...at, "solution"]);
        } else yield* inInline(block.content, [...at, "solution"]);
      }
      if (item.result !== undefined) {
        yield* inInline(item.result, [...at, "result"]);
      }
      return;
    }
  }
}

/**
 * A table's caption, then its head entries and its cells row by row; transposed, each head entry with its values,
 * as the table is printed.
 */
function* inTable(
  table: Omit<IrTable, "id" | "number">,
  path: Path,
): Generator<IrVisit> {
  if (table.caption !== undefined) {
    yield* inInline(table.caption, [...path, "caption"]);
  }
  const cell = (row: number, entry: number, value: InlineRoot) =>
    inInline(value, [...path, "rows", row, entry]);
  if (table.transpose) {
    for (const [entry, head] of table.head.entries()) {
      yield* inInline(head, [...path, "head", entry]);
      for (const [row, cells] of table.rows.entries()) {
        const value = cells[entry];
        if (value !== undefined) yield* cell(row, entry, value);
      }
    }
    return;
  }
  for (const [entry, head] of table.head.entries()) {
    yield* inInline(head, [...path, "head", entry]);
  }
  for (const [row, cells] of table.rows.entries()) {
    for (const [entry, value] of cells.entries()) {
      yield* cell(row, entry, value);
    }
  }
}
