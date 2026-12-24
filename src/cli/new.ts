/**
 * `sheetsmith new <subject>/<slug> [--root <dir>] [--lang de|en] [--title <text>]`: creates a worksheet that builds as
 * it is (`src/new/create.ts`), then prints the files and the commands to run next, ready to paste into a POSIX shell.
 * Exit code 1 when it creates nothing, 2 for a command line it cannot use.
 */
import path from "node:path";
import { parseArgs } from "node:util";

import { createDocument } from "../new/create.ts";
import { starterLanguages } from "../new/starter.ts";
import { idPattern } from "../schema/shared.ts";
import { displayPath, formatDiagnostic } from "./report.ts";
import { UsageError } from "./usage.ts";

/** Names that match `idPattern` but that `build/` uses itself (`src/render/stage.ts`). */
const RESERVED_SLUGS: readonly string[] = ["theme-assets"];

/** @returns the process exit code */
export function newDocument(
  args: readonly string[],
  cwd: string = process.cwd(),
): number {
  const options = parseNewArgs(args);
  const report = createDocument({ cwd, ...options });
  if (!report.ok) {
    process.stdout.write(
      report.diagnostics
        .map((diagnostic) => formatDiagnostic(diagnostic, cwd))
        .join(""),
    );
    return 1;
  }
  const { slug, root } = options;
  const command = (name: string) =>
    `  ${invocation(cwd)} ${name} ${slug}${root === undefined ? "" : rootFlag(root)}\n`;
  const student = path.join(
    report.root,
    "build",
    slug,
    `${slug}${report.config.suffixes.write}.pdf`,
  );
  process.stdout.write(
    [
      ...report.files.map((file) => `Created ${displayPath(cwd, file)}\n`),
      "\nNext, check it and build the PDFs:\n",
      command("check"),
      command("build"),
      `\nThe student copy is ${displayPath(cwd, student)}. Never share the whole build folder: it holds the answers.\n`,
      "The exercises are a sample: edit document.yaml, then run both commands again.\n",
    ].join(""),
  );
  return 0;
}

function parseNewArgs(args: readonly string[]) {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...args],
      options: {
        root: { type: "string" },
        lang: { type: "string" },
        title: { type: "string" },
      },
      allowPositionals: true,
      strict: true,
    });
  } catch (error) {
    // Node's message goes on about `--`; its first sentence names the problem.
    throw new UsageError((error as Error).message.split(". ", 1)[0] ?? "");
  }
  const { positionals, values } = parsed;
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
  if (RESERVED_SLUGS.includes(slug)) {
    throw new UsageError(`the slug "${slug}" is reserved, choose another`);
  }
  // An unset shell variable must not turn into the current folder.
  if (values.root === "") throw new UsageError("--root is empty");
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
  return { subject, slug, root: values.root, language, title };
}

/** How the user started Sheetsmith, so that the printed commands work from the same folder. */
function invocation(cwd: string): string {
  if (process.env.npm_lifecycle_event === "sheetsmith") {
    return "pnpm sheetsmith";
  }
  const script = process.argv[1] ?? "";
  return script.endsWith("sheetsmith.mjs")
    ? `node ${shellWord(displayPath(cwd, script))}`
    : "sheetsmith";
}

const rootFlag = (root: string): string =>
  ` --root${root.startsWith("-") ? "=" : " "}${shellWord(root)}`;

/** `text` as one word of a POSIX shell. */
const shellWord = (text: string): string =>
  /^[A-Za-z0-9_./-]+$/.test(text) ? text : `'${text.replaceAll("'", "'\\''")}'`;
