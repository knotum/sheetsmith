/**
 * Loads a locale file (`locales/<name>.yaml`) with the YAML loader and the locale schema, so a broken string in a
 * locale is reported at its line like any author error. A locale is read once per process.
 */
import path from "node:path";

import { toolPaths } from "../paths.ts";
import { validate, type Validated } from "../schema/validate.ts";
import { loadYamlFile } from "../yaml/load.ts";
import { flattenLocale, localeSchema } from "./schema.ts";

const loaded = new Map<string, Validated<Readonly<Record<string, string>>>>();

/** The strings of the locale `name` (from `localeFor`), by dotted key. */
export function loadLocale(
  name: string,
): Validated<Readonly<Record<string, string>>> {
  const cached = loaded.get(name);
  if (cached !== undefined) return cached;
  const file = loadYamlFile(path.join(toolPaths.locales, `${name}.yaml`));
  const result: Validated<Readonly<Record<string, string>>> = !file.ok
    ? file
    : (() => {
        const validated = validate(localeSchema, file.yaml, "locale");
        return validated.ok
          ? { ok: true, value: flattenLocale(validated.value) }
          : validated;
      })();
  loaded.set(name, result);
  return result;
}
