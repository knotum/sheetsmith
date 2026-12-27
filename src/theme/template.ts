/**
 * Token templates (spec: _Theme_): strings such as the footer's `"{t.page} {page} / {pages}"`. A template may hold
 * the placeholders `{page}`, `{pages}`, `{title}`, `{topic}`, `{subject}`, `{license}`, `{authors}`, `{source}`, `{variant}` and
 * `{t.<locale key>}`; a locale string may hold the same ones, one level deep, so `{t.…}` inside a locale string is
 * not allowed. An unknown placeholder is an error, found when the theme or the locale is loaded, so a build never
 * starts with one.
 *
 * Templates are expanded in Node, per document and variant, before Typst runs (`expandTemplate`): Typst receives
 * a list of text segments and page counters and never parses a template, so the rule has one implementation, and
 * only the two counters, which only Typst knows, stay placeholders. An empty value removes its placeholder and one
 * adjacent " · ", so `"{license} · {authors}"` without authors reads "MIT", not "MIT · ".
 */

import { z } from "zod";

import type { RefinementParams } from "../schema/validate.ts";

/** The placeholders a template may use besides `{t.<key>}`. */
export const TEMPLATE_FIELDS = [
  "page",
  "pages",
  "title",
  "topic",
  "subject",
  "license",
  "authors",
  "source",
  "variant",
] as const;
export type TemplateField = (typeof TEMPLATE_FIELDS)[number];

/** The two placeholders that Typst fills in, page by page. */
type Counter = Extract<TemplateField, "page" | "pages">;

/** The values of the other placeholders; an empty string is an empty value. */
export type TemplateValues = Readonly<
  Record<Exclude<TemplateField, Counter>, string>
>;

/** A piece of an expanded template, as Typst receives it: text, or the current page or the page count. */
export type TemplateSegment =
  { readonly text: string } | { readonly counter: Counter };

/**
 * An error in a template: a message and a hint. The schema that reads the template reports it at the template's
 * place with its own area (`theme/unknown-placeholder`, `locale/unknown-placeholder`).
 */
export interface TemplateProblem {
  readonly message: string;
  readonly hint: string;
}

/** The separator an empty value takes with it. */
const SEPARATOR = " · ";

type Piece =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "field"; readonly name: TemplateField }
  | { readonly kind: "locale"; readonly key: string };

const PLACEHOLDER = /\{([^{}]*)\}/g;

/**
 * Splits `source` into text and placeholders. With `localeKeys`, `{t.<key>}` may name one of them; without, it is
 * not allowed (a locale string). @returns the pieces, or the first unknown placeholder
 */
function parse(
  source: string,
  localeKeys: ReadonlySet<string> | undefined,
): { pieces: Piece[] } | { problem: TemplateProblem } {
  const pieces: Piece[] = [];
  let last = 0;
  for (const match of source.matchAll(PLACEHOLDER)) {
    const before = source.slice(last, match.index);
    if (/[{}]/.test(before)) {
      return { problem: unclosed(localeKeys) };
    }
    if (before !== "") pieces.push({ kind: "text", text: before });
    const name = match[1] ?? "";
    const field = TEMPLATE_FIELDS.find((candidate) => candidate === name);
    if (field !== undefined) {
      pieces.push({ kind: "field", name: field });
    } else if (name.startsWith("t.") && localeKeys?.has(name.slice(2))) {
      pieces.push({ kind: "locale", key: name.slice(2) });
    } else {
      return { problem: unknown(match[0], localeKeys) };
    }
    last = match.index + match[0].length;
  }
  const rest = source.slice(last);
  if (/[{}]/.test(rest)) return { problem: unclosed(localeKeys) };
  if (rest !== "") pieces.push({ kind: "text", text: rest });
  return { pieces };
}

/** What a template may use, for a hint. */
function allowed(localeKeys: ReadonlySet<string> | undefined): string {
  const fields = TEMPLATE_FIELDS.map((name) => `{${name}}`).join(", ");
  return localeKeys === undefined
    ? `A locale string may use ${fields}; {t.…} is not allowed inside a locale string (one level deep).`
    : `A token template may use ${fields} and {t.<key>} with a key of the locale: ${[...localeKeys].join(", ")}.`;
}

function unknown(
  placeholder: string,
  localeKeys: ReadonlySet<string> | undefined,
): TemplateProblem {
  return {
    message: `unknown placeholder "${placeholder}"`,
    hint: allowed(localeKeys),
  };
}

function unclosed(
  localeKeys: ReadonlySet<string> | undefined,
): TemplateProblem {
  return {
    message: "a brace that opens or closes no placeholder",
    hint: `Braces only enclose a placeholder, such as {page}. ${allowed(localeKeys)}`,
  };
}

/**
 * The first error in the template `source`, if it has one. `localeKeys` are the keys `{t.<key>}` may name; without
 * them, `source` is a locale string, which may not use `{t.…}`.
 */
export function templateProblem(
  source: string,
  localeKeys?: ReadonlySet<string>,
): TemplateProblem | undefined {
  const parsed = parse(source, localeKeys);
  return "problem" in parsed ? parsed.problem : undefined;
}

/**
 * Expands the template `source` with `values` and the locale strings `labels`. `source` and every locale string it
 * names must have passed `templateProblem`, as the theme and locale loaders ensure.
 *
 * @throws {Error} on an unknown placeholder, which is a bug: the loaders reject it with its position
 */
export function expandTemplate(
  source: string,
  values: TemplateValues,
  labels: Readonly<Record<string, string>>,
): TemplateSegment[] {
  return expand(source, values, labels, new Set(Object.keys(labels)));
}

function expand(
  source: string,
  values: TemplateValues,
  labels: Readonly<Record<string, string>>,
  localeKeys: ReadonlySet<string> | undefined,
): TemplateSegment[] {
  const parsed = parse(source, localeKeys);
  if ("problem" in parsed) {
    throw new Error(
      `template "${source}" was not checked: ${parsed.problem.message}`,
    );
  }
  type Expanded = { text: string } | { value: TemplateSegment[] };
  const expanded: Expanded[] = parsed.pieces.map((piece): Expanded => {
    switch (piece.kind) {
      case "text":
        return { text: piece.text };
      case "locale":
        // One level deep: the locale string is expanded without locale keys.
        return {
          value: expand(labels[piece.key] ?? "", values, labels, undefined),
        };
      case "field":
        return {
          value:
            piece.name === "page" || piece.name === "pages"
              ? [{ counter: piece.name }]
              : [{ text: values[piece.name] }],
        };
    }
  });

  // An empty value takes the separator after it, or else the one before it.
  expanded.forEach((entry, index) => {
    if (!("value" in entry) || !isEmpty(entry.value)) return;
    const next = expanded[index + 1];
    const previous = expanded[index - 1];
    if (
      next !== undefined &&
      "text" in next &&
      next.text.startsWith(SEPARATOR)
    ) {
      next.text = next.text.slice(SEPARATOR.length);
    } else if (
      previous !== undefined &&
      "text" in previous &&
      previous.text.endsWith(SEPARATOR)
    ) {
      previous.text = previous.text.slice(0, -SEPARATOR.length);
    }
  });

  const segments: TemplateSegment[] = [];
  for (const segment of expanded.flatMap((entry) =>
    "text" in entry ? [{ text: entry.text }] : entry.value,
  )) {
    const previous = segments.at(-1);
    if ("text" in segment && segment.text === "") continue;
    if ("text" in segment && previous !== undefined && "text" in previous) {
      segments[segments.length - 1] = { text: previous.text + segment.text };
    } else {
      segments.push(segment);
    }
  }
  return segments;
}

const isEmpty = (segments: readonly TemplateSegment[]): boolean =>
  segments.every((segment) => "text" in segment && segment.text === "");

/**
 * A template as a schema value: a string whose placeholders are all known. An unknown one is reported by the
 * schema validation at the template's place, as `code`. `localeKeys` as in `templateProblem`.
 */
export function templateString(
  code: "theme/unknown-placeholder" | "locale/unknown-placeholder",
  localeKeys?: ReadonlySet<string>,
): z.ZodString {
  return z.string().superRefine((value, context) => {
    const problem = templateProblem(value, localeKeys);
    if (problem === undefined) return;
    context.addIssue({
      code: "custom",
      message: problem.message,
      params: {
        code,
        hint: problem.hint,
      } satisfies RefinementParams,
    });
  });
}
