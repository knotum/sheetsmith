/**
 * Build staging (spec: _Render pipeline_, step 2). Typst reads nothing outside its `--root` (the content root), so
 * everything a render needs is written below the content root's `build/` first:
 *
 * - `build/.sheetsmith/packages/local/sheetsmith/<version>/`: a copy of the tool's `typst/` package with a generated
 *   `typst.toml`, whose version is the tool's (`package.json` is its one source), and `math.json`, what formulas
 *   need from the normaliser's side: the import spec of the vendored mitex (`packages.ts`), the shared macros and
 *   those of the gaps as LaTeX definitions, and the Typst functions the gap macros are carried by
 *   (`src/math/latex.ts`), so none of it is written twice;
 * - `build/.sheetsmith/theme.json`: the theme's tokens; `build/.sheetsmith/theme-assets/`: its `assets/`;
 * - per document, in `build/<slug>/`: `ir.json` (the full IR, written by the check step), `ir.student.json` (the
 *   student form for `write` and `compact`, E-07), `footer.json` (the footer's token templates expanded per
 *   variant), `figures/` (its figures with the theme's values in place of their sentinels, `figures.ts`) and
 *   `render.typ`, the file Typst compiles for every variant; it hands the package a function that reads a staged
 *   figure, since a package cannot read the files of the document it renders.
 *
 * Every file is rewritten on each build, so nothing from an earlier build or tool version is rendered; a document
 * that is not rendered loses its staged files, its PDFs and PNGs and its page report (`removeRendered`).
 */
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import { SheetsmithError } from "../errors.ts";
import { liesOutside } from "../files.ts";
import type { Ir } from "../ir/schema.ts";
import { GAP_CARRIERS, newcommands } from "../math/latex.ts";
import { studentIr } from "../ir/student.ts";
import { buildDir } from "../ir/write.ts";
import { toolPaths } from "../paths.ts";
import { variants, type Variant } from "../schema/shared.ts";
import type { Theme } from "../theme/load.ts";
import { expandTemplate, type TemplateSegment } from "../theme/template.ts";
import { toolVersion } from "../version.ts";
import { FIGURES_DIR } from "./figures.ts";
import { OUTPUT_NAMES, updateOutputFiles } from "./outputs.ts";
import { importSpec, MITEX } from "./packages.ts";
import { removeOverflow, removePageReport } from "./pages.ts";

/** The name of the Typst package and its namespace in `--package-path`. */
const PACKAGE = { namespace: "local", name: "sheetsmith" } as const;

/** The package as Typst imports it: `@local/sheetsmith:<tool version>`. */
export const packageSpec = `@${PACKAGE.namespace}/${PACKAGE.name}:${toolVersion}`;

/** Discovery ignores dot folders, so no worksheet can share the renderer's files. */
const SHARED = ".sheetsmith";

/** The directory given to Typst as `--package-path`. */
export const packagesDir = (root: string): string =>
  path.join(root, "build", SHARED, "packages");

/** Stages the Typst package and the theme once per build, for every document. */
export function stageShared(root: string, theme: Theme): void {
  updateOutputFiles(SHARED, () => {
    writeShared(root, theme);
  });
}

function writeShared(root: string, theme: Theme): void {
  const shared = path.join(root, "build", SHARED);
  const marker = path.join(shared, ".sheetsmith-stage-v1");
  const tokens = path.join(shared, "theme.json");
  const assets = path.join(shared, "theme-assets");
  const packages = packagesDir(root);
  const blocked = (entry: string) =>
    new SheetsmithError(
      "build/output-names",
      `${path.relative(root, entry)} is in the way of the shared build files`,
      "Keep that file or folder in a separate private location and build again.",
    );
  // Check all three entries before replacing any of them. A link could point
  // into a worksheet, even when the target also has a staging marker.
  const old = lstatSync(shared, { throwIfNoEntry: false });
  if (old) {
    if (
      !old.isDirectory() ||
      !lstatSync(marker, { throwIfNoEntry: false })?.isFile()
    ) {
      throw blocked(shared);
    }
    if (lstatSync(tokens, { throwIfNoEntry: false })?.isFile() === false)
      throw blocked(tokens);
    for (const dir of [packages, assets]) {
      if (lstatSync(dir, { throwIfNoEntry: false })?.isDirectory() === false)
        throw blocked(dir);
    }
  } else {
    mkdirSync(shared, { recursive: true });
    writeFileSync(marker, "", { flag: "wx" });
  }
  // Never follow a linked source folder or copy a tree into itself, even through a linked parent.
  const stage = realpathSync(shared);
  for (const source of [toolPaths.typst, theme.assetDir]) {
    if (source === undefined) continue;
    if (!lstatSync(source).isDirectory()) {
      throw new SheetsmithError(
        "build/output-names",
        `${path.relative(root, source)} must be a folder`,
        "Use a folder with the source files in place of a symbolic link and build again.",
      );
    }
    const dir = realpathSync(source);
    if (!liesOutside(dir, stage) || !liesOutside(stage, dir))
      throw blocked(shared);
  }
  rmSync(tokens, { force: true });
  for (const dir of [packages, assets]) {
    rmSync(dir, { recursive: true, force: true });
  }
  const packageDir = path.join(
    packages,
    PACKAGE.namespace,
    PACKAGE.name,
    toolVersion,
  );
  copyTree(toolPaths.typst, packageDir);
  // A copied link must never redirect either generated file.
  writeFileSync(
    path.join(packageDir, "typst.toml"),
    [
      "[package]",
      `name = "${PACKAGE.name}"`,
      `version = "${toolVersion}"`,
      'entrypoint = "lib.typ"',
      "",
    ].join("\n"),
    { flag: "wx" },
  );
  writeFileSync(
    path.join(packageDir, "math.json"),
    `${JSON.stringify({ package: importSpec(MITEX), macros: newcommands(), gaps: GAP_CARRIERS }, null, 2)}\n`,
    { flag: "wx" },
  );

  writeFileSync(tokens, `${JSON.stringify(theme.tokens, null, 2)}\n`);
  if (theme.assetDir === undefined) mkdirSync(assets);
  else copyTree(theme.assetDir, assets);
}

/**
 * Node 26's recursive cpSync preserves read-only directory modes. Create each folder ourselves so we can
 * write the package files and remove the whole tree on the next build. Copy links without following them.
 */
function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (entry.isDirectory()) copyTree(source, target);
    else cpSync(source, target);
  }
}

/** The files of one staged document, relative to the content root as Typst's `sys.inputs` name them. */
export interface StagedDocument {
  /** `build/<slug>/render.typ`, absolute. */
  readonly entry: string;
  /** The IR each variant receives, as a path from the content root starting with `/`. */
  readonly input: Readonly<Record<Variant, string>>;
}

/** The files a student variant reads, and those of `solution` and `key`. */
const STUDENT_IR = "ir.student.json";
const FULL_IR = "ir.json";
const FOOTER = "footer.json";
const ENTRY = "render.typ";
const isStudent = (variant: Variant): boolean =>
  variant === "write" || variant === "compact";

/** What a render leaves in `build/<slug>/`: the variants' PDFs and review PNGs, whatever the suffixes were. */
const RENDERED = /\.(?:pdf|png)$/;

/**
 * Removes the staged files, the rendered PDFs and PNGs, the page report and the overflow pages of the document `slug`,
 * so a document that fails its check or is refused leaves no output of an earlier build that no longer matches its source. The full IR is the
 * check's and is left to it (`removeIr`).
 */
export function removeRendered(root: string, slug: string): void {
  const dir = buildDir(root, slug);
  if (!existsSync(dir)) return;
  updateOutputFiles(slug, () => {
    const files = readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name);
    // Keep the IR and suffix record for the next run if a PDF is still locked.
    for (const name of files) {
      if (RENDERED.test(name)) rmSync(path.join(dir, name));
    }
    rmSync(path.join(dir, FIGURES_DIR), { recursive: true, force: true });
    removePageReport(root, slug);
    removeOverflow(root, slug);
    for (const name of [FOOTER, ENTRY, OUTPUT_NAMES, STUDENT_IR]) {
      if (files.includes(name)) rmSync(path.join(dir, name));
    }
  });
}

/** Stages the document `ir` (whose full IR is already written) with the theme `theme`. */
export function stageDocument(
  root: string,
  ir: Ir,
  theme: Theme,
): StagedDocument {
  const dir = buildDir(root, ir.slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    path.join(dir, STUDENT_IR),
    `${JSON.stringify(studentIr(ir), null, 2)}\n`,
  );
  writeFileSync(
    path.join(dir, FOOTER),
    `${JSON.stringify(footers(ir, theme), null, 2)}\n`,
  );
  const entry = path.join(dir, ENTRY);
  writeFileSync(entry, renderTypst());
  const fromRoot = (file: string) =>
    `/${path.relative(root, path.join(dir, file)).split(path.sep).join("/")}`;
  return {
    entry,
    input: Object.fromEntries(
      variants.map((variant) => [
        variant,
        fromRoot(isStudent(variant) ? STUDENT_IR : FULL_IR),
      ]),
    ) as Record<Variant, string>,
  };
}

/**
 * The footer's templates, expanded for each variant. `{variant}` is the variant's name in `solution` and `key`
 * and empty in the student variants, whose footer names no variant (spec: _Output variants_).
 */
function footers(
  ir: Ir,
  theme: Theme,
): Record<Variant, { left: TemplateSegment[]; right: TemplateSegment[] }> {
  const { meta, labels } = ir;
  // A built document's IR has every label: the locale schema is complete, and the lint names the subject.
  const label = (key: string): string => {
    const value = labels[key];
    if (value === undefined)
      throw new Error(`the IR of ${ir.slug} has no label "${key}"`);
    return value;
  };
  const expand = (template: string, variant: Variant) =>
    expandTemplate(
      template,
      {
        title: meta.title,
        topic: meta.topic,
        subject: label("subject"),
        license: meta.license ?? "",
        source: meta.source ?? "",
        authors: (meta.authors ?? []).join(", "),
        variant: isStudent(variant) ? "" : label(`variant.${variant}`),
      },
      labels,
    );
  return Object.fromEntries(
    variants.map((variant) => [
      variant,
      {
        left: expand(theme.tokens.footer.left, variant),
        right: expand(theme.tokens.footer.right, variant),
      },
    ]),
  ) as Record<Variant, { left: TemplateSegment[]; right: TemplateSegment[] }>;
}

/**
 * The file Typst compiles for every variant of a document: it reads the inputs, puts the expanded footer
 * templates in place of the template strings, and calls `sheet` with a function that reads a staged figure. A path
 * in Typst is read relative to the file that names it, here this one, also when the package calls the function. All
 * decisions are in the package.
 */
function renderTypst(): string {
  return [
    "// Generated by `sheetsmith build`; rewritten on every build. Typst compiles this file once per variant.",
    `#import "${packageSpec}": sheet`,
    "",
    "#let mode = sys.inputs.mode",
    `#let theme = json("/build/${SHARED}/theme.json")`,
    `#let theme = if theme.header.logo == none { theme } else { theme + (logo: read("/build/${SHARED}/theme-assets/" + theme.header.logo, encoding: none)) }`,
    "// The footer's token templates, expanded by the CLI for this variant: text and page counters.",
    '#let theme = theme + (footer: theme.footer + json("footer.json").at(mode))',
    "// A figure by its path from the content root, staged below this folder with the theme's values in its SVG.",
    `#let figure-bytes(src) = read("${FIGURES_DIR}/" + src, encoding: none)`,
    "",
    "#sheet(",
    "  json(sys.inputs.ir),",
    "  mode,",
    "  theme,",
    "  sys.inputs.paper,",
    "  sys.inputs.revision,",
    "  sys.inputs.date,",
    "  figure-bytes: figure-bytes,",
    '  bottom: if "bottom" in sys.inputs { float(sys.inputs.bottom) },',
    ")",
    "",
  ].join("\n");
}
