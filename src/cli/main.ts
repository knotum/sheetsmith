/**
 * The command line: parses the command and hands it to its module. Commands arrive with their slices
 * (`docs/specs/core.md`, CLI).
 */
import path from "node:path";

import { SheetsmithError } from "../errors.ts";
import { toolDir } from "../paths.ts";
import { toolVersion } from "../version.ts";
import { build } from "./build.ts";
import { check } from "./check.ts";
import { handout } from "./handout.ts";
import { list } from "./list.ts";
import { invocation, newDocument } from "./new.ts";
import { displayPath, formatDiagnostic } from "./report.ts";
import { setup } from "./setup.ts";
import { shellPath } from "./shell.ts";
import { HelpRequest, stopForHelp, UsageError } from "./usage.ts";
import { watch } from "./watch.ts";

interface Command {
  readonly run: (args: readonly string[]) => number | Promise<number>;
  readonly usage: string;
  readonly summary: string;
  /** For `<command> --help`: what the usage line does not say, one line per option. */
  readonly options: readonly (readonly [name: string, effect: string])[];
  /** For `<command> --help`: arguments that work as they are. `fixtures` is the tool's sample content root. */
  readonly examples: (fixtures: string) => readonly string[];
}

const ROOT = [
  "--root <dir>",
  "Content root. Default: the nearest folder upwards with sheetsmith.config.yaml",
] as const;
const PAPER = [
  "--paper a4|letter",
  "Paper size. Default: the config's, or a4",
] as const;
const FORMAT = [
  "--format text|json",
  "json prints a report for tools, text (default) lines to read",
] as const;
const VARIANTS = [
  "--variant <name>",
  "write, compact, solution or key; repeat for several. Default: all four",
] as const;
const PNG = ["--png", "Also write each page as a PNG to look at"] as const;

const COMMANDS: Readonly<Record<string, Command>> = {
  setup: {
    run: (args) => {
      stopForHelp(args, {});
      if (args.length > 0) {
        throw new UsageError(`unexpected argument "${args[0] ?? ""}"`);
      }
      return setup();
    },
    usage: "setup",
    summary: "Download, verify and cache the pinned Typst",
    options: [],
    examples: () => ["setup"],
  },
  new: {
    run: (args) => newDocument(args),
    usage:
      "new <subject>/<slug> [--root <dir>] [--lang de|en] [--title <text>] [--from <document.yaml>]",
    summary:
      "Create a sample worksheet to edit, or with --from a copy of another worksheet, and the config if --root is a new content root or the current folder is empty",
    options: [
      [ROOT[0], `${ROOT[1]}. A new folder becomes a content root`],
      [
        "--lang de|en",
        "Language of the sample. Default: the config's, or en in a new root",
      ],
      [
        "--title <text>",
        "Title of the sample. With a hyphen in front: --title='-5 degrees'",
      ],
      [
        "--from <file>",
        "Copy this document.yaml and its images; not with --lang or --title",
      ],
    ],
    examples: (fixtures) => [
      "new maths/ausflug --root ../my-sheets --lang de --title 'Ausflug ins Museum'",
      `new maths/slopes-2 --root ../my-sheets --from ${fixtures}/documents/maths/slopes/document.yaml`,
    ],
  },
  list: {
    run: (args) => list(args),
    usage: "list [query] [--root <dir>] [--format text|json]",
    summary:
      "List the worksheets of the content root, or those that match every word of the query, with the path for new --from; writes nothing",
    options: [ROOT, FORMAT],
    examples: (fixtures) => [
      `list --root ${fixtures}`,
      `list 'mathematik linear' --root ${fixtures}`,
    ],
  },
  check: {
    run: (args) => check(args),
    usage: "check [slug] [--root <dir>] [--require-key] [--format text|json]",
    summary:
      "Check the config and the documents of the content root (or one document); --require-key also reports every part without an entry in the answer key",
    options: [
      ROOT,
      ["--require-key", "Fail for parts the answer key would leave out"],
      FORMAT,
    ],
    examples: (fixtures) => [
      `check --root ${fixtures}`,
      `check pendulum --root ${fixtures} --format json`,
    ],
  },
  handout: {
    run: (args) => handout(args),
    usage:
      "handout <slug> [--variant write|compact]… [--root <dir>] [--paper a4|letter] [--out <new-directory>] [--png] [--format text|json]",
    summary:
      "Build a document's student PDFs afresh into a new folder that holds nothing else, handout/<slug>/ by default",
    options: [
      [
        "--variant <name>",
        "write (default) or compact; repeat for both. Never solution or key",
      ],
      ROOT,
      PAPER,
      [
        "--out <dir>",
        "The folder to create. Default: handout/<slug>/ in the content root, or <slug>_2 and so on",
      ],
      [
        "--png",
        "Also write each page as a private PNG to look at, in build/<slug>/ and never in the handout",
      ],
      FORMAT,
    ],
    examples: (fixtures) => [
      `handout pendulum --root ${fixtures}`,
      `handout pendulum --root ${fixtures} --variant write --variant compact`,
    ],
  },
  build: {
    run: (args) => build(args),
    usage:
      "build [slug] [--root <dir>] [--variant write|compact|solution|key]… [--paper a4|letter] [--png] [--pdf-standard ua-1|none] [--format text|json]",
    summary:
      "Check, then render the PDFs of the content root's documents (or one) into build/<slug>/; --png adds review pages; Typst enforces PDF/UA-1 unless --pdf-standard none",
    options: [
      ROOT,
      VARIANTS,
      PAPER,
      PNG,
      [
        "--pdf-standard <name>",
        "ua-1 (default) fails on what is not accessible, none skips that",
      ],
      FORMAT,
    ],
    examples: (fixtures) => [
      `build pendulum --root ${fixtures} --png`,
      `build pendulum --root ${fixtures} --variant write --paper letter`,
    ],
  },
  watch: {
    run: (args) => watch(args),
    usage:
      "watch <slug> [--root <dir>] [--variant write|compact|solution|key]… [--paper a4|letter] [--png]",
    summary:
      "Build one document, then again whenever it, the config or the theme changes, until Ctrl-C",
    options: [ROOT, VARIANTS, PAPER, PNG],
    examples: (fixtures) => [
      `watch pendulum --root ${fixtures} --variant write`,
    ],
  },
};

const USAGE = [
  "Usage: sheetsmith <command> [options]",
  "",
  "  sheetsmith --version    Print the exact version for the config's tool field",
  "",
  "Commands:",
  ...Object.values(COMMANDS).map(
    ({ usage, summary }) => `  ${usage}\n      ${summary}`,
  ),
  "",
  "The content root is the nearest directory upwards that holds sheetsmith.config.yaml; --root overrides it.",
  "For options and examples: sheetsmith <command> --help",
  "",
].join("\n");

/** The examples start as the user started Sheetsmith and run from the current folder. */
function commandHelp(command: Command): string {
  const { usage, summary, options, examples } = command;
  const cwd = process.cwd();
  const start = invocation(cwd);
  const fixtures = shellPath(
    displayPath(cwd, path.join(toolDir, "fixtures/content")),
  );
  const width = Math.max(...options.map(([name]) => name.length));
  return [
    `Usage: sheetsmith ${usage}`,
    "",
    `${summary}.`,
    "",
    ...(options.length === 0
      ? []
      : [
          "Options:",
          ...options.map(
            ([name, effect]) => `  ${name.padEnd(width)}  ${effect}`,
          ),
          "",
        ]),
    "Examples:",
    ...examples(fixtures).map((example) => `  ${start} ${example}`),
    "",
  ].join("\n");
}

/** @returns the process exit code */
export async function main(argv: readonly string[]): Promise<number> {
  const [name, ...args] = argv;
  if (name === "--version") {
    if (args.length > 0) {
      process.stderr.write("Usage: sheetsmith --version\n");
      return 2;
    }
    process.stdout.write(`${toolVersion}\n`);
    return 0;
  }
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
    if (error instanceof HelpRequest) {
      process.stdout.write(commandHelp(command));
      return 0;
    }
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
