/**
 * `sheetsmith new` without the printing (docs/specs/authoring.md): finds or plans the content root, checks everything
 * that can be checked, then creates the document folder and, in a new root, the config. It never replaces a file, and
 * a failure on the way removes exactly what this run created.
 */
import {
  closeSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  realpathSync,
  rmdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import {
  discoverDocuments,
  DOCUMENT_FILE,
  findRoot,
} from "../config/discover.ts";
import { CONFIG_FILE, loadConfig } from "../config/load.ts";
import { configSchema, type Config } from "../config/schema.ts";
import { loadDocumentSource } from "../document/load.ts";
import { SheetsmithError, type Diagnostic } from "../errors.ts";
import { liesOutside } from "../files.ts";
import { localeFor, nameIn } from "../locale/tag.ts";
import { toolDir } from "../paths.ts";
import { placeIn } from "../schema/validate.ts";
import { toolVersion } from "../version.ts";
import {
  configSource,
  documentSource,
  starterLanguages,
  subjectEntry,
  subjectNames,
  type StarterLanguage,
} from "./starter.ts";

export interface NewOptions {
  readonly cwd: string;
  /** `--root`, relative to `cwd`. */
  readonly root?: string | undefined;
  /** Both match `idPattern`, so neither can lead out of the root. */
  readonly subject: string;
  readonly slug: string;
  readonly language?: StarterLanguage | undefined;
  readonly title?: string | undefined;
}

export type NewReport =
  | {
      readonly ok: true;
      readonly root: string;
      readonly config: Config;
      /** The files written, the config first if there was none. */
      readonly files: readonly string[];
    }
  | { readonly ok: false; readonly diagnostics: readonly Diagnostic[] };

/**
 * Creates a worksheet.
 *
 * @throws {SheetsmithError} `new/*` and `config/not-found`; nothing is written then
 */
export function createDocument(options: NewOptions): NewReport {
  try {
    return create(options);
  } catch (error) {
    const { code, path: at } = error as NodeJS.ErrnoException;
    if (error instanceof SheetsmithError || typeof code !== "string") {
      throw error;
    }
    // The file system's refusal is the user's to fix; anything else is a bug.
    throw new SheetsmithError(
      "new/write-failed",
      `cannot create the worksheet: ${code}${at === undefined ? "" : ` at ${at}`}`,
      "Nothing was created. Check that the folder is writable, has free space and is not being changed by another program, then run the command again.",
    );
  }
}

function create(options: NewOptions): NewReport {
  const { subject, slug } = options;
  const { root, isNew } = targetRoot(options);
  const configFile = path.join(root, CONFIG_FILE);

  let config: Config;
  if (isNew) {
    const lang = options.language ?? "en";
    const subjects = { [subject]: { ...subjectNames(subject, lang) } };
    config = configSchema.parse({ tool: toolVersion, lang, subjects });
  } else {
    const loaded = loadConfig(root);
    if (!loaded.ok) return loaded;
    config = loaded.value;
  }

  // The config's tag stays when it is of the language asked for: de-CH for --lang de.
  const configLanguage = starterLanguages.find(
    (language) => language === localeFor(config.lang),
  );
  const language = options.language ?? configLanguage;
  if (language === undefined) {
    throw new SheetsmithError(
      "new/no-starter",
      `there is no starter in the config's language "${config.lang}"`,
      `Choose one with --lang ${starterLanguages.join(" or --lang ")}.`,
    );
  }
  const lang = language === configLanguage ? config.lang : language;

  const names = Object.hasOwn(config.subjects, subject)
    ? config.subjects[subject]
    : undefined;
  if (names === undefined || nameIn(names, lang) === undefined) {
    const known = Object.keys(config.subjects);
    const entry = subjectEntry(subject, {
      ...subjectNames(subject, language),
      ...names,
    });
    return {
      ok: false,
      diagnostics: [
        {
          code: names ? "lint/subject-name" : "lint/unknown-subject",
          message: names
            ? `the subject "${subject}" has no name in the language "${lang}"`
            : `the subject "${subject}" is not one of the config's subjects`,
          hint: names
            ? `Nothing was created. Change its line under subjects to "${entry}", or choose another --lang.`
            : `Nothing was created. Add the line "${entry}" under subjects and run the command again${known.length === 0 ? "" : `, or use one of: ${known.join(", ")}`}.`,
          location: placeIn(configFile)(
            names ? ["subjects", subject] : ["subjects"],
          ),
        },
      ],
    };
  }

  const documentDir = path.join(root, "documents", subject, slug);
  const documentFile = path.join(documentDir, DOCUMENT_FILE);
  if (!isNew) refuseTaken(root, subject, slug);

  const source = documentSource({
    subject,
    language,
    lang,
    title: options.title,
  });
  // The starter itself is valid, so whatever the check finds is about the title.
  const checked = loadDocumentSource(documentFile, source, {
    root,
    config,
    subjectFolder: subject,
    slug,
  });
  if (!checked.ok) {
    const [first] = checked.diagnostics;
    throw new SheetsmithError(
      "new/title",
      `the title cannot be used: ${first?.message ?? "it is not valid"}`,
      `Nothing was created. ${first?.hint ?? "Choose another --title."}`,
    );
  }

  const files = [
    ...(isNew
      ? [{ file: configFile, source: configSource(subject, language) }]
      : []),
    { file: documentFile, source },
  ];
  write(root, documentDir, files);
  return { ok: true, root, config, files: files.map(({ file }) => file) };
}

/** The content root to write to: an existing one, found as every command finds it, or a new one. */
function targetRoot({ cwd, root: option }: NewOptions): {
  readonly root: string;
  readonly isNew: boolean;
} {
  const root = path.resolve(cwd, option ?? ".");
  const existing = rootAbove(root);
  if (existing !== undefined) {
    if (option === undefined || existing === root) {
      return { root: existing, isNew: false };
    }
    throw new SheetsmithError(
      "new/nested-root",
      `${root} lies inside the content root ${existing}`,
      "Give that folder as --root to add the worksheet there, or a --root outside it for a separate one.",
    );
  }

  const real = realPath(root);
  const tool = realpathSync(toolDir);
  const scratch = path.join(tool, "build");
  // Below build/ is fine. A root in build/ itself would make every scratch root below it a nested one.
  if (
    !liesOutside(tool, real) &&
    (real === scratch || liesOutside(scratch, real))
  ) {
    throw new SheetsmithError(
      "new/tool-folder",
      `${root} belongs to Sheetsmith itself`,
      "Keep your worksheets outside it: add --root <folder>, such as --root ../my-sheets.",
    );
  }

  const exists = statSync(root, { throwIfNoEntry: false }) !== undefined;
  const entries = exists ? readdirSync(root) : [];
  // Named by the user, a folder may hold other files, but none where Sheetsmith reads and writes. Without --root it
  // must be empty; hidden entries such as .git do not count, as in the search for documents.
  const inTheWay = entries.find((name) =>
    option === undefined
      ? !name.startsWith(".")
      : ["documents", "build", CONFIG_FILE].includes(name.toLowerCase()),
  );
  if (inTheWay !== undefined) {
    throw new SheetsmithError(
      "new/not-empty",
      option === undefined
        ? `${root} is not empty (it holds "${inTheWay}") and no content root`
        : `${root} is no content root but already holds "${inTheWay}"`,
      option === undefined
        ? "Name the folder for your worksheets, new or existing: --root <folder>, such as --root ../my-sheets."
        : `Choose another folder. If this one is a content root, its ${CONFIG_FILE} is missing or not a file.`,
    );
  }
  return { root, isNew: true };
}

/** The nearest content root at or above `dir`, which need not exist. */
function rootAbove(dir: string): string | undefined {
  try {
    return findRoot(dir);
  } catch (error) {
    if (error instanceof SheetsmithError) return undefined;
    throw error;
  }
}

/**
 * `target` with the links of its existing part followed.
 *
 * @throws {SheetsmithError} `new/not-a-folder` when `target` is a file, or it or a folder above it a link to nothing
 */
function realPath(target: string): string {
  const info = statSync(target, { throwIfNoEntry: false });
  if (info?.isDirectory()) return realpathSync(target);
  if (info !== undefined) {
    throw new SheetsmithError(
      "new/not-a-folder",
      `${target} is a file`,
      "Give --root a new folder or an existing one.",
    );
  }
  if (lstatSync(target, { throwIfNoEntry: false }) !== undefined) {
    throw new SheetsmithError(
      "new/not-a-folder",
      `${target} is a symbolic link to a folder that does not exist`,
      "Nothing was created. Create the folder it points to, or give --root another folder.",
    );
  }
  const parent = path.dirname(target);
  return parent === target
    ? target
    : path.join(realPath(parent), path.basename(target));
}

/**
 * Refuses a slug that is taken, and a folder that is a link. The search for documents does not follow a linked subject
 * folder. It does follow a linked `documents`, but new files must not land outside the content root.
 */
function refuseTaken(root: string, subject: string, slug: string): void {
  const relative = path.join("documents", subject, slug);
  if (
    lstatSync(path.join(root, relative), { throwIfNoEntry: false }) !==
    undefined
  ) {
    throw new SheetsmithError(
      "new/exists",
      `${relative} already exists in ${root}`,
      "Nothing was changed. Choose another slug, or edit the worksheet that is there.",
    );
  }
  const taken = discoverDocuments(root).documents.find(
    (entry) => entry.slug === slug,
  );
  if (taken !== undefined) {
    throw new SheetsmithError(
      "config/duplicate-slug",
      `the slug "${slug}" is already used in the subject folder "${taken.subject}"`,
      "Nothing was created. The slug names the PDFs, so it must be unique in the content root: choose another.",
    );
  }
  for (const folder of ["documents", path.join("documents", subject)]) {
    const info = lstatSync(path.join(root, folder), { throwIfNoEntry: false });
    if (info === undefined || info.isDirectory()) continue;
    throw new SheetsmithError(
      "new/not-a-folder",
      `${folder} in ${root} is ${info.isSymbolicLink() ? "a symbolic link" : "a file"}`,
      "Nothing was created. New worksheets go only into real folders inside the content root: replace it with a folder.",
    );
  }
}

/** Creates `documentDir` and `files`, each only if it does not exist; on any failure removes what it created. */
function write(
  root: string,
  documentDir: string,
  files: readonly { readonly file: string; readonly source: string }[],
): void {
  const undo: (() => void)[] = [];
  const createDir = (dir: string) => {
    mkdirSync(dir);
    // Removes only an empty folder, so nothing another program put there is lost.
    undo.unshift(() => {
      rmdirSync(dir);
    });
  };
  const ensureDir = (dir: string): void => {
    if (statSync(dir, { throwIfNoEntry: false })?.isDirectory()) return;
    ensureDir(path.dirname(dir));
    createDir(dir);
  };
  try {
    ensureDir(root);
    ensureDir(path.dirname(documentDir));
    createDir(documentDir);
    for (const { file, source } of files) {
      const handle = openSync(file, "wx");
      undo.unshift(() => {
        unlinkSync(file);
      });
      try {
        writeFileSync(handle, source);
      } finally {
        closeSync(handle);
      }
    }
  } catch (error) {
    for (const step of undo) {
      try {
        step();
      } catch {
        // A folder that is no longer empty stays; the first error is the one to report.
      }
    }
    throw error;
  }
}
