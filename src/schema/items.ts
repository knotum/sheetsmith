/**
 * Items: the blocks and parts of a problem in reading order (spec: _Blocks_, _Part fields_). An item is a map with
 * one type key (`- text: …`, `- part: …`). Phase A has `text`, `heading`, `break`, `part` and `figure`, slice B4
 * adds `table` and `note` (`table.ts`, `note.ts`), slice B5 the figure row `figures` and the side-by-side block
 * `side`, docs/specs/wordbank.md the word bank `wordbank` (`wordbank.ts`) and docs/specs/listings.md the code listing
 * `code` (`listing.ts`).
 *
 * A part's `solution` is text or a list of items of its own kind: blocks without an `id` and without a number, since
 * a solution is printed only in the `solution` variant and nothing may reference into it.
 *
 * Figures beside text (E-08, E-18): there is no text wrap, so a figure beside text is a `side` block, two columns of
 * its own - the figure in one, a list of items in the other. Those items are text, headings and parts, the content a
 * figure stands beside; a part there takes no `page_break`, as a side block is printed on one page. A side block, a
 * figure row and a figure with its caption are each one unbreakable unit (spec: _Page breaking_). Every figure in a
 * row or a side block takes the same keys as a figure item and is numbered with them (`src/ir/numbering.ts`).
 */
import { z } from "zod";

import { fillKey, starterLines, work, workFields } from "./fields.ts";
import {
  figureKinds,
  figureShape,
  figureWidth,
  type DEFAULT_WIDTH,
} from "./figure.ts";
import { listing, solutionListing } from "./listing.ts";
import { note, solutionNote } from "./note.ts";
import { oneKeyObject } from "./one-key.ts";
import { variant } from "./shared.ts";
import { solutionTable, table } from "./table.ts";
import type { RefinementParams } from "./validate.ts";
import { id, inline, plain, text } from "./values.ts";
import { wordbank } from "./wordbank.ts";

/** The keys a figure of either kind takes, its width a share of the column or, `grouped`, of its own. */
const figureOptions = (where: keyof typeof DEFAULT_WIDTH) => ({
  alt: figureShape.alt,
  caption: figureShape.caption,
  width: figureWidth(where),
});

const FILE_OR_PLOT =
  "src and alt for an image file, with source and license, or plot and alt for a coordinate system drawn from numbers";

export const figure = oneKeyObject({
  ...figureKinds,
  options: { id: figureShape.id, ...figureOptions("alone") },
  description: `A numbered figure, centred: ${FILE_OR_PLOT}; optionally id, caption and width, and styled for a file.`,
});

/** A figure inside a solution: no `id`, since it is neither numbered nor referenced. */
const solutionFigure = oneKeyObject({
  ...figureKinds,
  options: figureOptions("alone"),
  description: `A figure in a solution: ${FILE_OR_PLOT}; optionally caption and width, and styled for a file, without an id.`,
});

export type Figure = z.output<typeof figure>;
export type SolutionFigure = z.output<typeof solutionFigure>;

/** A figure in a figure row or a side block: the keys of a figure, its width a share of its own column. */
const groupedFigure = oneKeyObject({
  ...figureKinds,
  options: { id: figureShape.id, ...figureOptions("grouped") },
  description: `A numbered figure in its own column: ${FILE_OR_PLOT}; optionally id, caption and width, and styled for a file.`,
  id: "grouped_figure",
});

/** A figure in a figure row of a solution: without an id, its width a share of its own column. */
const groupedSolutionFigure = oneKeyObject({
  ...figureKinds,
  options: figureOptions("grouped"),
  description: `A figure of a row in a solution: ${FILE_OR_PLOT}; optionally caption and width, and styled for a file, without an id.`,
});

/** A figure row's rule: two or three figures side by side (spec: _Blocks_). */
const ROW_SIZE = "a figure row holds two or three figures";

/** A row of figures in a problem: numbered figures, each with its caption below it. */
export const figureRow = z
  .array(groupedFigure)
  .min(2, ROW_SIZE)
  .max(3, ROW_SIZE)
  .describe(
    "Two or three figures side by side, bottom-aligned, each with its caption below it: a list of figures (src or plot, alt, …).",
  );

/** A row of figures in a solution: without ids, like every block there. */
const solutionFigureRow = z
  .array(groupedSolutionFigure)
  .min(2, ROW_SIZE)
  .max(3, ROW_SIZE)
  .describe(
    "Two or three figures side by side in a solution, without ids: a list of figures (src or plot, alt, …).",
  );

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
    figures: solutionFigureRow,
    table: solutionTable,
    note: solutionNote,
    code: solutionListing,
  },
  options: {},
  later: {},
  description:
    "A block of a worked solution: text, heading, figure, figures, table, note or code. Blocks in a solution take no id and no number.",
  twoOfThem: 'Two blocks are two entries of the list, each starting with "- ".',
  id: "solution_item",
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
  id: "answer",
});

const partShape = {
  id: id.describe(
    "The part's stable key, never its label letter: the letters follow the order of the parts. Lower case letters, digits and single hyphens, unique in the document.",
  ),
  prompt: text.describe(
    "The task text; it may hold gaps ({{answer}}). Write it as a block scalar (prompt: |).",
  ),
  marks: z
    .int()
    .positive()
    .optional()
    .describe(
      "Marks available for this part. The number appears beside the prompt in write, compact and solution.",
    ),
  work: work.optional(),
  solution: z
    .union([
      text,
      z.array(solutionItem).min(1).describe("A worked solution as blocks."),
    ])
    .optional()
    .describe(
      "The worked solution, shown only in the solution variant: text (solution: |) or a list of text, heading, figure, figures, table, note and code blocks. Required unless the part has a gap or a choices, truefalse or matching field.",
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
    .describe("Experimental and never rendered: common mistakes for the part."),
  page_break: z
    .array(variant)
    .optional()
    .describe(
      "Start the part on a new page in these variants: write, compact, solution, key.",
    ),
};

/**
 * The rules of a part's fields (spec: _Work fields_): `fill` takes the rest of the page, so a field after it would have
 * no room, and beside a figure (`beside`) it has no meaning, as a side block is one unbreakable unit; a starter has at most as many lines as its field has rows;
 * and exactly one option of `choices` is correct, with `multiple` at least one.
 */
function fieldRules(
  value: { readonly work?: z.output<typeof work> | undefined },
  context: z.core.$RefinementCtx,
  beside = false,
): void {
  const fields = workFields(value.work);
  const at = (index: number) => [
    "work",
    ...(Array.isArray(value.work) ? [index] : []),
  ];
  fields.forEach((field, index) => {
    const key = fillKey(field);
    if (key === undefined || (!beside && index === fields.length - 1)) return;
    context.addIssue({
      code: "custom",
      path: [...at(index), key],
      message: beside
        ? "a field in a side block cannot be fill"
        : "only the last field of a part may be fill",
      params: {
        code: "misplaced-fill",
        hint: beside
          ? "A side block is printed on one page as a whole: give this field a size (lines: 4, box: 40mm), or move the part after the block."
          : "fill extends a field to the bottom margin, so no field can follow it: give this field a size (lines: 4, box: 40mm), or move it to the end.",
      } satisfies RefinementParams,
    });
  });
  fields.forEach((field, index) => {
    if (!("choices" in field)) return;
    const correct = field.choices.filter((entry) => entry.correct).length;
    if (correct === 1 || (field.multiple === true && correct > 0)) return;
    context.addIssue({
      code: "custom",
      path: [...at(index), "choices"],
      message:
        correct === 0
          ? "no option is correct"
          : `${correct} options are correct, but only one may be`,
      params: {
        code: "wrong-type",
        hint: "Mark the correct option with correct: true. For more than one, add multiple: true beside choices and say so in the prompt.",
      } satisfies RefinementParams,
    });
  });
  fields.forEach((field, index) => {
    if (!("code" in field) || field.starter === undefined) return;
    const lines = starterLines(field.starter).length;
    if (lines <= field.code) return;
    context.addIssue({
      code: "custom",
      path: [...at(index), "starter"],
      message: `the starter has ${lines} lines, but the field has ${field.code} ${field.code === 1 ? "row" : "rows"}`,
      params: {
        code: "starter-too-long",
        hint: "Each line of the starter takes one row: give code at least as many rows, with some left to write on, or shorten the starter.",
      } satisfies RefinementParams,
    });
  });
}

export const part = z
  .strictObject({
    ...partShape,
    span: z
      .literal("full")
      .optional()
      .describe("Give this part the full width in a problem with two columns."),
  })
  .superRefine(fieldRules, { when: (payload) => payload.issues.length === 0 })
  .describe(
    "A part (a, b, c) of the problem: id and prompt, optionally work, solution and result.",
  );

/** A part inside a side block: no `page_break` and no `fill`, since the block is printed on one page. */
const sidePart = z
  .strictObject(
    Object.fromEntries(
      Object.entries(partShape).filter(([key]) => key !== "page_break"),
    ) as Omit<typeof partShape, "page_break">,
  )
  .superRefine(
    (value, context) => {
      fieldRules(value, context, true);
    },
    { when: (payload) => payload.issues.length === 0 },
  )
  .describe(
    "A part (a, b, c) beside the figure of a side block: id and prompt, optionally work, solution and result. A side block is printed on one page, so its parts take no page_break and no field of size fill.",
  );

export type Part = z.output<typeof part>;
export type SidePart = z.output<typeof sidePart>;

/** The items of a side block, beside its figure. */
const sideItem = oneKeyObject({
  noun: "side item",
  types: { text: textItem, heading: headingItem, part: sidePart },
  options: {},
  later: {},
  description:
    "What stands beside the figure of a side block: text, heading or part, each as a map with that one key.",
  twoOfThem: 'Two items are two entries of the list, each starting with "- ".',
});

export type SideItem = z.output<typeof sideItem>;

/** The share of the text width a side block's figure takes, by default (spec: _Blocks_). */
export const DEFAULT_RATIO = 0.35;

/**
 * A side block (spec: _Blocks_, E-08): a figure in one column, items in the other. `ratio` is the figure column's
 * share of the text width, between a fifth and four fifths so either column has room; `position` puts the figure on
 * the `right` (the default) or the `left`.
 */
export const side = z
  .strictObject({
    figure: groupedFigure.describe(
      "The figure, in its own column: a figure (src or plot, alt, caption, …), numbered with the other figures.",
    ),
    items: z
      .array(sideItem)
      .min(1)
      .describe(
        "What stands beside the figure: text, heading and part items in reading order.",
      ),
    ratio: z
      .number()
      .min(0.2)
      .max(0.8)
      .default(DEFAULT_RATIO)
      .describe(
        "The figure column's share of the text width, from 0.2 to 0.8. Default 0.35.",
      ),
    position: z
      .enum(["left", "right"])
      .default("right")
      .describe(
        "Where the figure stands: right (the default) or left of the items.",
      ),
  })
  .describe(
    "A figure beside text, in two columns: { figure, items, ratio, position }. The block is printed on one page.",
  );

export type Side = z.output<typeof side>;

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
    figures: figureRow,
    side: side,
    table: table,
    note: note,
    wordbank: wordbank,
    code: listing,
  },
  options: {},
  later: {},
  description:
    "A block or part in reading order: text, heading, break, part, figure, figures, side, table, note, wordbank or code, each as a map with that one key.",
  twoOfThem: 'Two items are two entries of the list, each starting with "- ".',
  id: "item",
});

export type Item = z.output<typeof item>;
export type SolutionItem = z.output<typeof solutionItem>;

export const items = z
  .array(item)
  .min(1)
  .describe(
    "Blocks and parts in reading order: text, heading, break, part, figure, figures, side, table, note, wordbank, code. Context between two parts is a text item between them.",
  );
