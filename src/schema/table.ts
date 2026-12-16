/**
 * The table block (spec: _Blocks_, _Table keys_, slice B4): `table: { id, head, rows, caption, align, widths,
 * transpose }`. Heads, cells and the caption are inline text (spec: _Text classes_).
 *
 * A cell is always a string ("Table cells are strings", spec: _YAML conventions_): YAML loads `1.0` as the number 1, so
 * the schema rejects a number in a cell, and its wrong-type error says to quote it. A cell is never empty
 * (`EMPTY_CELL_HINT`). A cell that is exactly one gap prints as an empty cell to fill in; other gaps in a cell print inline (the IR builder and the renderer read that from
 * the cell's parsed text). A head holds no gap: it is repeated on every page the table spans (`src/ir/build.ts`).
 *
 * The rules between the keys - every list as long as `head`, no `widths` with `transpose`, widths that fit the text
 * column - are a refinement, reported at the list that breaks them.
 */
import { z } from "zod";

import type { RefinementParams } from "./validate.ts";
import { id, inline } from "./values.ts";

/** How the cells of a head entry are aligned; `decimal` aligns them on their first `.` or `,`. */
export const columnAligns = ["left", "center", "right", "decimal"] as const;
export type ColumnAlign = (typeof columnAligns)[number];

/** The alignment of a head entry the author left out. */
export const DEFAULT_ALIGN: ColumnAlign = "left";

/**
 * Why a cell is never empty, and what to write instead: the hint for an empty cell (the schema's, through the cell's
 * description) and for one of only whitespace (the IR builder's). An empty cell is refused, not printed blank, so that
 * a forgotten value is not silently lost; a dash marks one on purpose.
 */
export const EMPTY_CELL_HINT =
  "A cell is never empty: write a dash, '–', for a value that was not measured, or a gap, {{answer}}, for a value to fill in, which prints as an empty cell.";

/** A column's share of the text column, above 0 up to 1, or `auto`: as wide as its widest cell. */
const columnWidth = z.union([z.number().gt(0).lte(1), z.literal("auto")]);

/** The keys of a table; `id` only for a table item, which is numbered and may be referred to. */
export const tableShape = {
  id: id.optional(),
  head: z
    .array(
      inline.describe(
        "A column's head (inline text); with transpose, a row's label. A head holds no gap.",
      ),
    )
    .min(1)
    .describe(
      "The column heads, one per column (inline text each); with transpose, the label of each row.",
    ),
  rows: z
    .array(
      z
        .array(
          inline.describe(
            `A cell: inline text, written as a string ('1.0', not 1.0, which loses its zero). ${EMPTY_CELL_HINT}`,
          ),
        )
        .min(1)
        .describe("One row: a cell per head entry, in the head's order."),
    )
    .min(1)
    .describe(
      "The rows: lists of cells, each as long as head. With transpose, each row is printed as a column.",
    ),
  caption: inline
    .optional()
    .describe(
      'The caption, printed after "Table n" above the table (inline text).',
    ),
  align: z
    .array(z.enum(columnAligns))
    .optional()
    .describe(
      "Per head entry: left (the default), center, right, or decimal (the cells align on their first . or ,). With transpose it still refers to head entries, which are then rows.",
    ),
  widths: z
    .array(columnWidth)
    .optional()
    .describe(
      "Per column: a share of the text column above 0 up to 1, or auto (as wide as its widest cell, the default). The shares add up to at most 1. Not with transpose.",
    ),
  transpose: z
    .boolean()
    .default(false)
    .describe(
      "true prints each head entry as a row label with its values across, for a measurement series. Default false.",
    ),
};

/** The table keys whose values the rules compare. */
interface TableValue {
  readonly head: readonly unknown[];
  readonly rows: readonly (readonly unknown[])[];
  readonly align?: readonly unknown[] | undefined;
  readonly widths?: readonly (number | "auto")[] | undefined;
  readonly transpose: boolean;
}

/** The rules between a table's keys: one entry per head entry everywhere, no widths with transpose, at most 1 in all. */
function tableRules(value: TableValue, context: z.core.$RefinementCtx): void {
  const columns = value.head.length;
  const count = (path: (string | number)[], found: number, what: string) => {
    if (found === columns) return;
    context.addIssue({
      code: "custom",
      path,
      message: `${what} has ${found} ${found === 1 ? "entry" : "entries"}, but the head has ${columns}`,
      params: {
        code: "column-count",
        hint: `Every row, and align and widths when given, holds one entry per head entry (${columns} here), in the head's order. A cell to be filled in is a gap, {{answer}}.`,
      } satisfies RefinementParams,
    });
  };
  value.rows.forEach((row, index) => {
    count(["rows", index], row.length, `row ${index + 1}`);
  });
  if (value.align !== undefined) count(["align"], value.align.length, "align");
  if (value.widths === undefined) return;
  if (value.transpose) {
    context.addIssue({
      code: "custom",
      path: ["widths"],
      message: 'a table with "transpose: true" takes no "widths"',
      params: {
        code: "widths-and-transpose",
        sameAs: "transpose",
        at: "key",
        hint: "A transposed table prints each head entry as a row, so its columns hold the values of one row each and widths per head entry would size the wrong ones: remove widths, or remove transpose.",
      } satisfies RefinementParams,
    });
    return;
  }
  count(["widths"], value.widths.length, "widths");
  const total = value.widths.reduce<number>(
    (sum, width) => (width === "auto" ? sum : sum + width),
    0,
  );
  // Room for the rounding of decimal fractions: 0.1 + 0.2 + 0.7 is a little more than 1 in floating point.
  if (total > 1 + 1e-9) {
    context.addIssue({
      code: "custom",
      path: ["widths"],
      message: `the widths add up to ${Number(total.toFixed(6))}, more than the text column`,
      params: {
        code: "wrong-type",
        hint: "A width is a share of the text column, so together they are at most 1, such as [0.4, 0.3, auto].",
      } satisfies RefinementParams,
    });
  }
}

/** A table schema of `shape`, with its rules; they run once the keys themselves are valid. */
function tableOf<Shape extends Omit<typeof tableShape, "id">>(
  shape: Shape,
  description: string,
) {
  return z
    .strictObject(shape)
    .superRefine(
      (value, context) => {
        tableRules(value as TableValue, context);
      },
      {
        when: (payload) => payload.issues.length === 0,
      },
    )
    .describe(description);
}

/** A table item: numbered in document order, and a reference target when it has an id. */
export const table = tableOf(
  tableShape,
  'A numbered table whose head repeats on every page it spans: { id, head, rows, caption, align, widths, transpose }; head and rows are required. Cells are strings: quote numbers, "1.0".',
);

/** A table in a solution: no id and no number, since a solution is printed in one variant only. */
export const solutionTable = tableOf(
  z.strictObject(tableShape).omit({ id: true }).shape,
  "A table in a solution: { head, rows, caption, align, widths, transpose }, without an id and without a number.",
);

export type Table = z.output<typeof table>;
export type SolutionTable = z.output<typeof solutionTable>;
