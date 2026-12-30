/**
 * `sheetsmith new <subject>/<slug> [--root <dir>] [--lang de|en] [--title <text>]`: creates a worksheet that builds as
 * it is (`src/new/create.ts`), or with `--from <document.yaml>`, which takes neither `--lang` nor `--title`, a copy of
 * another one. It then prints the files and the commands to run next, ready to paste into a POSIX shell.
 * Exit code 1 when it creates nothing, 2 for a command line it cannot use.
 */
import path from "node:path";

import type { SheetsmithError } from "../errors.ts";
import { isInstalled } from "../installed.ts";
import { createDocument } from "../new/create.ts";
import { starterLanguages } from "../new/starter.ts";
import { idPattern } from "../schema/shared.ts";
import { displayPath, formatDiagnostic } from "./report.ts";
import { shellWord } from "./shell.ts";
import { parseCommandLine, UsageError } from "./usage.ts";

export const NEW_OPTIONS = {
  root: { type: "string" },
  lang: { type: "string" },
  title: { type: "string" },
  from: { type: "string" },
} as const;

/** @returns the process exit code */
export function newDocument(
  args: readonly string[],
  cwd: string = process.cwd(),
  blocked?: SheetsmithError,
): number {
  const options = parseNewArgs(args);
  if (blocked !== undefined) throw blocked;
  const report = createDocument({ cwd, ...options });
  if (!report.ok) {
    process.stdout.write(
      report.diagnostics
        .map((diagnostic) => formatDiagnostic(diagnostic, cwd))
        .join(""),
    );
    if (options.from !== undefined)
      process.stdout.write("Nothing was copied.\n");
    return 1;
  }
  const { slug, root } = options;
  const command = (name: string) =>
    `  ${invocation(cwd)} ${name} ${slug}${rootFlag(root)}\n`;
  const student = path.join(
    report.root,
    "build",
    slug,
    `${slug}${report.config.suffixes.write}.pdf`,
  );
  const { licenseChange } = report;
  process.stdout.write(
    [
      ...report.files.map((file) => `Created ${displayPath(cwd, file)}\n`),
      licenseChange === undefined
        ? ""
        : `\nnote: the worksheet has no license of its own, so its content root's applies: ${licenseChange.from ?? "none"} for the original, ${licenseChange.to ?? "none"} for the copy. Before you share the copy, find out which licence is right and write it as license in the new document.yaml.\n`,
      "\nNext, check it and build the PDFs:\n",
      command("check"),
      command("build"),
      `\nThe student copy is ${displayPath(cwd, student)}. Never share the whole build folder: it holds the answers.\n`,
      options.from === undefined
        ? "The exercises are a sample: edit document.yaml, then run both commands again.\n"
        : "This is a copy with the same title: edit the new document.yaml, then run both commands again. The original stays as it is.\n",
    ].join(""),
  );
  return 0;
}

function parseNewArgs(args: readonly string[]) {
  const { positionals, values } = parseCommandLine(args, NEW_OPTIONS);
  const [target, extra] = positionals;
  if (target === undefined) {
    throw new UsageError("name the worksheet, such as maths/fractions");
  }
  if (extra !== undefined) {
    throw new UsageError(
      `unexpected argument "${extra}"; put a title with spaces in quotes`,
    );
  }
  const [subject = "", slug = "", ...rest] = target.split("/");
  if (rest.length > 0 || !idPattern.test(subject) || !idPattern.test(slug)) {
    throw new UsageError(
      `"${target}" is not <subject>/<slug>, such as maths/adding-fractions: each name has lower-case letters a-z, digits and single hyphens, and starts with a letter`,
    );
  }
  const { from } = values;
  if (from === "") throw new UsageError("--from is empty");
  for (const name of ["title", "lang"] as const) {
    if (from === undefined || values[name] === undefined) continue;
    throw new UsageError(
      `--${name} does not go with --from: a copy keeps the ${name} of the original. Edit the new document.yaml instead`,
    );
  }
  const language = starterLanguages.find((name) => name === values.lang);
  if (values.lang !== undefined && language === undefined) {
    throw new UsageError(`--lang must be de or en, not "${values.lang}"`);
  }
  const { title } = values;
  if (title !== undefined && (title.trim() === "" || /\p{Cc}/u.test(title))) {
    throw new UsageError(
      "--title must be one line of text, without tabs or other control characters",
    );
  }
  return { subject, slug, root: values.root, language, title, from };
}

/**
 * How the user started Sheetsmith, so that printed commands work from the folder `cwd`, or without it from any folder.
 * An installed copy is started by its link `sheetsmith`, whatever the launcher passes on.
 */
export function invocation(cwd?: string): string {
  if (isInstalled) return "sheetsmith";
  if (cwd !== undefined && process.env.npm_lifecycle_event === "sheetsmith") {
    return "pnpm sheetsmith";
  }
  const script = process.argv[1] ?? "";
  return script.endsWith("sheetsmith.mjs")
    ? `node ${shellWord(cwd === undefined ? script : displayPath(cwd, script))}`
    : "sheetsmith";
}

/** The option that selects the same content root again, including a leading space, or an empty string. */
export const rootFlag = (root: string | undefined): string =>
  root === undefined
    ? ""
    : ` --root${root.startsWith("-") ? "=" : " "}${shellWord(root)}`;
