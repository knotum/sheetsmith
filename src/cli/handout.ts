/**
 * `sheetsmith handout <slug> [--variant write|compact]… [--root <dir>] [--paper a4|letter] [--out <new-directory>]
 * [--png] [--format text|json]`: builds the student variants of one document afresh and puts their PDFs, and nothing
 * else, into a new folder, `handout/<slug>/` in the content root or the one `--out` names (`docs/public/handout.md`).
 *
 * - With `--png` the same build also writes its review pages. They stay in `build/<slug>/` and are listed apart from
 *   the handout's files, and only when there is a handout.
 * - Only `write` and `compact` can be asked for, and only they are built. The files are those this build reports, by
 *   variant: no folder is searched and no name is guessed. Their names in the handout are fixed here and ignore the
 *   config's `suffixes`, so a config that gives `write` the suffix `-solution` cannot mislead anyone.
 * - All or nothing: the PDFs are read once every variant has built, written to a hidden folder beside the target and
 *   moved into place in one rename. The target is first claimed with `mkdir`, which fails on anything that is there,
 *   also on a dangling link; the rename replaces only that empty folder.
 * - The content root's lock (`src/lock.ts`) is held from before the build until the handout is in place or cleaned up.
 *
 * Exit code 1 on any error, and then there is no handout.
 */
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import { discoverDocuments, findRoot } from "../config/discover.ts";
import { configSchema } from "../config/schema.ts";
import { SheetsmithError, type Diagnostic } from "../errors.ts";
import { lockBuild } from "../lock.ts";
import { buildContent } from "../render/build.ts";
import type { Variant } from "../schema/shared.ts";
import {
  count,
  displayPath,
  formatDiagnostic,
  formatNote,
  parseFormat,
  printJson,
} from "./report.ts";
import { parseCommandLine, UsageError } from "./usage.ts";

export const HANDOUT_OPTIONS = {
  root: { type: "string" },
  variant: { type: "string", multiple: true },
  paper: { type: "string" },
  out: { type: "string" },
  png: { type: "boolean", default: false },
  format: { type: "string", default: "text" },
} as const;

/** The variants a handout may hold, in the order they are listed, and the end of their file names. */
const ENDINGS = {
  write: ".pdf",
  compact: "-compact.pdf",
} as const satisfies Partial<Record<Variant, string>>;
type StudentVariant = keyof typeof ENDINGS;
const STUDENT_VARIANTS = Object.keys(ENDINGS) as StudentVariant[];

interface HandoutFile {
  readonly variant: StudentVariant;
  readonly name: string;
  readonly pages: number;
  readonly content: Buffer;
  /** Its review pages in `build/`, as the build reports them; empty without `--png`. Never part of the handout. */
  readonly pngs: readonly string[];
}

interface Handout {
  /** The new folder; absent when there are errors. */
  readonly folder?: string;
  readonly files: readonly HandoutFile[];
  readonly diagnostics: readonly Diagnostic[];
  readonly notes: readonly Diagnostic[];
}

/** @returns the process exit code */
export async function handout(
  args: readonly string[],
  cwd: string = process.cwd(),
  blocked?: SheetsmithError,
): Promise<number> {
  const options = parseHandoutArgs(args);
  let root: string | undefined;
  let result: Handout;
  try {
    if (blocked !== undefined) throw blocked;
    root = findRoot(cwd, options.root);
    result = await createHandout(root, cwd, options);
  } catch (error) {
    if (!(error instanceof SheetsmithError)) throw error;
    result = { files: [], diagnostics: [error], notes: [] };
  }

  const { folder, files, diagnostics, notes } = result;
  if (options.format === "json") {
    const json = {
      root: root === undefined ? null : displayPath(cwd, root),
      slug: options.slug,
      handout: folder === undefined ? null : displayPath(cwd, folder),
      files:
        folder === undefined
          ? []
          : files.map(({ variant, name, pages }) => ({
              variant,
              file: displayPath(cwd, path.join(folder, name)),
              pages,
            })),
      // Left out without --png, so the report keeps its shape.
      ...(options.png
        ? {
            previews:
              folder === undefined
                ? []
                : files.map(({ variant, pngs }) => ({
                    variant,
                    pngs: pngs.map((png) => displayPath(cwd, png)),
                  })),
          }
        : {}),
    };
    printJson(json, diagnostics, notes, cwd);
  } else {
    const lines = [
      ...notes.map((note) => formatNote(note, cwd)),
      ...diagnostics.map((diagnostic) => formatDiagnostic(diagnostic, cwd)),
    ];
    if (folder === undefined) {
      lines.push(
        `${count(diagnostics.length, "error")}; no handout created.\n`,
      );
    } else {
      lines.push(
        `Handout: ${displayPath(cwd, folder)}\n`,
        ...files.map(
          ({ variant, name, pages }) =>
            `  ${name} (${variant}, ${count(pages, "page")})\n`,
        ),
        `Created ${count(files.length, "student PDF")}. Read the pages before you share the folder.\n`,
      );
      if (options.png) {
        lines.push(
          "Private review images, not in the handout. Do not share them or their folder:\n",
          ...files.flatMap(({ variant, pngs }) =>
            pngs.map((png) => `  ${displayPath(cwd, png)} (${variant})\n`),
          ),
        );
      }
    }
    process.stdout.write(lines.join(""));
  }
  return folder === undefined ? 1 : 0;
}

type Options = ReturnType<typeof parseHandoutArgs>;

/** Builds and publishes under the lock. @throws {SheetsmithError} also `build/busy` and `handout/*` */
async function createHandout(
  root: string,
  cwd: string,
  { slug, variants, paper, out, png }: Options,
): Promise<Handout> {
  const target = out === undefined ? undefined : path.resolve(cwd, out);
  const release = lockBuild(root);
  try {
    // Before the build, so a wrong --out is reported at once; `publish` rules out what appears meanwhile.
    if (target !== undefined) checkTarget(root, target);
    const { outputs, diagnostics, notes } = await buildContent({
      cwd,
      root,
      slug,
      variants,
      paper,
      png,
      pdfStandard: "ua-1",
    });
    if (diagnostics.length > 0) return { files: [], diagnostics, notes };
    if (outputs.length !== variants.length) {
      throw new Error("a build without errors lacks a variant");
    }
    const files = variants.map((variant): HandoutFile => {
      const output = outputs.find((entry) => entry.variant === variant);
      if (output?.slug !== slug) {
        throw new Error(`a build without errors has no ${variant} PDF`);
      }
      const content = readFileSync(output.pdf);
      if (!content.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
        throw new Error(`the ${variant} output is no PDF`);
      }
      const name = `${slug}${ENDINGS[variant]}`;
      const { layout, pngs } = output;
      return { variant, name, pages: layout.pages, content, pngs };
    });
    const folder =
      target === undefined
        ? publishInRoot(root, slug, files)
        : publish(path.dirname(target), [path.basename(target)], files);
    return { folder, files, diagnostics, notes };
  } finally {
    release();
  }
}

/** Publishes to `handout/<slug>` in the content root, or the first of `<slug>_2`, `<slug>_3`, … that is free. */
function publishInRoot(
  root: string,
  slug: string,
  files: readonly HandoutFile[],
): string {
  const parent = path.join(root, "handout");
  const created = attempt(() => mkdirSync(parent, { recursive: true }));
  try {
    checkParent(root, parent);
    return publish(parent, freeNames(root, slug), files);
  } catch (error) {
    if (created !== undefined) removeEmpty(parent);
    throw error;
  }
}

/**
 * `<slug>`, `<slug>_2`, … without the slug of another document, whose handout the folder would seem to be. No slug
 * that follows `idPattern` has an underscore, but a document's folder may have any name, so those there are skipped.
 */
function* freeNames(root: string, slug: string): Generator<string> {
  yield slug;
  const slugs = new Set(
    discoverDocuments(root).documents.map((entry) => entry.slug.toLowerCase()),
  );
  for (let n = 2; ; n += 1) {
    const name = `${slug}_${n}`;
    if (!slugs.has(name.toLowerCase())) yield name;
  }
}

/** Writes `files` to a new folder in `parent`, named by the first of `names` that is free. @returns the folder */
function publish(
  parent: string,
  names: Iterable<string>,
  files: readonly HandoutFile[],
): string {
  // Beside the target, so on its file system; mkdtemp gives a new folder that only this user can open.
  const staged = attempt(() =>
    mkdtempSync(path.join(parent, ".sheetsmith-handout-")),
  );
  try {
    return attempt(() => {
      for (const { name, content } of files) {
        writeFileSync(path.join(staged, name), content, { flag: "wx" });
      }
      for (const name of names) {
        const target = path.join(parent, name);
        if (!claim(target)) continue;
        try {
          renameSync(staged, target);
        } catch (error) {
          removeEmpty(target);
          throw error;
        }
        return target;
      }
      throw exists();
    });
  } catch (error) {
    rmSync(staged, { recursive: true, force: true });
    throw error;
  }
}

/** Creates the folder `target`. @returns false when anything has that name, also a link that leads nowhere */
function claim(target: string): boolean {
  try {
    mkdirSync(target, { mode: 0o700 });
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw error;
  }
}

/** Removes a folder this command created, unless someone has put something into it. */
function removeEmpty(folder: string): void {
  try {
    rmdirSync(folder);
  } catch {
    // Not empty: what is in it is not ours.
  }
}

function checkTarget(root: string, target: string): void {
  attempt(() => {
    if (lstatSync(target, { throwIfNoEntry: false }) !== undefined) {
      throw exists();
    }
  });
  const parent = path.dirname(target);
  checkParent(root, parent);
  attempt(() => {
    // Not there yet, so only its name can tell; in any case, as some file systems take Handout/ for the same folder.
    if (
      path.basename(target).toLowerCase() === "handout" &&
      sameFolder(parent, root)
    ) {
      throw new SheetsmithError(
        "handout/folder",
        "handout/ in the content root holds the folders of all handouts, so it cannot be one itself",
        "Leave --out out to get a new folder in it, or name another folder.",
      );
    }
  });
}

/**
 * The folder a handout is created in exists and lies, links followed, outside the root's `build/` and `documents/` and
 * outside every folder in its `handout/`. Folders are compared by identity, so another spelling of a name does not
 * matter where the file system ignores case.
 */
function checkParent(root: string, parent: string): void {
  attempt(() => {
    if (!statSync(parent, { throwIfNoEntry: false })?.isDirectory()) {
      throw new SheetsmithError(
        "handout/folder",
        "the folder to create the handout in does not exist",
        "--out names a new folder in an existing one: create the folder above it first, or check the path.",
      );
    }
    const real = realpathSync(parent);
    const above = foldersAbove(real);
    for (const name of ["build", "documents"]) {
      const taken = path.join(root, name);
      if (![real, ...above].some((folder) => sameFolder(folder, taken))) {
        continue;
      }
      throw new SheetsmithError(
        "handout/folder",
        `a handout cannot lie in the content root's ${name}/, which holds answers`,
        "Name a folder elsewhere with --out, or leave it out to use handout/ in the content root.",
      );
    }
    const handouts = path.join(root, "handout");
    if (above.some((folder) => sameFolder(folder, handouts))) {
      throw new SheetsmithError(
        "handout/folder",
        "a handout cannot lie inside another one in the content root's handout/",
        "Leave --out out to get a new folder beside it, or name another folder.",
      );
    }
  });
}

/** The folders above `folder`, nearest first. */
function foldersAbove(folder: string): string[] {
  const parent = path.dirname(folder);
  return parent === folder ? [] : [parent, ...foldersAbove(parent)];
}

/** Whether both paths lead to one folder; false when either leads nowhere. */
function sameFolder(a: string, b: string): boolean {
  const [one, other] = [a, b].map((folder) =>
    statSync(folder, { bigint: true, throwIfNoEntry: false }),
  );
  return one !== undefined && one.dev === other?.dev && one.ino === other.ino;
}

const exists = (): SheetsmithError =>
  new SheetsmithError(
    "handout/exists",
    "the path given with --out already exists; nothing was changed",
    "Name a folder that does not exist yet, or leave --out out: each handout then gets a new folder in handout/.",
  );

/** Runs `action`; an error of the file system becomes one the user can act on. */
function attempt<T>(action: () => T): T {
  try {
    return action();
  } catch (error) {
    if (error instanceof SheetsmithError) throw error;
    const { code } = error as NodeJS.ErrnoException;
    if (code === undefined) throw error;
    // The code only: Node's message holds the absolute path.
    throw new SheetsmithError(
      "handout/write",
      `cannot create the handout folder (${code})`,
      "Check that the folder it goes into is one you can write to and that the disk has room, then run the command again.",
    );
  }
}

function parseHandoutArgs(args: readonly string[]) {
  const { positionals, values } = parseCommandLine(args, HANDOUT_OPTIONS);
  const [slug, extra] = positionals;
  if (slug === undefined || slug === "") {
    throw new UsageError("name one document: handout <slug>");
  }
  if (extra !== undefined) {
    throw new UsageError(`unexpected argument "${extra}"`);
  }
  const chosen = values.variant ?? ["write"];
  for (const name of chosen) {
    if (!STUDENT_VARIANTS.some((variant) => variant === name)) {
      throw new UsageError(
        `--variant must be one of ${STUDENT_VARIANTS.join(", ")} (a handout holds student variants only), not "${name}"`,
      );
    }
  }
  const papers = configSchema.shape.paper.unwrap().options;
  const paper = papers.find((name) => name === values.paper);
  if (values.paper !== undefined && paper === undefined) {
    throw new UsageError(
      `--paper must be one of ${papers.join(", ")}, not "${values.paper}"`,
    );
  }
  const format = parseFormat(values.format);
  if (values.out === "") throw new UsageError("--out needs a folder name");
  return {
    slug,
    root: values.root,
    // In the canonical order, each once.
    variants: STUDENT_VARIANTS.filter((name) => chosen.includes(name)),
    paper,
    out: values.out,
    png: values.png,
    format,
  };
}
