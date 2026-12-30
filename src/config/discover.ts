/**
 * Where the content is (spec: _Config_). The content root is the nearest ancestor of the working directory that holds
 * `sheetsmith.config.yaml`, or the directory given with `--root`. Documents are
 * `documents/<subject>/<slug>/document.yaml` below it; the folder name is the slug, which names the document's
 * output files and must be unique in the content root.
 */
import { readdirSync, statSync } from "node:fs";
import path from "node:path";

import { SheetsmithError, type Diagnostic } from "../errors.ts";
import { isFile } from "../files.ts";
import { CONFIG_FILE } from "./load.ts";

/** A document found in the content root. */
export interface DocumentEntry {
  readonly slug: string;
  /** The subject folder; the document lint checks that it equals the document's `subject`. */
  readonly subject: string;
  /** The absolute path of its `document.yaml`. */
  readonly file: string;
}

/** An error of the search. */
export interface DiscoveryDiagnostic extends Diagnostic {
  /** Only for `config/missing-document`: the slug the author most likely meant, by the folder's or the file's name. */
  readonly missingSlug?: string;
}

export const DOCUMENT_FILE = "document.yaml";

/**
 * The content root for a command run in `cwd`: `rootOption` (resolved against `cwd`) when given, else the nearest
 * ancestor of `cwd` that holds the config file. A command that replaces the config can reject an unsafe entry
 * before the search continues to a different project.
 *
 * @throws {SheetsmithError} `config/not-found` when there is no such directory
 */
export function findRoot(
  cwd: string,
  rootOption?: string,
  hasConfig = isFile,
): string {
  if (rootOption !== undefined) {
    const root = path.resolve(cwd, rootOption);
    if (hasConfig(path.join(root, CONFIG_FILE))) return root;
    throw new SheetsmithError(
      "config/not-found",
      `${root} holds no ${CONFIG_FILE}`,
      `--root names the directory of a content repository: the one with ${CONFIG_FILE}.`,
    );
  }
  for (let dir = path.resolve(cwd); ; dir = path.dirname(dir)) {
    if (hasConfig(path.join(dir, CONFIG_FILE))) return dir;
    if (path.dirname(dir) === dir) break;
  }
  throw new SheetsmithError(
    "config/not-found",
    `no ${CONFIG_FILE} in ${path.resolve(cwd)} or any directory above it`,
    "Go into the folder with your worksheets first, such as cd ~/my-sheets, or name it with --root <folder>. To start a new one, run sheetsmith new maths/fractions in an empty folder.",
  );
}

/**
 * Every `documents/<subject>/<slug>/document.yaml` of the content root, sorted by subject and slug. A slug used
 * twice is a `config/duplicate-slug` error on each later use; its documents are still returned, so they are checked.
 *
 * A document that would silently never build is a `config/missing-document` error: a slug folder without a
 * `document.yaml` (a misspelt `document.yml`, say), pointing at the file the folder holds, and a YAML file lying
 * directly in `documents/` or in a subject folder, outside any slug folder.
 */
export function discoverDocuments(root: string): {
  readonly documents: readonly DocumentEntry[];
  /** Actual worksheet folders, including drafts. A misplaced YAML file only suggests a slug. */
  readonly folderSlugs: ReadonlySet<string>;
  readonly diagnostics: readonly DiscoveryDiagnostic[];
} {
  const documentsDir = path.join(root, "documents");
  const diagnostics: DiscoveryDiagnostic[] = [];
  const documents: DocumentEntry[] = [];
  const folderSlugs = new Set<string>();
  const missing = (
    missingSlug: string,
    file: string,
    message: string,
  ): DiscoveryDiagnostic => ({
    missingSlug,
    code: "config/missing-document",
    message,
    hint: `Each document is documents/<subject>/<slug>/${DOCUMENT_FILE}, in a file named exactly ${DOCUMENT_FILE}: rename or move the file, or remove a folder that holds none.`,
    location: { file, line: 1, column: 1 },
  });

  const top = entries(documentsDir);
  for (const name of top.files.filter(isYaml)) {
    diagnostics.push(
      missing(
        path.parse(name).name,
        path.join(documentsDir, name),
        `${name} lies directly in documents/, outside any document folder`,
      ),
    );
  }
  for (const subject of top.directories) {
    const subjectDir = path.join(documentsDir, subject);
    const inSubject = entries(subjectDir);
    for (const name of inSubject.files.filter(isYaml)) {
      const stem = path.parse(name).name;
      diagnostics.push(
        missing(
          // documents/<slug>/document.yaml lacks the subject folder, so the folder it lies in has the slug.
          stem.toLowerCase() === "document" ? subject : stem,
          path.join(subjectDir, name),
          `${name} lies in the subject folder "${subject}", outside any document folder`,
        ),
      );
    }
    for (const slug of inSubject.directories) {
      folderSlugs.add(slug);
      const slugDir = path.join(subjectDir, slug);
      const file = path.join(slugDir, DOCUMENT_FILE);
      if (isFile(file)) {
        documents.push({ slug, subject, file });
        continue;
      }
      // The error points at what the author wrote instead: a YAML file, else any file, else the folder itself.
      const { files } = entries(slugDir);
      const found = files.find(isYaml) ?? files[0];
      diagnostics.push(
        missing(
          slug,
          found === undefined ? slugDir : path.join(slugDir, found),
          `the document folder "${slug}" holds no ${DOCUMENT_FILE}`,
        ),
      );
    }
  }

  const firstBySlug = new Map<string, DocumentEntry>();
  for (const entry of documents) {
    const first = firstBySlug.get(entry.slug);
    if (first === undefined) {
      firstBySlug.set(entry.slug, entry);
      continue;
    }
    diagnostics.push({
      code: "config/duplicate-slug",
      message: `the slug "${entry.slug}" is already used in the subject folder "${first.subject}"`,
      hint: "The folder name is the document's slug and names its PDFs, so it must be unique in the content root: rename one of the folders.",
      location: { file: entry.file, line: 1, column: 1 },
    });
  }
  return { documents, folderSlugs, diagnostics };
}

const isYaml = (name: string): boolean => /\.ya?ml$/i.test(name);

/** The visible files and subdirectories of `dir`, each sorted by name; none when `dir` does not exist. */
function entries(dir: string): {
  readonly files: readonly string[];
  readonly directories: readonly string[];
} {
  if (!(statSync(dir, { throwIfNoEntry: false })?.isDirectory() ?? false)) {
    return { files: [], directories: [] };
  }
  const visible = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith("."))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return {
    files: visible
      .filter((entry) => isFile(path.join(dir, entry.name)))
      .map((entry) => entry.name),
    directories: visible
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name),
  };
}
