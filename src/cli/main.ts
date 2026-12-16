/**
 * The command line: parses the command and hands it to its module. Commands arrive with their slices
 * (`docs/specs/core.md`, CLI); until then every command is unknown.
 *
 * @returns the process exit code
 */
export function main(argv: readonly string[]): Promise<number> {
  const [command] = argv;
  if (command === undefined || command === "--help" || command === "-h") {
    process.stdout.write("Usage: sheetsmith <command> [options]\n");
    return Promise.resolve(0);
  }
  process.stderr.write(`sheetsmith: unknown command "${command}"\n`);
  return Promise.resolve(2);
}
