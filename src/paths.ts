/**
 * Where the tool's own files live. Sheetsmith runs from its source (no build step), so every path is resolved from
 * this module's location and never from the working directory: a content repository that runs the CLI from
 * anywhere still gets the tool's pin, cache and vendored packages.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

/** The root of the tool: the directory that holds `package.json` and `toolchain.json`. */
export const toolDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

export const toolPaths = {
  /** The pin of the Typst release: version, URL template and a SHA-256 per platform (E-09). */
  toolchain: path.join(toolDir, "toolchain.json"),
  /** The downloaded tarball and the extracted binary (gitignored); filled by `sheetsmith setup`. */
  cache: path.join(toolDir, ".cache"),
  /**
   * The vendored Typst packages, laid out as Typst's package cache (`preview/<name>/<version>/`). Every render
   * passes it as `--package-cache-path`, so `@preview/…` imports resolve from the repository and never from the
   * network or a per-user cache.
   */
  vendor: path.join(toolDir, "vendor"),
  /** The locales, one `<lang>.yaml` each (spec: _Locales_). */
  locales: path.join(toolDir, "locales"),
  /** The built-in themes, one directory each; a config's `theme: default` names `themes/default/`. */
  themes: path.join(toolDir, "themes"),
  /** The Typst package `@local/sheetsmith`, staged into each content root's `build/.sheetsmith/packages/` before a render. */
  typst: path.join(toolDir, "typst"),
} as const;
