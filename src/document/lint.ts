/**
 * The document lint: rules that need more than one value, the config or the file system, so a schema cannot state
 * them (spec: _Ids and references_, _Part fields_, _Figure keys_, _Config_). It runs on a document that passed the
 * schema, before the shorthand is expanded, so every finding points at what the author wrote.
 *
 * - `lint/duplicate-id`: an id used twice among problems, parts and figures, or the reserved `main`. Tables, notes
 *   and code listings join the id space with their slices.
 * - `lint/unknown-subject`: `subject` is not a key of the config's `subjects`.
 * - `lint/subject-name`: the config names the subject in no language the document's `lang` falls back to, so the
 *   title block would have no name to print.
 * - `lint/subject-folder`: the document lies in another subject folder than its `subject` names.
 * - `lint/missing-file`: a figure's `src` is not a file, or lies outside the content root, by its path or by a
 *   symbolic link (Typst reads nothing outside it).
 * - `schema/missing-field`: a figure without `source` or `license` and without a script of the same name beside it;
 *   the schema alone cannot see the script.
 * - `lint/missing-solution`: a part without `solution` that owns no gap. A `choices`, `truefalse` or `matching`
 *   field will exempt a part too; those fields come with slice C1, which adds them to this rule.
 */
import { realpathSync } from "node:fs";
import path from "node:path";

import type { Config } from "../config/schema.ts";
import type { Diagnostic } from "../errors.ts";
import { isFile } from "../files.ts";
import { fallbacks, nameIn } from "../locale/tag.ts";
import type { DocumentInput } from "../schema/document.ts";
import { workFields } from "../schema/fields.ts";
import {
  figure as figureSchema,
  type Figure,
  type Item,
} from "../schema/items.ts";
import { locatePath, type Path } from "../schema/validate.ts";
import type { YamlFile } from "../yaml/load.ts";
import { MAIN_PROBLEM_ID } from "./normalise.ts";

/** What the lint knows beyond the document: each part is optional, and a rule without its part is skipped. */
export interface LintContext {
  /** The content root; without it, figure paths are not checked against it. */
  readonly root?: string | undefined;
  /** The loaded config; without it, the subject is not checked against its subjects. */
  readonly config?: Config | undefined;
  /** The subject folder the document lies in. */
  readonly subjectFolder?: string | undefined;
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
    ...missingSolutions(problems, at),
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

/** Every id the author wrote, in document order. */
function* idsOf(
  problems: readonly ProblemView[],
): Generator<{ value: string; path: Path; what: string }> {
  for (const problem of problems) {
    if (problem.id !== undefined) yield { ...problem.id, what: "problem" };
    for (const [index, item] of problem.items.entries()) {
      const itemPath = [...problem.itemsPath, index];
      if ("part" in item) {
        yield {
          value: item.part.id,
          path: [...itemPath, "part", "id"],
          what: "part",
        };
      }
      if ("figure" in item && item.figure.id !== undefined) {
        yield {
          value: item.figure.id,
          path: [...itemPath, "figure", "id"],
          what: "figure",
        };
      }
    }
  }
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
        "Ids are unique in a document across problems, parts and figures, so a reference names one thing: rename one of them.",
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

/** Every figure the author wrote, with its path: items and solution blocks. */
function* figuresOf(
  problems: readonly ProblemView[],
): Generator<{ figure: Omit<Figure, "id">; path: Path }> {
  for (const problem of problems) {
    for (const [index, item] of problem.items.entries()) {
      const itemPath = [...problem.itemsPath, index];
      if ("figure" in item) {
        yield { figure: item.figure, path: [...itemPath, "figure"] };
      }
      if ("part" in item && Array.isArray(item.part.solution)) {
        for (const [block, entry] of item.part.solution.entries()) {
          if (!("figure" in entry)) continue;
          yield {
            figure: entry.figure,
            path: [...itemPath, "part", "solution", block, "figure"],
          };
        }
      }
    }
  }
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
  for (const { figure, path: figurePath } of figuresOf(problems)) {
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
          `Add it. ${figureSchema.shape[key].description ?? ""}`,
        ),
      );
    }
  }
  return findings;
}

function missingSolutions(
  problems: readonly ProblemView[],
  at: At,
): Diagnostic[] {
  const findings: Diagnostic[] = [];
  for (const problem of problems) {
    for (const [index, item] of problem.items.entries()) {
      if (!("part" in item) || item.part.solution !== undefined) continue;
      if (ownedTexts(problem.items, index).some(mayHoldGap)) continue;
      findings.push(
        at(
          [...problem.itemsPath, index, "part"],
          "lint/missing-solution",
          `the part "${item.part.id}" has no solution`,
          "Add solution: (text, or a list of blocks) for the solution variant, or a gap such as {{answer}} in the prompt; without either, the solution variant shows nothing for this part.",
          true,
        ),
      );
    }
  }
  return findings;
}

/**
 * The texts whose gaps the part at `index` owns: its prompt and field labels, and the blocks after it up to the next
 * part (spec: _Gaps_, "Ownership"). Its `solution` and `result` never count: a gap there is an error.
 */
function ownedTexts(items: readonly Item[], index: number): string[] {
  const owner = items[index];
  if (owner === undefined || !("part" in owner)) return [];
  const texts = [
    owner.part.prompt,
    ...workFields(owner.part.work).flatMap((field) =>
      field.label === undefined ? [] : [field.label],
    ),
  ];
  for (const item of items.slice(index + 1)) {
    if ("part" in item) break;
    if ("text" in item) texts.push(item.text);
    if ("heading" in item) texts.push(item.heading);
    if ("figure" in item && item.figure.caption !== undefined) {
      texts.push(item.figure.caption);
    }
  }
  return texts;
}

/**
 * Whether a text may hold a gap: an unescaped `{{` (a text gap) or `\gap` followed by `{` or `[` (a math gap).
 *
 * Gaps are assigned to their parts in slice B2; until then this check errs towards seeing a gap (a `{{` inside
 * inline code counts), so it never demands a solution that a gap makes optional. A `{{` inside math is no gap but the
 * text grammar's `text/gap-in-math`, which fails the check on its own. B2 replaces this with the part's owned gaps.
 */
export function mayHoldGap(value: string): boolean {
  return /(?:^|[^\\])(?:\\\\)*\{\{/.test(value) || /\\gap\s*[[{]/.test(value);
}

/**
 * Whether the file `target` lies outside the directory `root`: by its path, or, for a file that exists, by where its
 * symbolic links lead, since the renderer reads the file the link points to.
 */
function liesOutside(root: string, target: string): boolean {
  if (isOutside(root, target)) return true;
  return isFile(target) && isOutside(realpathSync(root), realpathSync(target));
}

/** Whether the path `target` lies outside the directory `root`, without following links. */
function isOutside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return (
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  );
}
