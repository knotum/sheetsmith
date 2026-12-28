#!/usr/bin/env -S node --disable-warning=ExperimentalWarning
// The command line entry of `sheetsmith` and its alias `smith`. The CLI is TypeScript that Node runs directly
// (type stripping, Node 22.18 or later), so there is no build step between the source and the command.
import { existsSync } from "node:fs";

let main;
try {
  ({ main } = await import("../src/cli/main.ts"));
  if (main === undefined) throw new Error("src/cli/main.ts is damaged");
} catch (error) {
  // Only an installed copy has this list of its files (src/installed.ts, which can be what is missing).
  if (!existsSync(new URL("../files.sha256", import.meta.url))) throw error;
  process.stderr.write(
    `sheetsmith cannot start: ${error.message}\n  hint: Run install.sh again: it checks this copy of Sheetsmith and replaces it if a file is missing or damaged.\n`,
  );
}
process.exitCode = main === undefined ? 1 : await main(process.argv.slice(2));
