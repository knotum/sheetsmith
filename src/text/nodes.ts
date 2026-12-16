/**
 * The nodes of a parsed text value (spec: _IR v1_, _Grammar (closed)_), declared once as zod schemas: the parser's
 * types are inferred from them and `schema/ir.v1.json` is generated from them, so the parser, the IR schema and
 * the renderer read one vocabulary.
 *
 * A value of the class `text` is a root of blocks (`paragraph`, `list`, `math_display`); a value of the class
 * `inline` is a root of inline nodes, since it is one paragraph by definition (a caption, a result, a heading).
 * Both have `type: "root"`; which one a field holds follows from the field.
 */
import { z } from "zod";

import { MATH_GAP } from "../math/latex.ts";
import { length } from "../schema/values.ts";

/** The size classes of a gap (spec: _Gaps_, "Sizes"); `m` is the default. */
export const gapWidthClasses = ["s", "m", "l", "line"] as const;
export const DEFAULT_GAP_WIDTH = "m";

export const gapWidth = z
  .union([z.enum(gapWidthClasses), length])
  .describe(
    "s (25 mm), m (45 mm), l (80 mm), line (the rest of the line), or a length such as 30mm.",
  );

/** Literal text; never empty (the parser merges neighbours and drops empty runs). */
const textNode = z.strictObject({
  type: z.literal("text"),
  value: z.string().min(1),
});

/**
 * The LaTeX of a formula without its delimiters, as the normaliser leaves it (`src/math/`): linted with KaTeX
 * strict, `µ` and `μ` written as `\mu`, `\num{…}` resolved for the document's language. The renderer sets it with
 * mitex and uses it as the equation's alt text.
 */
const tex = z
  .string()
  .min(1)
  .describe(
    "The formula's LaTeX, normalised and linted: µ as \\mu, \\num{…} resolved; also the equation's alt text.",
  );

/** Inline math. Slice B2 adds the gap resolution of math (`tex_blank`, `gaps`). */
const mathNode = z.strictObject({
  type: z.literal("math"),
  tex,
});

/**
 * Math as a student variant may receive it: without a `\gap` command, since `\gap{…}` holds its answer in the
 * formula (spec: _Gaps_, "Resolution"). Until slice B2 writes `tex_blank`, a formula with a gap has no student form:
 * the projection fails on it (`src/ir/student.ts`), and the build refuses such a formula before it projects
 * (`render/not-implemented`). A JSON Schema pattern rather than a refinement, so `schema/ir.v1.json` states the rule
 * as well.
 */
const studentTex = z
  .string()
  .regex(new RegExp(String.raw`^(?![\s\S]*${MATH_GAP.source})[\s\S]+$`))
  .describe(
    "Raw LaTeX without a \\gap command: a student form holds no gap answer.",
  );

const studentMathNode = z.strictObject({
  type: z.literal("math"),
  tex: studentTex,
});

const codeNode = z.strictObject({
  type: z.literal("code"),
  value: z.string().min(1),
});

/** `{{answer}}`: the answer as literal text, trimmed; `width` resolved to its default. */
const gapNode = z.strictObject({
  type: z.literal("gap"),
  answer: z.string().min(1),
  width: gapWidth,
});

/**
 * A gap as a student variant receives it (E-07): its size only. The normaliser resolves every gap, and the CLI hands
 * `write` and `compact` a projection of the IR without answers (`src/ir/student.ts`), so no template decides
 * whether an answer is printed: a student variant's data holds none.
 */
const studentGapNode = z.strictObject({
  type: z.literal("gap"),
  width: gapWidth,
});

/** `[@id]`. Slice B3 resolves the target and adds its `kind` and printed `label`. */
const refNode = z.strictObject({
  type: z.literal("ref"),
  target: z.string().min(1),
});

/** An https address without whitespace or angle brackets: the address of a link. */
export const httpsUrl = /^https:\/\/[^\s<>]+$/;

/** Display math: its LaTeX without the `$$` delimiters. */
const mathDisplayNode = z.strictObject({
  type: z.literal("math_display"),
  tex,
});

const studentMathDisplayNode = z.strictObject({
  type: z.literal("math_display"),
  tex: studentTex,
});

/**
 * The node schemas of one form of the IR, which differ only in the nodes that may hold a gap's answer: the full
 * form (`ir.json`) and the student form of `write` and `compact`. `prefix` keeps the ids of the two forms' shared
 * definitions apart in the generated JSON Schema. Nodes that hold other inline nodes refer to the union that
 * contains them through getters.
 */
function textNodes<
  Gap extends typeof gapNode | typeof studentGapNode,
  Math extends typeof mathNode | typeof studentMathNode,
  MathDisplay extends typeof mathDisplayNode | typeof studentMathDisplayNode,
>(
  /** The nodes in which the two forms differ: those that may hold a gap's answer. */
  {
    gap,
    math,
    mathDisplay,
  }: { gap: Gap; math: Math; mathDisplay: MathDisplay },
  prefix: string,
) {
  const strongNode = z.strictObject({
    type: z.literal("strong"),
    get children() {
      return inlines;
    },
  });

  const emphNode = z.strictObject({
    type: z.literal("emph"),
    get children() {
      return inlines;
    },
  });

  /** `[text](https://…)`; its text holds no link, reference or gap. */
  const linkNode = z.strictObject({
    type: z.literal("link"),
    url: z.string().regex(httpsUrl),
    get children() {
      return inlines;
    },
  });

  const inlineNode = z
    .discriminatedUnion("type", [
      textNode,
      strongNode,
      emphNode,
      codeNode,
      math,
      gap,
      refNode,
      linkNode,
    ])
    .meta({ id: `${prefix}inline` });

  const inlines: z.ZodArray<typeof inlineNode> = z
    .array(inlineNode)
    .min(1)
    .meta({ id: `${prefix}inlines` });

  const paragraphNode = z.strictObject({
    type: z.literal("paragraph"),
    children: inlines,
  });

  /** A flat list; each item is inline content. */
  const listNode = z.strictObject({
    type: z.literal("list"),
    ordered: z.boolean(),
    items: z.array(inlines).min(1),
  });

  const blockNode = z.discriminatedUnion("type", [
    paragraphNode,
    listNode,
    mathDisplay,
  ]);

  return {
    inlineNode,
    blockNode,
    /** A value of the text class `text`: paragraphs, lists and display math. */
    textRoot: z
      .strictObject({
        type: z.literal("root"),
        children: z.array(blockNode).min(1),
      })
      .meta({ id: `${prefix}text` }),
    /** A value of the text class `inline`: the content of one paragraph. */
    inlineRoot: z
      .strictObject({ type: z.literal("root"), children: inlines })
      .meta({ id: `${prefix}inline_text` }),
  };
}

/** The nodes of the full IR, as the parser writes them. */
export const fullNodes = textNodes(
  { gap: gapNode, math: mathNode, mathDisplay: mathDisplayNode },
  "",
);

/** The nodes of the student form: gaps without answers, math without `\gap`. */
export const studentNodes = textNodes(
  {
    gap: studentGapNode,
    math: studentMathNode,
    mathDisplay: studentMathDisplayNode,
  },
  "student_",
);

export const { inlineNode, blockNode, textRoot, inlineRoot } = fullNodes;

export type InlineNode = z.output<typeof inlineNode>;
export type BlockNode = z.output<typeof blockNode>;
export type TextRoot = z.output<typeof textRoot>;
export type InlineRoot = z.output<typeof inlineRoot>;
export type GapWidth = z.output<typeof gapWidth>;
