/**
 * Work fields: the writing space of a part (spec: _Work fields_). A field is a map with exactly one type key plus
 * that type's options: writing lines, an empty box, and (docs/specs/lab.md, slices C1a and C1b) dots, squares, a graph,
 * rows for code, choices and true/false statements, a table to fill in (docs/specs/tables.md), a canvas
 * (docs/specs/canvas.md) and pairs to match (docs/specs/matching.md). Field geometry (pitch, strokes, colours) comes from the theme's tokens, so a
 * field holds only its size, what is printed in it and an optional `label`.
 */
import { z } from "zod";

import { canvas } from "./canvas.ts";
import { oneKeyObject } from "./one-key.ts";
import { workTable } from "./table.ts";
import type { RefinementParams } from "./validate.ts";
import { fill, inline, length, plain } from "./values.ts";

/** The sizes of the fields and the descriptions of their options; the IR schema (`src/ir/schema.ts`) reuses them. */
export const lineCount = z
  .union([z.int().min(1), fill])
  .describe(
    "Writing lines: how many (a whole number of at least 1), or fill to reach the bottom margin. The pitch comes from the theme.",
  );

export const boxHeight = z
  .union([length, fill])
  .describe(
    "An empty box: its height as a length such as 40mm or 4cm, or fill to reach the bottom margin.",
  );

/** The most a ruled area or a graph may take, in millimetres, and a code field in rows: a slip never prints a ream. */
const MAX_HEIGHT = 2000;
const MAX_ROWS = 200;

/** The height of an area ruled in the theme's grid, whose every line is drawn. */
const ruledHeight = length.refine(
  (value) =>
    Number.parseFloat(value) * (value.endsWith("cm") ? 10 : 1) <= MAX_HEIGHT,
  {
    error: `a ruled area is at most ${MAX_HEIGHT}mm high`,
    params: {
      code: "wrong-type",
      hint: `Give a height of at most ${MAX_HEIGHT}mm (${MAX_HEIGHT / 10}cm), such as 80mm; a page has room for about 250mm.`,
    } satisfies RefinementParams,
    when: (payload) => payload.issues.length === 0,
  },
);

const gridHeight = (what: string) =>
  z
    .union([ruledHeight, fill])
    .describe(
      `${what}: its height as a length such as 40mm, at most ${MAX_HEIGHT}mm, rounded down to whole cells of the theme's grid (at least one), or fill to reach the bottom margin.`,
    );
export const dotsHeight = gridHeight("A dotted area");
export const squaresHeight = gridHeight("A squared area");

export const graphHeight = ruledHeight.describe(
  `A grid with two axes to plot on: its height as a length such as 80mm, at most ${MAX_HEIGHT}mm, rounded down to whole cells of the theme's grid (at least two). It is never split across pages and cannot be fill.`,
);

export const codeRows = z
  .int()
  .min(1)
  .max(MAX_ROWS)
  .describe(
    "Numbered rows for handwritten code: how many, a whole number from 1 to 200. The pitch comes from the theme.",
  );

const choices = z
  .array(
    z.strictObject({
      text: inline.describe(
        "The option as printed beside its box (inline text without a gap).",
      ),
      correct: z
        .boolean()
        .default(false)
        .describe("Whether the option is correct. Default false."),
    }),
  )
  .min(2)
  .max(8)
  .describe(
    "Options to tick: 2 to 8 entries { text, correct }, printed in this order. Exactly one is correct, or with multiple: true at least one.",
  );

const truefalse = z
  .array(
    z.strictObject({
      text: inline.describe(
        "The statement to judge (inline text without a gap).",
      ),
      correct: z
        .boolean()
        .describe("Whether the statement is true: correct: true or false."),
    }),
  )
  .min(1)
  .describe(
    "Statements to mark as true or false: a list of entries { text, correct }, printed in this order.",
  );

/** How many pairs a matching field holds; the IR schema and the letters of the candidates follow it. */
export const MIN_PAIRS = 3;
export const MAX_PAIRS = 8;

const PAIR_SIZE =
  "a pair holds two texts, the prompt and the candidate that belongs to it";
const PAIR_COUNT = `matching takes ${MIN_PAIRS} to ${MAX_PAIRS} pairs`;

const matching = z
  .array(
    z
      .array(inline)
      .min(2, PAIR_SIZE)
      .max(2, PAIR_SIZE)
      .describe(
        "One pair: [prompt, candidate], two inline texts without a gap. In […], put a text with a comma, or a formula with braces or brackets, in single quotes: ['x = 0, y = 2', '$\\frac{1}{2}$'].",
      ),
  )
  .min(MIN_PAIRS, PAIR_COUNT)
  .max(MAX_PAIRS, PAIR_COUNT)
  .describe(
    `Pairs to match: ${MIN_PAIRS} to ${MAX_PAIRS} entries [prompt, candidate], such as [Slope, $m$]. The prompts are numbered in this order; the candidates are lettered and printed in an order of their own. No two prompts and no two candidates may read the same.`,
  );

export const choiceColumns = z
  .int()
  .min(1)
  .max(4)
  .describe(
    "How many columns the options are printed in, from 1 (the default) to 4; they run down each column.",
  );

export const FIELD_LABEL =
  'A bold lead-in such as "Observation:", at the start of the first writing line or above the area.';

export const AXIS_LABELS = {
  x: "The label at the arrow of the horizontal axis (inline text without a gap), such as $t$ in s.",
  y: "The label at the arrow of the vertical axis (inline text without a gap), such as $v$ in m/s.",
} as const;

export const graphOrigin = z.enum(["bottom-left", "center"]);

/** `ruling: mm` is part of the format's plan, so it is told apart from a misspelt ruling. */
const ruling = z
  .enum(["squares", "mm"])
  .refine((value) => value !== "mm", {
    error: '"mm" is not available in this version of Sheetsmith',
    params: {
      code: "not-in-this-slice",
      hint: "Millimetre ruling is planned with the remaining work fields. Leave ruling out: the theme sets the grid.",
    } satisfies RefinementParams,
  })
  .meta({ enum: ["squares"] })
  .describe(
    "Use squares to require grid lines. If omitted, the theme chooses lines or dots.",
  );

export const workField = oneKeyObject({
  noun: "work field",
  types: {
    lines: lineCount,
    box: boxHeight,
    dots: dotsHeight,
    squares: squaresHeight,
    graph: graphHeight,
    canvas,
    code: codeRows,
    table: workTable,
    choices,
    truefalse,
    matching,
  },
  options: { label: inline.optional().describe(FIELD_LABEL) },
  own: {
    graph: {
      x: inline.optional().describe(AXIS_LABELS.x),
      y: inline.optional().describe(AXIS_LABELS.y),
      ruling: ruling.optional(),
      origin: graphOrigin
        .optional()
        .describe(
          "Where the axes cross: bottom-left (the default), one cell in from the left and the bottom edge, or center.",
        ),
      ticks: z
        .boolean()
        .optional()
        .describe(
          "Whether both axes have a tick at every grid line, without numbers. Default false.",
        ),
    },
    code: {
      language: plain
        .optional()
        .describe(
          "The programming language, such as python: kept for other tools, not printed.",
        ),
      starter: plain
        .refine((value) => value.trim() !== "", {
          error: "the starter must not be blank",
          params: {
            code: "wrong-type",
            hint: "Write the code to print on the first rows, or leave starter out for empty rows.",
          } satisfies RefinementParams,
          when: (payload) => payload.issues.length === 0,
        })
        .optional()
        .describe(
          "Code printed on the first rows as written, one line per row, also in the compact variant. Write it as a block scalar (starter: |).",
        ),
    },
    choices: {
      multiple: z
        .boolean()
        .optional()
        .describe(
          "Whether several options may be correct. Default false. It is not printed: say in the prompt how many to tick.",
        ),
      columns: choiceColumns.optional(),
    },
    matching: {
      seed: z
        .int()
        .min(0)
        .optional()
        .describe(
          "Another order of the candidates, the same in every build: a whole number of at least 0. Default 0.",
        ),
    },
  },
  // Every field type of the spec exists.
  later: {},
  description:
    "A writing space: { lines: 4 }, { box: 40mm }, { dots: 40mm }, { squares: 40mm }, { graph: 80mm } or { code: 6 }, a coordinate system or an image to draw on: { canvas: { plot, alt } } or { canvas: { src, height, alt } }, a table to fill in: { table: { head: [Time, Distance], rows: 3 } }, boxes to tick: choices or truefalse with a list of { text, correct }, or pairs to match: { matching: [[Slope, $m$], …] }. Optionally with a label. Only the last field of a part may be fill.",
  twoOfThem: "Two fields are a list: work: [{ lines: 3 }, { box: 40mm }].",
  id: "work_field",
});

export type WorkField = z.output<typeof workField>;

/** `work`: one field or a list of fields, in reading order. */
export const work = z
  .union([workField, z.array(workField).min(1)])
  .describe(
    "Writing space of the part: one field such as { lines: 4 } or { squares: 40mm }, or a list of them. Only the last may be fill.",
  );

/** The fields of `work` as a list. */
export const workFields = (
  value: z.output<typeof work> | undefined,
): readonly WorkField[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

/** The type key of a field, as written or in the IR, that extends to the bottom margin; nothing for one with a size. */
export const fillKey = (field: object): string | undefined =>
  Object.entries(field).find(
    ([key, value]) =>
      value === "fill" && ["lines", "box", "dots", "squares"].includes(key),
  )?.[0];

/**
 * The lines of a starter, one per row: without the line breaks that end a block scalar, and without spaces at a
 * line's end, which print nothing but would count towards its width.
 */
export const starterLines = (starter: string): string[] =>
  starter
    .replace(/\n+$/, "")
    .split("\n")
    .map((line) => line.trimEnd());
