/**
 * The table block (spec: _Blocks_, _Table keys_, slice B4): `table: { id, head, rows, caption, align, widths,
 * transpose }`. Heads, cells and the caption are inline text (spec: _Text classes_). The work field `table`
 * (docs/specs/tables.md) is the same table without `id` and `caption`, whose `rows` may also be a number of empty rows.
 *
 * A cell is always a string ("Table cells are strings", spec: _YAML conventions_): YAML loads `1.0` as the number 1, so
 * the schema rejects a number in a cell, and its wrong-type error says to quote it. `''` is a cell that stays empty in
 * every variant; one left out (`null`) or of only whitespace is an error (`EMPTY_CELL_HINT`). A cell that is exactly one
 * gap prints as an empty cell to fill in; other gaps in a cell print inline (the IR builder and the renderer read that
 * from the cell's parsed text). A head holds no gap: it is repeated on every page the table spans (`src/ir/build.ts`).
 *
 * The rules between the keys - every list as long as `head`, no `widths` with `transpose`, widths that fit the text
 * column - are a refinement, reported at the list that breaks them.
 */
import { z } from "zod";

import type { RefinementParams } from "./validate.ts";
import { cell, id, inline } from "./values.ts";

/** How the cells of a head entry are aligned; `decimal` aligns them on their first `.` or `,`. */
export const columnAligns = ["left", "center", "right", "decimal"] as const;
export type ColumnAlign = (typeof columnAligns)[number];

/** The alignment of a head entry the author left out. */
export const DEFAULT_ALIGN: ColumnAlign = "left";

/**
 * What to write for a cell without a value: the hint for one left out (the schema's, through the cell's description)
 * and for one of only whitespace (the IR builder's). Both are refused, not printed blank, so that a forgotten value is
 * not silently lost; `''` leaves a cell empty on purpose.
 */
export const EMPTY_CELL_HINT =
  "For a cell without a value write a gap, {{answer}}, to be filled in, with the answer in the solution and the key; two quotes, '', for a cell that stays empty in every variant; or a dash, '–', for a value that was not measured.";

/** The most empty rows of an open table: with its head, they fit on one page. */
const MAX_OPEN_ROWS = 20;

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
          cell.describe(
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
  readonly rows: number | readonly (readonly unknown[])[];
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
        hint: `Every row, and align and widths when given, holds one entry per head entry (${columns} here), in the head's order. ${EMPTY_CELL_HINT}`,
      } satisfies RefinementParams,
    });
  };
  if (typeof value.rows !== "number") {
    value.rows.forEach((row, index) => {
      count(["rows", index], row.length, `row ${index + 1}`);
    });
  }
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
function tableOf<Shape extends z.ZodRawShape>(
  shape: Shape,
  description: string,
) {
  return z
    .strictObject(shape)
    .superRefine(
      (value, context) => {
        tableRules(value as unknown as TableValue, context);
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

/** How many empty rows an open table has; the IR schema reuses it. */
export const openRows = z
  .int()
  .min(1)
  .max(MAX_OPEN_ROWS)
  .describe(
    `How many empty rows to write in, a whole number from 1 to ${MAX_OPEN_ROWS}; with transpose, how many empty columns.`,
  );

/** The table of a part's work (docs/specs/tables.md): the keys of a table but its id and caption, and `rows` as a number too. */
export const workTable = tableOf(
  {
    ...z.strictObject(tableShape).omit({ id: true, caption: true }).shape,
    rows: z
      .union([openRows, tableShape.rows])
      .describe(
        `The rows: a whole number from 1 to ${MAX_OPEN_ROWS} for that many empty rows (rows: 3; with transpose, empty columns), or a list of rows with one cell per head entry. A row may mix given values, written as strings ('1.0'), gaps to fill in, {{answer}}, and '', a cell that stays empty in every variant, for an observation without a fixed answer.`,
      ),
    align: tableShape.align.describe(
      "Per head entry: left, center, right or decimal (align on the first . or ,). The default is left for a full grid and center for inner lines only. With transpose, labels stay on the left and align applies to the values of each row.",
    ),
    widths: tableShape.widths.describe(
      "Per column: a share of the text column above 0 up to 1, or auto (as wide as its widest cell). The shares add up to at most 1. Without widths, the columns are equal and as wide as the text column together. Not with transpose.",
    ),
  },
  "A table to fill in: { head, rows, align, widths, transpose }; head and rows are required. rows: 3 prints three empty rows; a list of rows gives some of the cells. It has no id, number or caption: use the label beside it.",
);

export type Table = z.output<typeof table>;
export type SolutionTable = z.output<typeof solutionTable>;
export type WorkTable = z.output<typeof workTable>;
