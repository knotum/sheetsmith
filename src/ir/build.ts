/**
 * Builds the IR (`schema.ts`) from a normalised document (spec: _Render pipeline_, step 1): applies the config's
 * defaults, numbers problems and figures, labels parts, gives every value one form, and parses every text field
 * with the text grammar. A grammar error is reported at its character in the author's file; the builder goes on
 * with the other fields, so one run reports the first error of every field.
 *
 * Which grammar a field is parsed with follows from its schema: `text` and `inline` values carry a type brand
 * (`src/schema/values.ts`), and `textOf` and `inlineOf` accept only their own, so the type checker fails a builder
 * that parses a field with the wrong class or forgets one.
 *
 * Numbering and references (slice B3, spec: _Ids and references_): problems, part labels, figure and table numbers
 * are assigned once, from the document's structure, before any text is parsed (`numbering.ts`); the builder writes what
 * that walk assigned, and the reference resolver (`references.ts`) reads the same numbers for every `[@id]`, so a
 * reference prints the number its target carries, also when it points forward. Every numbered target carries its
 * printed form (`printed`: "Problem 1", "1 a)", "Figure 2", "Table 1") from the same function as a reference to it,
 * and a part its label as printed beside its prompt (`printed_label`: "a)"); Typst prints these as they are. A
 * reference to an id that names no target is `lint/unknown-reference`, at the id, like a grammar error.
 *
 * Formulas: the grammar hands every formula to the formula handler of `src/math/` (slice B1), which normalises it in
 * the document's language (its decimal separator comes from the locale), lints it with KaTeX and resolves its math
 * gaps; a `math/*` error is reported at its character like a grammar error. The locale is therefore loaded before any
 * text is parsed.
 *
 * Gaps (slice B2, spec: _Gaps_, "Ownership"): the builder reads every problem in document order, so it knows the owner
 * of each field's gaps before it parses the field (`GapPolicy`): the problem until its first part, then the nearest
 * preceding part - its prompt, its field labels and every block after it up to the next part. A part inside a side
 * block's `items` (slice B5) counts like any other: it becomes the owner where it stands, also of what follows the
 * block. Fields that may hold no gap refuse them, with the error at the gap:
 *
 * - `lint/gap-in-solution`: a part's `solution` (its blocks, captions included), `result`, `hints` and `mistakes`.
 *   These hold the answers themselves or are never printed; a gap there would have no blank to fill in.
 * - `lint/gap-outside-problem`: the document's `lead` and `given` values, which belong to no problem, so the key
 *   would have no line to list the answer on.
 * - `lint/gap-in-table-head`: a table's head entries (slice B4). A head names a column, or a row of a transposed
 *   table; the head of a table that is not transposed is printed again on every page it spans, so a gap there would
 *   be drawn more than once, and a transposed one follows the same rule so a table can be transposed as it is. A
 *   value to be filled in belongs in a cell. A cell that is exactly one gap prints as an empty cell (spec: _Table keys_),
 *   which the renderer reads from the cell's parsed text.
 * - `lint/gap-in-side-caption`: the caption of a side block's figure (slice B5). The figure stands beside the items,
 *   so whether such a gap belonged to the parts beside it or to the part before the block would change with
 *   `position` alone; refused, the rule can be loosened later without breaking a document.
 * - `lint/gap-in-axis-label`: a graph's `x` and `y` (docs/specs/lab.md, slice C1a). `compact` leaves the field out,
 *   and the gap would go with it.
 * - `lint/gap-in-plot`: the labels in a plot (docs/specs/plots.md), also of a canvas (docs/specs/canvas.md), which stand wherever the renderer finds room.
 * - `lint/gap-in-choice`: the texts and the label of `choices` and `truefalse` (docs/specs/lab.md, slice C1b).
 * - `lint/gap-in-matching`: the texts and the label of `matching` (docs/specs/matching.md), where students write letters.
 *   There, `lint/duplicate-match` also refuses two prompts or two candidates that read the same.
 * - `lint/gap-in-wordbank`: an entry of a word bank (docs/specs/wordbank.md), which students read to choose from.
 * - `lint/gap-in-table-label`: the label of a part's table to fill in (docs/specs/tables.md). An open table may give way
 *   to one in the solution, and the gap would go with it. A gap in such a table's cells belongs to the part.
 *
 * Tables and notes (slice B4) are blocks like a text item: their cells, captions, titles and text take the gap policy
 * of where they stand, and in a solution they refuse gaps like every solution block. A table block defaults to left
 * alignment. A work table leaves the default to the theme. For figures in rows and side blocks (slice B5), a
 * caption in a row takes the gap policy of where it stands, one in a side block refuses gaps; a side block's `ratio`
 * and `position` are written out.
 */
import path from "node:path";

import { configSchema, type Config } from "../config/schema.ts";
import type { NormalisedDocument } from "../document/normalise.ts";
import { loadLocale } from "../locale/load.ts";
import { localeFor, nameIn } from "../locale/tag.ts";
import type { Diagnostic, Finding, SourceLocation } from "../errors.ts";
import type { Canvas } from "../schema/canvas.ts";
import type { Problem } from "../schema/document.ts";
import { starterLines, workFields, type WorkField } from "../schema/fields.ts";
import type {
  Figure,
  Item,
  Part,
  Side,
  SideItem,
  SolutionFigure,
  SolutionItem,
} from "../schema/items.ts";
import { listingLines, type SolutionListing } from "../schema/listing.ts";
import { linePaths, pairOf, type Plot } from "../schema/plot.ts";
import type { SolutionNote } from "../schema/note.ts";
import {
  DEFAULT_ALIGN,
  EMPTY_CELL_HINT,
  type SolutionTable,
  type WorkTable,
} from "../schema/table.ts";
import { variants } from "../schema/shared.ts";
import type { Wordbank } from "../schema/wordbank.ts";
import {
  locateInValue,
  locatePath,
  scalarAt,
  type Path,
  type Validated,
} from "../schema/validate.ts";
import type { CellSource, InlineSource, TextSource } from "../schema/values.ts";
import {
  axisCells,
  inCells,
  majorInterval,
  tickNumbers,
} from "../plot/geometry.ts";
import { formulaHandler } from "../math/formula.ts";
import type { DecimalSeparator } from "../math/normalise.ts";
import { foldedLineBreak } from "../text/folded.ts";
import type { InlineRoot, TextRoot } from "../text/nodes.ts";
import { parseInlineText, parseText } from "../text/parse.ts";
import type { GapPolicy, ParseOptions } from "../text/syntax.ts";
import { toolVersion } from "../version.ts";
import type { YamlFile } from "../yaml/load.ts";
import { foldedLines } from "../yaml/scalar.ts";
import { candidateOrder, readingOf } from "./matching.ts";
import { numberDocument, type Numbering } from "./numbering.ts";
import {
  type PrintedForms,
  printedForms,
  referenceResolver,
} from "./references.ts";
import {
  CANDIDATE_LABELS,
  IR_VERSION,
  type Ir,
  type IrCanvas,
  type IrCell,
  type IrFigure,
  type IrItem,
  type IrMeta,
  type IrPart,
  type IrPlot,
  type IrProblem,
  type IrSide,
  type IrSideItem,
  type IrSolutionItem,
  type IrWordbank,
  type IrWorkField,
} from "./schema.ts";

/** The config values a document falls back to, and the subjects' names. */
export type DocumentDefaults = Pick<
  Config,
  "lang" | "publish" | "license" | "header_fields"
> &
  Partial<Pick<Config, "subjects">>;

export interface IrOptions {
  readonly slug: string;
  /** Figure paths in the IR are relative to this directory: the content root, or a lone file's folder. */
  readonly root: string;
  readonly defaults: DocumentDefaults;
}

/**
 * The owner of the gaps that follow, as the builder reads a problem in document order: the problem until its first
 * part, then each part from where it stands. A part moves it on, also inside a side block.
 */
interface Owner {
  gaps: GapPolicy;
}

/** A canvas with an image file. */
type CanvasImage = Extract<Canvas, { src: string }>;

/** The fields of a part that hold its answers or are never printed: no gap there. */
type AnswerField = "solution" | "result" | "hints" | "mistakes";

/** The gap policy of a part's answer field `field`. */
const inAnswer = (field: AnswerField): GapPolicy => ({
  refuse: {
    code: "lint/gap-in-solution",
    message: `a gap in a part's ${field}`,
    hint: String.raw`Gaps belong in the prompt, a field label or the text after the part: the solution variant fills them in and the key lists their answers. Here, write the answer itself; a literal {{ is \{{.`,
  },
});

/** The gap policy of the document's lead and given values, which belong to no problem. */
const OUTSIDE_PROBLEM: GapPolicy = {
  refuse: {
    code: "lint/gap-outside-problem",
    message: "a gap outside every problem",
    hint: String.raw`A gap belongs to a part or a problem, under which the key lists its answer: move the sentence with the gap into a text item or the given values of a problem, or write the answer itself. A literal {{ is \{{.`,
  },
};

/** The gap policy of a table's head entries: a gap in a solution's table is refused as in the rest of the solution. */
const inTableHead = (gaps: GapPolicy): GapPolicy =>
  "refuse" in gaps
    ? gaps
    : {
        refuse: {
          code: "lint/gap-in-table-head",
          message: "a gap in a table's head",
          hint: String.raw`A head entry names a column (with transpose, a row), and the head of a table that is not transposed is printed again on every page it spans: put the gap in a cell. A cell that is exactly one gap, such as {{2.0 s}}, prints as an empty cell to fill in. A literal {{ is \{{.`,
        },
      };

/** The gap policy of the caption of a side block's figure, which stands beside the parts that own the gaps around it. */
const IN_SIDE_CAPTION: GapPolicy = {
  refuse: {
    code: "lint/gap-in-side-caption",
    message: "a gap in the caption of a side block's figure",
    hint: String.raw`The figure stands beside the items, so who owns a gap in its caption would change with position: put the gap in a text item or a part beside the figure, or in a figure outside the side block. A literal {{ is \{{.`,
  },
};

/** The gap policy of a graph's axis labels, which `compact` leaves out with their field. */
const IN_AXIS_LABEL: GapPolicy = {
  refuse: {
    code: "lint/gap-in-axis-label",
    message: "a gap in the label of an axis",
    hint: String.raw`The compact variant leaves the graph out, so the gap would be missing there: ask for the label in the prompt and leave x or y out, or put the gap in the prompt. A literal {{ is \{{.`,
  },
};

/** The gap policy of the labels in a plot; in a solution, its own refusal stands. `elsewhere` is where a gap may go. */
const inPlot = (
  gaps: GapPolicy,
  elsewhere = "ask for it in a prompt, or put the gap in the figure's caption",
): GapPolicy =>
  "refuse" in gaps
    ? gaps
    : {
        refuse: {
          code: "lint/gap-in-plot",
          message: "a gap in a label of a plot",
          hint: String.raw`The labels stand where the plot has room, too little to write in: leave the label out and ${elsewhere}. A literal {{ is \{{.`,
        },
      };

/** The gap policy of a field of options or statements, its label too: the boxes are what a student fills in. */
const IN_CHOICE: GapPolicy = {
  refuse: {
    code: "lint/gap-in-choice",
    message: "a gap in a field of choices or true/false statements",
    hint: String.raw`Students tick a box here and write nothing: put the gap in the prompt, or write the text without it. A literal {{ is \{{.`,
  },
};

/** The gap policy of a matching field, its label too: the boxes for the letters are what a student fills in. */
const IN_MATCHING: GapPolicy = {
  refuse: {
    code: "lint/gap-in-matching",
    message: "a gap in a matching field",
    hint: String.raw`Students write a letter beside each prompt here and nothing else: write the text without the gap, or put the gap in the part's prompt. A literal {{ is \{{.`,
  },
};

/** The gap policy of a word bank's entries, which students read. */
const IN_WORDBANK: GapPolicy = {
  refuse: {
    code: "lint/gap-in-wordbank",
    message: "a gap in a word bank",
    hint: String.raw`Students choose from these entries, so none can be blank: write the entry without the gap, and put the gap in the text or prompt where it is filled in. A literal {{ is \{{.`,
  },
};

/** The gap policy of the label of a table to fill in. */
const IN_TABLE_LABEL: GapPolicy = {
  refuse: {
    code: "lint/gap-in-table-label",
    message: "a gap in the label of a table",
    hint: String.raw`The label names the table: put the gap in a cell, or in the prompt. A literal {{ is \{{.`,
  },
};

/** The student variant a download page offers first unless the document says otherwise (spec: _Document fields_). */
const DEFAULT_VARIANT = "write";

/**
 * The defaults of `config`, or without a config (a lone document file) the config schema's own defaults, so they
 * have one source.
 */
export function documentDefaults(config: Config | undefined): DocumentDefaults {
  const { lang, publish, license, header_fields } =
    config ?? configSchema.parse({ tool: toolVersion, subjects: {} });
  return {
    lang,
    publish,
    ...optional("license", license),
    ...optional("header_fields", header_fields),
    ...optional("subjects", config?.subjects),
  };
}

/** Builds the IR of `document`, which was loaded from `yaml`; fails with every text grammar error. */
export function buildIr(
  document: NormalisedDocument,
  yaml: YamlFile,
  options: IrOptions,
): Validated<Ir> {
  const builder = new IrBuilder(yaml, options, numberDocument(document));
  const ir = builder.document(document);
  return builder.diagnostics.length === 0
    ? { ok: true, value: ir }
    : { ok: false, diagnostics: builder.diagnostics };
}

class IrBuilder {
  readonly diagnostics: Diagnostic[] = [];
  private readonly yaml: YamlFile;
  private readonly options: IrOptions;
  private readonly folder: string;
  /** The numbers and labels of the document, assigned before any text is parsed. */
  private readonly numbering: Numbering;
  /**
   * How text is parsed: with the formula handler for the document's language and the document's reference resolver,
   * once the locale is loaded and the document numbered.
   */
  private parse: ParseOptions = {};
  /** The decimal separator of the numbers at a plot's axes, once the locale is loaded. */
  private decimal: DecimalSeparator = ".";
  /** The printed forms of the document's targets, once the locale is loaded: every target carries its own. */
  private printed: PrintedForms = { target: notLoaded, partLabel: notLoaded };

  constructor(yaml: YamlFile, options: IrOptions, numbering: Numbering) {
    this.yaml = yaml;
    this.options = options;
    this.numbering = numbering;
    this.folder = path.dirname(yaml.file);
  }

  document(document: NormalisedDocument): Ir {
    const lang = document.lang ?? this.options.defaults.lang;
    const labels = this.labels(lang, document.subject);
    this.printed = printedForms(labels, document.shorthand);
    this.decimal = decimalOf(labels);
    this.parse = {
      formula: formulaHandler(this.decimal),
      references: referenceResolver(
        this.numbering.targets,
        this.printed.target,
      ),
    };
    const meta = this.meta(document, lang);
    return {
      ir: IR_VERSION,
      form: "full",
      slug: this.options.slug,
      meta,
      labels,
      problems: document.problems.map((problem, index) =>
        document.shorthand
          ? this.problem(problem, [], { header: false })
          : this.problem(problem, ["problems", index], { header: true }),
      ),
    };
  }

  private meta(document: NormalisedDocument, lang: string): IrMeta {
    const { defaults } = this.options;
    const { lead, given } = document;
    return {
      ...without(document, [
        "schema",
        "max_pages",
        "problems",
        "lang",
        "license",
        "publish",
        "default_variant",
        "header_fields",
        "lead",
        "given",
      ]),
      lang,
      ...optional("license", document.license ?? defaults.license),
      publish: document.publish ?? defaults.publish,
      default_variant: document.default_variant ?? DEFAULT_VARIANT,
      ...optional(
        "header_fields",
        document.header_fields ?? defaults.header_fields,
      ),
      ...optional("lead", lead && this.textOf(lead, ["lead"], OUTSIDE_PROBLEM)),
      ...optional(
        "given",
        given && this.given(given, ["given"], OUTSIDE_PROBLEM),
      ),
    };
  }

  /**
   * The fixed strings the document prints: its locale's, and the subject's name in its language. A language
   * without a locale never gets here (the schema rejects it); a broken locale file is reported at its own place.
   * Without a config (a lone file) there is no subject name.
   */
  private labels(lang: string, subjectKey: string): Record<string, string> {
    const name = localeFor(lang);
    if (name === undefined) {
      throw new Error(`no locale for "${lang}" passed the schema`);
    }
    const locale = loadLocale(name);
    if (!locale.ok) this.diagnostics.push(...locale.diagnostics);
    const subjectNames = this.options.defaults.subjects?.[subjectKey];
    const subject = subjectNames && nameIn(subjectNames, lang);
    return {
      ...(locale.ok ? locale.value : {}),
      ...optional("subject", subject),
    };
  }

  /**
   * `at` is the problem's path in the file: `[]` for the `items` shorthand, whose problem is the document and has no
   * `header`, so no printed form either.
   */
  private problem(
    problem: Problem,
    at: Path,
    { header }: { readonly header: boolean },
  ): IrProblem {
    // Gaps before the problem's first part belong to the problem; from each part on, to that part.
    const owner: Owner = { gaps: { owner: problem.id } };
    const target = this.numbering.problem(problem);
    return {
      id: problem.id,
      number: target.number,
      ...optional("printed", header ? this.printed.target(target) : undefined),
      ...optional("title", problem.title),
      ...optional("source", problem.source),
      ...optional("columns", problem.columns),
      ...optional(
        "given",
        problem.given &&
          this.given(problem.given, [...at, "given"], owner.gaps),
      ),
      items: problem.items.map((item, itemIndex) =>
        this.item(item, [...at, "items", itemIndex], owner),
      ),
    };
  }

  private given(
    given: NonNullable<Problem["given"]>,
    at: Path,
    gaps: GapPolicy,
  ): NonNullable<IrProblem["given"]> {
    return given.map(({ label, value }, index) => ({
      label: this.inlineOf(label, [...at, index, "label"], gaps),
      value: this.inlineOf(value, [...at, index, "value"], gaps),
    }));
  }

  /** `owner` owns the gaps of the item: its part, or the part or problem before it; a part moves it on. */
  private item(item: Item, at: Path, owner: Owner): IrItem {
    if ("text" in item) return this.textItem(item.text, at, owner.gaps);
    if ("heading" in item) {
      return this.headingItem(item.heading, at, owner.gaps);
    }
    if ("part" in item) return this.partItem(item.part, at, owner);
    const gaps = owner.gaps;
    if ("break" in item) {
      return {
        type: "break",
        variants: item.break.length === 0 ? [...variants] : item.break,
      };
    }
    if ("table" in item) {
      const target = this.numbering.table(item.table);
      return {
        ...this.table(item.table, [...at, "table"], gaps),
        ...optional("id", item.table.id),
        number: target.number,
        printed: this.printed.target(target),
      };
    }
    if ("note" in item) {
      return {
        ...this.note(item.note, [...at, "note"], gaps),
        ...optional("id", item.note.id),
      };
    }
    if ("figures" in item) {
      return {
        type: "figures",
        figures: item.figures.map((figure, index) =>
          this.numberedFigure(figure, [...at, "figures", index], gaps),
        ),
      };
    }
    if ("side" in item) return this.side(item.side, [...at, "side"], owner);
    if ("wordbank" in item) {
      return this.wordbank(item.wordbank, [...at, "wordbank"]);
    }
    if ("code" in item) {
      return {
        ...this.listing(item.code, [...at, "code"], gaps),
        ...optional("id", item.code.id),
      };
    }
    return this.numberedFigure(item.figure, [...at, "figure"], gaps);
  }

  /** An item of a side block's column: a text, a heading or a part, as in a problem. */
  private sideItem(item: SideItem, at: Path, owner: Owner): IrSideItem {
    if ("part" in item) return this.partItem(item.part, at, owner);
    if ("text" in item) return this.textItem(item.text, at, owner.gaps);
    return this.headingItem(item.heading, at, owner.gaps);
  }

  private textItem(
    value: TextSource,
    at: Path,
    gaps: GapPolicy,
  ): Extract<IrItem, { type: "text" }> {
    return { type: "text", content: this.textOf(value, [...at, "text"], gaps) };
  }

  private headingItem(
    value: InlineSource,
    at: Path,
    gaps: GapPolicy,
  ): Extract<IrItem, { type: "heading" }> {
    return {
      type: "heading",
      content: this.inlineOf(value, [...at, "heading"], gaps),
    };
  }

  /** A part item: from here on, the part owns the gaps that follow. */
  private partItem(part: Part, at: Path, owner: Owner): IrPart {
    owner.gaps = { owner: part.id };
    return this.part(part, [...at, "part"], owner.gaps);
  }

  /**
   * A side block: its figure's caption holds no gap (`IN_SIDE_CAPTION`), so the order its columns are read in decides
   * no owner. Its parts move `owner` on, so a gap after the block belongs to its last part.
   */
  private side(side: Side, at: Path, owner: Owner): IrSide {
    return {
      type: "side",
      figure: this.numberedFigure(
        side.figure,
        [...at, "figure"],
        IN_SIDE_CAPTION,
      ),
      items: side.items.map((entry, index) =>
        this.sideItem(entry, [...at, "items", index], owner),
      ),
      ratio: side.ratio,
      position: side.position,
    };
  }

  /** `gaps` owns the gaps of the part's prompt and field labels: the part itself. */
  private part(part: Part, at: Path, gaps: GapPolicy): IrPart {
    const { solution, result, hints, mistakes } = part;
    const target = this.numbering.part(part);
    return {
      type: "part",
      id: part.id,
      label: target.label,
      printed_label: this.printed.partLabel(target),
      printed: this.printed.target(target),
      ...optional("span", part.span),
      ...optional("marks", part.marks),
      prompt: this.textOf(part.prompt, [...at, "prompt"], gaps),
      work: workFields(part.work).map((field, index) =>
        this.field(
          field,
          Array.isArray(part.work) ? [...at, "work", index] : [...at, "work"],
          gaps,
        ),
      ),
      ...optional(
        "solution",
        solution && this.solution(solution, [...at, "solution"]),
      ),
      ...optional(
        "result",
        result && this.inlineOf(result, [...at, "result"], inAnswer("result")),
      ),
      ...optional("answer", part.answer),
      ...optional(
        "hints",
        hints?.map((hint, index) =>
          this.textOf(hint, [...at, "hints", index], inAnswer("hints")),
        ),
      ),
      ...optional(
        "mistakes",
        mistakes?.map((mistake, index) =>
          this.textOf(
            mistake,
            [...at, "mistakes", index],
            inAnswer("mistakes"),
          ),
        ),
      ),
      page_break: part.page_break ?? [],
    };
  }

  private field(field: WorkField, at: Path, gaps: GapPolicy): IrWorkField {
    const inLabel =
      "choices" in field || "truefalse" in field
        ? IN_CHOICE
        : "matching" in field
          ? IN_MATCHING
          : "table" in field
            ? IN_TABLE_LABEL
            : gaps;
    const label = optional(
      "label",
      field.label && this.inlineOf(field.label, [...at, "label"], inLabel),
    );
    if ("table" in field) {
      const { rows, ...table } = field.table;
      const tableAt = [...at, "table"];
      return {
        ...this.tableKeys(table, tableAt, gaps),
        ...optional("align", table.align),
        rows:
          typeof rows === "number" ? rows : this.tableRows(rows, tableAt, gaps),
        ...label,
      };
    }
    if ("choices" in field) {
      const { choices, columns = 1 } = field;
      return {
        type: "choices",
        choices: this.entries(choices, [...at, "choices"]),
        columns,
        ...label,
      };
    }
    if ("truefalse" in field) {
      return {
        type: "truefalse",
        truefalse: this.entries(field.truefalse, [...at, "truefalse"]),
        ...label,
      };
    }
    if ("matching" in field) {
      return {
        ...this.matching(field.matching, field.seed ?? 0, [...at, "matching"]),
        ...label,
      };
    }
    if ("lines" in field)
      return { type: "lines", lines: field.lines, ...label };
    if ("box" in field) return { type: "box", box: field.box, ...label };
    if ("dots" in field) return { type: "dots", dots: field.dots, ...label };
    if ("squares" in field) {
      return { type: "squares", squares: field.squares, ...label };
    }
    if ("graph" in field) {
      const { graph, x, y, origin = "bottom-left", ticks = false } = field;
      return {
        type: "graph",
        graph,
        ...optional("x", x && this.inlineOf(x, [...at, "x"], IN_AXIS_LABEL)),
        ...optional("y", y && this.inlineOf(y, [...at, "y"], IN_AXIS_LABEL)),
        ...optional("ruling", field.ruling),
        origin,
        ticks,
        ...label,
      };
    }
    if ("canvas" in field) {
      const canvas = this.canvas(field.canvas, [...at, "canvas"], gaps);
      return { type: "canvas", canvas, ...label };
    }
    if (field.starter !== undefined) this.refuseFoldedCode(at, "starter");
    return {
      type: "code",
      code: field.code,
      ...optional("language", field.language),
      ...optional(
        "starter",
        field.starter === undefined ? undefined : starterLines(field.starter),
      ),
      ...label,
    };
  }

  /** What a canvas shows (docs/specs/canvas.md); `gaps` is the part's policy, which the labels of a plot refuse. */
  private canvas(canvas: Canvas, at: Path, gaps: GapPolicy): IrCanvas {
    const { alt } = canvas;
    if ("plot" in canvas) {
      return {
        type: "plot",
        alt,
        ...optional("width", canvas.width),
        ...this.plot(
          canvas.plot,
          [...at, "plot"],
          inPlot(gaps, "ask for it in the prompt"),
        ),
      };
    }
    const { height } = canvas;
    if (height === undefined) {
      throw new Error("a canvas without its height passed the schema");
    }
    return { type: "figure", alt, height, ...this.file(canvas) };
  }

  /** The keys of an image file, its path from the root the IR names figures by. */
  private file(
    figure: Extract<SolutionFigure, { src: string }> | CanvasImage,
  ): Pick<
    Extract<IrCanvas, { type: "figure" }>,
    "src" | "styled" | "source" | "license"
  > {
    const file = path.resolve(this.folder, figure.src);
    return {
      src: path.relative(this.options.root, file).split(path.sep).join("/"),
      styled: figure.styled ?? true,
      ...optional("source", figure.source),
      ...optional("license", figure.license),
    };
  }

  /** The options of a choice, or statements. */
  private entries(
    entries: readonly { text: InlineSource; correct: boolean }[],
    at: Path,
  ): { text: InlineRoot; correct: boolean }[] {
    return entries.map(({ text, correct }, index) => ({
      text: this.inlineOf(text, [...at, index, "text"], IN_CHOICE),
      correct,
    }));
  }

  /**
   * The pairs as two columns: the prompts numbered in the author's order, each with the letter of its candidate, and the
   * candidates in an order that follows from their own texts and `seed` (docs/specs/matching.md, M-02).
   */
  private matching(
    pairs: readonly (readonly InlineSource[])[],
    seed: number,
    at: Path,
  ): Extract<IrWorkField, { type: "matching" }> {
    const column = (side: 0 | 1) =>
      pairs.flatMap((pair, index) => {
        const text = pair[side];
        // The schema refused a pair without two texts.
        return text === undefined
          ? []
          : [this.inlineOf(text, [...at, index, side], IN_MATCHING)];
      });
    const [prompts, candidates] = [column(0), column(1)];
    const readings = candidates.map(readingOf);
    this.refuseRepeated("prompt", prompts.map(readingOf), at);
    this.refuseRepeated("candidate", readings, at);
    const order = candidateOrder(readings, seed);
    const labelAt = (place: number) => {
      const label = CANDIDATE_LABELS[place];
      if (label === undefined) throw new Error(`no letter for place ${place}`);
      return label;
    };
    return {
      type: "matching",
      prompts: prompts.map((text, index) => ({
        number: index + 1,
        text,
        match: labelAt(order.indexOf(index)),
      })),
      candidates: order.flatMap((pair, place) => {
        const text = candidates[pair];
        return text === undefined ? [] : [{ label: labelAt(place), text }];
      }),
    };
  }

  /** `lint/duplicate-match` for every reading that an earlier pair has on the same side; one that failed to parse has none. */
  private refuseRepeated(
    what: "prompt" | "candidate",
    readings: readonly string[],
    at: Path,
  ): void {
    readings.forEach((text, index) => {
      const first = readings.indexOf(text);
      if (text === "" || first === index) return;
      this.diagnostics.push({
        code: "lint/duplicate-match",
        message: `the ${what} of pair ${index + 1} reads the same as that of pair ${first + 1}`,
        hint:
          what === "prompt"
            ? "Two prompts that read the same would have two right letters each: say in each what sets it apart, or remove one pair."
            : "Students could not tell which of the two letters is meant: each candidate belongs to one prompt only. Write them so that they differ in more than emphasis or spacing, or use choices when several prompts share an answer.",
        location: locatePath(this.yaml, [
          ...at,
          index,
          what === "prompt" ? 0 : 1,
        ]),
      });
    });
  }

  /**
   * The entries in an order that follows from their own texts alone (docs/specs/wordbank.md, W-02). Sorted by their
   * nodes first: entries that read the same but differ in print, such as `went` and `*went*`, share a digest, and
   * `candidateOrder` leaves those as they come.
   */
  private wordbank({ words }: Wordbank, at: Path): IrWordbank {
    const entries = words
      .map((word, index) => {
        const entry = this.inlineOf(word, [...at, "words", index], IN_WORDBANK);
        return { entry, nodes: JSON.stringify(entry) };
      })
      .sort((a, b) => (a.nodes < b.nodes ? -1 : a.nodes > b.nodes ? 1 : 0))
      .map(({ entry }) => entry);
    return {
      type: "wordbank",
      words: candidateOrder(entries.map(readingOf), 0).flatMap(
        (index) => entries[index] ?? [],
      ),
    };
  }

  /** A text solution becomes one text block, so the renderer reads one form. */
  private solution(
    solution: NonNullable<Part["solution"]>,
    at: Path,
  ): IrSolutionItem[] {
    const gaps = inAnswer("solution");
    if (!Array.isArray(solution)) {
      return [{ type: "text", content: this.textOf(solution, at, gaps) }];
    }
    return solution.map((item: SolutionItem, index): IrSolutionItem => {
      const itemAt = [...at, index];
      if ("text" in item) {
        return {
          type: "text",
          content: this.textOf(item.text, [...itemAt, "text"], gaps),
        };
      }
      if ("heading" in item) {
        return {
          type: "heading",
          content: this.inlineOf(item.heading, [...itemAt, "heading"], gaps),
        };
      }
      if ("table" in item) {
        return this.table(item.table, [...itemAt, "table"], gaps);
      }
      if ("note" in item) {
        return this.note(item.note, [...itemAt, "note"], gaps);
      }
      if ("code" in item) {
        return this.listing(item.code, [...itemAt, "code"], gaps);
      }
      if ("figures" in item) {
        return {
          type: "figures",
          figures: item.figures.map((figure, index) =>
            this.figure(figure, [...itemAt, "figures", index], gaps),
          ),
        };
      }
      return this.figure(item.figure, [...itemAt, "figure"], gaps);
    });
  }

  /**
   * The keys every table has, numbered or not. `gaps` owns or refuses the gaps of its cells and caption; its head
   * refuses them (`inTableHead`). The key lists their answers in the order the table is printed (`walk.ts`), not in
   * the order of these keys.
   */
  private table(
    table: SolutionTable,
    at: Path,
    gaps: GapPolicy,
  ): Extract<IrSolutionItem, { type: "table" }> {
    return {
      ...this.tableKeys(table, at, gaps),
      align: table.align ?? table.head.map(() => DEFAULT_ALIGN),
      rows: this.tableRows(table.rows, at, gaps),
      ...optional(
        "caption",
        table.caption && this.inlineOf(table.caption, [...at, "caption"], gaps),
      ),
    };
  }

  /** What a table block and the table of a part's work share besides their rows. */
  private tableKeys(
    table: Omit<WorkTable, "rows">,
    at: Path,
    gaps: GapPolicy,
  ): Omit<
    Extract<IrSolutionItem, { type: "table" }>,
    "rows" | "caption" | "align"
  > {
    return {
      type: "table",
      head: table.head.map((entry, index) =>
        this.inlineOf(entry, [...at, "head", index], inTableHead(gaps)),
      ),
      ...optional("widths", table.widths),
      transpose: table.transpose,
    };
  }

  private tableRows(
    rows: SolutionTable["rows"],
    at: Path,
    gaps: GapPolicy,
  ): IrCell[][] {
    return rows.map((row, index) =>
      row.map((cell, column) =>
        this.cell(cell, [...at, "rows", index, column], gaps),
      ),
    );
  }

  /** A cell: `''` stays empty, but only in quotes; an empty block scalar is a value someone forgot. */
  private cell(value: CellSource, at: Path, gaps: GapPolicy): IrCell {
    if (value === "") {
      const style = scalarAt(this.yaml, at)?.type;
      if (style !== "QUOTE_SINGLE" && style !== "QUOTE_DOUBLE") {
        this.diagnostics.push({
          code: "text/empty",
          message: "this cell has no text",
          hint: EMPTY_CELL_HINT,
          location: locatePath(this.yaml, at),
        });
      }
      return { type: "blank" };
    }
    return this.inlineOf(value as string as InlineSource, at, gaps, {
      emptyHint: EMPTY_CELL_HINT,
    });
  }

  /** The keys every note has; `gaps` owns or refuses the gaps of its title and text. */
  private note(
    note: SolutionNote,
    at: Path,
    gaps: GapPolicy,
  ): Extract<IrSolutionItem, { type: "note" }> {
    return {
      type: "note",
      kind: note.kind,
      ...optional(
        "title",
        note.title && this.inlineOf(note.title, [...at, "title"], gaps),
      ),
      text: this.textOf(note.text, [...at, "text"], gaps),
    };
  }

  /** The keys every listing has (docs/specs/listings.md); `gaps` owns or refuses the gaps of its caption. */
  private listing(
    listing: SolutionListing,
    at: Path,
    gaps: GapPolicy,
  ): Extract<IrSolutionItem, { type: "code" }> {
    this.refuseFoldedCode(at, "body");
    return {
      type: "code",
      ...optional("language", listing.language),
      body: listingLines(listing.body),
      ...optional(
        "caption",
        listing.caption &&
          this.inlineOf(listing.caption, [...at, "caption"], gaps),
      ),
      numbers: listing.numbers,
    };
  }

  /** Reports the second non-empty line when YAML can fold the code (C-09). */
  private refuseFoldedCode(at: Path, key: "body" | "starter"): void {
    const node = scalarAt(this.yaml, [...at, key]);
    const [, second] = (
      (node && foldedLines(node, this.yaml.source)) ??
      []
    ).filter(({ text }) => text.trim() !== "");
    if (second === undefined) return;
    this.diagnostics.push({
      code: "text/folded-scalar",
      message:
        "outside a literal block scalar, YAML can change line breaks in code",
      hint: `Write ${key}: | and indent the code on the following lines to keep line breaks and indentation.`,
      location: this.yaml.locate(second.start + second.text.search(/\S/)),
    });
  }

  /** A numbered figure: an item, or one of a row or a side block. */
  private numberedFigure(figure: Figure, at: Path, gaps: GapPolicy): IrFigure {
    const target = this.numbering.figure(figure);
    const numbered = {
      ...optional("id", figure.id),
      number: target.number,
      printed: this.printed.target(target),
    };
    // Spread apart, so each kind of figure keeps its type.
    const fields = this.figure(figure, at, gaps);
    return fields.type === "plot"
      ? { ...fields, ...numbered }
      : { ...fields, ...numbered };
  }

  /** The keys every figure has, numbered or not; `gaps` owns or refuses the gaps of its caption. */
  private figure(
    figure: SolutionFigure,
    at: Path,
    gaps: GapPolicy,
  ): Extract<IrSolutionItem, { type: "figure" | "plot" }> {
    const shown = {
      alt: figure.alt,
      ...optional(
        "caption",
        figure.caption &&
          this.inlineOf(figure.caption, [...at, "caption"], gaps),
      ),
      width: figure.width,
    };
    if ("plot" in figure) {
      const plot = this.plot(figure.plot, [...at, "plot"], inPlot(gaps));
      return { type: "plot", ...shown, ...plot };
    }
    return { type: "figure", ...shown, ...this.file(figure) };
  }

  /** What a plot draws, in cells of its grid (`src/plot/geometry.ts`), with its numbers in the document's language. */
  private plot(
    plot: Plot,
    at: Path,
    gaps: GapPolicy,
  ): Pick<IrPlot, "x" | "y" | "lines" | "points"> {
    const label = (value: InlineSource | undefined, where: Path) =>
      optional(
        "label",
        value && this.inlineOf(value, [...at, ...where, "label"], gaps),
      );
    const axis = (name: "x" | "y") => ({
      ...axisCells(plot[name]),
      numbers: tickNumbers(plot[name], this.decimal),
      ...optional("major", majorInterval(plot[name])),
      ...label(plot[name].label, [name]),
    });
    const paths = linePaths(plot);
    return {
      x: axis("x"),
      y: axis("y"),
      lines: plot.lines.map((line, index) => {
        // The schema requires a visible path. Disconnected pieces belong to the same series and label.
        const [path = [], ...pieces] = (paths[index] ?? []).map((corners) =>
          corners.map((corner) => [...corner]),
        );
        return {
          path,
          ...optional("pieces", "function" in line ? pieces : undefined),
          ...label(line.label, ["lines", index]),
        };
      }),
      points: plot.points.map((point, index) => ({
        at: [...inCells(pairOf(point.at), plot)],
        ...label(point.label, ["points", index]),
      })),
    };
  }

  private textOf(value: TextSource, at: Path, gaps: GapPolicy): TextRoot {
    if (!this.foldedAway(at)) {
      const parsed = parseText(value, { ...this.parse, gaps });
      if (parsed.ok) return parsed.value;
      this.reportInValue(parsed.finding, at);
    }
    return { type: "root", children: [] };
  }

  /** The inline text `value` at `at`; `emptyHint` replaces the hint for a value of only whitespace (a table cell's). */
  private inlineOf(
    value: InlineSource,
    at: Path,
    gaps: GapPolicy,
    { emptyHint }: { readonly emptyHint?: string } = {},
  ): InlineRoot {
    if (!this.foldedAway(at)) {
      const parsed = parseInlineText(value, { ...this.parse, gaps });
      if (parsed.ok) return parsed.value;
      const { finding } = parsed;
      this.reportInValue(
        finding.code === "text/empty" && emptyHint !== undefined
          ? { ...finding, hint: emptyHint }
          : finding,
        at,
      );
    }
    return { type: "root", children: [] };
  }

  /**
   * Reports a line break of the text at `at` that its YAML style folded away (`src/text/folded.ts`). The text is
   * then not parsed: the grammar would report what the folding made of it.
   */
  private foldedAway(at: Path): boolean {
    const node = scalarAt(this.yaml, at);
    const lines = node && foldedLines(node, this.yaml.source);
    const finding = lines && foldedLineBreak(lines);
    if (finding === undefined) return false;
    this.report(finding, this.yaml.locate(finding.offset));
    return true;
  }

  /** Reports a grammar error, whose offset is in the value at `at`. */
  private reportInValue(finding: Finding, at: Path): void {
    this.report(finding, locateInValue(this.yaml, at, finding.offset));
  }

  private report(
    { code, message, hint }: Finding,
    location: SourceLocation,
  ): void {
    this.diagnostics.push({ code, message, hint, location });
  }
}

/** The printed forms before the document's locale is loaded: printing a target then is a bug in the builder. */
function notLoaded(): never {
  throw new Error(
    "a target was printed before the document's locale was loaded",
  );
}

/**
 * The decimal separator of the locale strings `labels`. A locale that failed to load is already reported; its
 * formulas are then still linted, with a point.
 */
function decimalOf(labels: Readonly<Record<string, string>>): DecimalSeparator {
  return labels.decimal === "," ? "," : ".";
}

/** `{ key: value }`, or nothing for an absent value: the IR leaves out what has no value. */
function optional<K extends string, V>(
  key: K,
  value: V | undefined,
): Partial<Record<K, V>> {
  return value === undefined ? {} : ({ [key]: value } as Partial<Record<K, V>>);
}

/** `value` without the given keys. */
function without<T extends object, K extends keyof T>(
  value: T,
  keys: readonly K[],
): Omit<T, K> {
  const removed = new Set<PropertyKey>(keys);
  return Object.fromEntries(
    Object.entries(value).filter(([key]) => !removed.has(key)),
  ) as Omit<T, K>;
}
