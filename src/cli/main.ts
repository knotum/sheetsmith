/**
 * The command line: parses the command and hands it to its module. Commands arrive with their slices
 * (`docs/specs/core.md`, CLI).
 */
import { RunnerError } from "../render/toolchain.ts";
import { setup } from "./setup.ts";

type Command = (args: readonly string[]) => Promise<number>;

const COMMANDS: Readonly<Record<string, { run: Command; summary: string }>> = {
  setup: {
    run: (args) => (args.length === 0 ? setup() : unexpected("setup", args)),
    summary: "Download, verify and cache the pinned Typst",
  },
};

const USAGE = [
  "Usage: sheetsmith <command> [options]",
  "",
  "Commands:",
  ...Object.entries(COMMANDS).map(
    ([name, { summary }]) => `  ${name.padEnd(8)}${summary}`,
  ),
  "",
].join("\n");

/** A command given arguments it does not take: a usage error, before any work is done. */
function unexpected(name: string, args: readonly string[]): Promise<number> {
  process.stderr.write(
    `sheetsmith ${name}: unexpected argument "${args[0] ?? ""}"\n\n${USAGE}`,
  );
  return Promise.resolve(2);
}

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
    // Errors the user can act on print their code and hint; anything else is a bug and keeps its stack.
    if (!(error instanceof RunnerError)) throw error;
    process.stderr.write(
      `${error.code} ${error.message}\n  hint: ${error.hint}\n`,
    );
    return 1;
  }
}
