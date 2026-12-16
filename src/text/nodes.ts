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
 * Inline math: raw LaTeX without its `$` delimiters. Slice B2 adds the gap resolution of math (`tex_blank`,
 * `gaps`), slice B1 the formula lint.
 */
const mathNode = z.strictObject({
  type: z.literal("math"),
  tex: z.string().min(1),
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

/** `[@id]`. Slice B3 resolves the target and adds its `kind` and printed `label`. */
const refNode = z.strictObject({
  type: z.literal("ref"),
  target: z.string().min(1),
});

/** Nodes that hold other inline nodes. Getters let the schemas refer to the union that contains them. */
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

/** The address of a link: https, without whitespace or angle brackets. */
export const httpsUrl = /^https:\/\/[^\s<>]+$/;

/** `[text](https://…)`; its text holds no link, reference or gap. */
const linkNode = z.strictObject({
  type: z.literal("link"),
  url: z.string().regex(httpsUrl),
  get children() {
    return inlines;
  },
});

export const inlineNode = z
  .discriminatedUnion("type", [
    textNode,
    strongNode,
    emphNode,
    codeNode,
    mathNode,
    gapNode,
    refNode,
    linkNode,
  ])
  .meta({ id: "inline" });

const inlines: z.ZodArray<typeof inlineNode> = z
  .array(inlineNode)
  .min(1)
  .meta({ id: "inlines" });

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

/** Display math: raw LaTeX without its `$$` delimiters. */
const mathDisplayNode = z.strictObject({
  type: z.literal("math_display"),
  tex: z.string().min(1),
});

export const blockNode = z.discriminatedUnion("type", [
  paragraphNode,
  listNode,
  mathDisplayNode,
]);

/** A value of the text class `text`: paragraphs, lists and display math. */
export const textRoot = z
  .strictObject({
    type: z.literal("root"),
    children: z.array(blockNode).min(1),
  })
  .meta({ id: "text" });

/** A value of the text class `inline`: the content of one paragraph. */
export const inlineRoot = z
  .strictObject({ type: z.literal("root"), children: inlines })
  .meta({ id: "inline_text" });

export type InlineNode = z.output<typeof inlineNode>;
export type BlockNode = z.output<typeof blockNode>;
export type TextRoot = z.output<typeof textRoot>;
export type InlineRoot = z.output<typeof inlineRoot>;
export type GapWidth = z.output<typeof gapWidth>;
