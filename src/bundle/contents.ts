/**
 * What an archive holds (docs/specs/install.md, I-02), as files in memory: the tool's own files, its runtime packages,
 * Node and Typst. Nothing is compiled, so only Node and Typst depend on the system, and any host can build for all.
 */
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import { parseAllDocuments } from "yaml";

import { FILE_LIST } from "../installed.ts";
import { toolDir, toolPaths } from "../paths.ts";
import { ensureDownload } from "../render/download.ts";
import { pinnedRelease } from "../render/toolchain.ts";
import {
  ensureTypstTarball,
  extractTypst,
  typstPlace,
} from "../render/typst.ts";
import type { ArchiveFile } from "./tar.ts";

/** Runs a program in the checkout and returns what it prints. */
function run(program: string, args: readonly string[]): string {
  const result = spawnSync(program, args, { cwd: toolDir, encoding: "utf8" });
  if (result.error !== undefined || result.status !== 0) {
    throw new Error(
      `${program} ${args.join(" ")} failed: ${result.error?.message ?? result.stderr}`,
    );
  }
  return result.stdout;
}

/**
 * `files` of `package.json` as git pathspecs, with two files that npm packs in any case. The third, README.md, stays out:
 * it tells how to set up a checkout.
 */
function shippedPaths(): string[] {
  const { files } = JSON.parse(
    readFileSync(path.join(toolDir, "package.json"), "utf8"),
  ) as { files: string[] };
  return [
    "package.json",
    "LICENSE",
    ...files.flatMap((pattern) => {
      if (!pattern.startsWith("!")) return [pattern];
      const excluded = pattern.slice(1).replace(/\/$/, "");
      return [`:(exclude,glob)${excluded}`, `:(exclude,glob)${excluded}/**`];
    }),
  ];
}

/** The date of the commit the checkout is at, in seconds since 1970. */
export function commitDate(): number {
  // Without the option, the setting `log.showSignature` prints lines before the date.
  const args = ["log", "-1", "--no-show-signature", "--format=%ct"];
  const printed = run("git", args).trim();
  if (!/^\d+$/.test(printed)) {
    throw new Error(`git printed no date of the commit: ${printed}`);
  }
  return Number(printed);
}

/** Whether the archive can differ from the commit the checkout is at, by a changed file or by a new one it holds. */
export const hasUncommittedChanges = (): boolean =>
  run("git", ["status", "--porcelain", "--untracked-files=no"]) !== "" ||
  run("git", ["status", "--porcelain", "--", ...shippedPaths()]) !== "";

/** The tool's own files, as git knows them: a file that it ignores never gets into an archive. */
export function toolFiles(): ArchiveFile[] {
  const listed = run("git", [
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
    "--deduplicate",
    "--",
    ...shippedPaths(),
  ]);
  const files = listed.split("\0").filter((name) => name !== "");
  return files.map((name) => ({
    name,
    bytes: readFileSync(path.join(toolDir, name)),
    executable: false,
  }));
}

/** The starter that takes the place of `bin/sheetsmith.mjs` on the `PATH`. */
export const launcher = (): ArchiveFile => ({
  name: "bin/sheetsmith",
  bytes: readFileSync(path.join(import.meta.dirname, "launcher.sh")),
  executable: true,
});

/** The parts of `pnpm-lock.yaml` read here; its keys are `<name>@<version>`. */
interface Lock {
  readonly importers: {
    readonly ".": {
      readonly dependencies: Readonly<
        Record<string, { readonly version: string }>
      >;
    };
  };
  readonly packages: Readonly<
    Record<string, { readonly os?: unknown; readonly cpu?: unknown }>
  >;
  readonly snapshots: Readonly<
    Record<
      string,
      {
        readonly dependencies?: Readonly<Record<string, string>>;
        readonly optionalDependencies?: unknown;
      }
    >
  >;
}

/**
 * What a package brings that Sheetsmith does not use: of KaTeX, all but the module that checks formulas here. Its web
 * fonts (SIL OFL) and its mhchem extension (Apache-2.0) have licences of their own, whose texts are not in the package.
 */
const LEFT_OUT =
  /^node_modules\/katex\/(?!(?:LICENSE|package\.json|dist\/katex\.mjs)$)/;

/**
 * The packages that `dependencies` need at run time, at the versions of the lock file, from the installed
 * `node_modules/`. They lie side by side, as pnpm's links would not survive. Only the versions are compared, so a file
 * edited in `node_modules/` gets into the archive.
 *
 * @throws {Error} when an installed package has another version than the lock file, has no licence or depends on the system
 */
export function runtimePackages(): ArchiveFile[] {
  const source = readFileSync(path.join(toolDir, "pnpm-lock.yaml"), "utf8");
  // pnpm keeps its own version in a document before the one about the packages.
  const lock = parseAllDocuments(source).at(-1)?.toJS() as Lock;
  const versions = new Map<string, string>();
  const files: ArchiveFile[] = [];

  const add = (name: string, version: string, dependant: string) => {
    const known = versions.get(name);
    if (known === version) return;
    const refuse = (reason: string) =>
      new Error(`the archive cannot hold ${name} ${version}: ${reason}`);
    if (known !== undefined) throw refuse(`it also needs ${name} ${known}`);
    versions.set(name, version);

    const key = `${name}@${version}`;
    const { os, cpu } = lock.packages[key] ?? {};
    const { dependencies = {}, optionalDependencies } =
      lock.snapshots[key] ?? {};
    if ([os, cpu, optionalDependencies].some((value) => value !== undefined)) {
      throw refuse("it differs from system to system");
    }
    const folder = installedFolder(name, dependant);
    const installed = JSON.parse(
      readFileSync(path.join(folder, "package.json"), "utf8"),
    ) as { version: string };
    if (installed.version !== version) {
      throw refuse(
        `node_modules has ${installed.version}; run pnpm install --frozen-lockfile`,
      );
    }
    if (!readdirSync(folder).some((file) => /^licen[cs]e/i.test(file))) {
      throw refuse("it has no licence file");
    }
    files.push(...filesBelow(folder, `node_modules/${name}`));
    for (const [dependency, needed] of Object.entries(dependencies)) {
      add(dependency, needed, folder);
    }
  };
  const direct = lock.importers["."].dependencies;
  for (const [name, { version }] of Object.entries(direct)) {
    add(name, version, toolDir);
  }
  return files.filter(({ name }) => !LEFT_OUT.test(name));
}

/** The folder of the package `name` as Node finds it from the folder `dependant`. */
function installedFolder(name: string, dependant: string): string {
  const folder = path.join(dependant, "node_modules", name);
  if (existsSync(folder)) return realpathSync(folder);
  const parent = path.dirname(dependant);
  if (parent === dependant) {
    throw new Error(`${name} is not installed; run pnpm install`);
  }
  return installedFolder(name, parent);
}

/** The files below `folder`, named from `name` on, without the packages installed inside it. */
function filesBelow(folder: string, name: string): ArchiveFile[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(folder, entry.name);
    const inArchive = `${name}/${entry.name}`;
    if (entry.isDirectory()) {
      return entry.name === "node_modules" ? [] : filesBelow(file, inArchive);
    }
    if (!entry.isFile()) throw new Error(`${file} is not a regular file`);
    return [{ name: inArchive, bytes: readFileSync(file), executable: false }];
  });
}

/**
 * Node and Typst for `system`, each from its verified release file: the unchanged `node` with its licence, and Typst
 * where the runner looks for it.
 */
export async function runtimes(system: string): Promise<ArchiveFile[]> {
  const [platform = "", arch = ""] = system.split("-");
  const typst = typstPlace({ platform, arch });
  await ensureTypstTarball(typst);
  const node = pinnedRelease(toolPaths.toolchain, "node", system);
  const nodeName = `node-v${node.version}-${system}`;
  const nodeTarball = path.join(
    toolPaths.cache,
    `node-${node.version}`,
    `${nodeName}.tar.gz`,
  );
  await ensureDownload(node, nodeTarball, {
    name: "Node",
    command: "`just bundle`",
  });

  // Extracted anew: only the release files are checked against the pins, not what lies unpacked in the cache.
  const scratch = path.join(toolDir, "build", `.bundle-${randomUUID()}`);
  mkdirSync(scratch, { recursive: true });
  try {
    const nodeFiles = [`${nodeName}/bin/node`, `${nodeName}/LICENSE`];
    run("tar", ["-xzf", nodeTarball, "-C", scratch, ...nodeFiles]);
    const [node, licence] = nodeFiles.map((file) =>
      readFileSync(path.join(scratch, file)),
    ) as [Buffer, Buffer];
    const extracted = path.join(scratch, "typst");
    await extractTypst(typst.tarball, typst.target, extracted, typst.sha256);
    const typstName = path
      .relative(toolDir, typst.installDir)
      .split(path.sep)
      .join("/");
    return [
      { name: "runtime/node", bytes: node, executable: true },
      { name: "runtime/LICENSE", bytes: licence, executable: false },
      ...filesBelow(extracted, typstName).map((file) => ({
        ...file,
        executable: file.name === `${typstName}/typst`,
      })),
    ];
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** The list of `files`, which marks an installed copy and shows whether it is complete. */
export function fileList(files: readonly ArchiveFile[]): ArchiveFile {
  const lines = files.map(
    ({ name, bytes }) =>
      `${createHash("sha256").update(bytes).digest("hex")}  ${name}\n`,
  );
  return {
    name: FILE_LIST,
    bytes: Buffer.from(lines.join("")),
    executable: false,
  };
}
