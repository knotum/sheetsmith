/**
 * Contract (docs/public/commands.md): `<command> --help` prints that command's help and does nothing else. Text the user
 * gives as a value is never taken for a request for help. An empty `--root` is a usage error. The printed examples run as
 * they are, one after another in an empty folder: here those of the commands without Typst. `help.render.test.ts`
 * pastes those of the others into a shell. An error writes out the control characters it quotes.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { main } from "../src/cli/main.ts";
import { toolVersion } from "../src/version.ts";

let dir: string;
let stdout: string;
let stderr: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "sheetsmith-help-"));
  stdout = "";
  stderr = "";
  vi.spyOn(process, "cwd").mockReturnValue(dir);
  vi.spyOn(process.stdout, "write").mockImplementation((text) => {
    stdout += String(text);
    return true;
  });
  vi.spyOn(process.stderr, "write").mockImplementation((text) => {
    stderr += String(text);
    return true;
  });
  // `setup` must not get as far as a download.
  vi.stubGlobal("fetch", () => Promise.reject(new Error("no network")));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

it("refuses to update a checkout before it looks for a release", async () => {
  // No curl or wget here, so an attempt to download ends with another code and never reaches the network.
  vi.stubEnv("PATH", dir);
  expect(await main(["update"])).toBe(1);
  expect(stderr).toMatch(/^update\/checkout /);
});

it("prints the default version without a content root or setup", async () => {
  expect(await main(["--version"])).toBe(0);
  expect(stdout).toBe(`${toolVersion}\n`);
  expect(stderr).toBe("");
  expect(readdirSync(dir)).toEqual([]);
});

it.each([
  ["setup", "--help"],
  ["update", "--unknown", "--help"],
  ["upgrade", "-h"],
  ["new", "maths/sums", "--title", "Sums", "--help"],
  ["list", "-h", "sums"],
  ["check", "--help"],
  ["handout", "--variant", "key", "-h"],
  ["inspect", "missing.pdf", "--help"],
  ["build", "--format", "json", "--unknown", "--help"],
  ["watch", "sums", "--help"],
])("%s: help only, with status 0", async (...argv) => {
  expect(await main(argv)).toBe(0);
  expect(stdout).toMatch(new RegExp(`^Usage: sheetsmith ${argv[0]}\\b`));
  expect(stdout).toContain("\nExamples:\n");
  // Only this command's help, not the list of all.
  expect(stdout).not.toContain("Commands:");
  expect(stderr).toBe("");
  expect(readdirSync(dir)).toEqual([]);
});

it("prints examples of new, list, check and upgrade that work in that order from an empty folder", async () => {
  for (const command of ["new", "list", "check", "upgrade"]) {
    stdout = "";
    await main([command, "--help"]);
    const examples = [...stdout.matchAll(/^ {2}sheetsmith (.+)$/gm)];
    expect(examples).not.toEqual([]);
    for (const [line, example = ""] of examples) {
      stdout = "";
      const argv = example.match(/'[^']*'|\S+/g) ?? [];
      const status = await main(argv.map((word) => word.replaceAll("'", "")));
      expect(status, `${line}\n${stdout}${stderr}`).toBe(0);
      // Neither an empty list nor a search without a match fails.
      if (command === "list") expect(stdout).toContain("class-trip");
    }
  }
  expect(readdirSync(path.join(dir, "documents/maths")).sort()).toEqual([
    "class-trip",
    "class-trip-2",
  ]);
});

it.each(["--help", "-h"])("takes --title=%s as the title", async (title) => {
  const argv = ["new", "maths/sums", "--root", "sheets", `--title=${title}`];
  expect(await main(argv)).toBe(0);
  const file = path.join(dir, "sheets/documents/maths/sums/document.yaml");
  expect(readFileSync(file, "utf8")).toMatch(
    new RegExp(`^title: ["']?${title}["']?$`, "m"),
  );
});

it.each([
  // No content root here, so a command that runs ends with 1.
  { argv: ["list", "--", "--help"], status: 1 },
  { argv: ["check", "--root=-h"], status: 1 },
  { argv: ["new", "maths/sums", "--title", "--help"], status: 2 },
  { argv: ["handout", "sums", "--out", "-h"], status: 2 },
  { argv: ["build", "--help=sums"], status: 2 },
  { argv: ["check", "--hlep"], status: 2 },
  { argv: ["watch"], status: 2 },
  { argv: ["setup", "--"], status: 2 },
  { argv: ["update", "now"], status: 2 },
  { argv: ["update", "--root", "."], status: 2 },
  { argv: ["upgrade", "--root="], status: 2 },
  { argv: ["upgrade", "sums"], status: 2 },
])("$argv is no request for help: status $status", async ({ argv, status }) => {
  expect(await main(argv)).toBe(status);
  expect(stdout).not.toContain("Usage:");
  if (status === 2) expect(stderr).toContain(`sheetsmith ${argv[0] ?? ""}: `);
  expect(readdirSync(dir)).toEqual([]);
});

it.each(["text", "json"])(
  "writes out a control character in an error as %s",
  async (format) => {
    const root = "x\u001b[2J\u009b";
    expect(await main(["check", "--root", root, "--format", format])).toBe(1);
    expect(stdout).toContain("config/not-found");
    expect(stdout).not.toMatch(/[^\P{C}\n]/u);
    if (format === "json") {
      const { errors } = JSON.parse(stdout) as {
        errors: { message: string }[];
      };
      expect(errors[0]?.message).toContain(root);
    }
  },
);

it("rejects an empty --root before writing in the current content root", async () => {
  expect(await main(["new", "maths/sums", "--root", "."])).toBe(0);
  stdout = "";
  expect(await main(["check", "--root=", "--format", "json"])).toBe(2);
  expect(stderr).toContain("--root is empty");
  expect(stdout).toBe("");
  expect(readdirSync(dir)).not.toContain("build");
});
