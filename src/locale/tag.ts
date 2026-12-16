/**
 * Which locale a language tag uses (spec: _Locales_, "`lang` falls back from region to language, then fails"):
 * `de-CH` uses `de-CH.yaml` if there is one, else `de.yaml`. The config's `lang` and a document's `lang` must name
 * a language with a locale, so the schema rejects any other tag where the author wrote it. Subject names in the
 * config fall back the same way.
 */
import { readdirSync } from "node:fs";

import { toolPaths } from "../paths.ts";
import type { RefinementParams } from "../schema/validate.ts";
import { languageTag } from "../schema/shared.ts";

/** The shipped locales by name (`en`), from the files in `locales/`. */
export const availableLocales: readonly string[] = readdirSync(
  toolPaths.locales,
)
  .filter((name) => name.endsWith(".yaml"))
  .map((name) => name.slice(0, -".yaml".length))
  .sort();

/** The tags `tag` falls back through: itself, then its language. */
export function fallbacks(tag: string): string[] {
  const language = tag.split("-", 1)[0] ?? tag;
  return language === tag ? [tag] : [tag, language];
}

/** The locale a document in `tag` uses, if one exists. */
export function localeFor(tag: string): string | undefined {
  return fallbacks(tag).find((candidate) =>
    availableLocales.includes(candidate),
  );
}

/** The entry of `names` (by language tag) for `tag`, with the same fallback: a subject's name in a language. */
export function nameIn(
  names: Readonly<Record<string, string>>,
  tag: string,
): string | undefined {
  return fallbacks(tag)
    .map((candidate) => names[candidate])
    .find((name) => name !== undefined);
}

/** A language tag that has a locale: the config's and a document's `lang`. */
export const localeTag = languageTag.refine(
  (tag) => localeFor(tag) !== undefined,
  {
    error: (issue) =>
      `there is no locale for the language "${String(issue.input)}"`,
    params: {
      code: "wrong-type",
      hint: `Sheetsmith has locales for: ${availableLocales.join(", ")}. A tag with a region, such as en-GB, uses its language's locale.`,
    } satisfies RefinementParams,
    // Only a well-formed tag has a language to look up.
    when: (payload) => payload.issues.length === 0,
  },
);
