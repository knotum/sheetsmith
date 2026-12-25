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

import { idPattern } from "../schema/shared.ts";
import { length } from "../schema/values.ts";

/** The size classes of a gap (spec: _Gaps_, "Sizes"); `m` is the default. */
export const gapWidthClasses = ["s", "m", "l", "line"] as const;
export const DEFAULT_GAP_WIDTH = "m";

export const gapWidth = z
  .union([z.enum(gapWidthClasses), length])
  .describe(
    "s (25 mm), m (45 mm), l (80 mm), line (the rest of the line), or a length such as 30mm.",
  );

/**
 * The width of a math gap: the classes and lengths of a text gap, except `line`, which is the rest of a text line
 * and has no meaning inside a formula.
 */
export const mathGapWidth = z
  .union([z.enum(["s", "m", "l"]), length])
  .describe(
    "s (25 mm), m (45 mm), l (80 mm) or a length such as 30mm; never smaller than the theme's field.gap-math-min.",
  );

/**
 * The part or problem a gap belongs to (spec: _Gaps_, "Ownership"): the nearest preceding part of the same problem
 * in document order, or the problem for a gap before its first part. The key lists a gap's answer under its owner.
 */
const gapOwner = z
  .string()
  .regex(idPattern)
  .describe(
    "The id of the part the gap belongs to, or of its problem for a gap before the problem's first part.",
  );

/** Literal text; never empty (the parser merges neighbours and drops empty runs). */
const textNode = z.strictObject({
  type: z.literal("text"),
  value: z.string().min(1),
});

/**
 * The names of a math gap command, `\gap{…}` or `\gap[…]{…}`, and of the command that marks a resolved gap's
 * answer, `\gapanswer{…}` (spec: _Gaps_, "Resolution"). The normaliser resolves every `\gap` (`src/math/gaps.ts`),
 * so none reaches Typst in any form; `\gapanswer` holds an answer, so it is in no student form.
 */
const GAP_COMMAND = "gap";
const ANSWER_COMMAND = "gap(?:answer)?";

/**
 * A LaTeX string without the control word `command` (a regular expression source for its name). The string is read
 * token by token as LaTeX reads it: a character, a control symbol (`\\`, `\{`, …) or a whole control word, so the
 * letters after a line break (`\\gap`) are no command, as for the normaliser (`controlWord` in `src/math/latex.ts`).
 */
const without = (command: string, description: string) =>
  z
    .string()
    .regex(
      new RegExp(
        String.raw`^(?:[^\\]|\\[^A-Za-z]|\\(?!(?:${command})(?![A-Za-z]))[A-Za-z]+(?![A-Za-z]))+$`,
      ),
    )
    .describe(description);

/**
 * The LaTeX of a formula without its delimiters, as the normaliser leaves it (`src/math/`): linted with KaTeX
 * strict, `µ` and `μ` written as `\mu`, `\num{…}` resolved for the document's language, and each math gap written
 * as its answer in `\gapanswer{…}`. The renderer sets it with mitex and uses it, with each `\gapanswer{…}` as `{…}`,
 * as the equation's alt text.
 */
const tex = without(
  GAP_COMMAND,
  "The formula's LaTeX, normalised and linted: µ as \\mu, \\num{…} resolved, each gap's answer as \\gapanswer{…}. In the solution and key variants the equation's alt text is this LaTeX with each \\gapanswer{…} written as {…}.",
);

/** The formula with each gap as its slot, `\gapslot{n}` for the gap at index n - 1 of `gaps`. */
const texBlank = without(
  ANSWER_COMMAND,
  "The formula with each gap replaced by \\gapslot{n}, n counting the gaps from 1. In the write and compact variants the equation's alt text is this LaTeX with each slot replaced by the gap label of the document's language, such as [blank].",
);

/** One gap of a formula: its answer (LaTeX), its width, its owner. */
const mathGap = z.strictObject({
  answer: z
    .string()
    .min(1)
    .describe(
      "The answer's LaTeX, as the solution prints it and the key lists it.",
    ),
  width: mathGapWidth,
  owner: gapOwner,
});

/** A gap of a formula as a student variant receives it: its size only. */
const studentMathGap = z.strictObject({ width: mathGapWidth });

/**
 * `tex_blank` and `gaps` come together or not at all. The normaliser and the projection build one shape each, so the
 * rule is stated where other readers meet it: in the JSON Schema (`schema/ir.v1.json`), as `meta`.
 */
const BOTH_OR_NEITHER = {
  dependentRequired: { tex_blank: ["gaps"], gaps: ["tex_blank"] },
};

/** The fields of a formula, inline or on its own line; one with gaps also has its blank form and its gaps. */
const mathFields = {
  tex,
  tex_blank: texBlank.optional(),
  gaps: z.array(mathGap).min(1).optional(),
};

/** Inline math. */
const mathNode = z
  .strictObject({ type: z.literal("math"), ...mathFields })
  .meta(BOTH_OR_NEITHER);

/**
 * The student form of a formula (spec: _Gaps_, "Student variants receive only `tex_blank`"): `tex` for a formula
 * without gaps, which never holds `\gap` or `\gapanswer`, or `tex_blank` and the gaps' widths for one with gaps. A
 * JSON Schema rule rather than a refinement, so `schema/ir.v1.json` states it as well.
 */
const STUDENT_FORMS = {
  oneOf: [{ required: ["tex"] }, { required: ["tex_blank", "gaps"] }],
  dependentRequired: BOTH_OR_NEITHER.dependentRequired,
};

const studentTex = without(
  ANSWER_COMMAND,
  "The formula's LaTeX, without a gap: a formula with gaps has tex_blank instead.",
);

const studentMathFields = {
  tex: studentTex.optional(),
  tex_blank: texBlank.optional(),
  gaps: z.array(studentMathGap).min(1).optional(),
};

const studentMathNode = z
  .strictObject({ type: z.literal("math"), ...studentMathFields })
  .meta(STUDENT_FORMS);

const codeNode = z.strictObject({
  type: z.literal("code"),
  value: z.string().min(1),
});

/** `{{answer}}`: the answer as literal text, trimmed; `width` resolved to its default; its owner. */
const gapNode = z.strictObject({
  type: z.literal("gap"),
  answer: z.string().min(1),
  width: gapWidth,
  owner: gapOwner,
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

/** What a reference may point to (spec: _Ids and references_); a note or a code listing is none of them. */
export const referenceKinds = ["problem", "part", "figure", "table"] as const;

/**
 * `[@id]`, resolved by the normaliser (`src/ir/references.ts`): the target's id, its kind, and the reference as
 * printed. `printed` is part of the IR, so every variant and every later reader prints the same; it holds no answer,
 * so the student form keeps it unchanged. It equals the `printed` its target carries. Both forms share it, and with
 * it one definition (`ref`) in the generated JSON Schema.
 */
const refNode = z
  .strictObject({
    type: z.literal("ref"),
    target: z
      .string()
      .regex(idPattern)
      .describe("The id of the problem, part, figure or table referred to."),
    kind: z.enum(referenceKinds),
    printed: z
      .string()
      .min(1)
      .describe(
        'The reference as printed, the same in every variant and the same as its target\'s printed: "Problem 1", "1 b)" ("b)" in a document written with items), "Figure 2", "Table 1"; a no-break space joins its words.',
      ),
  })
  .meta({ id: "ref" });

/** An https address without whitespace or angle brackets: the address of a link. */
export const httpsUrl = /^https:\/\/[^\s<>]+$/;

/** Display math: its LaTeX without the `$$` delimiters, with the fields of inline math. */
const mathDisplayNode = z
  .strictObject({ type: z.literal("math_display"), ...mathFields })
  .meta(BOTH_OR_NEITHER);

const studentMathDisplayNode = z
  .strictObject({ type: z.literal("math_display"), ...studentMathFields })
  .meta(STUDENT_FORMS);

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

/** The nodes of the student form: gaps without answers, formulas with gaps as their blank form. */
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
export type MathGapWidth = z.output<typeof mathGapWidth>;
export type MathGap = z.output<typeof mathGap>;
/** What the normaliser writes for a formula beside its `type`. */
export type MathFields = Omit<Extract<InlineNode, { type: "math" }>, "type">;
/** What the normaliser writes for a reference beside its `type` and `target`. */
export type ResolvedReference = Omit<
  Extract<InlineNode, { type: "ref" }>,
  "type" | "target"
>;
