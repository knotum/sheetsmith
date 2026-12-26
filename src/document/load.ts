/**
 * Loads one document and builds its IR: YAML with positions and lint (`src/yaml/`), the document schema, then the
 * document lint and the IR builder with the text grammar (`src/ir/`). As in the YAML loader, a layer runs only when
 * the one before found nothing, so an author never sees a lint finding about a value the schema already rejected.
 * The lint and the text grammar read a valid document independently, so their errors are reported together. The
 * rules that need the parsed text, such as a part's gaps for `lint/missing-solution`, run on the IR once it is built.
 */
import path from "node:path";

import { byLocation } from "../errors.ts";
import { buildIr, documentDefaults } from "../ir/build.ts";
import type { Ir } from "../ir/schema.ts";
import { documentSchema, type PageBudget } from "../schema/document.ts";
import { validate, type Validated } from "../schema/validate.ts";
import { loadYaml, loadYamlFile, type YamlResult } from "../yaml/load.ts";
import {
  lintDocument,
  missingKeyEntries,
  missingSolutions,
  type LintContext,
} from "./lint.ts";
import { normalise } from "./normalise.ts";

/** What loading knows beyond the file; without a part, the rules and values that need it fall back. */
export interface DocumentContext extends LintContext {
  /** The document's slug; without it, the name of the folder the file lies in. */
  readonly slug?: string | undefined;
}

/** A document without errors: its IR, and its page budget, which only the build's page check reads. */
export interface LoadedDocument {
  readonly ir: Ir;
  /** Whether the document has no `lang` of its own, so that the config's applies. */
  readonly inheritsLang: boolean;
  readonly maxPages: PageBudget | undefined;
}

/** Loads, validates and lints the document `file` (an absolute path) and builds its IR. */
export function loadDocument(
  file: string,
  context: DocumentContext = {},
): Validated<LoadedDocument> {
  return loadParsed(file, loadYamlFile(file), context);
}

/** The same for a document with the text `source` that is not written yet; `file` is where it will lie. */
export function loadDocumentSource(
  file: string,
  source: string,
  context: DocumentContext,
): Validated<LoadedDocument> {
  return loadParsed(file, loadYaml(file, source), context);
}

function loadParsed(
  file: string,
  loaded: YamlResult,
  context: DocumentContext,
): Validated<LoadedDocument> {
  if (!loaded.ok) return loaded;
  const validated = validate(documentSchema, loaded.yaml, "schema");
  if (!validated.ok) return validated;
  const findings = lintDocument(validated.value, loaded.yaml, context);
  const folder = path.dirname(file);
  const built = buildIr(normalise(validated.value), loaded.yaml, {
    slug: context.slug ?? path.basename(folder),
    root: context.root ?? folder,
    defaults: documentDefaults(context.config),
  });
  if (built.ok) {
    findings.push(...missingSolutions(built.value, loaded.yaml));
    if (context.requireKey === true) {
      findings.push(...missingKeyEntries(built.value, loaded.yaml));
    }
  }
  if (built.ok && findings.length === 0) {
    const { lang, max_pages: maxPages } = validated.value;
    const inheritsLang = lang === undefined;
    return { ok: true, value: { ir: built.value, inheritsLang, maxPages } };
  }
  const diagnostics = [...findings, ...(built.ok ? [] : built.diagnostics)];
  return { ok: false, diagnostics: diagnostics.sort(byLocation) };
}
