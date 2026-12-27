/**
 * Where a node of the IR came from in the document file. The IR keeps no source positions (it is what Typst reads,
 * E-02), but it keeps the document's order: problem `n` is entry `n` of `problems` (or the document itself in the
 * `items` shorthand) and item `n` is entry `n` of that problem's `items`. An error the renderer finds (a node it
 * cannot draw, an oversize part) is reported at that path in the author's file.
 */
import type { Path } from "../schema/validate.ts";
import type {
  Ir,
  IrItem,
  IrPart,
  IrSideItem,
  IrSolutionItem,
} from "./schema.ts";

/** The path of the problem at `index` in the file: `[]` for the `items` shorthand, whose problem is the document. */
export const problemPath = (ir: Ir, index: number): Path =>
  ir.meta.shorthand ? [] : ["problems", index];

/** Every part of `ir` in document order, with the path of its `part` map: a problem's, and those of its side blocks. */
export function* partsOf(
  ir: Ir,
): Generator<{ readonly part: IrPart; readonly path: Path }> {
  for (const [index, problem] of ir.problems.entries()) {
    for (const [itemIndex, item] of problem.items.entries()) {
      const itemPath = [...problemPath(ir, index), "items", itemIndex];
      if (item.type === "part")
        yield { part: item, path: [...itemPath, "part"] };
      if (item.type !== "side") continue;
      for (const [entry, inner] of item.items.entries()) {
        if (inner.type !== "part") continue;
        yield {
          part: inner,
          path: [...itemPath, "side", "items", entry, "part"],
        };
      }
    }
  }
}

/** The path of each part's `part` map in the file, by the part's id (ids are unique in a document). */
export function partPaths(ir: Ir): ReadonlyMap<string, Path> {
  return new Map(
    [...partsOf(ir)].map(({ part, path }) => [part.id, path] as const),
  );
}

/**
 * The blocks that carry layout markers of their own (`src/render/layout.ts`): a table, a note, a figure, a figure
 * row, a side block, a word bank and a code listing.
 */
export type MarkedBlock = Extract<
  IrItem | IrSolutionItem,
  {
    type:
      | ("table" | "note" | "figure" | "plot" | "figures")
      | ("side" | "wordbank" | "code");
  }
>;

const MARKED: ReadonlySet<string> = new Set([
  "table",
  "note",
  "figure",
  "plot",
  "figures",
  "side",
  "wordbank",
  "code",
]);

const isMarked = (block: { type: string } | undefined): block is MarkedBlock =>
  block !== undefined && MARKED.has(block.type);

/**
 * The block at `at` in the IR, with the path of its map in the file (`…, "items", n, "table"`). `at` is the place the
 * renderer names its markers by, in the IR's indices, which are the file's:
 *
 * - `[problem, item]`: an item of a problem;
 * - `[problem, item, block]`: a block of the solution of the part that is that item;
 * - `[problem, item, entry, block]`: a block of the solution of the part that is entry `entry` of the side block that
 *   is that item.
 *
 * @throws {Error} for a place the IR does not have, or one that holds no such block: a bug in Sheetsmith
 */
export function blockAt(
  ir: Ir,
  at: readonly number[],
): { readonly block: MarkedBlock; readonly path: Path } {
  const [problemIndex, itemIndex, ...rest] = at;
  const item =
    problemIndex === undefined || itemIndex === undefined
      ? undefined
      : ir.problems[problemIndex]?.items[itemIndex];
  if (
    problemIndex === undefined ||
    itemIndex === undefined ||
    rest.length > 2
  ) {
    throw new Error(`not the place of a block: ${JSON.stringify(at)}`);
  }
  let path: Path = [...problemPath(ir, problemIndex), "items", itemIndex];
  let found: IrItem | IrSideItem | IrSolutionItem | undefined = item;
  if (rest.length === 2) {
    const [entry = 0, block = 0] = rest;
    const inner = item?.type === "side" ? item.items[entry] : undefined;
    path = [...path, "side", "items", entry, "part", "solution", block];
    found = inner?.type === "part" ? inner.solution?.[block] : undefined;
  } else if (rest.length === 1) {
    const [block = 0] = rest;
    path = [...path, "part", "solution", block];
    found = item?.type === "part" ? item.solution?.[block] : undefined;
  }
  if (!isMarked(found)) {
    throw new Error(`no marked block at ${JSON.stringify(at)}`);
  }
  // A plot is written as a figure.
  const key = found.type === "plot" ? "figure" : found.type;
  return { block: found, path: [...path, key] };
}
