/**
 * The command line: parses the command and hands it to its module. Commands arrive with their slices
 * (`docs/specs/core.md`, CLI).
 */
import type { ParseArgsOptionsConfig } from "node:util";

import { SheetsmithError } from "../errors.ts";
import { isInstalled } from "../installed.ts";
import { toolVersion } from "../version.ts";
import { build, BUILD_OPTIONS } from "./build.ts";
import { check, CHECK_OPTIONS } from "./check.ts";
import { startPinned } from "./dispatch.ts";
import { handout, HANDOUT_OPTIONS } from "./handout.ts";
import { inspect } from "./inspect.ts";
import { list, LIST_OPTIONS } from "./list.ts";
import { invocation, newDocument, NEW_OPTIONS } from "./new.ts";
import { formatDiagnostic, visible } from "./report.ts";
import { setup } from "./setup.ts";
import { update } from "./update.ts";
import { upgrade } from "./upgrade.ts";
import { HelpRequest, stopForHelp, UsageError } from "./usage.ts";
import { watch } from "./watch.ts";

interface Command {
  readonly run: (
    args: readonly string[],
    cwd: string,
    blocked?: SheetsmithError,
  ) => number | Promise<number>;
  readonly usage: string;
  readonly summary: string;
  /** For `<command> --help`: what the usage line does not say, one line per option. */
  readonly options: readonly (readonly [name: string, effect: string])[];
  /**
   * For `<command> --help`: arguments that work as they are in the user's own folder for worksheets. The first one of
   * `new` turns an empty folder into a content root with the worksheet that all the others use, and `inspect` reads
   * what the first one of `handout` creates.
   */
  readonly examples: readonly string[];
  /** Installation commands have no worksheet to prepare. */
  readonly installation?: boolean;
  /** For commands that follow a project's tool pin, the parser's options to recognise --root and --help. */
  readonly pinned?: ParseArgsOptionsConfig;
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
    summary: isInstalled
      ? "Check that every file of this copy is in place"
      : "Download, verify and cache the pinned Typst",
    options: [],
    examples: ["setup"],
  },
  update: {
    run: update,
    usage: "update [--check]",
    summary:
      "Look for the latest stable release online and install it, keeping earlier versions and project pins",
    options: [["--check", "Only report whether a newer version is available"]],
    examples: ["update --check", "update"],
    installation: true,
  },
  upgrade: {
    run: upgrade,
    usage: "upgrade [--root <dir>] [--dry-run]",
    summary:
      "Move this project's tool pin to the default version without rebuilding. Stop any running watch and copy build/ first.",
    options: [ROOT, ["--dry-run", "Show the change without writing it"]],
    examples: ["upgrade --dry-run", "upgrade"],
  },
  new: {
    pinned: NEW_OPTIONS,
    run: newDocument,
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
    examples: [
      "new maths/class-trip --title 'Our class trip'",
      "new maths/class-trip-2 --from documents/maths/class-trip/document.yaml",
    ],
  },
  list: {
    pinned: LIST_OPTIONS,
    run: list,
    usage: "list [query] [--root <dir>] [--format text|json]",
    summary:
      "List the worksheets of the content root, or those that match every word of the query, with the path for new --from; writes nothing",
    options: [ROOT, FORMAT],
    examples: ["list", "list 'maths trip'"],
  },
  check: {
    pinned: CHECK_OPTIONS,
    run: check,
    usage: "check [slug] [--root <dir>] [--require-key] [--format text|json]",
    summary:
      "Check the config and the documents of the content root (or one document); --require-key also reports every part without an entry in the answer key",
    options: [
      ROOT,
      ["--require-key", "Fail for parts the answer key would leave out"],
      FORMAT,
    ],
    examples: ["check", "check class-trip --format json"],
  },
  handout: {
    pinned: HANDOUT_OPTIONS,
    run: handout,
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
    examples: [
      "handout class-trip",
      "handout class-trip --variant write --variant compact",
    ],
  },
  inspect: {
    run: inspect,
    usage: "inspect <file.pdf> [--format text|json]",
    summary:
      "Print what a PDF holds besides its look, such as alt texts and metadata, to read before you share it; writes nothing",
    options: [FORMAT],
    examples: [
      "inspect handout/class-trip/class-trip.pdf",
      "inspect handout/class-trip/class-trip.pdf --format json",
    ],
  },
  build: {
    pinned: BUILD_OPTIONS,
    run: build,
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
    examples: [
      "build class-trip --png",
      "build class-trip --variant write --paper letter",
    ],
  },
  watch: {
    pinned: BUILD_OPTIONS,
    run: watch,
    usage:
      "watch <slug> [--root <dir>] [--variant write|compact|solution|key]… [--paper a4|letter] [--png]",
    summary:
      "Build one document, then again whenever it, the config or the theme changes, until Ctrl-C",
    options: [ROOT, VARIANTS, PAPER, PNG],
    examples: ["watch class-trip --variant write"],
  },
};

const USAGE = [
  "Usage: sheetsmith <command> [options]",
  "",
  "  sheetsmith --version    Print the default version, independent of the project's tool pin",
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

/** The examples start as the user started Sheetsmith and run in another folder. */
function commandHelp(command: Command): string {
  const { usage, summary, options, examples } = command;
  const start = command.installation ? "sheetsmith" : invocation();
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
    ...examples.map((example) => `  ${start} ${example}`),
    "",
    command.installation
      ? "Run these with the installed command in any folder. Both need a network connection."
      : "Run them in your own folder for worksheets. Start in an empty one with the first example of `new`. Those of `inspect` also need the first one of `handout`.",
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
    process.stderr.write(
      `sheetsmith: unknown command "${visible(name)}"\n\n${USAGE}`,
    );
    return 2;
  }
  let blocked: SheetsmithError | undefined;
  try {
    if (command.pinned !== undefined)
      blocked = await startPinned(argv, command.pinned);
    return await command.run(args, process.cwd(), blocked);
  } catch (caught) {
    // A missing version can have options that this one does not know.
    const error = caught instanceof UsageError ? (blocked ?? caught) : caught;
    if (error instanceof HelpRequest) {
      process.stdout.write(commandHelp(command));
      return 0;
    }
    if (error instanceof UsageError) {
      process.stderr.write(
        `sheetsmith ${name}: ${visible(error.message)}\n\n${USAGE}`,
      );
      return 2;
    }
    // Errors the user can act on print their code and hint; anything else is a bug and keeps its stack.
    if (!(error instanceof SheetsmithError)) throw error;
    process.stderr.write(formatDiagnostic(error, process.cwd()));
    return 1;
  }
}
