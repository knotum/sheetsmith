/**
 * `sheetsmith check` without the printing: find the content root, load its config, find its documents and load each
 * one (YAML, schema, document lint, text grammar) into its IR. Every error found is collected, so one run reports
 * all of them. Later slices add the formula lint to the document loader (`src/document/load.ts`).
 */
import { SheetsmithError, type Diagnostic } from "./errors.ts";
import type { Config } from "./config/schema.ts";
import {
  discoverDocuments,
  findRoot,
  type DocumentEntry,
} from "./config/discover.ts";
import { loadConfig } from "./config/load.ts";
import { loadDocument, type DocumentContext } from "./document/load.ts";
import type { Ir } from "./ir/schema.ts";

export interface CheckOptions {
  /** The working directory: where the search for the content root starts. */
  readonly cwd: string;
  /** `--root`: the content root, relative to `cwd`. */
  readonly root?: string | undefined;
  /** Check only the document with this slug. */
  readonly slug?: string | undefined;
}

export interface CheckReport {
  /** The absolute path of the content root. */
  readonly root: string;
  /** The config, when it loaded without errors. */
  readonly config?: Config;
  /** The documents that were checked. */
  readonly documents: readonly DocumentEntry[];
  /** The IR of every checked document without an error, in the order of `documents`. */
  readonly irs: readonly Ir[];
  readonly diagnostics: readonly Diagnostic[];
}

/**
 * Checks the content root and its documents (or the one with `slug`).
 *
 * @throws {SheetsmithError} `config/not-found` without a content root, `config/unknown-slug` for a slug it lacks
 */
export function checkContent(options: CheckOptions): CheckReport {
  const root = findRoot(options.cwd, options.root);
  const config = loadConfig(root);
  const discovered = discoverDocuments(root);

  const documents =
    options.slug === undefined
      ? discovered.documents
      : discovered.documents.filter((entry) => entry.slug === options.slug);
  if (options.slug !== undefined && documents.length === 0) {
    const slugs = discovered.documents.map((entry) => entry.slug);
    throw new SheetsmithError(
      "config/unknown-slug",
      `no document with the slug "${options.slug}" in ${root}`,
      slugs.length === 0
        ? "This content root has no documents yet: each is documents/<subject>/<slug>/document.yaml."
        : `The slug is the folder name in documents/<subject>/<slug>/; this content root has: ${slugs.join(", ")}.`,
    );
  }

  const loaded = documents.map((entry) =>
    loadDocument(entry.file, {
      root,
      config: config.ok ? config.value : undefined,
      subjectFolder: entry.subject,
      slug: entry.slug,
    }),
  );
  return {
    root,
    ...(config.ok ? { config: config.value } : {}),
    documents,
    irs: loaded.flatMap((result) => (result.ok ? [result.value] : [])),
    diagnostics: [
      ...(config.ok ? [] : config.diagnostics),
      ...discovered.diagnostics,
      ...loaded.flatMap((result) => (result.ok ? [] : result.diagnostics)),
    ],
  };
}

/**
 * Checks one document file (an absolute path). Without a context (a lone file, as the negative fixtures are), the
 * rules that need the content root or the config are skipped and the config's defaults apply.
 */
export function checkDocument(
  file: string,
  context: DocumentContext = {},
): readonly Diagnostic[] {
  const loaded = loadDocument(file, context);
  return loaded.ok ? [] : loaded.diagnostics;
}
