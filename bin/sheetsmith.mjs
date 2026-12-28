#!/usr/bin/env node
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

let main;
try {
  ({ main } = await import("../src/cli/main.ts"));
  if (main === undefined) throw new Error("src/cli/main.ts is damaged");
} catch (error) {
  // Only an installed copy has this list of its files (src/installed.ts, which can be what is missing).
  if (!existsSync(new URL("../files.sha256", import.meta.url))) throw error;
  // Any file can be missing, so the version comes from the name of the folder, as in src/bundle/launcher.sh.
  const home = fileURLToPath(new URL("..", import.meta.url));
  const version = path.basename(home).replace(/^sheetsmith-/, "");
  process.stderr.write(
    `sheetsmith cannot start: ${error.message}\n` +
      "  hint: To repair Sheetsmith, paste this line into a terminal. Your worksheets stay as they are.\n" +
      `    curl -fsSL https://github.com/knotum/sheetsmith/releases/download/v${version}/install.sh | sh\n`,
  );
}
process.exitCode = main === undefined ? 1 : await main(process.argv.slice(2));
