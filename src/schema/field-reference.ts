/**
 * Writes the field reference `docs/public/fields.md` from the JSON Schemas of the config and the document, so every key
 * an author can write is listed with what the validation accepts (docs/specs/field-reference.md). `generate.ts` runs it.
 *
 * Every map with documented keys becomes a section. A new key or map appears by itself; `SECTIONS` only gives a map a
 * better title and a link into the guides. A map that repeats an earlier one, such as a figure in a solution, is
 * described by its difference. `verify` stops at a schema keyword this module does not know and at a key without a
 * description, so neither is left out in silence.
 */
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";

import { availableLocales } from "../locale/tag.ts";
import { listOf } from "./one-key.ts";
import { length } from "./values.ts";

/** The parts of a JSON Schema that zod writes for the content files. */
interface Json {
  readonly $ref?: string;
  readonly $defs?: Readonly<Record<string, Json>>;
  readonly type?: string;
  readonly description?: string;
  readonly default?: unknown;
  readonly const?: unknown;
  readonly enum?: readonly unknown[];
  readonly pattern?: string;
  readonly minLength?: number;
  readonly propertyNames?: Json;
  readonly minimum?: number;
  readonly exclusiveMinimum?: number;
  readonly maximum?: number;
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly items?: Json;
  readonly anyOf?: readonly Json[];
  readonly oneOf?: readonly { readonly required?: readonly string[] }[];
  readonly properties?: Readonly<Record<string, Json>>;
  readonly additionalProperties?: Json | false;
  readonly required?: readonly string[];
  readonly dependentRequired?: Readonly<Record<string, readonly string[]>>;
}

/** What `SECTIONS` may say about a map. */
interface Entry {
  readonly title?: string;
  readonly guide?: string;
  readonly note?: string;
}

interface Section extends Entry {
  readonly title: string;
  readonly schema: Json;
  readonly children: Section[];
  /** The earlier section this one repeats but for a few keys. */
  readonly base: Section | undefined;
  body: string;
}

/**
 * Titles and guide links by the title of the section above and the key: `Part.work`. A map without an entry is titled
 * `Part: work`.
 */
const SECTIONS: Readonly<Record<string, Entry>> = {
  Config: {
    guide: "authoring.md#content-root-and-config",
    note: "The file `sheetsmith.config.yaml` at the content root. `publish` is reserved for a later publishing command and does not limit `build`.",
  },
  "Config.suffixes": { title: "Suffixes" },
  Document: {
    guide: "authoring.md#documents-problems-and-parts",
    note: "The file `documents/<subject>/<slug>/document.yaml`. `level`, `difficulty`, `duration`, `tags`, `params` and `meta` are stored but not printed. `publish` and `default_variant` are reserved for a later publishing command.",
  },
  "Document.level": { title: "Level" },
  "Document.params": { title: "Param" },
  "Document.given": { title: "Given value" },
  "Document.problems": {
    title: "Problem",
    guide: "authoring.md#documents-problems-and-parts",
  },
  "Document.items": {
    title: "Item",
    guide: "authoring.md#documents-problems-and-parts",
  },
  "Item.part": {
    title: "Part",
    guide: "authoring.md#documents-problems-and-parts",
  },
  "Part.work": {
    title: "Work field",
    guide: "authoring.md#writing-space-and-page-breaks",
  },
  "Work field.canvas": {
    title: "Canvas",
    guide: "authoring.md#canvases-to-draw-on",
    note: "Either `plot`, with an optional `width`, or `src` with its `height`. Only `write` prints a canvas, so the prompt has to make sense without it. It never splits across pages, and an image wider than its column at this `height`, or a plot whose `width` is a length wider than its column, fails the build.",
  },
  "Work field.table": {
    title: "Table to fill in",
    guide: "authoring.md#tables-to-fill-in",
    note: "With a number for `rows`, `write` prints the head and all empty rows, `compact` the head and one empty row (with `transpose`, one empty column), `solution` only the head, or nothing if the part's `solution` has a `table` block, and `key` nothing. With a list of rows, `write` and `compact` print the given values and leave the gaps empty, `solution` prints the table with its answers, and `key` lists the answers under the part.",
  },
  "Work field.choices": {
    title: "Choice",
    guide: "authoring.md#choices-and-truefalse-statements",
  },
  "Work field.truefalse": {
    title: "Statement",
    guide: "authoring.md#choices-and-truefalse-statements",
  },
  "Part.solution": {
    title: "Solution block",
    guide: "authoring.md#documents-problems-and-parts",
  },
  "Part.answer": { title: "Answer" },
  "Item.figure": { title: "Figure", guide: "figures.md" },
  "Figure.plot": { title: "Plot", guide: "plots.md" },
  "Plot.x": { title: "Horizontal axis", guide: "plots.md#axes" },
  "Plot.y": { title: "Vertical axis", guide: "plots.md#axes" },
  "Plot.lines": { title: "Plot line", guide: "plots.md#lines" },
  "Plot.points": { title: "Plot point", guide: "plots.md#points" },
  "Item.figures": {
    title: "Figure in a row or side block",
    guide: "figures.md#rows-and-side-blocks",
  },
  "Item.side": {
    title: "Side block",
    guide: "figures.md#rows-and-side-blocks",
  },
  "Side block.items": { title: "Side item" },
  "Item.wordbank": { title: "Word bank", guide: "authoring.md#word-bank" },
  "Item.code": { title: "Code listing", guide: "authoring.md#code-listings" },
  "Item.table": { title: "Table", guide: "authoring.md#tables-and-notes" },
  "Item.note": { title: "Note", guide: "authoring.md#tables-and-notes" },
};

const LENGTH = z.toJSONSchema(length).pattern;

/** Whether a string schema accepts `''`, such as that of a table cell. */
const allowsEmpty = ({ minLength = 0, pattern }: Json): boolean =>
  minLength === 0 &&
  (pattern === undefined || new RegExp(pattern, "u").test(""));

const code = (value: unknown): string =>
  `\`${value === "" ? "''" : typeof value === "string" ? value : JSON.stringify(value)}\``;
const codes = (values: readonly unknown[]) => values.map(code);
const keysOf = (schema: Json) => Object.keys(schema.properties ?? {});

/** Prose for a table cell: YAML and formulas become code, so that Markdown does not typeset `$x$`. */
const prose = (text: string): string =>
  text
    .replace(/`[^`]*`|\{\{.*?\}\}|\{[^{}]*\}|\$[^$]+\$|</g, (part) => {
      if (part === "<") return "\\<";
      return part.startsWith("`") ? part : `\`${part}\``;
    })
    .replaceAll("|", "\\|");

/** The anchor GitHub gives a heading. */
const anchor = (title: string): string =>
  title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replaceAll(" ", "-");
const link = ({ title }: Section) => `[${title}](#${anchor(title)})`;

/** "2 to 8", "at least 1", or nothing without a limit worth naming. */
function range(schema: Json): string {
  // zod gives every whole number the safe integers as limits.
  const unlessSafe = (limit?: number) =>
    Math.abs(limit ?? 0) === Number.MAX_SAFE_INTEGER ? undefined : limit;
  const min = unlessSafe(schema.minimum) ?? schema.minItems;
  const above = schema.exclusiveMinimum;
  const max = unlessSafe(schema.maximum) ?? schema.maxItems;
  const least =
    above === undefined
      ? min === undefined
        ? ""
        : `at least ${min}`
      : `above ${above}`;
  if (max === undefined) return least;
  if (min === max) return String(max);
  if (min !== undefined) return `${min} to ${max}`;
  return [least, `at most ${max}`].filter(Boolean).join(", ");
}

const withRange = (what: string, schema: Json): string => {
  const limits = range(schema);
  return limits === "" ? what : `${what} (${limits})`;
};

/** Whether a key is needed: what `required`, `oneOf`, `dependentRequired` and `default` say about it. */
function need(schema: Json, key: string): string {
  const needs = schema.dependentRequired ?? {};
  if (schema.required?.includes(key)) return "required";
  if (schema.oneOf?.some(({ required }) => required?.includes(key)))
    return "choose one";
  const owners = needs[key];
  if (owners !== undefined) {
    const demanded = owners.every((owner) => needs[owner]?.includes(key));
    return `${demanded ? "required" : "only"} with ${listOf(codes(owners))}`;
  }
  const value = schema.properties?.[key]?.default;
  // The keys of a map with a default have their own.
  const isMap = typeof value === "object" && !Array.isArray(value);
  return value === undefined || isMap ? "optional" : `default ${code(value)}`;
}

/** Keywords that say nothing about the accepted values, or that `resolve` follows. */
const NEUTRAL = ["$schema", "$defs", "$ref", "id", "description", "default"];

/** The keywords the page can express, by the form of the schema. */
const KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  anyOf: ["anyOf"],
  const: ["type", "const"],
  enum: ["type", "enum"],
  boolean: ["type"],
  integer: ["type", "minimum", "exclusiveMinimum", "maximum"],
  number: ["type", "minimum", "exclusiveMinimum", "maximum"],
  // A pattern other than that of a length is left to the description.
  string: ["type", "minLength", "pattern"],
  array: ["type", "items", "minItems", "maxItems"],
  object: [
    "type",
    "properties",
    "required",
    "oneOf",
    "dependentRequired",
    "additionalProperties",
    "propertyNames",
  ],
  any: [],
};

/** Whether `schema` is a small map that one line describes: undocumented optional keys that all take the same. */
function isShortMap(schema: Json): boolean {
  const [first, ...others] = Object.values(schema.properties ?? {});
  return (
    first !== undefined &&
    first.$ref === undefined &&
    first.properties === undefined &&
    first.description === undefined &&
    others.every((other) => isDeepStrictEqual(other, first)) &&
    keysOf(schema).every((key) => need(schema, key) === "optional")
  );
}

/**
 * Stops at anything in `schema`, or in a schema inside it, that the page would leave out.
 *
 * @throws {Error} with the place and what is missing
 */
function verify(schema: Json, at: string, defs = schema.$defs ?? {}): void {
  const fail = (problem: string): never => {
    throw new Error(
      `field reference: ${at}: ${problem} (docs/specs/field-reference.md)`,
    );
  };
  const refuseOthers = (part: object, known: readonly string[], of: string) => {
    const unknown = Object.keys(part).filter((key) => !known.includes(key));
    if (unknown.length > 0)
      fail(`${of} with ${listOf(codes(unknown))} is not supported`);
  };
  const form =
    ["anyOf", "const", "enum"].find((keyword) => keyword in schema) ??
    schema.type ??
    "any";
  refuseOthers(
    schema,
    [...NEUTRAL, ...(KEYWORDS[form] ?? [])],
    `a schema of form "${form}"`,
  );
  refuseOthers(
    schema.propertyNames ?? {},
    ["type", "minLength", "pattern"],
    "propertyNames",
  );
  if ((schema.minLength ?? 1) !== 1) fail("only minLength 1 is supported");
  if (schema.type === "array" && schema.items === undefined)
    fail("a list needs a schema for its entries");
  for (const rule of schema.oneOf ?? []) {
    refuseOthers(rule, ["required"], "oneOf in a map");
    if (rule.required?.length !== 1)
      fail("oneOf in a map must name one required key each");
  }
  if (schema.properties !== undefined && schema.additionalProperties)
    fail("a map with both named and free keys is not supported");

  const short = isShortMap(schema);
  for (const [key, property] of Object.entries(schema.properties ?? {})) {
    const target = defs[property.$ref?.replace("#/$defs/", "") ?? ""];
    if (!short && !(property.description ?? target?.description))
      fail(`"${key}" has no description; add one with .describe()`);
    verify(property, `${at}.${key}`, defs);
  }
  if (schema.items) verify(schema.items, `${at}[]`, defs);
  if (schema.additionalProperties)
    verify(schema.additionalProperties, `${at}.*`, defs);
  for (const each of schema.anyOf ?? []) verify(each, at, defs);
  for (const [name, each] of Object.entries(schema.$defs ?? {}))
    verify(each, `${at}#${name}`, defs);
}

/** The keys in the order of the schema, each followed by the options that only it takes. */
function ordered(schema: Json): string[] {
  const owner = (key: string) =>
    need(schema, key).startsWith("choose")
      ? undefined
      : schema.dependentRequired?.[key]?.[0];
  const keys = keysOf(schema);
  return keys
    .filter((key) => owner(key) === undefined)
    .flatMap((key) => [key, ...keys.filter((other) => owner(other) === key)]);
}

/** The text of `docs/public/fields.md`. */
export function fieldReference(config: Json, document: Json): string {
  const sections: Section[] = [];
  const used = new Set<string>();

  const resolve = (schema: Json): Json => {
    if (schema.$ref === undefined) return schema;
    const target = document.$defs?.[schema.$ref.replace("#/$defs/", "")];
    if (target === undefined)
      throw new Error(`field reference: cannot resolve ${schema.$ref}`);
    return { ...target, ...schema };
  };

  /** Whether `key` means the same in both maps. */
  const same = (a: Json, b: Json, key: string): boolean =>
    isDeepStrictEqual(a.properties?.[key], b.properties?.[key]) &&
    need(a, key) === need(b, key);
  const sameKeys = (a: Json, b: Json) =>
    keysOf(a).filter((key) => same(a, b, key));

  function add(path: string, title: string, schema: Json, parent?: Section) {
    const entry = SECTIONS[path];
    const section: Section = {
      title,
      ...entry,
      schema,
      children: [],
      // Most of the keys of both maps: a few in common, such as `text`, do not make two maps alike.
      base: sections.find(
        (other) =>
          sameKeys(schema, other.schema).length * 2 >
          Math.max(keysOf(schema).length, keysOf(other.schema).length),
      ),
      body: "",
    };
    if (sections.some((other) => anchor(other.title) === anchor(section.title)))
      throw new Error(
        `field reference: two sections "${section.title}"; a key with several kinds of map is not supported`,
      );
    if (entry !== undefined) used.add(path);
    sections.push(section);
    parent?.children.push(section);
    return section;
  }

  /** The keys of `base` that `schema` lacks: " without `id`". */
  const without = (schema: Json, base: Json): string => {
    const missing = keysOf(base).filter((key) => !keysOf(schema).includes(key));
    return missing.length === 0 ? "" : ` without ${listOf(codes(missing))}`;
  };

  /** A map: a link to its section, new or known, or the keys of a short map and their one value. */
  function map(schema: Json, section: Section, key: string): string {
    const [first] = Object.values(schema.properties ?? {});
    if (first !== undefined && isShortMap(schema))
      return `map with ${listOf(codes(keysOf(schema)))}: ${value(first, section, key)}`;
    const known = sections.find(
      (other) =>
        sameKeys(schema, other.schema).length === keysOf(schema).length,
    );
    if (known !== undefined)
      return `${link(known)}${without(schema, known.schema)}`;
    return link(
      add(
        `${section.title}.${key}`,
        `${section.title}: ${key}`,
        schema,
        section,
      ),
    );
  }

  /** What the validation accepts for the `key` of `section`. */
  function value(property: Json, section: Section, key: string): string {
    const schema = resolve(property);
    if (schema.anyOf !== undefined) {
      // Lists last: "list of string or `fill`" would read as a list of both.
      const isList = (each: Json) => Number(each.type === "array");
      const forms = schema.anyOf.toSorted((a, b) => isList(a) - isList(b));
      return [...new Set(forms.map((each) => value(each, section, key)))].join(
        " or ",
      );
    }
    if (schema.const !== undefined) return code(schema.const);
    if (schema.enum !== undefined) return listOf(codes(schema.enum));
    switch (schema.type) {
      case "boolean":
        return "`true` or `false`";
      case "integer":
        return withRange("whole number", schema);
      case "number":
        return withRange("number", schema);
      case "string":
        if (schema.pattern === LENGTH) return "length";
        return allowsEmpty(schema) ? "string (may be empty)" : "string";
      case "array":
        return `${withRange("list", schema)} of ${value(schema.items ?? {}, section, key)}`;
      case "object":
        if (schema.properties !== undefined) return map(schema, section, key);
        if (schema.additionalProperties)
          return `map from your keys to ${value(schema.additionalProperties, section, key)}`;
        break;
      case undefined:
        if (Object.keys(schema).length === 0) return "any value";
    }
    throw new Error(
      `field reference: unknown form of "${key}" in "${section.title}": ${JSON.stringify(schema)}`,
    );
  }

  /** The description of a key and, for a list, of its entries unless they have a section. */
  function meaning(property: Json): string {
    const schema = resolve(property);
    const entries = schema.items && resolve(schema.items);
    return [
      schema.description ?? "",
      entries && entries.properties === undefined ? meaning(entries) : "",
    ]
      .filter(Boolean)
      .join(" ");
  }

  function body(section: Section): string {
    const { schema, base, guide, note } = section;
    const rows = ordered(schema)
      .filter((key) => base === undefined || !same(schema, base.schema, key))
      .map((key) => {
        const property = schema.properties?.[key] ?? {};
        return `| ${code(key)} | ${need(schema, key)} | ${value(property, section, key).replaceAll("|", "\\|")} | ${prose(meaning(property))} |`;
      });
    return [
      note,
      base && `Like ${link(base)}${without(schema, base.schema)}, except for:`,
      [
        "| Field | Use | Value | Meaning |",
        "| --- | --- | --- | --- |",
        ...rows,
      ].join("\n"),
      guide && `More in the [guide](${guide}).`,
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  verify(config, "config");
  verify(document, "document");
  const roots = [
    add("Config", "Config", config),
    add("Document", "Document", document),
  ];
  // The list grows while it is read, level by level: a map is described where it is nearest to the top.
  for (const section of sections) section.body = body(section);

  const unused = Object.keys(SECTIONS).filter((path) => !used.has(path));
  if (unused.length > 0)
    throw new Error(
      `field reference: SECTIONS names maps that do not exist: ${unused.join(", ")}`,
    );

  const contents = (list: readonly Section[], indent = ""): string[] =>
    list.flatMap((section) => [
      `${indent}- ${link(section)}`,
      ...contents(section.children, `${indent}  `),
    ]);
  const text = (section: Section): string[] => [
    `${roots.includes(section) ? "##" : "###"} ${section.title}\n\n${section.body}`,
    ...section.children.flatMap(text),
  ];
  const shared = keysOf(document).filter((key) => keysOf(config).includes(key));

  return `${[
    "<!-- Generated from the zod schemas by `just schema`. Do not edit; see docs/specs/field-reference.md. -->",
    "# Field reference",
    "Every key you can write in the config and in a document. For a first sheet and for examples, start with [authoring](authoring.md).",
    `**Config and document.** The config holds the settings of all documents in the folder. A document can set ${listOf(codes(shared)).replace(" or ", " and ")} itself; its value then replaces the config's. All other keys belong to one of the two files only. An unknown key is an error.`,
    `For example, \`header_fields: [name, date]\` in the config prints that fill-in line on every student sheet, and \`header_fields: []\` in one document hides the line there. \`lang\` can be ${listOf(codes(availableLocales))}, also with a region such as \`de-CH\`.`,
    [
      "**Use** says when to write a key:",
      "",
      "- `required`: always, wherever its map is written.",
      "- `choose one`: exactly one of the keys marked so in the table.",
      "- `only with` another key: an option of that key, an error without it.",
      "- `required with` another key: write both or neither.",
      "- `default`: the value that applies without the key.",
      "- `optional`: may be left out. If something else applies then, the meaning says so.",
    ].join("\n"),
    "**Value** says what to write. A `length` is a number above 0 with its unit, such as `40mm` or `4.5cm`. A `string` has at least one character; one that _may be empty_ can also be `''`. Quote a string that YAML would read as something else, such as `'2.50'`. Where the meaning says _inline text_, and in blocks of text, you can use [formulas and markup](text-math.md). `check` also tests rules between fields, which the meaning or the guide names.",
    `## Contents\n\n${contents(roots).join("\n")}`,
    ...roots.flatMap(text),
  ].join("\n\n")}\n`;
}
