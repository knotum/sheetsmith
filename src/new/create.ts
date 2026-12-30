/**
 * `sheetsmith new` without the printing (docs/specs/authoring.md): finds or plans the content root, checks everything
 * that can be checked, then creates the document folder and, in a new root, the config. The worksheet is a starter or,
 * with `--from`, a copy of another one (`source.ts`). It never replaces a file, and a failure on the way removes exactly
 * what this run created.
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
import { isInstalled } from "../installed.ts";
import { localeFor, nameIn } from "../locale/tag.ts";
import { toolDir } from "../paths.ts";
import { placeIn } from "../schema/validate.ts";
import { toolVersion } from "../version.ts";
import { readWorksheet, type Worksheet } from "./source.ts";
import {
  configSource,
  documentSource,
  starterLanguages,
  subjectEntry,
  subjectNames,
  type StarterLanguage,
} from "./starter.ts";

/** A folder for worksheets to name in a hint. Beside a home folder, where an installed copy may start, nobody may write. */
const EXAMPLE_ROOT = `${isInstalled ? "~" : ".."}/my-sheets`;

export interface NewOptions {
  readonly cwd: string;
  /** `--root`, relative to `cwd`. */
  readonly root?: string | undefined;
  /** Both match `idPattern`, so neither can lead out of the root. */
  readonly subject: string;
  readonly slug: string;
  readonly language?: StarterLanguage | undefined;
  readonly title?: string | undefined;
  /** `--from`, relative to `cwd`: the worksheet to copy. It keeps its language and title, so neither is given then. */
  readonly from?: string | undefined;
}

export type NewReport =
  | {
      readonly ok: true;
      readonly root: string;
      readonly config: Config;
      /** The files written, the config first if there was none. */
      readonly files: readonly string[];
      /** The licence of the original and of the copy, if they differ because the worksheet has none of its own. */
      readonly licenseChange?: {
        readonly from: string | undefined;
        readonly to: string | undefined;
      };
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
  let original: Worksheet | undefined;
  if (options.from !== undefined) {
    const read = readWorksheet(
      path.resolve(options.cwd, options.from),
      subject,
    );
    if (!read.ok) return read;
    original = read.value;
  }
  const { root, isNew } = targetRoot(options);
  const configFile = path.join(root, CONFIG_FILE);

  let config: Config;
  if (isNew) {
    const starter = options.language ?? "en";
    const lang = original?.lang ?? starter;
    const names = original?.names ?? subjectNames(subject, starter);
    const subjects = { [subject]: { ...names } };
    config = configSchema.parse({ tool: toolVersion, lang, subjects });
  } else {
    const loaded = loadConfig(root);
    if (!loaded.ok) return loaded;
    config = loaded.value;
  }
  // Before the subject: nobody should add a name to the config for a copy that cannot go there.
  if (original?.inheritsLang === true && original.lang !== config.lang) {
    const { lang } = original;
    throw new SheetsmithError(
      "new/from-language",
      `the worksheet to copy has no lang of its own: it is in "${lang}", but the copy would be in "${config.lang}"`,
      `Nothing was created. Give --root a new folder, such as --root ../my-sheets-${lang}: it takes over the language. To have the worksheet in ${root} after all, add the line "lang: ${lang}" to that copy and copy it from there. The original can stay as it is.`,
    );
  }

  // The config's tag stays when it is of the language asked for: de-CH for --lang de.
  const configLanguage = starterLanguages.find(
    (language) => language === localeFor(config.lang),
  );
  const language = options.language ?? configLanguage;
  if (language === undefined && original === undefined) {
    throw new SheetsmithError(
      "new/no-starter",
      `there is no starter in the config's language "${config.lang}"`,
      `Choose one with --lang ${starterLanguages.join(" or --lang ")}.`,
    );
  }
  const lang =
    original?.lang ??
    (language === undefined || language === configLanguage
      ? config.lang
      : language);

  const names = Object.hasOwn(config.subjects, subject)
    ? config.subjects[subject]
    : undefined;
  if (names === undefined || nameIn(names, lang) === undefined) {
    const known = Object.keys(config.subjects);
    const entry = subjectEntry(subject, {
      ...(original?.names ?? subjectNames(subject, language ?? "en")),
      ...names,
    });
    // A copy has its language and its subject from the original.
    const orElse = (choice: string) => (original === undefined ? choice : "");
    return {
      ok: false,
      diagnostics: [
        {
          code: names ? "lint/subject-name" : "lint/unknown-subject",
          message: names
            ? `the subject "${subject}" has no name in the language "${lang}"`
            : `the subject "${subject}" is not one of the config's subjects`,
          hint: names
            ? `Nothing was created. Change its line under subjects to "${entry}"${orElse(", or choose another --lang")}.`
            : `Nothing was created. Add the line "${entry}" under subjects and run the command again${known.length === 0 ? "" : orElse(`, or use one of: ${known.join(", ")}`)}.`,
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

  let content: readonly NewFile[];
  let licenseChange: Extract<NewReport, { ok: true }>["licenseChange"];
  if (original === undefined) {
    const source = documentSource({
      subject,
      language: language ?? "en",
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
    content = [{ file: documentFile, source }];
  } else {
    const checked = original.checkWith(config);
    if (!checked.ok) return checked;
    const [from, to] = [original.license, checked.value.license];
    if (from !== to) licenseChange = { from, to };
    content = original.files.map(({ name, bytes }) => ({
      file: path.join(documentDir, name),
      source: bytes,
    }));
  }

  const files = [
    ...(isNew
      ? [
          {
            file: configFile,
            source: configSource(subject, config.lang, config.subjects),
          },
        ]
      : []),
    ...content,
  ];
  write(root, documentDir, files);
  return {
    ok: true,
    root,
    config,
    files: files.map(({ file }) => file),
    ...(licenseChange && { licenseChange }),
  };
}

/** The content root to write to: an existing one, found as every command finds it, or a new one. */
function targetRoot({ cwd, root: option }: NewOptions): {
  readonly root: string;
  readonly isNew: boolean;
} {
  const root = path.resolve(cwd, option ?? ".");
  const existing = rootAbove(root);
  // Before a root that is there already: an installed copy is removed as a whole (I-09), with what lies in it.
  if (isInstalled) refuseToolFolder(existing ?? root);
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

  refuseToolFolder(root);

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
        ? `Name the folder for your worksheets, new or existing: --root <folder>, such as --root ${EXAMPLE_ROOT}.`
        : `Choose another folder. If this one is a content root, its ${CONFIG_FILE} is missing or not a file.`,
    );
  }
  return { root, isNew: true };
}

/**
 * Refuses a content root in the tool's own folder, except below the `build/` of a checkout.
 *
 * @throws {SheetsmithError} `new/tool-folder`, or `new/not-a-folder` as `realPath` does
 */
export function refuseToolFolder(root: string): void {
  const real = realPath(root);
  const tool = realpathSync(toolDir);
  if (liesOutside(tool, real)) return;
  // Below build/ is fine. A root in build/ itself would make every scratch root below it a nested one.
  const scratch = path.join(tool, "build");
  if (!isInstalled && real !== scratch && !liesOutside(scratch, real)) return;
  throw new SheetsmithError(
    "new/tool-folder",
    `${root} belongs to Sheetsmith itself`,
    `Keep your worksheets outside it: add --root <folder>, such as --root ${EXAMPLE_ROOT}.`,
  );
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
  const { documents, diagnostics } = discoverDocuments(root);
  const taken = documents.find((entry) => entry.slug === slug);
  if (taken !== undefined) {
    throw new SheetsmithError(
      "config/duplicate-slug",
      `the slug "${slug}" is already used in the subject folder "${taken.subject}"`,
      "Nothing was created. The slug names the PDFs, so it must be unique in the content root: choose another.",
    );
  }
  // A draft of this name would fail the check of the new worksheet even across subjects.
  const draft = diagnostics.find((entry) => entry.missingSlug === slug);
  if (draft !== undefined) {
    throw new SheetsmithError(
      draft.code,
      draft.message,
      `Nothing was created. Choose another slug or fix the draft first. ${draft.hint}`,
      draft.location,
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

interface NewFile {
  readonly file: string;
  readonly source: string | Uint8Array;
}

/**
 * Creates `documentDir` and `files`, with the folders they need, each only if it does not exist; on any failure removes
 * what it created.
 */
function write(
  root: string,
  documentDir: string,
  files: readonly NewFile[],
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
      ensureDir(path.dirname(file));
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
