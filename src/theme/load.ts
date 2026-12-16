/**
 * Loads a theme (spec: _Theme_, E-10): a directory with `tokens.json`, optionally `fonts/` (TTF or OTF) and
 * `assets/`. The tokens must be complete (`tokensSchema`); a theme that extends another comes with slice C3.
 *
 * A name such as `default` is a built-in theme in the tool's `themes/`; anything with a slash or a leading dot is a
 * path, relative to the content root.
 *
 * `tokens.json` is read as JSON and, for positions, parsed again as YAML 1.2 (of which JSON is a subset), so a
 * theme error names its file, line and column like any author error: `theme/syntax`, `theme/not-found`, and from
 * the token schema `theme/unknown-key`, `theme/wrong-type`, `theme/missing-field` and `theme/unknown-placeholder`.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { parseDocument } from "yaml";

import type { Diagnostic, SourceLocation } from "../errors.ts";
import { toolPaths } from "../paths.ts";
import { validate, type Validated } from "../schema/validate.ts";
import { locator, type YamlFile } from "../yaml/load.ts";
import { tokensSchema, type Tokens } from "./schema.ts";

export const TOKENS_FILE = "tokens.json";

/** A loaded theme: its tokens and the directories a render reads. */
export interface Theme {
  /** The tokens: what Typst receives as `build/theme.json`. */
  readonly tokens: Tokens;
  /** `tokens.json` with positions, so an error about a token, such as Typst's about a font, names its line. */
  readonly tokensFile: YamlFile;
  /** The theme's directory. */
  readonly dir: string;
  /** Its `fonts/`, the only fonts Typst may use, if the theme has one. */
  readonly fontDir: string | undefined;
  /** Its `assets/`, if the theme has one. */
  readonly assetDir: string | undefined;
}

/** Loads the theme `name`, written at `at` (the config's `theme`); a path is relative to `base`, the content root. */
export function loadTheme(
  name: string,
  base: string,
  at: SourceLocation,
): Validated<Theme> {
  const dir = themeDir(name, base);
  const file = path.join(dir, TOKENS_FILE);
  if (!(statSync(file, { throwIfNoEntry: false })?.isFile() ?? false)) {
    return failed({
      code: "theme/not-found",
      message: `there is no theme "${name}": ${file} does not exist`,
      hint: `A theme is a built-in name (${builtInThemes().join(", ")}) or the path of a directory with ${TOKENS_FILE}, relative to the content root.`,
      location: at,
    });
  }
  const loaded = loadTokensFile(file);
  if (!loaded.ok) return loaded;
  const existing = (sub: string) => {
    const candidate = path.join(dir, sub);
    return (statSync(candidate, { throwIfNoEntry: false })?.isDirectory() ??
      false)
      ? candidate
      : undefined;
  };
  return {
    ok: true,
    value: {
      tokens: loaded.value.tokens,
      tokensFile: loaded.value.yaml,
      dir,
      fontDir: existing("fonts"),
      assetDir: existing("assets"),
    },
  };
}

/** The directory of the theme `name`: a built-in theme, or a path relative to `base`. */
function themeDir(name: string, base: string): string {
  return /^[a-z0-9_-]+$/.test(name)
    ? path.join(toolPaths.themes, name)
    : path.resolve(base, name);
}

/** The built-in themes a config may name, sorted; `_test` and other names with `_` are the tool's own. */
function builtInThemes(): string[] {
  return readdirSync(toolPaths.themes, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("_"))
    .map((entry) => entry.name)
    .sort();
}

/** Reads one `tokens.json` and checks it against the token schema. */
function loadTokensFile(
  file: string,
): Validated<{ tokens: Tokens; yaml: YamlFile }> {
  const source = readFileSync(file, "utf8");
  const locate = locator(file, source);
  try {
    JSON.parse(source);
  } catch (error) {
    // V8 names the offset of the offending character ("… at position 12" or "… line 2 column 3").
    const message = (error as Error).message;
    const offset = Number(/position (\d+)/.exec(message)?.[1] ?? 0);
    return failed({
      code: "theme/syntax",
      message: `${TOKENS_FILE} is not valid JSON: ${message}`,
      hint: "Write it as JSON: keys and strings in double quotes, no trailing commas, no comments.",
      location: locate(offset),
    });
  }
  const document = parseDocument(source, { version: "1.2" });
  const yaml: YamlFile = { file, source, document, locate };
  const tokens = validate(tokensSchema, yaml, "theme");
  return tokens.ok
    ? { ok: true, value: { tokens: tokens.value, yaml } }
    : tokens;
}

function failed(diagnostic: Diagnostic): {
  ok: false;
  diagnostics: Diagnostic[];
} {
  return { ok: false, diagnostics: [diagnostic] };
}
