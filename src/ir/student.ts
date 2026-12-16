/**
 * The student form of the IR (E-07, _Rules of the arc_: no answer in a student variant): what `write` and
 * `compact` receive in place of the full IR. It drops every part's `solution`, `result`, `answer`, `hints` and
 * `mistakes`, and every text gap's answer (`{{…}}`), wherever a gap may sit. Typst therefore never holds an answer
 * while it renders a student variant, and no template code decides whether one is printed.
 *
 * A math gap (`\gap{…}`) keeps its answer inside the formula's `tex`, and blanking it is slice B2's (`tex_blank`).
 * Until then a formula with `\gap` has no student form: the student schema's math nodes reject it, so the projection
 * throws rather than pass the answer on. The build refuses math before it projects (`render/not-implemented`, until
 * slice B1), so an author never meets this error; B1 must keep refusing a formula with `\gap` until B2 lands.
 *
 * The projection is typed against the student schema, and its result is parsed with that closed schema before it
 * is written, so a key that a later slice adds to the full IR fails here instead of reaching a student PDF. The
 * document fields (`meta`) are copied key by key for the same reason: the student schema lists them itself.
 */
import type { InlineNode, InlineRoot, TextRoot } from "../text/nodes.ts";
import {
  studentIrSchema,
  type Ir,
  type IrItem,
  type IrMeta,
  type StudentIr,
} from "./schema.ts";

type StudentProblem = StudentIr["problems"][number];
type StudentItem = StudentProblem["items"][number];
type StudentText = StudentProblem["items"][number] & { type: "text" };
type StudentInlineRoot = (StudentItem & { type: "heading" })["content"];
type StudentInline = StudentInlineRoot["children"][number];
type StudentTextRoot = StudentText["content"];

/**
 * The document fields a student variant receives as they are, by name: a field that a later slice adds to the
 * document stays out of the student form until it is listed here. `lead` and `given` are projected; the free
 * `meta` data for other tools is left out, since rendering ignores it.
 */
const PLAIN_META_KEYS = [
  "kind",
  "lang",
  "title",
  "subject",
  "level",
  "topic",
  "unit",
  "difficulty",
  "duration",
  "tags",
  "authors",
  "license",
  "publish",
  "default_variant",
  "header_fields",
  "params",
  "shorthand",
] as const satisfies readonly (keyof IrMeta)[];

/**
 * The student form of `ir`.
 *
 * @throws {Error} when the result is not a valid student IR: a bug, or a formula with `\gap` before slice B2
 */
export function studentIr(ir: Ir): StudentIr {
  const { meta } = ir;
  const { lead, given } = meta;
  const projected: StudentIr = {
    ir: ir.ir,
    form: "student",
    slug: ir.slug,
    meta: {
      ...pick(meta, PLAIN_META_KEYS),
      ...(lead === undefined ? {} : { lead: text(lead) }),
      ...(given === undefined ? {} : { given: givenOf(given) }),
    },
    labels: ir.labels,
    problems: ir.problems.map((problem) => {
      const { given: problemGiven, items, ...fields } = problem;
      return {
        ...fields,
        ...(problemGiven === undefined ? {} : { given: givenOf(problemGiven) }),
        items: items.map(item),
      };
    }),
  };
  // Closed objects: a key the projection does not know is an error, not a leak.
  return studentIrSchema.parse(projected);
}

/** The keys `keys` of `source` that are set. */
function pick<Source extends object, Key extends keyof Source>(
  source: Source,
  keys: readonly Key[],
): Pick<Source, Key> {
  const picked: Partial<Pick<Source, Key>> = {};
  for (const key of keys) {
    if (source[key] !== undefined) picked[key] = source[key];
  }
  return picked as Pick<Source, Key>;
}

function item(entry: IrItem): StudentItem {
  switch (entry.type) {
    case "text":
      return { type: "text", content: text(entry.content) };
    case "heading":
      return { type: "heading", content: inline(entry.content) };
    case "break":
      return entry;
    case "figure": {
      const { caption, ...figure } = entry;
      return {
        ...figure,
        ...(caption === undefined ? {} : { caption: inline(caption) }),
      };
    }
    case "part": {
      // The answer keys are left behind by naming only what a student may see.
      const { type, id, label, prompt, work, page_break } = entry;
      return {
        type,
        id,
        label,
        prompt: text(prompt),
        work: work.map(({ label: fieldLabel, ...field }) => ({
          ...field,
          ...(fieldLabel === undefined ? {} : { label: inline(fieldLabel) }),
        })),
        page_break,
      };
    }
  }
}

function givenOf(
  given: readonly { label: InlineRoot; value: InlineRoot }[],
): { label: StudentInlineRoot; value: StudentInlineRoot }[] {
  return given.map(({ label, value }) => ({
    label: inline(label),
    value: inline(value),
  }));
}

function text(root: TextRoot): StudentTextRoot {
  return {
    type: "root",
    children: root.children.map((block) => {
      switch (block.type) {
        case "paragraph":
          return { type: "paragraph", children: inlines(block.children) };
        case "list":
          return { ...block, items: block.items.map(inlines) };
        case "math_display":
          return block;
      }
    }),
  };
}

function inline(root: InlineRoot): StudentInlineRoot {
  return { type: "root", children: inlines(root.children) };
}

function inlines(
  nodes: readonly InlineNode[],
): [StudentInline, ...StudentInline[]] {
  return nodes.map(node) as [StudentInline, ...StudentInline[]];
}

/** A gap keeps only its size; every node that holds inline nodes is projected through. */
function node(entry: InlineNode): StudentInline {
  switch (entry.type) {
    case "gap":
      return { type: "gap", width: entry.width };
    case "strong":
    case "emph":
      return { type: entry.type, children: inlines(entry.children) };
    case "link":
      return { ...entry, children: inlines(entry.children) };
    case "text":
    case "code":
    case "math":
    case "ref":
      return entry;
  }
}
