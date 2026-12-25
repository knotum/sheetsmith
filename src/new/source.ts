/**
 * The worksheet that `sheetsmith new --from` copies (docs/specs/authoring.md, "Copying a worksheet"): reads it and the
 * images its figures name, and refuses what a copy could not hold on its own. It never writes.
 */
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";

import { DOCUMENT_FILE } from "../config/discover.ts";
import { CONFIG_FILE, loadConfig } from "../config/load.ts";
import type { Config } from "../config/schema.ts";
import { loadDocument, loadDocumentSource } from "../document/load.ts";
import { SheetsmithError, type Diagnostic } from "../errors.ts";
import { isFile, liesOutside } from "../files.ts";
import type { Ir } from "../ir/schema.ts";
import { walkIr } from "../ir/walk.ts";
import { placeIn, type Validated } from "../schema/validate.ts";

/** A file to copy: its path from the worksheet's folder and its bytes. */
interface CopiedFile {
  readonly name: string;
  readonly bytes: Buffer;
}

export interface Worksheet {
  /** Its language: its own `lang`, else its config's. */
  readonly lang: string;
  /** Whether that is its config's. */
  readonly inheritsLang: boolean;
  /** Its licence: its own `license`, else its config's, if that has one. */
  readonly license: string | undefined;
  /** Its subject's names in its config. */
  readonly names: Readonly<Record<string, string>>;
  /** `document.yaml`, then the images. */
  readonly files: readonly CopiedFile[];
  /** Checks the text to be copied as a worksheet of a content root with the config `config`; gives its licence there. */
  readonly checkWith: (config: Config) => Validated<Pick<Worksheet, "license">>;
}

/**
 * Reads the worksheet `file` (an absolute path) of the subject `subject`.
 *
 * @returns the errors of its config or its content, if it has any
 * @throws {SheetsmithError} `new/from-file` or `new/from-subject`
 */
export function readWorksheet(
  file: string,
  subject: string,
): Validated<Worksheet> {
  const { root, folder, subjectFolder } = locateWorksheet(file);
  if (subjectFolder !== subject) {
    throw new SheetsmithError(
      "new/from-subject",
      `the worksheet to copy belongs to the subject "${subjectFolder}", not "${subject}"`,
      `Nothing was created. A copy keeps its subject: write ${subjectFolder}/<slug> as the new worksheet.`,
    );
  }
  const config = loadConfig(root);
  if (!config.ok) return config;
  const context = {
    root,
    subjectFolder,
    slug: path.basename(folder),
    forCopy: true,
  };
  const loaded = loadDocument(file, { ...context, config: config.value });
  if (!loaded.ok) return loaded;
  const images = readImages(loaded.value.ir, root, file);
  if (!images.ok) return images;

  const bytes = readFileSync(file);
  return {
    ok: true,
    value: {
      lang: loaded.value.ir.meta.lang,
      inheritsLang: loaded.value.inheritsLang,
      license: loaded.value.ir.meta.license,
      // On one line, as a new config holds them.
      names: Object.fromEntries(
        Object.entries(config.value.subjects[subject] ?? {}).map(
          ([lang, name]) => [lang, name.replace(/\s+/g, " ")],
        ),
      ),
      files: [{ name: DOCUMENT_FILE, bytes }, ...images.value],
      checkWith: (target) => {
        // The bytes that will be written, read as the loader reads a file.
        const text = new TextDecoder().decode(bytes);
        const checked = loadDocumentSource(file, text, {
          ...context,
          config: target,
        });
        return checked.ok
          ? { ok: true, value: { license: checked.value.ir.meta.license } }
          : checked;
      },
    },
  };
}

/** The folders of the worksheet `file`, which must be a real `documents/<subject>/<slug>/document.yaml`. */
function locateWorksheet(file: string): {
  readonly root: string;
  readonly folder: string;
  readonly subjectFolder: string;
} {
  const refuse = (message: string): never => {
    throw new SheetsmithError(
      "new/from-file",
      message,
      `Nothing was created. Give --from the ${DOCUMENT_FILE} of a worksheet in a content root: <root>/documents/<subject>/<slug>/${DOCUMENT_FILE}.`,
    );
  };
  const info = lstatSync(file, { throwIfNoEntry: false });
  if (info === undefined) refuse(`${file} does not exist`);
  else if (info.isDirectory()) refuse(`${file} is a folder`);
  const folder = path.dirname(file);
  const subjectDir = path.dirname(folder);
  const documentsDir = path.dirname(subjectDir);
  const root = path.dirname(documentsDir);
  if (
    path.basename(file) !== DOCUMENT_FILE ||
    path.basename(documentsDir) !== "documents" ||
    !isFile(path.join(root, CONFIG_FILE))
  ) {
    refuse(`${file} is not the ${DOCUMENT_FILE} of a content root`);
  }
  if (!isRegularBelow(root, file)) {
    refuse(`${file} is a symbolic link, lies behind one, or is no file`);
  }
  return { root, folder, subjectFolder: path.basename(subjectDir) };
}

/** Whether `file` is a regular file and neither it nor a folder between `dir` and it is a symbolic link. */
const isRegularBelow = (dir: string, file: string): boolean =>
  isFile(file) &&
  realpathSync(file) === path.join(realpathSync(dir), path.relative(dir, file));

/** The images of `ir`, each once; an error at `src` for each that cannot be copied. */
function readImages(
  ir: Ir,
  root: string,
  file: string,
): Validated<readonly CopiedFile[]> {
  const folder = path.dirname(file);
  const images = new Map<string, CopiedFile>();
  const diagnostics: Diagnostic[] = [];
  for (const visit of walkIr(ir)) {
    if (visit.kind !== "figure") continue;
    const { src, source, license } = visit.figure;
    const image = path.join(root, src);
    const name = path.relative(folder, image);
    const [message, hint] = liesOutside(folder, image)
      ? [
          "lies outside the worksheet's folder",
          "Put the image into that folder, such as figures/, and correct src.",
        ]
      : name.split(path.sep).some((part) => part.startsWith("."))
        ? [
            "is hidden or lies in a hidden folder",
            "Move the image to an ordinary folder, such as figures/, and correct src.",
          ]
        : !isRegularBelow(folder, image)
          ? [
              "is a symbolic link or lies behind one",
              "Replace the link with the image itself.",
            ]
          : source === undefined || license === undefined
            ? [
                "has no source and license, and the script that draws it is not copied",
                "Add source and license to the figure.",
              ]
            : [];
    if (message !== undefined) {
      diagnostics.push({
        code: "new/from-figure",
        message: `the image "${path.relative(root, image)}" cannot be copied: it ${message}`,
        hint: `${hint} Then run the command again.`,
        location: placeIn(file)([...visit.path, "src"]),
      });
    } else if (!images.has(name)) {
      images.set(name, { name, bytes: readFileSync(image) });
    }
  }
  return diagnostics.length > 0
    ? { ok: false, diagnostics }
    : { ok: true, value: [...images.values()] };
}
