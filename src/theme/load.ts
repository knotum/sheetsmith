/**
 * Loads a theme (spec: _Theme_, E-10; docs/specs/lab.md, L-08 and L-09): a directory with `tokens.json`, optionally
 * `fonts/` (TTF or OTF) and `assets/`. A theme may extend another, which may extend a third: the tokens are merged
 * from the last one up, maps key by key, while a list, a value or `null` replaces what it inherits. Fonts come from
 * every theme of the chain, assets from the theme itself.
 *
 * A name such as `default` is a built-in theme in the tool's `themes/`; anything else is a path, relative to the
 * content root in the config and to the theme's own directory in `extends`. A theme inside the content root extends by
 * path only what lies inside it too, also through a symbolic link, so a content repository stays complete.
 *
 * Each `tokens.json` is read as JSON and, for positions, parsed again as YAML 1.2 (of which JSON is a subset), so a
 * theme error names its file, line and column like any author error: `theme/syntax`, `theme/not-found`,
 * `theme/extends-cycle`, `theme/print-safety`, and from the token schema `theme/unknown-key`, `theme/wrong-type`,
 * `theme/missing-field` and `theme/unknown-placeholder`. An error about a token points at the theme that set it.
 */
import {
  accessSync,
  constants,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
} from "node:fs";
import path from "node:path";
import { parseDocument } from "yaml";

import { byLocation, type Diagnostic, type SourceLocation } from "../errors.ts";
import { liesOutside } from "../files.ts";
import { toolPaths } from "../paths.ts";
import {
  locatePath,
  validate,
  type Path,
  type Validated,
} from "../schema/validate.ts";
import { locator, type YamlFile } from "../yaml/load.ts";
import { printFindings } from "./print.ts";
import { extendingSchema, tokensSchema, type Tokens } from "./schema.ts";

export const TOKENS_FILE = "tokens.json";

/** A loaded theme: its tokens and the directories a render reads. */
export interface Theme {
  /** The merged tokens, complete: what Typst receives as `build/.sheetsmith/theme.json`. */
  readonly tokens: Tokens;
  /** The place of a token in the `tokens.json` that set it, so an error about it, such as Typst's about a font, names its line. */
  readonly locate: (token: Path) => SourceLocation;
  /** The theme's directory. */
  readonly dir: string;
  /** The `fonts/` of the theme and of those it extends, nearest first: the only fonts Typst may use. */
  readonly fontDirs: readonly string[];
  /** Its `assets/`, if the theme has one. */
  readonly assetDir: string | undefined;
  /** The print-safety findings its `lint.allow` accepts. */
  readonly notes: readonly Diagnostic[];
}

/** One theme of a chain: its directory and its own `tokens.json`. */
interface Link {
  readonly dir: string;
  readonly tokens: Layer;
  readonly yaml: YamlFile;
}

/** The tokens one theme sets, as its schema passed them. */
type Layer = Readonly<Record<string, unknown>>;

/** Loads the theme `name`, written at `at` (the config's `theme`); a path is relative to `base`, the content root. */
export function loadTheme(
  name: string,
  base: string,
  at: SourceLocation,
): Validated<Theme> {
  const chain = loadChain(name, base, at);
  if (!chain.ok) return chain;
  const links = chain.value;
  const tokens = links
    .map((link) => link.tokens)
    .reduceRight((inherited, own) => merge(inherited, own));
  // The chain ends in a complete theme and every other passed the same schema with its keys optional.
  const merged = { ...tokens, extends: null } as unknown as Tokens;

  const locate = (token: Path): SourceLocation => {
    const setter =
      links.find(({ yaml }) => yaml.document.hasIn(token)) ?? links.at(-1);
    if (setter === undefined) throw new Error("a theme chain without a theme");
    return locatePath(setter.yaml, token);
  };
  const errors: Diagnostic[] = [];
  const notes: Diagnostic[] = [];
  for (const { token, message, hint } of printFindings(merged)) {
    const allowed = merged.lint.allow.includes(token);
    (allowed ? notes : errors).push({
      code: "theme/print-safety",
      message,
      hint: allowed ? "The theme accepts this in its lint.allow." : hint,
      location: locate(token.split(".")),
    });
  }
  if (errors.length > 0) {
    return { ok: false, diagnostics: errors.sort(byLocation) };
  }

  const dir = links[0]?.dir ?? "";
  const logo = merged.header.logo;
  if (logo !== null) {
    const assets = path.join(dir, "assets");
    const file = path.join(assets, logo);
    if (
      unreadable(file) !== undefined ||
      liesOutside(dir, file) ||
      liesOutside(assets, file) ||
      !readFileSync(file)
        .subarray(0, 8)
        .equals(Buffer.from("89504e470d0a1a0a", "hex"))
    ) {
      return failed({
        code: "theme/wrong-type",
        location: locate(["header", "logo"]),
        message:
          "header.logo must name a readable PNG in this theme's assets folder",
        hint: "Copy the PNG to the selected theme's assets folder or set header.logo to null.",
      });
    }
  }
  return {
    ok: true,
    value: {
      tokens: merged,
      locate,
      dir,
      fontDirs: links
        .map((link) => path.join(link.dir, "fonts"))
        .filter(isDirectory),
      assetDir: [path.join(dir, "assets")].find(isDirectory),
      notes: notes.sort(byLocation),
    },
  };
}

/**
 * The directories of the theme `name` and of those it extends, as `loadTheme` reads them, up to and including the
 * first one with an error: where a change can change the theme.
 */
export function themeDirs(name: string, base: string): readonly string[] {
  const dirs: string[] = [];
  const nowhere = { file: base, line: 1, column: 1 };
  try {
    loadChain(name, base, nowhere, (dir) => dirs.push(dir));
  } catch {
    // A file that vanished since the loader looked for it; its directory is in the list.
  }
  return dirs;
}

/** A theme as a config or another theme names it: its path is relative to `from`, and `at` is where it is written. */
interface Reference {
  readonly name: string;
  readonly from: string;
  readonly at: SourceLocation;
}

/** The theme `name` and those it extends, nearest first, each checked on its own; `visit` gets its directory before. */
function loadChain(
  name: string,
  base: string,
  at: SourceLocation,
  visit?: (dir: string) => void,
): Validated<readonly Link[]> {
  const links: Link[] = [];
  // By their real paths, so a theme reached again through a symbolic link still closes the cycle.
  const seen = new Set<string>();
  let bounded = false;
  let next: Reference | undefined = { name, from: base, at };
  while (next !== undefined) {
    const { name, from, at } = next;
    const builtIn = isBuiltInName(name);
    const dir = builtIn
      ? path.join(toolPaths.themes, name)
      : path.resolve(from, name);
    visit?.(dir);
    const file = path.join(dir, TOKENS_FILE);
    const problem = unreadable(file);
    if (problem !== undefined) {
      return failed({
        code: "theme/not-found",
        message: `there is no theme "${name}": ${file} ${problem}`,
        hint: `A theme is a built-in name (${builtInThemes().join(", ")}) or the path of a directory with ${TOKENS_FILE}, relative to ${links.length === 0 ? "the content root" : `the directory of the theme that extends it${builtIn ? `: "../${name}" is the theme beside it` : ""}`}.`,
        location: at,
      });
    }
    if (links.length === 0) bounded = !liesOutside(base, file);
    else if (bounded && !builtIn && liesOutside(base, file)) {
      return failed({
        code: "theme/not-found",
        message: `the theme "${name}" lies outside the content root`,
        hint: "A theme in the content root extends a built-in theme or another one in the content root: copy the theme there.",
        location: at,
      });
    }
    const real = realpathSync(file);
    if (seen.has(real)) {
      return failed({
        code: "theme/extends-cycle",
        message: `the theme "${name}" already extends this one, so the chain never ends`,
        hint: "Let one theme of the chain extend a complete theme such as default, or null when it sets every token itself.",
        location: at,
      });
    }
    seen.add(real);
    const loaded = loadTokensFile(file);
    if (!loaded.ok) return loaded;
    const link: Link = { dir, ...loaded.value };
    links.push(link);
    next = parentOf(link);
  }
  return { ok: true, value: links };
}

/** The theme that `link` extends, if it extends one. */
function parentOf({ dir, tokens, yaml }: Link): Reference | undefined {
  return typeof tokens.extends === "string"
    ? { name: tokens.extends, from: dir, at: locatePath(yaml, ["extends"]) }
    : undefined;
}

/** Whether a theme's `name` means a built-in theme rather than a path. */
const isBuiltInName = (name: string): boolean => /^[a-z0-9_-]+$/.test(name);

/** Why `file` cannot be read as a file; nothing when it can. */
function unreadable(file: string): string | undefined {
  try {
    if (!statSync(file).isFile()) return "is not a file";
    accessSync(file, constants.R_OK);
    return undefined;
  } catch (error) {
    // The file system's refusal is the author's to fix; anything else is a bug.
    const reason = (error as NodeJS.ErrnoException).code;
    if (typeof reason !== "string") throw error;
    return reason === "ENOENT" || reason === "ENOTDIR"
      ? "does not exist"
      : `cannot be read (${reason})`;
  }
}

const isDirectory = (dir: string): boolean =>
  statSync(dir, { throwIfNoEntry: false })?.isDirectory() ?? false;

const isMap = (value: unknown): value is Layer =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** `own` on top of `inherited`. Both passed the closed schema, so it bounds the keys and the depth. */
const merge = (inherited: Layer, own: Layer): Layer => ({
  ...inherited,
  ...Object.fromEntries(
    Object.entries(own).map(([key, value]) => {
      const below = inherited[key];
      return [key, isMap(below) && isMap(value) ? merge(below, value) : value];
    }),
  ),
});

/** The built-in themes a config may name, sorted; `_test` and other names with `_` are the tool's own. */
function builtInThemes(): string[] {
  return readdirSync(toolPaths.themes, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("_"))
    .map((entry) => entry.name)
    .sort();
}

/** Reads one `tokens.json` and checks it: a theme that extends another may omit any token. */
function loadTokensFile(
  file: string,
): Validated<{ tokens: Layer; yaml: YamlFile }> {
  const source = readFileSync(file, "utf8");
  const locate = locator(file, source);
  let json: unknown;
  try {
    json = JSON.parse(source);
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
  // JSON.parse keeps the last of two equal keys without a word, so a token would be lost.
  const repeated = document.errors.filter(
    ({ code }) => code === "DUPLICATE_KEY",
  );
  if (repeated.length > 0) {
    return {
      ok: false,
      diagnostics: repeated.map(({ pos: [offset] }) => ({
        code: "theme/syntax",
        message: `${TOKENS_FILE} sets this key a second time in the same map`,
        hint: "Merge the two into one: only the last would count.",
        location: locate(offset),
      })),
    };
  }
  const yaml: YamlFile = { file, source, document, locate };
  // Without `extends`, that one key is reported rather than every token a complete theme would need.
  const extending = isMap(json) && json.extends !== null;
  const tokens: Validated<Layer> = validate(
    extending ? extendingSchema : tokensSchema,
    yaml,
    "theme",
  );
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
