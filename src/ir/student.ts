/**
 * The student form of the IR (E-07, _Rules of the arc_: no answer in a student variant): what `write` and
 * `compact` receive in place of the full IR. It drops every part's `solution`, `result`, `answer`, `hints` and
 * `mistakes`, the `correct` of every option and statement, the `match` of every prompt to match, every text gap's answer (`{{…}}`) and owner, wherever a gap may sit, and of a formula with gaps its
 * `tex`, which holds the answers: such a formula keeps only `tex_blank` and its gaps' widths (spec: _Gaps_, "Student
 * variants receive only `tex_blank`"). Typst therefore never holds an answer while it renders a student variant, and
 * no template code decides whether one is printed.
 *
 * Figure rows and side blocks (slice B5) are projected like the items they hold: a figure's caption like any inline
 * text, and a part beside a side block's figure like every part, so it keeps no answer either.
 *
 * The projection is typed against the student schema, and its result is parsed with that closed schema before it
 * is written, so a key that a later slice adds to the full IR fails here instead of reaching a student PDF. The
 * document fields (`meta`) are copied key by key for the same reason: the student schema lists them itself.
 */
import type {
  InlineNode,
  InlineRoot,
  MathFields,
  TextRoot,
} from "../text/nodes.ts";
import {
  studentIrSchema,
  type Ir,
  type IrCanvas,
  type IrCell,
  type IrFigure,
  type IrItem,
  type IrMeta,
  type IrPart,
  type IrPlot,
  type IrSideItem,
  type IrWorkField,
  type StudentIr,
} from "./schema.ts";

type StudentProblem = StudentIr["problems"][number];
type StudentItem = StudentProblem["items"][number];
type StudentFigure = StudentItem & { type: "figure" | "plot" };
type StudentSideItem = (StudentItem & { type: "side" })["items"][number];
type StudentField = (StudentItem & { type: "part" })["work"][number];
type StudentCanvas = (StudentField & { type: "canvas" })["canvas"];
type PlotDrawing = Pick<IrPlot, "x" | "y" | "lines" | "points">;
type StudentText = StudentProblem["items"][number] & { type: "text" };
type StudentInlineRoot = (StudentItem & { type: "heading" })["content"];
type StudentCell = (StudentItem & { type: "table" })["rows"][number][number];
type StudentInline = StudentInlineRoot["children"][number];
type StudentTextRoot = StudentText["content"];

/**
 * The document fields a student variant receives as they are, by name: a field that a later slice adds to the
 * document stays out of the student form until it is listed here. `lead` and `given` are projected; `params` and the
 * free `meta` data for other tools are left out, since rendering ignores them and their values can give an answer away.
 */
const PLAIN_META_KEYS = [
  "kind",
  "lang",
  "title",
  "subject",
  "level",
  "eyebrow",
  "source",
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
  "shorthand",
] as const satisfies readonly (keyof IrMeta)[];

/**
 * The student form of `ir`.
 *
 * @throws {Error} when the result is not a valid student IR: a bug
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
    case "heading":
    case "part":
      return sideItem(entry);
    case "break":
      return entry;
    case "figure":
    case "plot":
      return figure(entry);
    case "figures":
      return { type: "figures", figures: entry.figures.map(figure) };
    case "side": {
      const { figure: sideFigure, items, ...side } = entry;
      return {
        ...side,
        figure: figure(sideFigure),
        items: items.map(sideItem),
      };
    }
    case "table": {
      // Every cell is projected like any inline text: a gap cell keeps its width, never its answer.
      const { head, rows, caption, ...table } = entry;
      return {
        ...table,
        head: head.map(inline),
        rows: rows.map((row) => row.map(cell)),
        ...(caption === undefined ? {} : { caption: inline(caption) }),
      };
    }
    case "note": {
      const { title, text: content, ...note } = entry;
      return {
        ...note,
        ...(title === undefined ? {} : { title: inline(title) }),
        text: text(content),
      };
    }
    case "wordbank":
      // Its entries are the worksheet's own, in an order that says nothing about the answers.
      return { type: "wordbank", words: entry.words.map(inline) };
    case "code": {
      // A listing of the worksheet itself, its keys by name: one in a solution stays behind with its part's.
      const { caption } = entry;
      return {
        ...pick(entry, ["type", "id", "language", "body", "numbers"]),
        ...(caption === undefined ? {} : { caption: inline(caption) }),
      };
    }
  }
}

/** A text, a heading or a part: what a problem and a side block's column hold alike. */
function sideItem(entry: IrSideItem): StudentSideItem {
  switch (entry.type) {
    case "text":
      return { type: "text", content: text(entry.content) };
    case "heading":
      return { type: "heading", content: inline(entry.content) };
    case "part":
      return part(entry);
  }
}

function figure(entry: IrFigure): StudentFigure {
  if (entry.type === "plot") return plot(entry);
  const { caption, ...fields } = entry;
  return {
    ...fields,
    ...(caption === undefined ? {} : { caption: inline(caption) }),
  };
}

/** A plot of the worksheet itself: its keys by name, so one that a later change adds stays out until listed here. */
function plot(entry: IrPlot): StudentFigure {
  const { caption } = entry;
  return {
    ...pick(entry, ["type", "alt", "width", "id", "number", "printed"]),
    ...(caption === undefined ? {} : { caption: inline(caption) }),
    ...drawing(entry),
  };
}

/** What a canvas shows, its keys by name too: the solution's drawing is no part of the field. */
function canvas(entry: IrCanvas): StudentCanvas {
  return entry.type === "plot"
    ? { ...pick(entry, ["type", "alt", "width"]), ...drawing(entry) }
    : pick(entry, [
        ...(["type", "src", "alt", "height"] as const),
        ...(["styled", "source", "license"] as const),
      ]);
}

/** The axes, lines and points of a plot. */
function drawing({ x, y, lines, points }: PlotDrawing) {
  const labelled = ({ label }: { label?: InlineRoot | undefined }) =>
    label === undefined ? {} : { label: inline(label) };
  const axis = (from: IrPlot["x"]) => ({
    ...pick(from, ["first", "cells", "numbers", "major"]),
    ...labelled(from),
  });
  return {
    x: axis(x),
    y: axis(y),
    lines: lines.map((line) => ({
      ...pick(line, ["path", "pieces"]),
      ...labelled(line),
    })),
    points: points.map((point) => ({ at: point.at, ...labelled(point) })),
  };
}

function part(entry: IrPart): StudentSideItem & { type: "part" } {
  // The answer keys are left behind by naming only what a student may see.
  const { type, id, label, printed_label, printed, prompt, work, page_break } =
    entry;
  return {
    type,
    id,
    label,
    printed_label,
    printed,
    ...pick(entry, ["span", "marks"]),
    prompt: text(prompt),
    work: work.map(workField),
    page_break,
  };
}

/** A work field: the keys of its type by name, so a key a later slice adds stays out until it is listed here. */
function workField(field: IrWorkField): StudentField {
  const label = field.label === undefined ? {} : { label: inline(field.label) };
  switch (field.type) {
    case "lines":
      return { type: "lines", lines: field.lines, ...label };
    case "box":
      return { type: "box", box: field.box, ...label };
    case "dots":
      return { type: "dots", dots: field.dots, ...label };
    case "squares":
      return { type: "squares", squares: field.squares, ...label };
    case "graph": {
      const { type, graph, x, y, ruling, origin, ticks } = field;
      return {
        type,
        graph,
        ...(x === undefined ? {} : { x: inline(x) }),
        ...(y === undefined ? {} : { y: inline(y) }),
        ruling,
        origin,
        ticks,
        ...label,
      };
    }
    case "canvas":
      return { type: "canvas", canvas: canvas(field.canvas), ...label };
    case "code":
      return {
        ...pick(field, ["type", "code", "language", "starter"]),
        ...label,
      };
    case "table": {
      const { head, rows } = field;
      return {
        ...pick(field, ["type", "align", "widths", "transpose"]),
        head: head.map(inline),
        rows:
          typeof rows === "number" ? rows : rows.map((row) => row.map(cell)),
        ...label,
      };
    }
    case "choices": {
      const { type, choices, columns } = field;
      return { type, choices: choices.map(entry), columns, ...label };
    }
    case "truefalse":
      return {
        type: "truefalse",
        truefalse: field.truefalse.map(entry),
        ...label,
      };
    case "matching":
      // A prompt without its `match`, the letter of the candidate that belongs to it.
      return {
        type: "matching",
        prompts: field.prompts.map(({ number, text }) => ({
          number,
          text: inline(text),
        })),
        candidates: field.candidates.map(({ label, text }) => ({
          label,
          text: inline(text),
        })),
        ...label,
      };
  }
}

/** A table cell: one that stays empty holds nothing, any other is projected like any inline text. */
const cell = (value: IrCell): StudentCell =>
  value.type === "blank" ? { type: "blank" } : inline(value);

/** An option or a statement without its answer (`correct`). */
const entry = ({
  text,
}: {
  text: InlineRoot;
}): { text: StudentInlineRoot } => ({
  text: inline(text),
});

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
          return { type: block.type, ...formula(block) };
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

/**
 * A formula as a student variant receives it: `tex` without gaps, else `tex_blank` and the gaps' widths only. Its
 * fields are named, so a field a later slice adds to a formula stays out until it is listed here.
 */
function formula(
  fields: MathFields,
): Omit<Extract<StudentInline, { type: "math" }>, "type"> {
  const { tex, tex_blank, gaps } = fields;
  if (tex_blank === undefined || gaps === undefined) return { tex };
  return { tex_blank, gaps: gaps.map(({ width }) => ({ width })) };
}

/** A gap keeps only its size; every node that holds inline nodes is projected through. */
function node(entry: InlineNode): StudentInline {
  switch (entry.type) {
    case "gap":
      return { type: "gap", width: entry.width };
    case "math":
      return { type: "math", ...formula(entry) };
    case "strong":
    case "emph":
      return { type: entry.type, children: inlines(entry.children) };
    case "link":
      return { ...entry, children: inlines(entry.children) };
    case "text":
    case "code":
    case "ref":
      return entry;
  }
}
