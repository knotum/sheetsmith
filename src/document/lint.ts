/**
 * The document lint: rules that need more than one value, the config or the file system, so a schema cannot state
 * them (spec: _Ids and references_, _Part fields_, _Figure keys_, _Config_). It runs on a document that passed the
 * schema, before the shorthand is expanded, so every finding points at what the author wrote.
 *
 * - `lint/duplicate-id`: an id used twice among problems, parts, figures, tables, notes and code listings, or the
 *   reserved `main`.
 * - `lint/unknown-subject`: `subject` is not a key of the config's `subjects`.
 * - `lint/subject-name`: the config names the subject in no language the document's `lang` falls back to, so the
 *   title block would have no name to print.
 * - `lint/subject-folder`: the document lies in another subject folder than its `subject` names.
 * - `lint/missing-file`: a figure's `src` is not a file, or lies outside the content root, by its path or by a
 *   symbolic link (Typst reads nothing outside it).
 * - `lint/figure-file` (slice B5): a figure file whose content is not what its extension names (an SVG that is not
 *   UTF-8, a PNG or JPEG without its format's first bytes), reported at `src`; or an SVG that refers to another file
 *   (`src/svg/references.ts`), reported in the SVG at the reference. Typst would fail on either inside the package.
 *   Also a JPEG, on its own or embedded in an SVG, whose private metadata the build could not remove
 *   (docs/specs/photos.md; `src/image/jpeg.ts`, `src/svg/embedded.ts`).
 * - `lint/sentinel` (slice B5): an SVG figure with `styled: true` names a colour or a font family that is no sentinel
 *   (`src/svg/sentinels.ts`). Reported in the SVG file, at the value, once per file, since that is where it is fixed.
 * - `schema/missing-field`: a figure without `source` or `license` and without a script of the same name beside it;
 *   the schema alone cannot see the script.
 * - `lint/gap-in-string`: `{{` or a `\gap` command in a field of the text class `string` (a title, a topic, a figure's
 *   `alt`, …). Such a field is never parsed and is printed as written, the alt text into every student PDF, so what
 *   an author meant as a gap would print its answer there (spec: _Rules of the arc_, "not in alt text").
 * - `lint/missing-solution`: a part without `solution` that owns no gap. It needs the parsed gaps and their owners,
 *   so it runs on the IR (`missingSolutions`), after the builder has assigned them (spec: _Gaps_, "Ownership"). A
 *   `choices`, `truefalse` or `matching` field, whose boxes the solution variant fills in, exempts a part too.
 * - `lint/missing-key-entry` (docs/specs/key-coverage.md): a part the key would not list. Only on request
 *   (`check --require-key`, `LintContext.requireKey`), and on the IR as well (`missingKeyEntries`).
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import type { Config } from "../config/schema.ts";
import type { Diagnostic, Finding } from "../errors.ts";
import { isFile, liesOutside } from "../files.ts";
import { cleanJpeg, JPEG_SIGNATURE } from "../image/jpeg.ts";
import { fallbacks, nameIn } from "../locale/tag.ts";
import type { DocumentInput } from "../schema/document.ts";
import { workFields } from "../schema/fields.ts";
import type { Canvas } from "../schema/canvas.ts";
import { figureShape } from "../schema/figure.ts";
import type {
  Item,
  Part,
  SideItem,
  SolutionFigure,
  SolutionItem,
} from "../schema/items.ts";
import { gapOwners } from "../ir/gaps.ts";
import { partsOf } from "../ir/paths.ts";
import type { Ir, IrPart } from "../ir/schema.ts";
import { locateInValue, locatePath, type Path } from "../schema/validate.ts";
import { embeddedFindings } from "../svg/embedded.ts";
import { referenceFindings } from "../svg/references.ts";
import { sentinelFindings } from "../svg/sentinels.ts";
import { GAP_LIKE } from "../text/syntax.ts";
import { locator, type YamlFile } from "../yaml/load.ts";
import { MAIN_PROBLEM_ID } from "./normalise.ts";

/** What the lint knows beyond the document: each part is optional, and a rule without its part is skipped. */
export interface LintContext {
  /** The content root; without it, figure paths are not checked against it. */
  readonly root?: string | undefined;
  /** The loaded config; without it, the subject is not checked against its subjects. */
  readonly config?: Config | undefined;
  /** The subject folder the document lies in. */
  readonly subjectFolder?: string | undefined;
  /** Whether every part must have an entry in the key (`check --require-key`). */
  readonly requireKey?: boolean | undefined;
  /** Whether image paths must work under a new folder name (`new --from`). */
  readonly forCopy?: boolean | undefined;
}

/** Lints a validated document; `yaml` is its loaded file, for the positions. */
export function lintDocument(
  document: DocumentInput,
  yaml: YamlFile,
  context: LintContext = {},
): Diagnostic[] {
  const problems = problemsOf(document);
  const at = (
    where: Path,
    code: Diagnostic["code"],
    message: string,
    hint: string,
    key = false,
  ): Diagnostic => ({
    code,
    message,
    hint,
    location: locatePath(yaml, where, { key }),
  });
  return [
    ...duplicateIds(problems, yaml, at),
    ...subjectFindings(document, context, at),
    ...figureFindings(problems, yaml.file, context, at),
    ...gapsInStrings(document, problems, yaml),
  ];
}

type At = (
  where: Path,
  code: Diagnostic["code"],
  message: string,
  hint: string,
  key?: boolean,
) => Diagnostic;

/** A problem as written: an entry of `problems`, or the document itself in the `items` shorthand. */
interface ProblemView {
  readonly id?: { readonly value: string; readonly path: Path };
  readonly items: readonly Item[];
  readonly itemsPath: Path;
}

function problemsOf(document: DocumentInput): readonly ProblemView[] {
  if (document.items !== undefined) {
    return [{ items: document.items, itemsPath: ["items"] }];
  }
  return (document.problems ?? []).map((problem, index) => ({
    id: { value: problem.id, path: ["problems", index, "id"] },
    items: problem.items,
    itemsPath: ["problems", index, "items"],
  }));
}

/** Every item of `problem` the author wrote, with its path: its items and, in reading order, those of its side blocks. */
function* itemsOf(
  problem: ProblemView,
): Generator<{ item: Item | SideItem; path: Path }> {
  for (const [index, item] of problem.items.entries()) {
    const path = [...problem.itemsPath, index];
    yield { item, path };
    if (!("side" in item)) continue;
    for (const [entry, inner] of item.side.items.entries()) {
      yield { item: inner, path: [...path, "side", "items", entry] };
    }
  }
}

/** Every id the author wrote, in document order: each problem's id, then the ids of its items. */
function* idsOf(
  problems: readonly ProblemView[],
): Generator<{ value: string; path: Path; what: string }> {
  for (const problem of problems) {
    if (problem.id !== undefined) yield { ...problem.id, what: "problem" };
    for (const { item, path: itemPath } of itemsOf(problem)) {
      if ("part" in item) {
        yield {
          value: item.part.id,
          path: [...itemPath, "part", "id"],
          what: "part",
        };
      }
      yield* blockIds(item, itemPath);
    }
  }
}

/**
 * The ids of a block item that may have them - a figure, each figure of a row or a side block, a table, a note or a
 * code listing - with their paths and which of them each is.
 */
function blockIds(
  item: Item | SideItem,
  itemPath: Path,
): { value: string; path: Path; what: string }[] {
  const entries: [string | undefined, Path, string][] =
    "figure" in item
      ? [[item.figure.id, [...itemPath, "figure", "id"], "figure"]]
      : "figures" in item
        ? item.figures.map((figure, index) => [
            figure.id,
            [...itemPath, "figures", index, "id"],
            "figure",
          ])
        : "side" in item
          ? [
              [
                item.side.figure.id,
                [...itemPath, "side", "figure", "id"],
                "figure",
              ],
            ]
          : "table" in item
            ? [[item.table.id, [...itemPath, "table", "id"], "table"]]
            : "note" in item
              ? [[item.note.id, [...itemPath, "note", "id"], "note"]]
              : "code" in item
                ? [[item.code.id, [...itemPath, "code", "id"], "code listing"]]
                : [];
  return entries.flatMap(([value, path, what]) =>
    value === undefined ? [] : [{ value, path, what }],
  );
}

function duplicateIds(
  problems: readonly ProblemView[],
  yaml: YamlFile,
  at: At,
): Diagnostic[] {
  const first = new Map<string, { path: Path; what: string }>();
  const findings: Diagnostic[] = [];
  for (const { value, path: where, what } of idsOf(problems)) {
    if (value === MAIN_PROBLEM_ID) {
      findings.push(
        at(
          where,
          "lint/duplicate-id",
          `the id "${MAIN_PROBLEM_ID}" is reserved`,
          `${MAIN_PROBLEM_ID} is the id of the single problem of a document written with items, so references stay the same in both forms: choose another id for this ${what}.`,
        ),
      );
      continue;
    }
    const earlier = first.get(value);
    if (earlier === undefined) {
      first.set(value, { path: where, what });
      continue;
    }
    findings.push(
      at(
        where,
        "lint/duplicate-id",
        `the id "${value}" is already used by the ${earlier.what} on line ${locatePath(yaml, earlier.path).line}`,
        "Ids are unique in a document across problems, parts, figures, tables, notes and code listings, so a reference names one thing: rename one of them.",
      ),
    );
  }
  return findings;
}

function subjectFindings(
  document: DocumentInput,
  context: LintContext,
  at: At,
): Diagnostic[] {
  const { subject } = document;
  const { config, subjectFolder } = context;
  if (config !== undefined && !Object.hasOwn(config.subjects, subject)) {
    const known = Object.keys(config.subjects);
    return [
      at(
        ["subject"],
        "lint/unknown-subject",
        `the subject "${subject}" is not one of the config's subjects`,
        `Use one of the subjects in sheetsmith.config.yaml (${known.join(", ")}), or add "${subject}" there with its name per language.`,
      ),
    ];
  }
  const lang = document.lang ?? config?.lang;
  const names = config?.subjects[subject];
  if (
    names !== undefined &&
    lang !== undefined &&
    nameIn(names, lang) === undefined
  ) {
    return [
      at(
        ["subject"],
        "lint/subject-name",
        `the subject "${subject}" has no name in the document's language "${lang}"`,
        `The title block prints the subject's name: add ${fallbacks(lang).at(-1) ?? lang}: <name> to subjects.${subject} in sheetsmith.config.yaml.`,
      ),
    ];
  }
  if (subjectFolder !== undefined && subjectFolder !== subject) {
    return [
      at(
        ["subject"],
        "lint/subject-folder",
        `the document lies in the subject folder "${subjectFolder}", but its subject is "${subject}"`,
        `A document lies in documents/<subject>/<slug>/: move its folder to documents/${subject}/, or correct subject.`,
      ),
    ];
  }
  return [];
}

/** Every work field of `part`, the item at `itemPath`, with its path: a single field is written without an index. */
const fieldsOf = (part: Omit<Part, "page_break">, itemPath: Path) => {
  const at = [...itemPath, "part", "work"];
  return workFields(part.work).map((field, index) => ({
    field,
    path: Array.isArray(part.work) ? [...at, index] : at,
  }));
};

/**
 * Every figure the author wrote, with its path: figure items, the figures of rows and side blocks, the canvases of
 * parts (docs/specs/canvas.md) and the figures of solutions, also of the parts in a side block.
 */
function* figuresOf(
  problems: readonly ProblemView[],
): Generator<{ figure: SolutionFigure | Canvas; path: Path }> {
  for (const { item, path: itemPath } of problems.flatMap((problem) => [
    ...itemsOf(problem),
  ])) {
    yield* blockFigures(item, itemPath);
    if (!("part" in item)) continue;
    for (const { field, path: fieldPath } of fieldsOf(item.part, itemPath)) {
      if (!("canvas" in field)) continue;
      yield { figure: field.canvas, path: [...fieldPath, "canvas"] };
    }
    if (!Array.isArray(item.part.solution)) continue;
    for (const [block, entry] of item.part.solution.entries()) {
      yield* blockFigures(entry, [...itemPath, "part", "solution", block]);
    }
  }
}

/** The figures of one item or solution block at `at`: a figure, a row's figures, a side block's figure. */
function blockFigures(
  item: Item | SideItem | SolutionItem,
  at: Path,
): { figure: SolutionFigure; path: Path }[] {
  if ("figure" in item)
    return [{ figure: item.figure, path: [...at, "figure"] }];
  if ("figures" in item) {
    return item.figures.map((figure, index) => ({
      figure,
      path: [...at, "figures", index],
    }));
  }
  if ("side" in item) {
    return [{ figure: item.side.figure, path: [...at, "side", "figure"] }];
  }
  return [];
}

const ATTRIBUTION = ["source", "license"] as const;

function figureFindings(
  problems: readonly ProblemView[],
  file: string,
  context: LintContext,
  at: At,
): Diagnostic[] {
  const folder = path.dirname(file);
  const findings: Diagnostic[] = [];
  // Each figure file is read and checked once: its text if it is a readable SVG. The sentinel lint runs once per
  // file too, for the first figure with styled: true that shows it.
  const sources = new Map<string, string | undefined>();
  const linted = new Set<string>();
  for (const { figure, path: figurePath } of figuresOf(problems)) {
    // A plot is drawn from the document's own numbers: it has no file.
    if (!("src" in figure)) continue;
    const target = path.resolve(folder, figure.src);
    const srcPath = [...figurePath, "src"];
    if (context.root !== undefined && liesOutside(context.root, target)) {
      findings.push(
        at(
          srcPath,
          "lint/missing-file",
          `the figure "${figure.src}" lies outside the content root`,
          "The renderer reads only files inside the content root: move the file into the document folder, such as figures/, and point src at it.",
        ),
      );
      continue;
    }
    if (!isFile(target)) {
      findings.push(
        at(
          srcPath,
          "lint/missing-file",
          `the figure file "${figure.src}" does not exist`,
          "src is relative to the document folder, such as figures/pendulum.svg: correct the path, or add the file.",
        ),
      );
      continue;
    }
    // The IR remembers only the resolved image. Here we can still tell whether its path
    // goes up and back through the original slug, which would tie a copy to the original.
    if (
      context.forCopy &&
      path.posix.normalize(figure.src).startsWith("../") &&
      !liesOutside(folder, target)
    ) {
      const local = path.relative(folder, target).split(path.sep).join("/");
      findings.push(
        at(
          srcPath,
          "new/from-figure",
          `the image path "${figure.src}" depends on the original worksheet's folder name`,
          `Use "${local}" for src so the copy reads its own image. Then run the command again.`,
        ),
      );
    }
    if (!sources.has(target)) {
      const content = readFileSync(target);
      const unreadable = unreadableAs(path.extname(target), content);
      const svg =
        unreadable === undefined && target.endsWith(".svg")
          ? content.toString("utf8")
          : undefined;
      sources.set(target, svg);
      if (unreadable !== undefined) {
        findings.push(
          at(
            srcPath,
            "lint/figure-file",
            `the figure file "${figure.src}" ${unreadable}`,
            "A figure is an .svg (UTF-8 text), a .png or a .jpg with the content its extension names: export it again in that format, or correct the extension.",
          ),
        );
      } else if (svg !== undefined) {
        findings.push(
          ...svgDiagnostics(target, svg, referenceFindings),
          ...svgDiagnostics(target, svg, embeddedFindings),
        );
      } else if (target.endsWith(".jpg")) {
        const cleaned = cleanJpeg(content);
        if (!cleaned.ok) {
          findings.push(
            at(
              srcPath,
              "lint/figure-file",
              `the JPEG "${figure.src}" ${cleaned.reason}, so its private metadata cannot be removed`,
              "Open the photo in an image editor and export it again as an ordinary JPEG without metadata, or as a PNG.",
            ),
          );
        }
      }
    }
    const svg = sources.get(target);
    if (figure.styled !== false && svg !== undefined && !linted.has(target)) {
      linted.add(target);
      findings.push(...svgDiagnostics(target, svg, sentinelFindings));
    }
    // A figure drawn by a script beside it is the repository's own work; any other figure needs its attribution.
    const script = `${target.slice(0, -path.extname(target).length)}.py`;
    if (isFile(script)) continue;
    for (const key of ATTRIBUTION) {
      if (figure[key] !== undefined) continue;
      findings.push(
        at(
          figurePath,
          "schema/missing-field",
          `missing required key "${key}" in the figure "${figure.src}"`,
          `Add it. ${figureShape[key].description ?? ""}`,
        ),
      );
    }
  }
  return findings;
}

/** The findings `lint` makes in the SVG text `source` of the file `file`, placed in that file. */
function svgDiagnostics(
  file: string,
  source: string,
  lint: (svg: string) => Finding[],
): Diagnostic[] {
  const locate = locator(file, source);
  return lint(source).map(({ code, offset, message, hint }) => ({
    code,
    message,
    hint,
    location: locate(offset),
  }));
}

/** The first bytes of a PNG file (its signature) and of a JPEG file (its start-of-image marker). */
const SIGNATURES: Readonly<Record<string, Uint8Array>> = {
  ".png": Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
  ".jpg": JPEG_SIGNATURE,
};

/**
 * Why the content of a figure file with the extension `extension` is not what Typst reads by that extension, or
 * nothing: an SVG is UTF-8 text, a PNG or a JPEG starts with its format's bytes. Typst fails on either inside the
 * package, so the check reports it at the figure's `src`; what Typst finds in a readable file the build reports
 * (`src/render/figures.ts`).
 */
function unreadableAs(extension: string, content: Buffer): string | undefined {
  const signature = SIGNATURES[extension];
  if (signature !== undefined) {
    return content.subarray(0, signature.length).equals(signature)
      ? undefined
      : `is no ${extension === ".png" ? "PNG" : "JPEG"} image`;
  }
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(content);
    return undefined;
  } catch {
    return "is not UTF-8 text";
  }
}

/**
 * Every field of the text class `string` the author wrote, with its path (spec: _Text classes_): the document's
 * title, topic, eyebrow, source, unit, tags, authors and school, each problem's title and source, and each figure's `alt` and
 * `source`, wherever it stands, a code field's `starter` and `language`, and a listing's `body` and `language`, also in a
 * solution. Slices that add string fields add them here.
 */
function* stringFields(
  document: DocumentInput,
  problems: readonly ProblemView[],
): Generator<{ value: string; path: Path }> {
  const { title, topic, tags, authors, level } = document;
  yield { value: title, path: ["title"] };
  yield { value: topic, path: ["topic"] };
  for (const key of ["eyebrow", "source", "unit"] as const) {
    const value = document[key];
    if (value !== undefined) yield { value, path: [key] };
  }
  for (const [index, tag] of (tags ?? []).entries()) {
    yield { value: tag, path: ["tags", index] };
  }
  for (const [index, author] of (authors ?? []).entries()) {
    yield { value: author, path: ["authors", index] };
  }
  if (typeof level === "object" && level.school !== undefined) {
    yield { value: level.school, path: ["level", "school"] };
  }
  for (const [index, problem] of (document.problems ?? []).entries()) {
    if (problem.title !== undefined) {
      yield { value: problem.title, path: ["problems", index, "title"] };
    }
    if (problem.source !== undefined) {
      yield { value: problem.source, path: ["problems", index, "source"] };
    }
  }
  for (const { figure, path: figurePath } of figuresOf(problems)) {
    yield { value: figure.alt, path: [...figurePath, "alt"] };
    if ("src" in figure && figure.source !== undefined) {
      yield { value: figure.source, path: [...figurePath, "source"] };
    }
  }
  for (const { item, path: itemPath } of problems.flatMap((problem) => [
    ...itemsOf(problem),
  ])) {
    yield* listingStrings(item, itemPath);
    if (!("part" in item)) continue;
    for (const { field, path: fieldAt } of fieldsOf(item.part, itemPath)) {
      if (!("code" in field)) continue;
      for (const key of ["language", "starter"] as const) {
        const value = field[key];
        if (value !== undefined) yield { value, path: [...fieldAt, key] };
      }
    }
    if (!Array.isArray(item.part.solution)) continue;
    for (const [block, entry] of item.part.solution.entries()) {
      yield* listingStrings(entry, [...itemPath, "part", "solution", block]);
    }
  }
}

/** The string fields of the item or solution block at `at` if it is a code listing (docs/specs/listings.md). */
function* listingStrings(
  item: Item | SideItem | SolutionItem,
  at: Path,
): Generator<{ value: string; path: Path }> {
  if (!("code" in item)) return;
  const { language, body } = item.code;
  if (language !== undefined) {
    yield { value: language, path: [...at, "code", "language"] };
  }
  yield { value: body, path: [...at, "code", "body"] };
}

function gapsInStrings(
  document: DocumentInput,
  problems: readonly ProblemView[],
  yaml: YamlFile,
): Diagnostic[] {
  return [...stringFields(document, problems)].flatMap(({ value, path }) => {
    const match = GAP_LIKE.exec(value);
    if (match === null) return [];
    const what = match[0].startsWith("{") ? "{{" : String.raw`\gap`;
    const field = path.findLast((key) => typeof key === "string") ?? "";
    return [
      {
        code: "lint/gap-in-string",
        message: `${what} in ${field}, a field that is printed as written`,
        hint:
          field === "body"
            ? "A listing is printed as written, so a gap here would print its answer: show the code without that piece and ask for it in a part, or give the answer in the solution. If the language itself needs two braces, write { { with a space where it allows one, or use other code."
            : field === "starter"
              ? "A starter is printed as written, also into the student variants, so a gap here would print its answer. Code that needs these characters itself cannot be a starter: use other code, or leave that line for the students to write."
              : "This field is never parsed, so a gap here would print its answer, also into the student variants (the alt text of a figure is part of every PDF). Rephrase it without the answer, or write { { with a space for two braces.",
        location: locateInValue(yaml, path, match.index),
      },
    ];
  });
}

/**
 * Whether a field of `part` holds its answers itself (`correct` marks, or the `match` of each prompt), which the
 * solution and the key show: the types of `is-ticked` in `typst/src/choices.typ`. Gaps are not looked at: they count
 * through their owner, in whatever field they sit.
 */
const hasTickedField = (part: IrPart): boolean =>
  part.work.some(({ type }) =>
    ["choices", "truefalse", "matching"].includes(type),
  );

/**
 * `lint/missing-solution` for every part of `ir` (built from `yaml`) without a solution that owns no gap and has no
 * `choices`, `truefalse` or `matching` field: the solution variant would show nothing for it.
 */
export function missingSolutions(ir: Ir, yaml: YamlFile): Diagnostic[] {
  const owners = gapOwners(ir);
  return [...partsOf(ir)].flatMap(({ part, path: where }) => {
    if (
      part.solution !== undefined ||
      owners.has(part.id) ||
      hasTickedField(part)
    ) {
      return [];
    }
    return [
      {
        code: "lint/missing-solution",
        message: `the part "${part.id}" has no solution`,
        hint: "Add solution: (text, or a list of blocks) for the solution variant, a gap such as {{answer}} in the prompt, or a choices, truefalse or matching field; without any of them, the solution variant shows no answer for this part. For own measurements in an open table, say what readings to expect.",
        location: locatePath(yaml, where, { key: true }),
      },
    ];
  });
}

/**
 * `lint/missing-key-entry` for every part of `ir` (built from `yaml`) that the key leaves out: no `result`, no gap of
 * its own and no field that holds its answers itself, the three things `key-lines` in `typst/src/key.typ` lists.
 */
export function missingKeyEntries(ir: Ir, yaml: YamlFile): Diagnostic[] {
  const owners = gapOwners(ir);
  return [...partsOf(ir)].flatMap(({ part, path: where }) => {
    if (
      part.result !== undefined ||
      owners.has(part.id) ||
      hasTickedField(part)
    ) {
      return [];
    }
    // An ordinary space for the label's no-break space, so a search for "1 b)" finds the message.
    const label = part.printed.replaceAll("\u00a0", " ");
    return [
      {
        code: "lint/missing-key-entry",
        message: `the part ${label} (id "${part.id}") has no entry in the answer key`,
        hint: "Add result: with the final answer; the key prints neither solution: nor answer:. For an open task, give the expected points or a sample answer as the result. If the key should leave this part out, check without --require-key.",
        location: locatePath(yaml, where, { key: true }),
      },
    ];
  });
}
