/**
 * Where a node of the IR came from in the document file. The IR keeps no source positions (it is what Typst reads,
 * E-02), but it keeps the document's order: problem `n` is entry `n` of `problems` (or the document itself in the
 * `items` shorthand) and item `n` is entry `n` of that problem's `items`. An error the renderer finds (a node it
 * cannot draw, an oversize part) is reported at that path in the author's file.
 */
import type { Path } from "../schema/validate.ts";
import type { Ir, IrItem, IrSolutionItem } from "./schema.ts";

/** The path of the problem at `index` in the file: `[]` for the `items` shorthand, whose problem is the document. */
export const problemPath = (ir: Ir, index: number): Path =>
  ir.meta.shorthand ? [] : ["problems", index];

/**
 * The path of each part's `part` map in the file, by the part's id (ids are unique in a document).
 *
 * Only a problem's own `items` are walked: in phase A no part sits anywhere else. Slice B5 must also walk the items
 * of a `side` block (path `..., "items", n, "side", "items", m, "part"`) before parts inside `side` render in `write`:
 * a unit marker of a part missing here makes the layout check throw instead of reporting `layout/oversize`.
 */
export function partPaths(ir: Ir): ReadonlyMap<string, Path> {
  const paths = new Map<string, Path>();
  ir.problems.forEach((problem, index) => {
    problem.items.forEach((item, itemIndex) => {
      if (item.type !== "part") return;
      paths.set(item.id, [
        ...problemPath(ir, index),
        "items",
        itemIndex,
        "part",
      ]);
    });
  });
  return paths;
}

/** A table or a note: the blocks that carry layout markers of their own (`src/render/layout.ts`). */
export type MarkedBlock = Extract<
  IrItem | IrSolutionItem,
  { type: "table" | "note" }
>;

/**
 * The table or note at `at` in the IR, with the path of its map in the file (`…, "items", n, "table"`). `at` is
 * `[problem index, item index]` for an item of a problem, and `[problem index, item index, block index]` for a block
 * of the solution of the part at `[problem index, item index]`: the places the renderer names its markers by. The IR
 * keeps the indices of the file, and a table or note in a solution stands in a list of blocks.
 *
 * @throws {Error} for a place the IR does not have, or one that holds no table or note: a bug in Sheetsmith
 */
export function blockAt(
  ir: Ir,
  at: readonly number[],
): { readonly block: MarkedBlock; readonly path: Path } {
  const [problemIndex, itemIndex, blockIndex, ...rest] = at;
  if (
    problemIndex === undefined ||
    itemIndex === undefined ||
    rest.length > 0
  ) {
    throw new Error(`not the place of a block: ${JSON.stringify(at)}`);
  }
  const item = ir.problems[problemIndex]?.items[itemIndex];
  const itemPath: Path = [...problemPath(ir, problemIndex), "items", itemIndex];
  const [block, path]: [IrItem | IrSolutionItem | undefined, Path] =
    blockIndex === undefined
      ? [item, itemPath]
      : [
          item?.type === "part" ? item.solution?.[blockIndex] : undefined,
          [...itemPath, "part", "solution", blockIndex],
        ];
  if (block?.type !== "table" && block?.type !== "note") {
    throw new Error(`no table or note at ${JSON.stringify(at)}`);
  }
  return { block, path: [...path, block.type] };
}
