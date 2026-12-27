/**
 * Validates a loaded YAML file against a zod schema and reports every issue at its place in the file: zod knows the
 * path of a wrong value, the YAML document knows where that path is. The config (`config/*`) and the document schema
 * (`schema/*`) both use it.
 *
 * Each field's `.describe()` text is its documentation in the generated JSON Schema (editor completion) and the hint
 * of an error about it, so the help an author sees in the editor and in `sheetsmith check` is one text.
 */
import { isMap, isNode, isScalar, isSeq, type Node, type Scalar } from "yaml";
import { z } from "zod";

import {
  byLocation,
  type Diagnostic,
  type ErrorCode,
  type SourceLocation,
} from "../errors.ts";
import { loadYamlFile, type YamlFile, type YamlResult } from "../yaml/load.ts";
import { sourceOffset } from "../yaml/scalar.ts";
import { laterKeys, listOf, refusedKeys } from "./one-key.ts";

export type Validated<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly diagnostics: readonly Diagnostic[] };

/** A path into a loaded YAML file: map keys and list indices. */
export type Path = readonly (string | number)[];

/**
 * What `validate` checks, as the area of its codes. Each area has the codes `unknown-key`, `missing-field` and
 * `wrong-type`: the registry must hold all of them, or the code built from the area is a type error.
 */
export type Area = "config" | "schema" | "theme" | "locale";

/**
 * The `params` of a custom issue that a schema refinement raises: its code, optionally the sibling key it conflicts
 * with, whether it points at the key rather than the value, and its own hint. Without `code` it is the area's
 * `wrong-type`, so a type that two areas share needs no code of its own. zod types `params` loosely, so ESLint
 * demands `satisfies RefinementParams` on it: then the compiler checks the code.
 *
 * With `sameAs` the error points at whichever of the two the author wrote last, so a value that clashes with a
 * default or an earlier key points at the one written second. Without `hint`, the hint is the description of the
 * field that holds the refined value.
 */
export interface RefinementParams {
  readonly code?: ErrorCode;
  readonly sameAs?: string;
  readonly at?: "key";
  readonly hint?: string;
}

/**
 * Validates `yaml` against `schema`. Errors are `<area>/unknown-key`, `<area>/missing-field` or `<area>/wrong-type`
 * (a value of the wrong type, outside an enumeration, or of the wrong form), and `schema/not-in-this-slice` for a
 * key that a later slice adds (`one-key.ts`; only the document schema has such keys). A refinement may name its own
 * code in its issue's `params` (`RefinementParams`).
 */
export function validate<Schema extends z.ZodType>(
  schema: Schema,
  yaml: YamlFile,
  area: Area,
): Validated<z.output<Schema>> {
  const result = schema.safeParse(yaml.document.toJS());
  if (result.success) return { ok: true, value: result.data };
  const diagnostics = result.error.issues
    .flatMap((issue) => describeIssue(issue, schema, yaml, area))
    .sort(byLocation);
  return { ok: false, diagnostics };
}

/** The place of the value at `path`, or of its key with `key: true`; a map's own place when the key is absent. */
export function locatePath(
  yaml: YamlFile,
  path: Path,
  options: { readonly key?: boolean } = {},
): SourceLocation {
  const last = path.at(-1);
  const node =
    options.key === true && last !== undefined
      ? keyNode(nodeAt(yaml, path.slice(0, -1)), last)
      : (nodeAt(yaml, path) ?? nodeAt(yaml, path.slice(0, -1)));
  return yaml.locate(node?.range?.[0] ?? 0);
}

/**
 * Places a path of the YAML file `file` (the config, or a document) for an error found after the file was checked, such
 * as a build's: the file is loaded once, on the first error; should it no longer load, the error is placed at its start.
 * Such a path comes from the IR, whose `work` is always a list: a single field written as a map is found without index.
 * The `body` of a listing is a list of lines there: line n is found in the author's string (`locateLine`).
 */
export function placeIn(file: string): (at: Path) => SourceLocation {
  let yaml: YamlResult | undefined;
  return (at) => {
    yaml ??= loadYamlFile(file);
    if (!yaml.ok) return { file, line: 1, column: 1 };
    const field = at.indexOf("work") + 1;
    const single = field > 0 && isMap(nodeAt(yaml.yaml, at.slice(0, field)));
    const path = single ? at.toSpliced(field, 1) : at;
    const line = path.at(-1);
    return path.at(-2) === "body" && typeof line === "number"
      ? locateLine(yaml.yaml, path.slice(0, -1), line)
      : locatePath(yaml.yaml, path);
  };
}

/** The place of the first character after the indentation of line `line` (from 0) in the string value at `path`. */
function locateLine(yaml: YamlFile, path: Path, line: number): SourceLocation {
  const value = scalarAt(yaml, path)?.value;
  const lines = typeof value === "string" ? value.split("\n") : [];
  const before = lines.slice(0, line).join("\n").length + (line > 0 ? 1 : 0);
  return locateInValue(
    yaml,
    path,
    before + Math.max(0, (lines[line] ?? "").search(/\S/)),
  );
}

/**
 * The place of the character at `valueOffset` in the string value at `path`: inside a block scalar, past its
 * indentation and folded line breaks. Used for errors that are found in a loaded value, such as the text grammar's.
 */
export function locateInValue(
  yaml: YamlFile,
  path: Path,
  valueOffset: number,
): SourceLocation {
  const node = scalarAt(yaml, path);
  if (node === undefined) return locatePath(yaml, path);
  return yaml.locate(sourceOffset(node, yaml.source, valueOffset));
}

/** The scalar node at `path`, if the value there is one. */
export function scalarAt(yaml: YamlFile, path: Path): Scalar | undefined {
  const node = nodeAt(yaml, path);
  return isScalar(node) ? node : undefined;
}

function describeIssue(
  issue: z.core.$ZodIssue,
  schema: z.ZodType,
  yaml: YamlFile,
  area: Area,
): Diagnostic[] {
  const path: Path = issue.path.map((key) =>
    typeof key === "number" ? key : String(key),
  );
  const at = (
    node: Node | undefined,
    code: ErrorCode,
    message: string,
    hint: string,
  ): Diagnostic => ({
    code,
    message,
    hint,
    location: yaml.locate(node?.range?.[0] ?? 0),
  });

  if (issue.code === "unrecognized_keys") {
    const target = objectAt(schema, path);
    const map = nodeAt(yaml, path);
    const allowed = allowedKeys(target);
    // A key of a later slice is reported as such; the other unknown keys of the same map are then most likely that
    // type's options, so they are left out rather than reported as typos.
    const later = target === undefined ? undefined : laterKeys.get(target);
    const laterFound = issue.keys.flatMap((key) => {
      const entry = later?.[key];
      return entry === undefined || !Object.hasOwn(later ?? {}, key)
        ? []
        : [{ key, ...entry }];
    });
    if (laterFound.length > 0) {
      return laterFound.map(({ key, slice, what }) =>
        at(
          keyNode(map, key),
          "schema/not-in-this-slice",
          `"${key}" is not available in this version of Sheetsmith`,
          `It is planned with ${what} (slice ${slice} of docs/specs/core.md). Remove it for now; the keys allowed here are: ${allowed.join(", ")}.`,
        ),
      );
    }
    // A key that is refused for a reason, such as `auto` of a word bank, says so.
    const reasons = new Map(
      Object.entries((target && refusedKeys.get(target)) ?? {}),
    );
    return issue.keys.map((key) => {
      const meant = likelyKey(key, target, map);
      return at(
        keyNode(map, key),
        `${area}/unknown-key`,
        `unknown key "${key}"${within(path)}`,
        reasons.get(key) ??
          `${meant === undefined ? "" : `Did you mean "${meant}"? `}Remove it or correct its spelling; the keys allowed here are: ${allowed.join(", ")}.`,
      );
    });
  }

  const parentPath = path.slice(0, -1);
  const last = path.at(-1);
  const parent = nodeAt(yaml, parentPath);
  const node = nodeAt(yaml, path);
  const hint = nearestDescription(schema, path) ?? issue.message;

  // An absent key fails a union in every branch at once, so it is caught before the union is looked into.
  const missing = (): Diagnostic[] => [
    at(
      parent,
      `${area}/missing-field`,
      `missing required key "${String(last)}"${within(parentPath)}`,
      `Add it. ${hint}`,
    ),
  ];
  const isMissing = last !== undefined && !yaml.document.hasIn(path);

  if (issue.code === "invalid_union") {
    if (isMissing) return missing();
    // A union such as "text or a list of items": the branch whose kind matches the value says what is wrong inside.
    const branch = matchingBranch(issue.errors);
    if (branch !== undefined) {
      return branch.flatMap((inner) =>
        describeIssue(
          { ...inner, path: [...issue.path, ...inner.path] },
          schema,
          yaml,
          area,
        ),
      );
    }
    return [
      at(
        node ?? parent,
        `${area}/wrong-type`,
        `${subjectOf(path)} cannot be ${found(node)}`,
        hint,
      ),
    ];
  }

  if (issue.code === "invalid_key" && last !== undefined) {
    return [
      at(
        keyNode(parent, last),
        `${area}/wrong-type`,
        `"${String(last)}" is not a valid key${within(parentPath)}`,
        nearestDescription(schema, parentPath) ?? issue.message,
      ),
    ];
  }

  if (issue.code === "custom") {
    const params = issue.params as RefinementParams | undefined;
    // The written place of the refined value, or of the sibling it clashes with, whichever comes later.
    const candidates: Path[] = [
      path,
      ...(params?.sameAs === undefined ? [] : [[...parentPath, params.sameAs]]),
    ];
    const start = (candidate: Path): number =>
      nodeAt(yaml, candidate)?.range?.[0] ?? -1;
    const chosen =
      candidates
        .filter((candidate) => start(candidate) >= 0)
        .sort((a, b) => start(b) - start(a))[0] ?? path;
    const chosenLast = chosen.at(-1);
    const target =
      params?.at === "key" && chosenLast !== undefined
        ? keyNode(nodeAt(yaml, chosen.slice(0, -1)), chosenLast)
        : (nodeAt(yaml, chosen) ?? parent);
    return [
      at(
        target,
        params?.code ?? `${area}/wrong-type`,
        issue.message,
        // A refinement is about the field as a whole, which its description explains.
        params?.hint ?? nearestDescription(schema, parentPath) ?? hint,
      ),
    ];
  }

  if (isMissing) return missing();

  return [
    at(
      node ?? parent,
      `${area}/wrong-type`,
      wrongValue(issue, path, node),
      quoteHint(hint, issue, node, schemaAt(schema, path)),
    ),
  ];
}

/**
 * The branch of a failed union to report: one whose failure is not that the value has the wrong kind at its root (a
 * map where text was expected, say). With several, the one with the fewest issues; with none, the union itself is
 * reported.
 */
function matchingBranch(
  branches: readonly (readonly z.core.$ZodIssue[])[],
): readonly z.core.$ZodIssue[] | undefined {
  const wrongKind = (issue: z.core.$ZodIssue): boolean =>
    issue.path.length === 0 &&
    (issue.code === "invalid_type" || issue.code === "invalid_value");
  return branches
    .filter((branch) => !branch.some(wrongKind))
    .sort((a, b) => a.length - b.length)[0];
}

/** What is wrong with a value, in the words of a YAML author. */
function wrongValue(
  issue: z.core.$ZodIssue,
  path: Path,
  node: Node | undefined,
): string {
  const subject = subjectOf(path);
  switch (issue.code) {
    case "invalid_type":
      return `${subject} must be ${EXPECTED[issue.expected] ?? issue.expected}, not ${found(node)}`;
    case "invalid_value":
      return `${subject} must be ${listOf(issue.values.map(String))}, not ${found(node)}`;
    case "invalid_format":
      return `${subject} has the wrong form: ${found(node)}`;
    case "too_small":
      if (issue.origin === "number") {
        return `${subject} must be ${issue.inclusive === false ? "above" : "at least"} ${String(issue.minimum)}, not ${found(node)}`;
      }
      // `.min(1)` on text or a list, the only other lower bound the schemas set.
      if (Number(issue.minimum) === 1 && issue.inclusive !== false) {
        return `${subject} must not be empty`;
      }
      return `${subject} is not valid: ${issue.message}`;
    case "too_big":
      if (issue.origin === "number") {
        return `${subject} must be ${issue.inclusive === false ? "below" : "at most"} ${String(issue.maximum)}, not ${found(node)}`;
      }
      return `${subject} is not valid: ${issue.message}`;
    default:
      return `${subject} is not valid: ${issue.message}`;
  }
}

const EXPECTED: Readonly<Record<string, string>> = {
  object: "a map",
  record: "a map",
  array: "a list",
  string: "text",
  number: "a number",
  int: "a whole number",
  boolean: "true or false",
};

/**
 * A number or `true` where text belongs loads as a number or a boolean, and `2.50` loses its zero on the way: the
 * hint says to quote it, when the quoted text would be valid there (an id must still start with a letter).
 */
function quoteHint(
  hint: string,
  issue: z.core.$ZodIssue,
  node: Node | undefined,
  field: z.ZodType | undefined,
): string {
  // Not for a union: quoting `level: 5` or `box: 40` would not make them valid.
  const expectsText =
    issue.code === "invalid_type" && issue.expected === "string";
  if (!expectsText || !isScalar(node)) return hint;
  if (typeof node.value !== "number" && typeof node.value !== "boolean") {
    return hint;
  }
  const quoted = node.source ?? String(node.value);
  if (field?.safeParse(quoted).success !== true) return hint;
  return `${hint} Text that looks like a number or true/false needs quotes: '${quoted}'.`;
}

/** The YAML value at a path as an author sees it: its text, or its kind for collections. */
function found(node: Node | undefined): string {
  if (isMap(node)) return "a map";
  if (isSeq(node)) return "a list";
  if (isScalar(node)) {
    if (node.value === null) return "empty";
    // JSON has no form for .inf and .nan.
    return typeof node.value === "number"
      ? String(node.value)
      : JSON.stringify(node.value);
  }
  return "empty";
}

/** `subjects.physics.en`, `publish[1]`. */
const label = (path: Path): string =>
  path
    .map((key, index) =>
      typeof key === "number" ? `[${key}]` : index === 0 ? key : `.${key}`,
    )
    .join("");

const subjectOf = (path: Path): string =>
  path.length === 0 ? "the file" : `"${label(path)}"`;

const within = (path: Path): string =>
  path.length === 0 ? "" : ` in "${label(path)}"`;

const nodeOrUndefined = (value: unknown): Node | undefined =>
  isNode(value) ? value : undefined;

/** The node at `path`; the document's root for the empty path. */
function nodeAt(yaml: YamlFile, path: Path): Node | undefined {
  const { document } = yaml;
  return nodeOrUndefined(
    path.length === 0 ? document.contents : document.getIn(path, true),
  );
}

/** The key node of `key` in the map `collection`; the map itself when the key is not found. */
function keyNode(collection: unknown, key: string | number): Node | undefined {
  if (!isMap(collection)) return nodeOrUndefined(collection);
  const pair = collection.items.find(
    (item) => isScalar(item.key) && String(item.key.value) === String(key),
  );
  return nodeOrUndefined(pair?.key) ?? collection;
}

/**
 * The schema that validates the value at `path`, with its wrappers (default, optional) still on. Through a union it
 * follows the first branch in which the path exists.
 */
function schemaAt(
  schema: z.ZodType | undefined,
  path: Path,
): z.ZodType | undefined {
  const [key, ...rest] = path;
  if (key === undefined) return schema;
  const inner = unwrap(schema);
  if (inner instanceof z.ZodUnion) {
    for (const option of inner.options as readonly z.ZodType[]) {
      const found = schemaAt(option, path);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  if (inner instanceof z.ZodObject) {
    return typeof key === "string" && Object.hasOwn(inner.shape, key)
      ? schemaAt(inner.shape[key] as z.ZodType, rest)
      : undefined;
  }
  if (inner instanceof z.ZodRecord) {
    return schemaAt(inner.valueType as z.ZodType, rest);
  }
  if (inner instanceof z.ZodArray) {
    return typeof key === "number"
      ? schemaAt(inner.element as z.ZodType, rest)
      : undefined;
  }
  return undefined;
}

/** A schema without its default, optional and nullable wrappers. */
function unwrap(schema: z.ZodType | undefined): z.ZodType | undefined {
  let current = schema;
  while (
    current instanceof z.ZodDefault ||
    current instanceof z.ZodOptional ||
    current instanceof z.ZodNullable
  ) {
    current = current.unwrap() as z.ZodType;
  }
  return current;
}

/**
 * The object schema of the map at `path`. Under a union (a field or a list of fields, say) it is the union's object
 * branch: only that branch can have reported an unknown key of the map.
 */
function objectAt(schema: z.ZodType, path: Path): z.ZodObject | undefined {
  const inner = unwrap(schemaAt(schema, path));
  if (inner instanceof z.ZodObject) return inner;
  if (!(inner instanceof z.ZodUnion)) return undefined;
  return (inner.options as readonly z.ZodType[])
    .map(unwrap)
    .find((option) => option instanceof z.ZodObject);
}

/** The keys a map may hold at this place. */
function allowedKeys(schema: z.ZodType | undefined): readonly string[] {
  return schema instanceof z.ZodObject ? Object.keys(schema.shape) : [];
}

/** Shorter keys, such as `x` and `alt`, are too close to each other to guess from. */
const MIN_GUESS = 4;

/**
 * The one allowed key that the unknown `key` of `map` most likely misspells: one edit away, not in the map yet, and
 * not ruled out by the type key beside it (`oneOf` and `dependentRequired` in the schema's metadata, `one-key.ts`).
 * Nothing when no key or several fit.
 */
function likelyKey(
  key: string,
  schema: z.ZodObject | undefined,
  map: Node | undefined,
): string | undefined {
  if (key.length < MIN_GUESS || !isMap(map)) return undefined;
  const { oneOf = [], dependentRequired = {} } = (schema?.meta() ?? {}) as {
    readonly oneOf?: readonly { readonly required: readonly string[] }[];
    readonly dependentRequired?: Readonly<Record<string, readonly string[]>>;
  };
  const types = oneOf.flatMap(({ required }) => required);
  const fits = (candidate: string): boolean => {
    const type = types.includes(candidate)
      ? candidate
      : dependentRequired[candidate]?.find((needed) => types.includes(needed));
    return (
      type === undefined ||
      !types.some((other) => other !== type && map.has(other))
    );
  };
  const close = allowedKeys(schema).filter(
    (candidate) => candidate.length >= MIN_GUESS && isOneEdit(key, candidate),
  );
  const [meant] = close;
  return close.length === 1 &&
    meant !== undefined &&
    !map.has(meant) &&
    fits(meant)
    ? meant
    : undefined;
}

/** Whether one inserted, missing or wrong character, or two swapped neighbours, tell two different words apart. */
function isOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  const restA = a.slice(start);
  const restB = b.slice(start);
  return (
    restA.slice(1) === restB.slice(1) ||
    restA.slice(1) === restB ||
    restA === restB.slice(1) ||
    (a[start] === b[start + 1] &&
      a[start + 1] === b[start] &&
      restA.slice(2) === restB.slice(2))
  );
}

/** The description of the field at `path`, or of its nearest described ancestor (a list's, for its items). */
function nearestDescription(schema: z.ZodType, path: Path): string | undefined {
  for (let length = path.length; length >= 0; length--) {
    const description = descriptionAt(schema, path.slice(0, length));
    if (description !== undefined) return description;
  }
  return undefined;
}

/** The first description on the way from the outermost wrapper to the inner schema at `path`. */
function descriptionAt(schema: z.ZodType, path: Path): string | undefined {
  let current = schemaAt(schema, path);
  while (current !== undefined) {
    if (current.description !== undefined) return current.description;
    const inner: z.ZodType | undefined = unwrap(current);
    if (inner === current) return undefined;
    current = inner;
  }
  return undefined;
}
