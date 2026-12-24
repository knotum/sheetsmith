/**
 * The command line: parses the command and hands it to its module. Commands arrive with their slices
 * (`docs/specs/core.md`, CLI).
 */
import { SheetsmithError } from "../errors.ts";
import { build } from "./build.ts";
import { check } from "./check.ts";
import { handout } from "./handout.ts";
import { list } from "./list.ts";
import { newDocument } from "./new.ts";
import { formatDiagnostic } from "./report.ts";
import { setup } from "./setup.ts";
import { UsageError } from "./usage.ts";
import { watch } from "./watch.ts";

interface Command {
  readonly run: (args: readonly string[]) => number | Promise<number>;
  readonly usage: string;
  readonly summary: string;
}

const COMMANDS: Readonly<Record<string, Command>> = {
  setup: {
    run: (args) => {
      if (args.length > 0) {
        throw new UsageError(`unexpected argument "${args[0] ?? ""}"`);
      }
      return setup();
    },
    usage: "setup",
    summary: "Download, verify and cache the pinned Typst",
  },
  new: {
    run: (args) => newDocument(args),
    usage:
      "new <subject>/<slug> [--root <dir>] [--lang de|en] [--title <text>] [--from <document.yaml>]",
    summary:
      "Create a sample worksheet to edit, or with --from a copy of another worksheet, and the config if --root is a new content root or the current folder is empty",
  },
  list: {
    run: (args) => list(args),
    usage: "list [query] [--root <dir>] [--format text|json]",
    summary:
      "List the worksheets of the content root, or those that match every word of the query, with the path for new --from; writes nothing",
  },
  check: {
    run: (args) => check(args),
    usage: "check [slug] [--root <dir>] [--require-key] [--format text|json]",
    summary:
      "Check the config and the documents of the content root (or one document); --require-key also reports every part without an entry in the answer key",
  },
  handout: {
    run: (args) => handout(args),
    usage:
      "handout <slug> [--variant write|compact]… [--root <dir>] [--paper a4|letter] [--out <new-directory>] [--format text|json]",
    summary:
      "Build a document's student PDFs afresh into a new folder that holds nothing else, handout/<slug>/ by default",
  },
  build: {
    run: (args) => build(args),
    usage:
      "build [slug] [--root <dir>] [--variant write|compact|solution|key]… [--paper a4|letter] [--png] [--pdf-standard ua-1|none] [--format text|json]",
    summary:
      "Check, then render the PDFs of the content root's documents (or one) into build/<slug>/; --png adds review pages; Typst enforces PDF/UA-1 unless --pdf-standard none",
  },
  watch: {
    run: (args) => watch(args),
    usage:
      "watch <slug> [--root <dir>] [--variant write|compact|solution|key]… [--paper a4|letter] [--png]",
    summary:
      "Build one document, then again whenever it, the config or the theme changes, until Ctrl-C",
  },
};

const USAGE = [
  "Usage: sheetsmith <command> [options]",
  "",
  "Commands:",
  ...Object.values(COMMANDS).map(
    ({ usage, summary }) => `  ${usage}\n      ${summary}`,
  ),
  "",
  "The content root is the nearest directory upwards that holds sheetsmith.config.yaml; --root overrides it.",
  "",
].join("\n");

/** @returns the process exit code */
export async function main(argv: readonly string[]): Promise<number> {
  const [name, ...args] = argv;
  if (name === undefined || name === "--help" || name === "-h") {
    process.stdout.write(USAGE);
    return 0;
  }
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
  if (command === undefined) {
    process.stderr.write(`sheetsmith: unknown command "${name}"\n\n${USAGE}`);
    return 2;
  }
  try {
    return await command.run(args);
  } catch (error) {
    if (error instanceof UsageError) {
      process.stderr.write(`sheetsmith ${name}: ${error.message}\n\n${USAGE}`);
      return 2;
    }
    // Errors the user can act on print their code and hint; anything else is a bug and keeps its stack.
    if (!(error instanceof SheetsmithError)) throw error;
    process.stderr.write(formatDiagnostic(error, process.cwd()));
    return 1;
  }
}
