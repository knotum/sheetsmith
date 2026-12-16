/**
 * The Typst packages Sheetsmith vendors (E-09): they lie in the tool's `vendor/`, laid out as Typst's package cache
 * (`<namespace>/<name>/<version>/`), and every render passes that directory as `--package-cache-path`. Typst runs
 * without network (`typst.ts`), so a package that is not there fails the render; the build checks first and
 * reports `render/missing-package` instead of a Typst error about Sheetsmith's own package.
 *
 * The pin of each package has one source, this module: the build stages it for the Typst package (`stage.ts`,
 * `math.json`), which imports the package by the spec it reads there.
 */
import { existsSync } from "node:fs";
import path from "node:path";

import { toolPaths } from "../paths.ts";

export interface VendoredPackage {
  readonly namespace: string;
  readonly name: string;
  readonly version: string;
}

/** mitex renders the LaTeX of formulas in Typst (E-06; Apache-2.0). */
export const MITEX: VendoredPackage = {
  namespace: "preview",
  name: "mitex",
  version: "0.2.8",
};

/** How Typst imports `pkg`: `@preview/mitex:0.2.8`. */
export const importSpec = (pkg: VendoredPackage): string =>
  `@${pkg.namespace}/${pkg.name}:${pkg.version}`;

/** Where `pkg` lies in the tool's `vendor/`. */
export const vendoredDir = (pkg: VendoredPackage): string =>
  path.join(toolPaths.vendor, pkg.namespace, pkg.name, pkg.version);

/** Whether `pkg` is vendored: its directory holds the `typst.toml` Typst reads first. */
export const isVendored = (pkg: VendoredPackage): boolean =>
  existsSync(path.join(vendoredDir(pkg), "typst.toml"));
