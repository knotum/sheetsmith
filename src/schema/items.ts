/**
 * Items: the blocks and parts of a problem in reading order (spec: _Blocks_, _Part fields_). An item is a map with
 * one type key (`- text: …`, `- part: …`). Phase A has `text`, `heading`, `break`, `part` and `figure`, slice B4
 * adds `table` and `note` (`table.ts`, `note.ts`); the other blocks come with later slices and are rejected with
 * `schema/not-in-this-slice` until then (see `one-key.ts`).
 *
 * A part's `solution` is text or a list of items of its own kind: blocks without an `id` and without a number, since
 * a solution is printed only in the `solution` variant and nothing may reference into it.
 */
import { z } from "zod";

import { isFill, work, workFields } from "./fields.ts";
import { note, solutionNote } from "./note.ts";
import { oneKeyObject, type LaterKey } from "./one-key.ts";
import { license, variant } from "./shared.ts";
import { solutionTable, table } from "./table.ts";
import type { RefinementParams } from "./validate.ts";
import { id, inline, length, plain, text } from "./values.ts";

const FIGURE_BLOCKS: LaterKey = {
  slice: "B5",
  what: "figure rows and side-by-side blocks",
};
const CODE_AND_WORD_BANK: LaterKey = {
  slice: "C1",
  what: "code listings and word banks",
};

/** The figure keys (spec: _Figure keys_). `source` and `license` are required unless a script lies beside `src`. */
export const figureShape = {
  id: id.optional(),
  src: z
    .string()
    .regex(/^(?!\/)[^\\:]+\.(?:svg|png|jpg)$/)
    .describe(
      "The image file, relative to the document folder with forward slashes: an .svg, .png or .jpg such as figures/pendulum.svg.",
    ),
  alt: plain.describe(
    "What the figure shows, for screen readers and the PDF's text layer. It is printed into student sheets, so it must not state an answer.",
  ),
  caption: inline
    .optional()
    .describe("The caption below the figure (inline text)."),
  width: z
    .union([z.number().gt(0).lte(1), length])
    .default(0.6)
    .describe(
      "The figure's width: a fraction of the column above 0 up to 1, or a length such as 60mm. Default 0.6.",
    ),
  styled: z
    .boolean()
    .default(true)
    .describe(
      "Whether the figure takes the theme's colours and fonts (true, the default). false allows other colours; sentinel colours are still replaced.",
    ),
  source: plain
    .optional()
    .describe(
      "Where the figure comes from (attribution). Required unless a script with the same name and .py lies beside src.",
    ),
  license: license
    .optional()
    .describe(
      "The figure's licence: an SPDX id such as CC-BY-4.0, or proprietary. Required unless a script with the same name and .py lies beside src.",
    ),
};

const FIGURE_DESCRIPTION =
  "A numbered figure, centred: { id, src, alt, caption, width, styled, source, license }; src and alt are required.";

export const figure = z.strictObject(figureShape).describe(FIGURE_DESCRIPTION);

/** A figure inside a solution: no `id`, since it is neither numbered nor referenced. */
const solutionFigure = z
  .strictObject(figureShape)
  .omit({ id: true })
  .describe(
    "A figure in a solution: { src, alt, caption, width, styled, source, license }, without an id.",
  );

export type Figure = z.output<typeof figure>;

const textItem = text.describe(
  "A text block: paragraphs, lists and display math. Write it as a block scalar (text: |).",
);
const headingItem = inline.describe(
  "A sub-heading inside the problem (inline text).",
);

/** The items of a solution list. */
export const solutionItem = oneKeyObject({
  noun: "solution item",
  types: {
    text: textItem,
    heading: headingItem,
    figure: solutionFigure,
    table: solutionTable,
    note: solutionNote,
  },
  options: {},
  later: {
    figures: FIGURE_BLOCKS,
    side: FIGURE_BLOCKS,
    code: CODE_AND_WORD_BANK,
  },
  description:
    "A block of a worked solution: text, heading, figure, table or note. Blocks in a solution take no id and no number.",
  twoOfThem: 'Two blocks are two entries of the list, each starting with "- ".',
});

/**
 * The answer spec (spec: _Answer spec_): experimental, so it is checked for shape only and never rendered. One of
 * `value` (with `unit` and `tolerance`), `choice` or `expr`.
 */
export const answer = oneKeyObject({
  noun: "answer",
  types: {
    value: z
      .union([z.string().min(1), z.number()])
      .describe('A numeric answer, best quoted to keep its digits: "81e-6".'),
    choice: plain.describe("The key of the correct choice, such as b."),
    expr: plain.describe('An expression such as "3/4*x".'),
  },
  options: {
    unit: plain.optional().describe("The unit of value, such as m."),
    tolerance: z
      .union([z.string().min(1), z.number()])
      .optional()
      .describe("The accepted deviation of value, such as 3%."),
  },
  later: {},
  description:
    "Experimental and never rendered: { value, unit, tolerance }, { choice } or { expr }. Checked for shape only.",
});

export const part = z
  .strictObject({
    id: id.describe(
      "The part's stable key, never its label letter: the letters follow the order of the parts. Lower case letters, digits and single hyphens, unique in the document.",
    ),
    prompt: text.describe(
      "The task text; it may hold gaps ({{answer}}). Write it as a block scalar (prompt: |).",
    ),
    work: work.optional(),
    solution: z
      .union([
        text,
        z.array(solutionItem).min(1).describe("A worked solution as blocks."),
      ])
      .optional()
      .describe(
        "The worked solution, shown only in the solution variant: text (solution: |) or a list of text, heading, figure, table and note blocks. Required unless the part has a gap.",
      ),
    result: inline
      .optional()
      .describe(
        "The final line, highlighted in the solution variant and listed in the key (inline text).",
      ),
    answer: answer.optional(),
    hints: z
      .array(text)
      .optional()
      .describe("Experimental and never rendered: hints for the part."),
    mistakes: z
      .array(text)
      .optional()
      .describe(
        "Experimental and never rendered: common mistakes for the part.",
      ),
    page_break: z
      .array(variant)
      .optional()
      .describe(
        "Start the part on a new page in these variants: write, compact, solution, key.",
      ),
  })
  .superRefine(
    (value, context) => {
      // `fill` takes the rest of the page, so a field after it would have no room (spec: _Work fields_).
      const fields = workFields(value.work);
      fields.slice(0, -1).forEach((field, index) => {
        if (!isFill(field)) return;
        context.addIssue({
          code: "custom",
          path: ["work", index, "lines" in field ? "lines" : "box"],
          message: "only the last field of a part may be fill",
          params: {
            code: "misplaced-fill",
            hint: "fill extends a field to the bottom margin, so no field can follow it: give this field a size (lines: 4, box: 40mm), or move it to the end.",
          } satisfies RefinementParams,
        });
      });
    },
    { when: (payload) => payload.issues.length === 0 },
  )
  .describe(
    "A part (a, b, c) of the problem: id and prompt, optionally work, solution and result.",
  );

export type Part = z.output<typeof part>;

/** The items of a problem (and of a document in the `items` shorthand). */
export const item = oneKeyObject({
  noun: "item",
  types: {
    text: textItem,
    heading: headingItem,
    break: z
      .array(variant)
      .describe(
        "A page break in the listed variants: write, compact, solution, key; [] breaks in every variant.",
      ),
    part: part,
    figure: figure,
    table: table,
    note: note,
  },
  options: {},
  later: {
    figures: FIGURE_BLOCKS,
    side: FIGURE_BLOCKS,
    code: CODE_AND_WORD_BANK,
    wordbank: CODE_AND_WORD_BANK,
  },
  description:
    "A block or part in reading order: text, heading, break, part, figure, table or note, each as a map with that one key.",
  twoOfThem: 'Two items are two entries of the list, each starting with "- ".',
});

export type Item = z.output<typeof item>;
export type SolutionItem = z.output<typeof solutionItem>;

export const items = z
  .array(item)
  .min(1)
  .describe(
    "Blocks and parts in reading order: text, heading, break, part, figure, table, note. Context between two parts is a text item between them.",
  );
