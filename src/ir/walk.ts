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
 * each with its values across; a note's title before its text; a figure, then its caption below it; a figure row's
 * figures, then their captions, left to right; a side block's left column, then its right one (Typst lays a grid out
 * cell by cell in that order, and reports its markers so, verified with Typst 0.15.1). The IR builder reads a
 * document in the same order, so a gap's owner is the part before it as printed (`build.ts`); the caption of a side
 * block's figure holds no gap, so which column comes first decides no owner.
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
  IrCell,
  IrItem,
  IrSideItem,
  IrSolutionItem,
  IrTable,
  IrWorkField,
  IrWorkTable,
} from "./schema.ts";

/**
 * What the checks, the staging and a copy read of an image file, wherever it is shown: an item, one of a row or a side
 * block, a solution's or the canvas of a part's work.
 */
export type IrFigureFields = Pick<
  Extract<IrSolutionItem, { type: "figure" }>,
  "src" | "styled" | "source" | "license"
>;

/** A plot in the same places. */
type IrPlotFields = Pick<
  Extract<IrSolutionItem, { type: "plot" }>,
  "x" | "y" | "lines" | "points"
>;

/** A figure of either kind with its caption. */
type Captioned = (IrFigureFields | IrPlotFields) & {
  readonly caption?: InlineRoot | undefined;
};

/** How many `strong` and `emph` nodes stand around a node. */
export interface Emphasis {
  readonly strong: number;
  readonly emph: number;
}

export const NO_EMPHASIS: Emphasis = { strong: 0, emph: 0 };

/** One thing the renderer draws, with the path of the field that holds it in the document file. A `figure` has a file. */
export type IrVisit =
  | {
      readonly kind: "node";
      readonly node: InlineNode | BlockNode;
      readonly path: Path;
      readonly emphasis: Emphasis;
    }
  | {
      readonly kind: "figure";
      readonly figure: IrFigureFields;
      readonly path: Path;
    }
  | {
      readonly kind: "field";
      readonly field: IrWorkField;
      readonly path: Path;
    };

/**
 * Every text node (blocks and inline nodes, nested ones too), figure and work field of `ir`, in the order the package
 * draws them.
 */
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
    yield { kind: "node", node: block, path, emphasis: NO_EMPHASIS };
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
  emphasis = NO_EMPHASIS,
): Generator<IrVisit> {
  for (const node of nodes) {
    yield { kind: "node", node, path, emphasis };
    if (!("children" in node)) continue;
    const inside =
      node.type === "link"
        ? emphasis
        : { ...emphasis, [node.type]: emphasis[node.type] + 1 };
    yield* inInlines(node.children, path, inside);
  }
}

function* inGiven(given: Ir["meta"]["given"], path: Path): Generator<IrVisit> {
  for (const [index, { label, value }] of (given ?? []).entries()) {
    yield* inInline(label, [...path, "given", index, "label"]);
    yield* inInline(value, [...path, "given", index, "value"]);
  }
}

function* inItem(
  item: IrItem | IrSideItem | IrSolutionItem,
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
    case "plot":
      yield* inFigure(item, [...path, "figure"]);
      return;
    case "figures": {
      const at = [...path, "figures"];
      // The images stand in the row's first grid row, the captions in its second.
      for (const [index, figure] of item.figures.entries()) {
        yield* inPicture(figure, [...at, index]);
      }
      for (const [index, figure] of item.figures.entries()) {
        yield* inCaption(figure, [...at, index]);
      }
      return;
    }
    case "side": {
      const at = [...path, "side"];
      const figure = inFigure(item.figure, [...at, "figure"]);
      const items = (function* () {
        for (const [index, entry] of item.items.entries()) {
          yield* inItem(entry, [...at, "items", index]);
        }
      })();
      if (item.position === "left") yield* figure;
      yield* items;
      if (item.position === "right") yield* figure;
      return;
    }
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
    case "wordbank":
      // The entries stand in another order than in the file, so none is named by its index.
      for (const word of item.words) {
        yield* inInline(word, [...path, "wordbank", "words"]);
      }
      return;
    case "code":
      // The code itself is plain lines, no nodes.
      yield* inCaption(item, [...path, "code"]);
      return;
    case "break":
      return;
    case "part": {
      const at = [...path, "part"];
      yield* inText(item.prompt, [...at, "prompt"]);
      for (const [index, field] of item.work.entries()) {
        // A single field is written as a map, not a list: its path falls back to `work`.
        const fieldAt = [...at, "work", index];
        if (field.label !== undefined) yield* inInline(field.label, fieldAt);
        if (field.type === "graph") {
          if (field.y !== undefined) yield* inInline(field.y, fieldAt);
          if (field.x !== undefined) yield* inInline(field.x, fieldAt);
        }
        if (field.type === "canvas") {
          yield* inPicture(field.canvas, [...fieldAt, "canvas"]);
        }
        if (field.type === "table") {
          yield* inTable(field, [...fieldAt, "table"]);
        }
        const entries =
          field.type === "choices"
            ? field.choices
            : field.type === "truefalse"
              ? field.truefalse
              : field.type === "matching"
                ? [...field.prompts, ...field.candidates]
                : [];
        for (const { text } of entries) yield* inInline(text, fieldAt);
        yield { kind: "field", field, path: fieldAt };
      }
      // A text solution and a list of solution blocks are one list in the IR. A text is named by its entry: the path of
      // one written as the solution itself falls back to `solution`.
      for (const [index, block] of (item.solution ?? []).entries()) {
        const entryAt = [...at, "solution", index];
        if (block.type === "text") yield* inText(block.content, entryAt);
        else yield* inItem(block, entryAt);
      }
      if (item.result !== undefined) {
        yield* inInline(item.result, [...at, "result"]);
      }
      return;
    }
  }
}

/** A figure at `path` (its map in the file), then its caption. */
function* inFigure(figure: Captioned, path: Path): Generator<IrVisit> {
  yield* inPicture(figure, path);
  yield* inCaption(figure, path);
}

/** An image file, or the labels of a plot, which has no file. No label holds a gap, so their order decides nothing. */
function* inPicture(
  figure: IrFigureFields | IrPlotFields,
  path: Path,
): Generator<IrVisit> {
  if ("src" in figure) {
    yield { kind: "figure", figure, path };
    return;
  }
  const at = [...path, "plot"];
  for (const key of ["y", "x"] as const) {
    const { label } = figure[key];
    if (label !== undefined) yield* inInline(label, [...at, key, "label"]);
  }
  for (const key of ["points", "lines"] as const) {
    for (const [index, { label }] of figure[key].entries()) {
      if (label !== undefined) {
        yield* inInline(label, [...at, key, index, "label"]);
      }
    }
  }
}

/** The caption of a figure or a listing, if it has one. */
function* inCaption(
  { caption }: Pick<Captioned, "caption">,
  path: Path,
): Generator<IrVisit> {
  if (caption !== undefined) yield* inInline(caption, [...path, "caption"]);
}

/**
 * A table's caption, then its head entries and its cells row by row; transposed, each head entry with its values,
 * as the table is printed. A cell that stays empty holds nothing to visit, nor do the rows of an open table.
 */
function* inTable(
  table: Omit<IrTable, "id" | "number" | "printed"> | IrWorkTable,
  path: Path,
): Generator<IrVisit> {
  if ("caption" in table && table.caption !== undefined) {
    yield* inInline(table.caption, [...path, "caption"]);
  }
  const rows = typeof table.rows === "number" ? [] : table.rows;
  const cell = function* (row: number, entry: number, value: IrCell) {
    if (value.type === "blank") return;
    yield* inInline(value, [...path, "rows", row, entry]);
  };
  if (table.transpose) {
    for (const [entry, head] of table.head.entries()) {
      yield* inInline(head, [...path, "head", entry]);
      for (const [row, cells] of rows.entries()) {
        const value = cells[entry];
        if (value !== undefined) yield* cell(row, entry, value);
      }
    }
    return;
  }
  for (const [entry, head] of table.head.entries()) {
    yield* inInline(head, [...path, "head", entry]);
  }
  for (const [row, cells] of rows.entries()) {
    for (const [entry, value] of cells.entries()) {
      yield* cell(row, entry, value);
    }
  }
}
