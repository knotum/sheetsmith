/**
 * Loads one document: YAML with positions and lint (`src/yaml/`), the document schema, the document lint, then the
 * shorthand expansion. As in the YAML loader, a layer runs only when the one before found nothing, so an author
 * never sees a lint finding about a value the schema already rejected.
 *
 * The result is what later stages read: slice A4 builds the IR from a `NormalisedDocument`.
 */
import { byLocation } from "../errors.ts";
import { documentSchema } from "../schema/document.ts";
import { validate, type Validated } from "../schema/validate.ts";
import { loadYamlFile } from "../yaml/load.ts";
import { lintDocument, type LintContext } from "./lint.ts";
import { normalise, type NormalisedDocument } from "./normalise.ts";

/** Loads, validates, lints and normalises the document `file` (an absolute path). */
export function loadDocument(
  file: string,
  context: LintContext = {},
): Validated<NormalisedDocument> {
  const loaded = loadYamlFile(file);
  if (!loaded.ok) return loaded;
  const validated = validate(documentSchema, loaded.yaml, "schema");
  if (!validated.ok) return validated;
  const findings = lintDocument(validated.value, loaded.yaml, context);
  if (findings.length > 0) {
    return { ok: false, diagnostics: findings.sort(byLocation) };
  }
  return { ok: true, value: normalise(validated.value) };
}
