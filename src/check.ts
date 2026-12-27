/**
 * `sheetsmith check` without the printing: find the content root, load its config, find its documents and load each
 * one (YAML, schema, document lint, text grammar) into its IR; then load the config's theme and check the fonts each
 * document needs from it (`render/missing-font` for `font.math` and for a figure's font family,
 * `src/render/fonts.ts`), as `sheetsmith build` does before Typst runs. Every error found is collected, so one run
 * reports all of them. The check reads files only and never runs Typst.
 */
import { lstatSync, readFileSync } from "node:fs";
import path from "node:path";

import { SheetsmithError, type Diagnostic } from "./errors.ts";
import type { Config } from "./config/schema.ts";
import {
  discoverDocuments,
  findRoot,
  type DiscoveryDiagnostic,
  type DocumentEntry,
} from "./config/discover.ts";
import { CONFIG_FILE, loadConfig } from "./config/load.ts";
import { loadDocument, type DocumentContext } from "./document/load.ts";
import type { Ir } from "./ir/schema.ts";
import { buildDir } from "./ir/write.ts";
import { fontCheck } from "./render/fonts.ts";
import type { PageBudget } from "./schema/document.ts";
import { placeIn, type Validated } from "./schema/validate.ts";
import { loadTheme, type Theme } from "./theme/load.ts";

export interface CheckOptions {
  /** The working directory: where the search for the content root starts. */
  readonly cwd: string;
  /** `--root`: the content root, relative to `cwd`. */
  readonly root?: string | undefined;
  /** Check only the document with this slug. */
  readonly slug?: string | undefined;
  /** `--require-key`: report every part without an entry in the key. `sheetsmith build` never sets it. */
  readonly requireKey?: boolean | undefined;
}

export interface CheckReport {
  /** The absolute path of the content root. */
  readonly root: string;
  /** The config, when it loaded without errors. */
  readonly config?: Config;
  /** The documents that were checked. */
  readonly documents: readonly DocumentEntry[];
  /** Selected worksheet folders, even when their document.yaml is missing. */
  readonly folderSlugs: readonly string[];
  /** The IR of every checked document without an error, in the order of `documents`. */
  readonly irs: readonly Ir[];
  /** The page budgets of the documents in `irs` that set one, by slug. */
  readonly budgets: ReadonlyMap<string, PageBudget>;
  readonly diagnostics: readonly Diagnostic[];
  /**
   * What fails nothing: with a `slug`, documents missing elsewhere in the content root; then, once the theme is loaded,
   * its accepted print-safety findings. The CLI adds a note if a linked build folder prevents cleanup.
   */
  readonly notes: readonly Diagnostic[];
}

/**
 * Checks the content root and its documents (or the one with `slug`), and the fonts they need from the config's theme.
 *
 * @throws {SheetsmithError} as `normaliseContent` does
 */
export function checkContent(options: CheckOptions): CheckReport {
  const report = normaliseContent(options);
  if (report.config === undefined) return report;
  const theme = contentTheme(report.root, report.config);
  const fonts = theme.ok ? fontCheck(report.root, theme.value) : undefined;
  return {
    ...report,
    notes: [...report.notes, ...(theme.ok ? theme.value.notes : [])],
    diagnostics: [
      ...report.diagnostics,
      ...(theme.ok ? [] : theme.diagnostics),
      ...(fonts === undefined
        ? []
        : report.irs.flatMap((ir) => fonts(ir).diagnostics)),
    ],
  };
}

/** Loads the theme the config `config` of the content root `root` names; an error is placed at its `theme`. */
export function contentTheme(root: string, config: Config): Validated<Theme> {
  return loadTheme(
    config.theme,
    root,
    placeIn(path.join(root, CONFIG_FILE))(["theme"]),
  );
}

/**
 * The normalise step of the render pipeline (spec: _Render pipeline_, step 1), which `sheetsmith build` starts with:
 * the content root and its documents (or the one with `slug`), without the theme.
 *
 * With a `slug`, a `config/missing-document` that belongs to another name is a note. One that belongs to the slug stays
 * an error, also when the content root has no other document with it.
 *
 * @throws {SheetsmithError} `config/not-found` without a content root, `config/unknown-slug` for a slug of which it has
 *   no trace
 */
export function normaliseContent(
  options: CheckOptions,
  previousSlug?: string,
): CheckReport {
  const root = findRoot(options.cwd, options.root);
  const config = loadConfig(root);
  const discovered = discoverDocuments(root);

  const documents =
    options.slug === undefined
      ? discovered.documents
      : discovered.documents.filter((entry) => entry.slug === options.slug);
  const folderSlugs = [...discovered.folderSlugs].filter(
    (slug) => options.slug === undefined || slug === options.slug,
  );
  // Only a running watch can identify a worksheet after its entire folder disappears.
  if (
    previousSlug !== undefined &&
    previousSlug === options.slug &&
    folderSlugs.length === 0
  ) {
    folderSlugs.push(previousSlug);
  }
  const missing: Diagnostic[] = [];
  const isNote = ({ missingSlug }: DiscoveryDiagnostic): boolean =>
    options.slug !== undefined &&
    missingSlug !== undefined &&
    missingSlug !== options.slug;
  if (
    options.slug !== undefined &&
    documents.length === 0 &&
    !discovered.diagnostics.some((d) => d.missingSlug === options.slug)
  ) {
    const slugs = discovered.documents.map((entry) => entry.slug);
    const error = new SheetsmithError(
      "config/unknown-slug",
      `no document with the slug "${options.slug}" in ${root}`,
      slugs.length === 0
        ? "This content root has no documents yet: each is documents/<subject>/<slug>/document.yaml."
        : `The slug is the folder name in documents/<subject>/<slug>/; this content root has: ${slugs.join(", ")}.`,
    );
    if (folderSlugs.length === 0) throw error;
    missing.push(error);
  }

  const loaded = documents.map((entry) =>
    loadDocument(entry.file, {
      root,
      config: config.ok ? config.value : undefined,
      subjectFolder: entry.subject,
      slug: entry.slug,
      requireKey: options.requireKey,
    }),
  );
  return {
    root,
    ...(config.ok ? { config: config.value } : {}),
    documents,
    folderSlugs,
    irs: loaded.flatMap((result) => (result.ok ? [result.value.ir] : [])),
    budgets: new Map(
      loaded.flatMap((result) =>
        result.ok && result.value.maxPages !== undefined
          ? [[result.value.ir.slug, result.value.maxPages] as const]
          : [],
      ),
    ),
    diagnostics: [
      ...missing,
      ...(config.ok ? [] : config.diagnostics),
      ...discovered.diagnostics.filter((found) => !isNote(found)),
      ...loaded.flatMap((result) => (result.ok ? [] : result.diagnostics)),
    ],
    notes: discovered.diagnostics.filter(isNote),
  };
}

/** Report a skipped cleanup once, even when a build needs to clear both forms of the IR. */
export function cleanupNotes({ root, folderSlugs }: CheckReport): Diagnostic[] {
  if (folderSlugs.length === 0) return [];
  const build = lstatSync(path.join(root, "build"), { throwIfNoEntry: false });
  if (!build?.isSymbolicLink()) return [];
  return [
    {
      code: "build/cleanup-skipped",
      message:
        "cleanup skipped because build/ is a symbolic link. Earlier output may be out of date.",
      hint: "Fix the errors and run the command again. Keep build/ private and share only fresh student handouts.",
    },
  ];
}

/** A missing source can name an unrelated folder. Look for its earlier IR before clearing anything. */
export function cleanupSlugs(
  { root, documents, folderSlugs }: CheckReport,
  form: "full" | "student",
): string[] {
  const build = path.join(root, "build");
  if (!lstatSync(build, { throwIfNoEntry: false })?.isDirectory()) return [];
  const found = new Set(documents.map(({ slug }) => slug));
  return folderSlugs.filter((slug) => {
    if (["_packages", "theme-assets"].includes(slug.toLowerCase())) {
      return false;
    }
    const dir = buildDir(root, slug);
    if (!lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) return false;
    if (found.has(slug)) return true;

    // A check writes only the full IR. A build also stages the student IR, which survives
    // a failed check. Its slug is exact even where Ramp and ramp open the same directory.
    const file = path.join(
      dir,
      form === "full" ? "ir.json" : "ir.student.json",
    );
    if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) return false;
    const source = readFileSync(file, "utf8");
    try {
      const ir = JSON.parse(source) as {
        ir: number;
        form: string;
        slug: string;
      } | null;
      return ir?.ir === 1 && ir.form === form && ir.slug === slug;
    } catch (error) {
      if (error instanceof SyntaxError) return false;
      throw error;
    }
  });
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
