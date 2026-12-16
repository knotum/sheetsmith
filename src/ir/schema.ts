/**
 * The intermediate representation (spec: _IR v1_): what the normaliser writes to `build/<slug>/ir.json` and the only
 * thing Typst reads (E-02). `schema/ir.v1.json` is generated from this schema (`pnpm schema`), and every fixture's
 * IR must validate against that file.
 *
 * The IR is the document after every decision the normaliser takes: the `items` shorthand is expanded, defaults
 * are applied, problems and figures are numbered, parts carry their label, every text field is its AST
 * (`src/text/nodes.ts`), and a value that the author may write in two forms has one (`work` and `solution` are
 * always lists, `break: []` lists every variant). Optional fields the author left out and that have no default are
 * absent rather than `null`. The values that the IR keeps as written reuse the document schema's definitions, so a
 * rule such as "lengths are mm or cm" has one source.
 *
 * Not a stable public interface before the web phase; slices B1-B3 add the gap resolution of math and the kind and
 * label of references.
 */
import { z } from "zod";

import { answer, figureShape } from "../schema/items.ts";
import { documentFields } from "../schema/document.ts";
import { boxHeight, FIELD_LABEL, lineCount } from "../schema/fields.ts";
import { languageTag, variant } from "../schema/shared.ts";
import { id, plain } from "../schema/values.ts";
import { inlineRoot, textRoot } from "../text/nodes.ts";

/** The version of the IR; Typst checks it before reading anything else. */
export const IR_VERSION = 1;

const label = inlineRoot.optional().describe(FIELD_LABEL);

const workField = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("lines"), lines: lineCount, label }),
  z.strictObject({ type: z.literal("box"), box: boxHeight, label }),
]);

/** A figure as the renderer reads it; `src` is relative to the content root (to the file's folder for a lone file). */
const figureFields = {
  type: z.literal("figure"),
  src: figureShape.src.describe(
    "The image file, relative to the content root (for a document checked on its own: to its folder).",
  ),
  alt: figureShape.alt,
  caption: inlineRoot.optional().describe("The caption below the figure."),
  width: figureShape.width,
  styled: figureShape.styled,
  source: figureShape.source,
  license: figureShape.license,
};

const textItem = z.strictObject({ type: z.literal("text"), content: textRoot });
const headingItem = z.strictObject({
  type: z.literal("heading"),
  content: inlineRoot,
});

/** A block of a worked solution: never numbered, never referenced. */
const solutionItem = z.discriminatedUnion("type", [
  textItem,
  headingItem,
  z.strictObject(figureFields),
]);

const part = z.strictObject({
  type: z.literal("part"),
  id,
  label: z
    .string()
    .regex(/^[a-z]+$/)
    .describe("a, b, c, … in the order of the problem's parts."),
  prompt: textRoot,
  work: z.array(workField),
  solution: z
    .array(solutionItem)
    .min(1)
    .optional()
    .describe("A text solution is one text block."),
  result: inlineRoot.optional(),
  answer: answer.optional(),
  hints: z.array(textRoot).optional(),
  mistakes: z.array(textRoot).optional(),
  page_break: z.array(variant),
});

const item = z.discriminatedUnion("type", [
  textItem,
  headingItem,
  z.strictObject({
    type: z.literal("break"),
    variants: z
      .array(variant)
      .min(1)
      .describe("The variants that break here; break: [] lists all four."),
  }),
  part,
  z.strictObject({
    ...figureFields,
    id: id.optional(),
    number: z
      .int()
      .min(1)
      .describe("Figures are numbered in document order, from 1."),
  }),
]);

const given = z.array(z.strictObject({ label: inlineRoot, value: inlineRoot }));

const problem = z.strictObject({
  id,
  number: z.int().min(1),
  title: plain.optional(),
  source: plain.optional(),
  given: given.optional(),
  items: z.array(item).min(1),
});

/** The document's own fields after defaults; `schema` is implied by the IR version. */
const meta = z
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
  });

export const irSchema = z
  .strictObject({
    ir: z.literal(IR_VERSION),
    slug: z.string().min(1),
    meta,
    labels: z
      .record(z.string(), z.string())
      .describe(
        "The locale strings the document uses, by key. Filled from locales/ from slice A5 on.",
      ),
    problems: z.array(problem).min(1),
  })
  .describe("The intermediate representation of a Sheetsmith document.");

export type Ir = z.output<typeof irSchema>;
export type IrProblem = Ir["problems"][number];
export type IrItem = IrProblem["items"][number];
export type IrPart = Extract<IrItem, { type: "part" }>;
export type IrSolutionItem = z.output<typeof solutionItem>;
export type IrWorkField = z.output<typeof workField>;
export type IrMeta = Ir["meta"];
