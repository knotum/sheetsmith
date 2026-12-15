/** A command line the CLI cannot run: an unknown option or a stray argument. It prints the usage and exits with 2. */
export class UsageError extends Error {
  override name = "UsageError";
}
