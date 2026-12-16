/**
 * `sheetsmith check` without the printing: find the content root, load its config, find its documents and load each
 * one (YAML, schema, document lint). Every error found is collected, so one run reports all of them. Later slices
 * add the text grammar and the formula lint to the document loader (`src/document/load.ts`).
 */
import { SheetsmithError, type Diagnostic } from "./errors.ts";
import type { Config } from "./config/schema.ts";
import {
  discoverDocuments,
  findRoot,
  type DocumentEntry,
} from "./config/discover.ts";
import { loadConfig } from "./config/load.ts";
import type { LintContext } from "./document/lint.ts";
import { loadDocument } from "./document/load.ts";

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

  return {
    root,
    ...(config.ok ? { config: config.value } : {}),
    documents,
    diagnostics: [
      ...(config.ok ? [] : config.diagnostics),
      ...discovered.diagnostics,
      ...documents.flatMap((entry) =>
        checkDocument(entry.file, {
          root,
          config: config.ok ? config.value : undefined,
          subjectFolder: entry.subject,
        }),
      ),
    ],
  };
}

/**
 * Checks one document file (an absolute path). Without a context (a lone file, as the negative fixtures are), the
 * rules that need the content root or the config are skipped.
 */
export function checkDocument(
  file: string,
  context: LintContext = {},
): readonly Diagnostic[] {
  const loaded = loadDocument(file, context);
  return loaded.ok ? [] : loaded.diagnostics;
}
