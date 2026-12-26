/**
 * What `sheetsmith watch` looks at (docs/specs/watch.md): the config, the worksheet's folder and, for each theme of the
 * chain, `tokens.json`, `fonts/` and `assets/`. Generated folders are never among them.
 *
 * A snapshot describes the files as they are now, by path, so a file that is replaced, removed or created again needs
 * no special case. It costs one `stat` per file; contents are read only after something changed.
 */
import { readdirSync, statSync, type Dirent } from "node:fs";
import path from "node:path";

import { CONFIG_FILE, loadConfig } from "./config/load.ts";
import { themeDirs, TOKENS_FILE } from "./theme/load.ts";

/** Hidden files, backups and lock files of editors. */
const EDITOR_FILE = /^\.|~$|^#.*#$/;

/** @returns a function that describes the sources of the worksheet `slug` now: equal texts, unchanged sources */
export function sourceSnapshot(root: string, slug: string): () => string {
  const documents = path.join(root, "documents");
  let themes: readonly string[] = [];
  let known: string | undefined;
  const scan = (): string =>
    [
      path.join(root, CONFIG_FILE),
      // The slug in any subject folder, so a worksheet that moves or comes back is found. It is compared with the names
      // there, so a slug such as `../..` leads nowhere.
      ...entries(documents)
        .filter((entry) => entry.isDirectory())
        .map(({ name }) => path.join(documents, name))
        .filter((subject) =>
          entries(subject).some(
            (entry) => entry.isDirectory() && entry.name === slug,
          ),
        )
        .flatMap((subject) => {
          const folder = path.join(subject, slug);
          // An empty folder can block a build. Its mtime would also count editor saves.
          return [folder, ...filesBelow(folder)];
        }),
      ...themes.flatMap((dir) => [
        path.join(dir, TOKENS_FILE),
        ...filesBelow(path.join(dir, "fonts")),
        ...filesBelow(path.join(dir, "assets")),
      ]),
    ]
      .map(state)
      .join("\n");
  return () => {
    let now = scan();
    // The config and the themes name the themes to look at. Read them until nothing changed around the reading.
    while (now !== known) {
      known = now;
      const config = loadConfig(root);
      themes = config.ok ? themeDirs(config.value.theme, root) : [];
      now = scan();
    }
    return now;
  };
}

/** The files below `dir`, at any depth. A linked file counts, a linked folder is not entered. */
function filesBelow(dir: string): string[] {
  return entries(dir).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? filesBelow(file) : [file];
  });
}

/** The entries of `dir` without editor files, by name; none while it cannot be read. */
function entries(dir: string): Dirent[] {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter(({ name }) => !EDITOR_FILE.test(name))
      .sort((a, b) => (a.name < b.name ? -1 : 1));
  } catch {
    return [];
  }
}

/** What changes when `file` is edited, replaced, removed or made readable. */
function state(file: string): string {
  try {
    const info = statSync(file, { bigint: true });
    if (info.isDirectory()) return file;
    const { ino, size, mtimeNs, mode } = info;
    return [file, ino, size, mtimeNs, mode].join(" ");
  } catch {
    return `${file} missing`;
  }
}
