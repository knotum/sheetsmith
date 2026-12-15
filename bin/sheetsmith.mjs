#!/usr/bin/env -S node --disable-warning=ExperimentalWarning
// The command line entry of `sheetsmith` and its alias `smith`. The CLI is TypeScript that Node runs directly
// (type stripping, Node 22.18 or later), so there is no build step between the source and the command.
import { main } from "../src/cli/main.ts";

process.exitCode = await main(process.argv.slice(2));
