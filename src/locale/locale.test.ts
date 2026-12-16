/**
 * Spec, _Locales_ (slice B6): "Every shipped locale is complete; a missing key fails the test suite. `lang` falls back
 * from region to language, then fails."
 *
 * Completeness has one source, the locale schema (`schema.ts`): it is closed and every key is required, so a shipped
 * locale that misses a key another one has, or has a key no other has, fails to load. Each row loads one file of
 * `locales/` as the build does, and its keys must be the schema's. The fallback rows name the locale a tag uses,
 * written by hand; a tag without one is refused where the author wrote it (negative fixtures
 * `schema-unknown-locale.yaml` and `config/unknown-locale`).
 */
import { expect, it } from "vitest";

import { loadLocale } from "./load.ts";
import { localeKeys } from "./schema.ts";
import { availableLocales, localeFor } from "./tag.ts";

it.each(availableLocales)("the shipped locale %s is complete", (name) => {
  const locale = loadLocale(name);
  expect(locale.ok ? [] : locale.diagnostics).toEqual([]);
  expect(Object.keys(locale.ok ? locale.value : {}).sort()).toEqual(
    [...localeKeys].sort(),
  );
});

it.each([
  { tag: "en", locale: "en" },
  { tag: "en-GB", locale: "en" },
  { tag: "de", locale: "de" },
  { tag: "de-CH", locale: "de" },
  { tag: "de-AT", locale: "de" },
  { tag: "fr", locale: undefined },
  { tag: "fr-CH", locale: undefined },
])("lang $tag uses the locale $locale", ({ tag, locale }) => {
  expect(localeFor(tag)).toBe(locale);
});
