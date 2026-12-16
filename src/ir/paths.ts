/**
 * Where a node of the IR came from in the document file. The IR keeps no source positions (it is what Typst reads,
 * E-02), but it keeps the document's order: problem `n` is entry `n` of `problems` (or the document itself in the
 * `items` shorthand) and item `n` is entry `n` of that problem's `items`. An error the renderer finds (a node it
 * cannot draw, an oversize part) is reported at that path in the author's file.
 */
import type { Path } from "../schema/validate.ts";
import type { Ir } from "./schema.ts";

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
