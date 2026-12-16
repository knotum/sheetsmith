/**
 * Validates a loaded YAML file against a zod schema and reports every issue at its place in the file: zod knows the
 * path of a wrong value, the YAML document knows where that path is. The config (`config/*`) uses it now; the
 * document schema (`schema/*`) will use the same mapping.
 *
 * Each field's `.describe()` text is its documentation in the generated JSON Schema (editor completion) and the hint
 * of an error about it, so the help an author sees in the editor and in `sheetsmith check` is one text.
 */
import { isMap, isNode, isScalar, isSeq, type Node } from "yaml";
import { z } from "zod";

import { byLocation, type Diagnostic } from "../errors.ts";
import type { YamlFile } from "../yaml/load.ts";

export type Validated<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly diagnostics: readonly Diagnostic[] };

type Path = readonly (string | number)[];

/**
 * The `params` of a custom issue that a schema refinement raises: its code within the area, and optionally the
 * sibling key it conflicts with. The error then points at whichever of the two the author wrote last, so a value that
 * clashes with a default points at the value the author wrote.
 */
export interface RefinementParams {
  readonly code: string;
  readonly sameAs?: string;
}

/**
 * Validates `yaml` against `schema`. Errors are `<area>/unknown-key`, `<area>/missing-field` or `<area>/wrong-type`
 * (a value of the wrong type, outside an enumeration, or of the wrong form). A refinement names its own code in its
 * issue's `params` (see `RefinementParams`).
 */
export function validate<Schema extends z.ZodType>(
  schema: Schema,
  yaml: YamlFile,
  area: string,
): Validated<z.output<Schema>> {
  const result = schema.safeParse(yaml.document.toJS());
  if (result.success) return { ok: true, value: result.data };
  const diagnostics = result.error.issues
    .flatMap((issue) => describeIssue(issue, schema, yaml, area))
    .sort(byLocation);
  return { ok: false, diagnostics };
}

function describeIssue(
  issue: z.core.$ZodIssue,
  schema: z.ZodType,
  yaml: YamlFile,
  area: string,
): Diagnostic[] {
  const path: Path = issue.path.map((key) =>
    typeof key === "number" ? key : String(key),
  );
  const { document } = yaml;
  const at = (
    node: Node | undefined,
    code: string,
    message: string,
    hint: string,
  ): Diagnostic => ({
    code: `${area}/${code}`,
    message,
    hint,
    location: yaml.locate(node?.range?.[0] ?? 0),
  });

  if (issue.code === "unrecognized_keys") {
    const allowed = Object.keys(objectShape(schemaAt(schema, path)) ?? {});
    return issue.keys.map((key) =>
      at(
        keyNode(document.getIn(path, true), key),
        "unknown-key",
        `unknown key "${key}"${within(path)}`,
        `Remove it or correct its spelling; the keys allowed here are: ${allowed.join(", ")}.`,
      ),
    );
  }

  const parentPath = path.slice(0, -1);
  const last = path.at(-1);
  const parent = document.getIn(parentPath, true);
  const hint = nearestDescription(schema, path) ?? issue.message;

  if (issue.code === "invalid_key" && last !== undefined) {
    return [
      at(
        keyNode(parent, last),
        "wrong-type",
        `"${String(last)}" is not a valid key${within(parentPath)}`,
        nearestDescription(schema, parentPath) ?? issue.message,
      ),
    ];
  }

  if (issue.code === "custom") {
    const params = issue.params as RefinementParams | undefined;
    const candidates = [
      path,
      ...(params?.sameAs === undefined ? [] : [[...parentPath, params.sameAs]]),
    ].map((candidate) => nodeOrUndefined(document.getIn(candidate, true)));
    const written = candidates
      .filter((node) => node !== undefined)
      .sort((a, b) => (b.range?.[0] ?? 0) - (a.range?.[0] ?? 0));
    return [
      at(
        written[0] ?? nodeOrUndefined(parent),
        params?.code ?? "wrong-type",
        issue.message,
        // A refinement is about the field as a whole, which its description explains.
        nearestDescription(schema, parentPath) ?? hint,
      ),
    ];
  }

  if (last !== undefined && !document.hasIn(path)) {
    return [
      at(
        nodeOrUndefined(parent),
        "missing-field",
        `missing required key "${String(last)}"${within(parentPath)}`,
        `Add it. ${hint}`,
      ),
    ];
  }

  const node =
    nodeOrUndefined(document.getIn(path, true)) ?? nodeOrUndefined(parent);
  return [at(node, "wrong-type", wrongValue(issue, path, node), hint)];
}

/** What is wrong with a value, in the words of a YAML author. */
function wrongValue(
  issue: z.core.$ZodIssue,
  path: Path,
  node: Node | undefined,
): string {
  const subject = path.length === 0 ? "the file" : `"${label(path)}"`;
  switch (issue.code) {
    case "invalid_type":
      return `${subject} must be ${EXPECTED[issue.expected] ?? issue.expected}, not ${found(node)}`;
    case "invalid_value":
      return `${subject} must be one of ${issue.values.map(String).join(", ")}, not ${found(node)}`;
    case "invalid_format":
      return `${subject} has the wrong form: ${found(node)}`;
    case "too_small":
      // `.min(1)` on text or a list, the only bound the schemas set so far.
      if (
        (issue.origin === "string" || issue.origin === "array") &&
        Number(issue.minimum) === 1 &&
        issue.inclusive !== false
      ) {
        return `${subject} must not be empty`;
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

/** The YAML value at a path as an author sees it: its text, or its kind for collections. */
function found(node: Node | undefined): string {
  if (isMap(node)) return "a map";
  if (isSeq(node)) return "a list";
  if (isScalar(node)) {
    return node.value === null ? "empty" : JSON.stringify(node.value);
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

const within = (path: Path): string =>
  path.length === 0 ? "" : ` in "${label(path)}"`;

const nodeOrUndefined = (value: unknown): Node | undefined =>
  isNode(value) ? value : undefined;

/** The key node of `key` in the map `collection`; the map itself when the key is not found. */
function keyNode(collection: unknown, key: string | number): Node | undefined {
  if (!isMap(collection)) return nodeOrUndefined(collection);
  const pair = collection.items.find(
    (item) => isScalar(item.key) && String(item.key.value) === String(key),
  );
  return nodeOrUndefined(pair?.key) ?? collection;
}

/** The schema that validates the value at `path`, with its wrappers (default, optional) still on. */
function schemaAt(schema: z.ZodType, path: Path): z.ZodType | undefined {
  let current: z.ZodType | undefined = schema;
  for (const key of path) {
    const inner = unwrap(current);
    if (inner instanceof z.ZodObject) {
      current = Object.hasOwn(inner.shape, key)
        ? (inner.shape[key] as z.ZodType)
        : undefined;
    } else if (inner instanceof z.ZodRecord) {
      current = inner.valueType as z.ZodType;
    } else if (inner instanceof z.ZodArray) {
      current = inner.element as z.ZodType;
    } else {
      return undefined;
    }
  }
  return current;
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

function objectShape(
  schema: z.ZodType | undefined,
): Record<string, unknown> | undefined {
  const inner = unwrap(schema);
  return inner instanceof z.ZodObject ? inner.shape : undefined;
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
