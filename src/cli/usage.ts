/** Reads the arguments of a command, before it does anything else. */
import { parseArgs, type ParseArgsOptionsConfig } from "node:util";

/** A command line the CLI cannot run: an unknown option or a stray argument. It prints the usage and exits with 2. */
export class UsageError extends Error {
  override name = "UsageError";
}

/** The command line asks for the command's help. `main.ts` prints it and exits with 0. */
export class HelpRequest extends Error {
  override name = "HelpRequest";
}

/**
 * @returns the options recognised before strict parsing, so the launcher can find the content root
 * @throws {HelpRequest} for `--help` or `-h` as an option of its own, whatever else is wrong with the command line. The
 *   value of a string option in `options` and anything after `--` are the user's text and never ask for help.
 */
export function stopForHelp(
  args: readonly string[],
  options: ParseArgsOptionsConfig,
) {
  const { tokens, values } = parseArgs({
    args: [...args],
    options: { ...options, help: { type: "boolean", short: "h" } },
    allowPositionals: true,
    strict: false,
    tokens: true,
  });
  const asked = tokens.some(
    ({ kind, index }) =>
      kind === "option" && ["--help", "-h"].includes(args[index] ?? ""),
  );
  if (asked) throw new HelpRequest();
  return values;
}

/**
 * @throws {HelpRequest} as `stopForHelp` does
 * @throws {UsageError} for an unknown option, a missing value or an empty content root
 */
export function parseCommandLine<const T extends ParseArgsOptionsConfig>(
  args: readonly string[],
  options: T,
) {
  stopForHelp(args, options);
  let parsed;
  try {
    parsed = parseArgs({
      args: [...args],
      options,
      allowPositionals: true,
      strict: true,
    });
  } catch (error) {
    // Node's message goes on about `--`; its first sentence names the problem.
    throw new UsageError((error as Error).message.split(". ", 1)[0] ?? "");
  }
  // An unset shell variable must not turn into the current folder.
  if ("root" in parsed.values && parsed.values.root === "") {
    throw new UsageError("--root is empty");
  }
  return parsed;
}
