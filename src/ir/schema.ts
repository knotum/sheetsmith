/**
 * The intermediate representation (spec: _IR v1_): what the normaliser writes to `build/<slug>/ir.json` and the only
 * thing Typst reads (E-02). `schema/ir.v1.json` is generated from this schema (`pnpm schema`), and every fixture's
 * IR must validate against that file.
 *
 * The IR is the document after every decision the normaliser takes: the `items` shorthand is expanded, defaults are
 * applied, problems, figures and tables are numbered and carry their printed form, parts carry their label and printed
 * forms, every text field is its AST (`src/text/nodes.ts`), and a value that the author may write in two forms has one
 * (`work` and `solution` are always lists, `break: []` lists every variant). Optional fields the author left out and
 * that have no default are absent rather than `null`. The values that the IR keeps as written reuse the document
 * schema's definitions, so a rule such as "lengths are mm or cm" has one source.
 *
 * Two forms share this schema (E-07, _Rules of the arc_): the **full** IR that the normaliser writes, which the
 * `solution` and `key` variants receive, and the **student** form that `write` and `compact` receive
 * (`src/ir/student.ts`). The student form has no `solution`, `result`, `answer`, `hints` or `mistakes` in a part, no
 * `correct` in an option or a statement, no `match` in a prompt to match (docs/specs/matching.md), no answer or owner in a gap, and of a formula with gaps only `tex_blank` and the gaps' widths: its objects are closed
 * and its math nodes refuse `\gap` and `\gapanswer`, so such a key or formula fails the schema rather than reaching
 * Typst. `form` says which one a file holds, and the renderer refuses a full IR for a student variant.
 *
 * Numbers, part labels and references are resolved once (slice B3, `numbering.ts`, `references.ts`): a reference
 * carries its target's kind and its printed form (`printed`), and every target that has a number carries the same
 * form itself as `printed` ("Problem 1", "1 a)", "Figure 2", "Table 1"), which Typst prints in a problem's header, a
 * caption and the key; a part also carries `printed_label` ("a)"), printed beside its prompt. Typst composes none of
 * these forms. Numbered figures and tables carry `printed` even without an `id`. Figures and tables in a solution and
 * the problem of a document written with `items` omit `printed`. The student form keeps the printed forms unchanged,
 * so every variant prints the same numbers. Tables (slice B4) have their own counter. A table or note in a
 * solution has neither id nor number. A figure row and a side block (slice B5) hold figures of the same shape as a
 * figure item, each with its number; a side block's `items` are text, headings and parts, and its `ratio` and
 * `position` are written out. A figure drawn from numbers (docs/specs/plots.md) is a `plot` wherever a figure stands,
 * also in the canvas of a part's work (docs/specs/canvas.md).
 * A table's cells are inline roots like any inline field, so a gap in a cell is
 * an ordinary gap node, which the student form strips of its answer like every other; a cell written as `''` is a
 * `blank`. The table of a part's work (docs/specs/tables.md) has the same cells, or as `rows` the number of its empty ones. Not a stable public interface
 * before the web phase.
 */
import { z } from "zod";

import { canvasHeight } from "../schema/canvas.ts";
import { figureShape } from "../schema/figure.ts";
import { answer, part as partSchema, side } from "../schema/items.ts";
import { listingShape, MAX_LISTING_LINES } from "../schema/listing.ts";
import { PLOT_LABELS } from "../schema/plot.ts";
import { noteKind } from "../schema/note.ts";
import { columnAligns, openRows, tableShape } from "../schema/table.ts";
import {
  documentFields,
  problem as problemSchema,
} from "../schema/document.ts";
import {
  AXIS_LABELS,
  boxHeight,
  choiceColumns,
  codeRows,
  dotsHeight,
  FIELD_LABEL,
  graphHeight,
  graphOrigin,
  lineCount,
  MAX_PAIRS,
  MIN_PAIRS,
  squaresHeight,
} from "../schema/fields.ts";
import { languageTag, variant } from "../schema/shared.ts";
import { id, plain } from "../schema/values.ts";
import { fullNodes, studentNodes } from "../text/nodes.ts";

/** The version of the IR; Typst checks it before reading anything else. */
export const IR_VERSION = 1;

/** The keys of a part that only the full IR holds. */
export const ANSWER_KEYS = [
  "solution",
  "result",
  "answer",
  "hints",
  "mistakes",
] as const;

/** A table cell written as `''` (docs/specs/tables.md): it stays empty in every variant. */
const blank = z
  .strictObject({ type: z.literal("blank") })
  .meta({ id: "blank" })
  .describe("A cell that stays empty in every variant.");

/** The letters of a matching field's candidates, in printed order. */
export const CANDIDATE_LABELS = [
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
  "H",
] as const;
const candidateLabel = z.enum(CANDIDATE_LABELS);

/** The printed form of a target, as `src/ir/references.ts` composes it; `what` says what it is. */
const printed = (what: string) =>
  z
    .string()
    .min(1)
    .describe(
      `${what}; a no-break space joins its words where it has two. The same in every variant, and the same as every reference to it prints.`,
    );

/**
 * The schemas both forms build alike from their text roots. `prefix` keeps the ids of the two forms' definitions
 * apart in the generated JSON Schema, as for the text nodes; `entryAnswer` is what an option or a statement holds
 * besides its text, and `promptAnswer` what a prompt to match does: its answer in the full form, nothing in the
 * student form.
 */
function blocksOf<
  Text extends z.ZodType,
  Inline extends z.ZodType,
  Answer extends z.ZodRawShape,
  Match extends z.ZodRawShape,
>(
  {
    textRoot,
    inlineRoot,
  }: {
    textRoot: Text;
    inlineRoot: Inline;
  },
  prefix: string,
  { entryAnswer, promptAnswer }: { entryAnswer: Answer; promptAnswer: Match },
) {
  const label = inlineRoot.optional().describe(FIELD_LABEL);
  /** An option or a statement: its text and, in the full form, its answer. */
  const entry = z.strictObject({ text: inlineRoot, ...entryAnswer });

  /**
   * Every head entry and cell is parsed. A work table can take its alignment from the theme. With no `widths`,
   * a table block sizes columns to their contents and a work table gives equal widths to its value columns.
   */
  const tableKeys = {
    type: z.literal("table"),
    head: z.array(inlineRoot).min(1),
    align: z
      .array(z.enum(columnAligns))
      .min(1)
      .describe("Per head entry; left where the author gave none."),
    widths: tableShape.widths,
    transpose: tableShape.transpose,
  };
  const tableRows = z
    .array(z.array(z.union([inlineRoot, blank])).min(1))
    .min(1);

  /** A figure as the renderer reads it; `src` is relative to the content root (to the file's folder for a lone file). */
  const figureFields = {
    type: z.literal("figure"),
    src: figureShape.src.describe(
      "The image file, relative to the content root (for a document checked on its own: to its folder).",
    ),
    alt: figureShape.alt,
    caption: inlineRoot.optional().describe("The caption below the figure."),
    width: figureShape.width
      .unwrap()
      .describe(
        "A share of the column the figure stands in (its own in a figure row or a side block), or a length; the document's default is applied.",
      ),
    styled: figureShape.styled
      .unwrap()
      .describe("Whether the file takes the theme's colours and fonts."),
    source: figureShape.source,
    license: figureShape.license,
  };

  const plotAxis = (name: "x" | "y") =>
    z.strictObject({
      first: z
        .int()
        .describe(
          "The first grid line, counted in steps from 0: negative left of or below it.",
        ),
      cells: z.int().min(1).describe("The cells of the grid along the axis."),
      major: z
        .int()
        .min(1)
        .optional()
        .describe(
          "Preferred interval in cells for labelling multiples of π/2, counting from zero.",
        ),
      numbers: z
        .array(z.string().min(1))
        .min(2)
        .describe(
          "The number at every grid line, as printed in the document's language.",
        ),
      label: inlineRoot.optional().describe(PLOT_LABELS[name]),
    });
  const cell = z
    .array(z.number())
    .length(2)
    .describe("[x, y] in cells from the lower left corner of the grid.");
  /**
   * A figure drawn from numbers (docs/specs/plots.md): in the document a figure with `plot`, here a type of its own.
   * Lines are cut to the plot and every place is in cells, so the renderer only scales.
   */
  const plotFields = {
    type: z.literal("plot"),
    alt: figureFields.alt,
    caption: figureFields.caption,
    width: figureFields.width,
    x: plotAxis("x"),
    y: plotAxis("y"),
    lines: z.array(
      z.strictObject({
        path: z.array(cell).min(2),
        pieces: z
          .array(z.array(cell).min(2))
          .optional()
          .describe(
            "Present on sampled functions. Further visible pieces disconnected from the first path, empty for an unbroken curve.",
          ),
        label: inlineRoot.optional().describe(PLOT_LABELS.line),
      }),
    ),
    points: z.array(
      z.strictObject({
        at: cell,
        label: inlineRoot.optional().describe(PLOT_LABELS.point),
      }),
    ),
  };

  /** What a canvas shows (docs/specs/canvas.md): an image or a plot with the keys of a figure, but no caption. */
  const canvas = z.discriminatedUnion("type", [
    z
      .strictObject({ ...figureFields, height: canvasHeight })
      .omit({ caption: true, width: true }),
    z
      .strictObject({
        ...plotFields,
        width: figureFields.width
          .optional()
          .describe(
            "A length or a share of the column. When absent, use the theme's field.canvas-width.",
          ),
      })
      .omit({ caption: true }),
  ]);

  const workField = z.discriminatedUnion("type", [
    z.strictObject({ type: z.literal("lines"), lines: lineCount, label }),
    z.strictObject({ type: z.literal("box"), box: boxHeight, label }),
    z.strictObject({ type: z.literal("dots"), dots: dotsHeight, label }),
    z.strictObject({
      type: z.literal("squares"),
      squares: squaresHeight,
      label,
    }),
    z.strictObject({
      type: z.literal("graph"),
      graph: graphHeight,
      x: inlineRoot.optional().describe(AXIS_LABELS.x),
      y: inlineRoot.optional().describe(AXIS_LABELS.y),
      ruling: z.literal("squares").optional(),
      origin: graphOrigin,
      ticks: z.boolean(),
      label,
    }),
    z.strictObject({ type: z.literal("canvas"), canvas, label }),
    z.strictObject({
      type: z.literal("code"),
      code: codeRows,
      language: plain.optional().describe("Kept for other tools, not printed."),
      starter: z
        .array(z.string())
        .min(1)
        .optional()
        .describe("The printed code, one entry per row from row 1."),
      label,
    }),
    z.strictObject({
      ...tableKeys,
      align: tableKeys.align
        .optional()
        .describe(
          "Per head entry. If absent, use the theme's alignment for work tables.",
        ),
      rows: z
        .union([openRows, tableRows])
        .describe(
          "The rows of a table to fill in: their cells, or how many empty ones an open table has.",
        ),
      label,
    }),
    z.strictObject({
      type: z.literal("choices"),
      choices: z.array(entry).min(2).max(8),
      columns: choiceColumns,
      label,
    }),
    z.strictObject({
      type: z.literal("truefalse"),
      truefalse: z.array(entry).min(1),
      label,
    }),
    z.strictObject({
      type: z.literal("matching"),
      prompts: z
        .array(
          z.strictObject({
            number: z.int().min(1).max(MAX_PAIRS),
            text: inlineRoot,
            ...promptAnswer,
          }),
        )
        .min(MIN_PAIRS)
        .max(MAX_PAIRS)
        .describe("The numbered prompts, in the author's order."),
      candidates: z
        .array(z.strictObject({ label: candidateLabel, text: inlineRoot }))
        .min(MIN_PAIRS)
        .max(MAX_PAIRS)
        .describe(
          "The lettered candidates as printed: in an order that follows from their texts and the seed alone.",
        ),
      label,
    }),
  ]);

  /** What a numbered figure of either kind has: an item, or one of a row or a side block. */
  const numbered = {
    id: id.optional(),
    number: z
      .int()
      .min(1)
      .describe(
        "Figures are numbered in document order, from 1, also in rows and side blocks.",
      ),
    printed: printed('The figure as its caption prints it: "Figure 2"'),
  };
  const figureItem = z
    .strictObject({ ...figureFields, ...numbered })
    .meta({ id: `${prefix}figure` });
  const plotItem = z
    .strictObject({ ...plotFields, ...numbered })
    .meta({ id: `${prefix}plot_figure` });
  const anyFigure = z.discriminatedUnion("type", [figureItem, plotItem]);

  const given = z.array(
    z.strictObject({ label: inlineRoot, value: inlineRoot }),
  );

  const tableFields = {
    ...tableKeys,
    rows: tableRows,
    caption: inlineRoot.optional(),
  };

  /** A note as the renderer reads it. */
  const noteFields = {
    type: z.literal("note"),
    kind: noteKind,
    title: inlineRoot.optional(),
    text: textRoot,
  };

  /** A code listing (docs/specs/listings.md): its lines are plain strings, never parsed. */
  const listingFields = {
    type: z.literal("code"),
    language: listingShape.language,
    body: z
      .array(z.string())
      .min(1)
      .max(MAX_LISTING_LINES)
      .describe("The printed code, one entry per line."),
    caption: inlineRoot.optional().describe("The caption above the code."),
    numbers: listingShape.numbers.unwrap(),
  };

  return {
    textItem: z.strictObject({ type: z.literal("text"), content: textRoot }),
    headingItem: z.strictObject({
      type: z.literal("heading"),
      content: inlineRoot,
    }),
    breakItem: z.strictObject({
      type: z.literal("break"),
      variants: z
        .array(variant)
        .min(1)
        .describe("The variants that break here; break: [] lists all four."),
    }),
    figureFields,
    figureItem,
    plotFields,
    plotItem,
    figuresItem: z.strictObject({
      type: z.literal("figures"),
      figures: z.array(anyFigure).min(2).max(3),
    }),
    solutionFiguresItem: z.strictObject({
      type: z.literal("figures"),
      figures: z
        .array(
          z.discriminatedUnion("type", [
            z.strictObject(figureFields),
            z.strictObject(plotFields),
          ]),
        )
        .min(2)
        .max(3),
    }),
    tableFields,
    tableItem: z.strictObject({
      ...tableFields,
      id: id.optional(),
      number: z
        .int()
        .min(1)
        .describe(
          "Tables are numbered in document order, from 1, apart from figures.",
        ),
      printed: printed('The table as its caption prints it: "Table 1"'),
    }),
    noteFields,
    noteItem: z.strictObject({ ...noteFields, id: id.optional() }),
    listingFields,
    listingItem: z.strictObject({ ...listingFields, id: id.optional() }),
    /** A word bank (docs/specs/wordbank.md): it holds no answer, so both forms are alike. */
    wordbankItem: z.strictObject({
      type: z.literal("wordbank"),
      words: z
        .array(inlineRoot)
        .min(2)
        .describe(
          "The entries as printed: in an order that follows from their texts alone, not the author's.",
        ),
    }),
    /** A side block whose parts are `part`: the form's own. */
    sideItem: <Part extends z.core.$ZodTypeDiscriminable>(part: Part) =>
      z.strictObject({
        type: z.literal("side"),
        figure: anyFigure,
        items: z
          .array(
            z.discriminatedUnion("type", [
              z.strictObject({ type: z.literal("text"), content: textRoot }),
              z.strictObject({
                type: z.literal("heading"),
                content: inlineRoot,
              }),
              part,
            ]),
          )
          .min(1),
        ratio: side.shape.ratio.unwrap(),
        position: side.shape.position.unwrap(),
      }),
    /** The keys of a part that every form holds. */
    partFields: {
      type: z.literal("part"),
      id,
      label: z
        .string()
        .regex(/^[a-z]+$/)
        .describe("a, b, c, … in the order of the problem's parts."),
      printed_label: z
        .string()
        .min(1)
        .describe(
          'The label beside the prompt, in the locale\'s part form: "a)". The same in every variant.',
        ),
      printed: printed(
        'The part as the key prints it: "1 a)", or "a)" in a document written with items',
      ),
      span: partSchema.shape.span,
      marks: partSchema.shape.marks,
      prompt: textRoot,
      work: z.array(workField),
      page_break: z.array(variant),
    },
    given,
    /** The document's own fields after defaults; `schema` is implied by the IR version. */
    meta: z
      .strictObject(documentFields)
      .omit({ schema: true })
      .extend({
        lang: languageTag,
        publish: z.array(variant),
        default_variant: z.enum(["write", "compact"]),
        lead: textRoot.optional(),
        given: given.optional(),
        shorthand: z
          .boolean()
          .describe(
            "Whether the document was written with items: its problem has no header, and a part is referred to as b) rather than 1 b).",
          ),
      }),
  };
}

/** The document around a form's items. */
function documentOf<
  Form extends "full" | "student",
  Meta extends z.ZodType,
  Given extends z.ZodType,
  Item extends z.ZodType,
>(
  form: Form,
  { meta, given }: { meta: Meta; given: Given },
  item: Item,
  description: string,
) {
  const problem = z.strictObject({
    id,
    number: z.int().min(1),
    printed: printed(
      'The problem as its header prints it: "Problem 1". Absent in a document written with items, whose problem has no header',
    ).optional(),
    title: plain.optional(),
    source: plain.optional(),
    columns: problemSchema.shape.columns,
    given: given.optional(),
    items: z.array(item).min(1),
  });
  return z
    .strictObject({
      ir: z.literal(IR_VERSION),
      form: z.literal(form),
      slug: z.string().min(1),
      meta,
      labels: z
        .record(z.string(), z.string())
        .describe(
          "The fixed strings of the document's language, by dotted locale key (page, variant.solution, note.rule, …) from locales/<lang>.yaml, and subject: the subject's name in that language. Not every string is printed: some, such as gap, are only used in alt text.",
        ),
      problems: z.array(problem).min(1),
    })
    .describe(description);
}

const full = blocksOf(fullNodes, "", {
  entryAnswer: {
    correct: z
      .boolean()
      .describe("Whether the option is correct, or the statement true."),
  },
  promptAnswer: {
    match: candidateLabel.describe(
      "The label of the candidate that belongs to the prompt.",
    ),
  },
});

/** A block of a worked solution: never numbered, never referenced. */
const solutionItem = z.discriminatedUnion("type", [
  full.textItem,
  full.headingItem,
  z.strictObject(full.figureFields),
  z.strictObject(full.plotFields),
  full.solutionFiguresItem,
  z.strictObject(full.tableFields),
  z.strictObject(full.noteFields),
  z.strictObject(full.listingFields),
]);

/** A part: an item, or one beside a side block's figure. */
const part = z
  .strictObject({
    ...full.partFields,
    solution: z
      .array(solutionItem)
      .min(1)
      .optional()
      .describe("A text solution is one text block."),
    result: fullNodes.inlineRoot.optional(),
    answer: answer.optional(),
    hints: z.array(fullNodes.textRoot).optional(),
    mistakes: z.array(fullNodes.textRoot).optional(),
  })
  .meta({ id: "part" });

/** The full IR: what the normaliser writes to `build/<slug>/ir.json`, with every answer. */
export const irSchema = documentOf(
  "full",
  full,
  z.discriminatedUnion("type", [
    full.textItem,
    full.headingItem,
    full.breakItem,
    part,
    full.figureItem,
    full.plotItem,
    full.figuresItem,
    full.sideItem(part),
    full.tableItem,
    full.noteItem,
    full.wordbankItem,
    full.listingItem,
  ]),
  "The intermediate representation of a Sheetsmith document, with every answer (form full): the normaliser's output, and the input of the solution and key variants.",
);

const student = blocksOf(studentNodes, "student_", {
  entryAnswer: {},
  promptAnswer: {},
});
const studentPart = z
  .strictObject(student.partFields)
  .meta({ id: "student_part" });

/** The student form: the input of `write` and `compact`, without any answer (E-07). */
export const studentIrSchema = documentOf(
  "student",
  // Named values and the free data for other tools are not rendered, so a student variant does not receive them.
  { ...student, meta: student.meta.omit({ params: true, meta: true }) },
  z.discriminatedUnion("type", [
    student.textItem,
    student.headingItem,
    student.breakItem,
    studentPart,
    student.figureItem,
    student.plotItem,
    student.figuresItem,
    student.sideItem(studentPart),
    student.tableItem,
    student.noteItem,
    student.wordbankItem,
    student.listingItem,
  ]),
  "The intermediate representation as the write and compact variants receive it (form student): no solution, result, answer, hints or mistakes, gaps without their answer, no \\gap in math, no params and no free meta data.",
);

/** Either form, as `schema/ir.v1.json` describes every IR file a build writes. */
export const irFileSchema = z
  .discriminatedUnion("form", [irSchema, studentIrSchema])
  .describe(
    "The intermediate representation of a Sheetsmith document: the full form, or the student form without answers.",
  );

export type Ir = z.output<typeof irSchema>;
export type StudentIr = z.output<typeof studentIrSchema>;
export type IrProblem = Ir["problems"][number];
export type IrItem = IrProblem["items"][number];
export type IrPart = Extract<IrItem, { type: "part" }>;
export type IrSolutionItem = z.output<typeof solutionItem>;
export type IrWorkField = IrPart["work"][number];
export type IrTable = Extract<IrItem, { type: "table" }>;
/** What the canvas of a part's work shows. */
export type IrCanvas = Extract<IrWorkField, { type: "canvas" }>["canvas"];
/** The table of a part's work. */
export type IrWorkTable = Extract<IrWorkField, { type: "table" }>;
export type IrCell = IrTable["rows"][number][number];
/** A numbered figure of either kind: an image file or a plot. */
export type IrFigure = Extract<IrItem, { type: "figure" | "plot" }>;
export type IrPlot = Extract<IrItem, { type: "plot" }>;
export type IrSide = Extract<IrItem, { type: "side" }>;
export type IrSideItem = IrSide["items"][number];
export type IrNote = Extract<IrItem, { type: "note" }>;
export type IrWordbank = Extract<IrItem, { type: "wordbank" }>;
export type IrMeta = Ir["meta"];
