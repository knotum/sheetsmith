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
 * Numbering: problems from 1 in document order; parts a, b, c, restarting in every problem; figures from 1 across
 * the whole document (spec: _Ids and references_). Figures inside a solution take no number: a solution is printed
 * only in one variant, and numbers must be identical in every variant.
 *
 * Formulas: the grammar hands every formula to the formula handler of `src/math/` (slice B1), which normalises it in
 * the document's language (its decimal separator comes from the locale) and lints it with KaTeX; a `math/*` error is
 * reported at its character like a grammar error. The locale is therefore loaded before any text is parsed.
 */
import path from "node:path";

import { configSchema, type Config } from "../config/schema.ts";
import type { NormalisedDocument } from "../document/normalise.ts";
import { loadLocale } from "../locale/load.ts";
import { localeFor, nameIn } from "../locale/tag.ts";
import type { Diagnostic, Finding, SourceLocation } from "../errors.ts";
import type { Problem } from "../schema/document.ts";
import { workFields, type WorkField } from "../schema/fields.ts";
import type { Figure, Item, Part, SolutionItem } from "../schema/items.ts";
import { variants } from "../schema/shared.ts";
import {
  locateInValue,
  scalarAt,
  type Path,
  type Validated,
} from "../schema/validate.ts";
import type { InlineSource, TextSource } from "../schema/values.ts";
import { formulaHandler } from "../math/formula.ts";
import type { DecimalSeparator } from "../math/normalise.ts";
import { foldedLineBreak } from "../text/folded.ts";
import type { InlineRoot, TextRoot } from "../text/nodes.ts";
import { parseInlineText, parseText } from "../text/parse.ts";
import type { ParseOptions } from "../text/syntax.ts";
import type { YamlFile } from "../yaml/load.ts";
import { foldedLines } from "../yaml/scalar.ts";
import {
  IR_VERSION,
  type Ir,
  type IrItem,
  type IrMeta,
  type IrPart,
  type IrProblem,
  type IrSolutionItem,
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

/** The student variant a download page offers first unless the document says otherwise (spec: _Document fields_). */
const DEFAULT_VARIANT = "write";

/**
 * The defaults of `config`, or without a config (a lone document file) the config schema's own defaults, so they
 * have one source.
 */
export function documentDefaults(config: Config | undefined): DocumentDefaults {
  const { lang, publish, license, header_fields } =
    config ?? configSchema.parse({ tool: "0.0.0", subjects: {} });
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
  const builder = new IrBuilder(yaml, options);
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
  private figures = 0;
  /** How text is parsed: with the formula handler for the document's language, once the locale is loaded. */
  private parse: ParseOptions = {};

  constructor(yaml: YamlFile, options: IrOptions) {
    this.yaml = yaml;
    this.options = options;
    this.folder = path.dirname(yaml.file);
  }

  document(document: NormalisedDocument): Ir {
    const lang = document.lang ?? this.options.defaults.lang;
    const labels = this.labels(lang, document.subject);
    this.parse = { formula: formulaHandler(decimalOf(labels)) };
    const meta = this.meta(document, lang);
    return {
      ir: IR_VERSION,
      form: "full",
      slug: this.options.slug,
      meta,
      labels,
      problems: document.problems.map((problem, index) =>
        this.problem(
          problem,
          index,
          document.shorthand ? [] : ["problems", index],
        ),
      ),
    };
  }

  private meta(document: NormalisedDocument, lang: string): IrMeta {
    const { defaults } = this.options;
    const { lead, given } = document;
    return {
      ...without(document, [
        "schema",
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
      ...optional("lead", lead && this.textOf(lead, ["lead"])),
      ...optional("given", given && this.given(given, ["given"])),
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

  /** `at` is the problem's path in the file: `[]` for the `items` shorthand, whose problem is the document. */
  private problem(problem: Problem, index: number, at: Path): IrProblem {
    let parts = 0;
    return {
      id: problem.id,
      number: index + 1,
      ...optional("title", problem.title),
      ...optional("source", problem.source),
      ...optional(
        "given",
        problem.given && this.given(problem.given, [...at, "given"]),
      ),
      items: problem.items.map((item, itemIndex) =>
        this.item(item, [...at, "items", itemIndex], () => partLabel(++parts)),
      ),
    };
  }

  private given(
    given: NonNullable<Problem["given"]>,
    at: Path,
  ): NonNullable<IrProblem["given"]> {
    return given.map(({ label, value }, index) => ({
      label: this.inlineOf(label, [...at, index, "label"]),
      value: this.inlineOf(value, [...at, index, "value"]),
    }));
  }

  private item(item: Item, at: Path, nextLabel: () => string): IrItem {
    if ("text" in item) {
      return { type: "text", content: this.textOf(item.text, [...at, "text"]) };
    }
    if ("heading" in item) {
      return {
        type: "heading",
        content: this.inlineOf(item.heading, [...at, "heading"]),
      };
    }
    if ("break" in item) {
      return {
        type: "break",
        variants: item.break.length === 0 ? [...variants] : item.break,
      };
    }
    if ("part" in item) {
      return this.part(item.part, [...at, "part"], nextLabel());
    }
    return {
      ...this.figure(item.figure, [...at, "figure"]),
      ...optional("id", item.figure.id),
      number: ++this.figures,
    };
  }

  private part(part: Part, at: Path, label: string): IrPart {
    const { solution, result, hints, mistakes } = part;
    return {
      type: "part",
      id: part.id,
      label,
      prompt: this.textOf(part.prompt, [...at, "prompt"]),
      work: workFields(part.work).map((field, index) =>
        this.field(
          field,
          Array.isArray(part.work) ? [...at, "work", index] : [...at, "work"],
        ),
      ),
      ...optional(
        "solution",
        solution && this.solution(solution, [...at, "solution"]),
      ),
      ...optional("result", result && this.inlineOf(result, [...at, "result"])),
      ...optional("answer", part.answer),
      ...optional(
        "hints",
        hints?.map((hint, index) => this.textOf(hint, [...at, "hints", index])),
      ),
      ...optional(
        "mistakes",
        mistakes?.map((mistake, index) =>
          this.textOf(mistake, [...at, "mistakes", index]),
        ),
      ),
      page_break: part.page_break ?? [],
    };
  }

  private field(field: WorkField, at: Path): IrWorkField {
    const label = optional(
      "label",
      field.label && this.inlineOf(field.label, [...at, "label"]),
    );
    return "lines" in field
      ? { type: "lines", lines: field.lines, ...label }
      : { type: "box", box: field.box, ...label };
  }

  /** A text solution becomes one text block, so the renderer reads one form. */
  private solution(
    solution: NonNullable<Part["solution"]>,
    at: Path,
  ): IrSolutionItem[] {
    if (!Array.isArray(solution)) {
      return [{ type: "text", content: this.textOf(solution, at) }];
    }
    return solution.map((item: SolutionItem, index): IrSolutionItem => {
      const itemAt = [...at, index];
      if ("text" in item) {
        return {
          type: "text",
          content: this.textOf(item.text, [...itemAt, "text"]),
        };
      }
      if ("heading" in item) {
        return {
          type: "heading",
          content: this.inlineOf(item.heading, [...itemAt, "heading"]),
        };
      }
      return this.figure(item.figure, [...itemAt, "figure"]);
    });
  }

  /** The keys every figure has, numbered or not. */
  private figure(
    figure: Omit<Figure, "id">,
    at: Path,
  ): Extract<IrSolutionItem, { type: "figure" }> {
    const file = path.resolve(this.folder, figure.src);
    return {
      type: "figure",
      src: path.relative(this.options.root, file).split(path.sep).join("/"),
      alt: figure.alt,
      ...optional(
        "caption",
        figure.caption && this.inlineOf(figure.caption, [...at, "caption"]),
      ),
      width: figure.width,
      styled: figure.styled,
      ...optional("source", figure.source),
      ...optional("license", figure.license),
    };
  }

  private textOf(value: TextSource, at: Path): TextRoot {
    if (!this.foldedAway(at)) {
      const parsed = parseText(value, this.parse);
      if (parsed.ok) return parsed.value;
      this.reportInValue(parsed.finding, at);
    }
    return { type: "root", children: [] };
  }

  private inlineOf(value: InlineSource, at: Path): InlineRoot {
    if (!this.foldedAway(at)) {
      const parsed = parseInlineText(value, this.parse);
      if (parsed.ok) return parsed.value;
      this.reportInValue(parsed.finding, at);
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

/**
 * The decimal separator of the locale strings `labels`. A locale that failed to load is already reported; its
 * formulas are then still linted, with a point.
 */
function decimalOf(labels: Readonly<Record<string, string>>): DecimalSeparator {
  return labels.decimal === "," ? "," : ".";
}

/** a, b, …, z, aa, ab, …: the label of the `n`th part of a problem (from 1). */
export function partLabel(n: number): string {
  let label = "";
  for (let rest = n; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    label = String.fromCharCode(97 + ((rest - 1) % 26)) + label;
  }
  return label;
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
