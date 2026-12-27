/**
 * Contract (docs/testing.md): git is started only for a document whose folder, or one above it, holds `.git`. The `git`
 * on the PATH is a script that records its calls and answers like a clean work tree, so it shows both.
 */
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { revisionOf } from "./revision.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "sheetsmith-revision-"));
  mkdirSync(path.join(dir, "bin"));
  const git = path.join(dir, "bin", "git");
  writeFileSync(
    git,
    `#!/bin/sh\necho "$*" >>'${dir}/calls'\ncase $* in *log*) echo '1a2b3c4 2026-01-31' ;; esac\n`,
  );
  chmodSync(git, 0o755);
  vi.stubEnv("PATH", `${path.dirname(git)}:/usr/bin:/bin`);
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

it.each([
  { name: "a repository", git: "repo/.git/", stamp: "1a2b3c4" },
  // A linked work tree and a submodule have a file there.
  { name: "a linked work tree", git: "repo/.git", stamp: "1a2b3c4" },
  { name: "no repository", git: "other/.git/", stamp: undefined },
  {
    name: "a repository that a link leads into",
    git: "repo/.git/",
    from: "link",
    stamp: "1a2b3c4",
  },
  {
    name: "a repository that a link leads out of",
    git: ".git/",
    from: "link",
    to: "outside",
    stamp: undefined,
  },
])("$name: the stamp is $stamp", ({ git, from, to = "repo", stamp }) => {
  const outside = mkdtempSync(path.join(tmpdir(), "sheetsmith-outside-"));
  try {
    const target = to === "outside" ? outside : path.join(dir, to);
    mkdirSync(path.join(target, "documents/sums"), { recursive: true });
    const holder = path.join(dir, git);
    mkdirSync(git.endsWith("/") ? holder : path.dirname(holder), {
      recursive: true,
    });
    if (!git.endsWith("/")) writeFileSync(holder, "gitdir: elsewhere\n");
    if (from !== undefined) symlinkSync(target, path.join(dir, from));

    const folder = path.join(dir, from ?? to, "documents/sums");
    expect(revisionOf(folder, {})?.revision).toBe(stamp);
    expect(existsSync(path.join(dir, "calls"))).toBe(stamp !== undefined);
  } finally {
    rmSync(outside, { recursive: true, force: true });
  }
});

it("reads the stamp of a signed commit where git is set to show signatures", () => {
  const repo = path.join(dir, "signed");
  mkdirSync(repo);
  vi.unstubAllEnvs();
  // A git hook sets GIT_DIR, and the commands below would then write to the repository it names.
  for (const name of Object.keys(process.env)) {
    if (name.startsWith("GIT_")) vi.stubEnv(name, undefined);
  }
  const git = (input: string, ...args: string[]) => {
    const result = spawnSync("git", ["-C", repo, ...args], {
      input,
      encoding: "utf8",
    });
    expect(result.status, result.stderr).toBe(0);
    return result.stdout.trim();
  };
  git("", "init", "--quiet");
  git("", "config", "log.showSignature", "true");
  writeFileSync(path.join(repo, "document.yaml"), "title: Sums\n");
  git("", "add", "document.yaml");
  // Written by hand, so no key is needed: git also prints a line about a signature that it cannot verify.
  const person = "Test <test@example.test> 1769860800 +0000";
  const commit = `tree ${git("", "write-tree")}
author ${person}
committer ${person}
gpgsig -----BEGIN SSH SIGNATURE-----
 AAAA
 -----END SSH SIGNATURE-----

Add sums
`;
  const hash = git(commit, "hash-object", "-t", "commit", "-w", "--stdin");
  git("", "update-ref", "HEAD", hash);
  const stamp = revisionOf(repo, {});
  expect(stamp?.date).toBe("2026-01-31");
  expect(hash.startsWith(stamp?.revision ?? "none")).toBe(true);
});
