/**
 * Contract (docs/testing.md): `sheetsmith upgrade` changes the version in the selected config and nothing else, and a
 * preview, a refusal or a failure changes nothing. Every case runs the command on a real temporary folder.
 */
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { upgrade } from "../src/cli/upgrade.ts";
import { loadConfig } from "../src/config/load.ts";
import { toolVersion } from "../src/version.ts";

const CONFIG = "sheets/sheetsmith.config.yaml";
const OLD = "0.0.1";
const SUBJECTS = "subjects:\n  maths: { en: Maths }\n";

let dir: string;
let stdout: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "sheetsmith-upgrade-"));
  stdout = "";
  vi.spyOn(process.stdout, "write").mockImplementation((text) => {
    stdout += String(text);
    return true;
  });
  write("other/sheetsmith.config.yaml", `tool: ${OLD}\n${SUBJECTS}`);
  write("sheets/documents/maths/sums/document.yaml", "title: Sums\n");
  write("sheets/build/sums/sums.pdf", "earlier");
  write("sheets/handout/sums.pdf", "handout");
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

function write(name: string, text: string): void {
  const file = path.join(dir, name);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
}

/** Every entry below the folder, with the text of the files. */
const tree = () =>
  Object.fromEntries(
    readdirSync(dir, { recursive: true, withFileTypes: true }).map((entry) => {
      const file = path.join(entry.parentPath, entry.name);
      return [
        path.relative(dir, file),
        entry.isFile() ? readFileSync(file, "utf8") : "",
      ];
    }),
  );

const run = (...args: string[]) => upgrade(["--root", "sheets", ...args], dir);

it.each([
  {
    style: "plain text",
    config: (pin: string) => `# tool: ${OLD}\ntool:   ${pin}\n\n${SUBJECTS}`,
  },
  {
    style: "single quotes and a comment",
    config: (pin: string) => `${SUBJECTS}tool: '${pin}' # not ${OLD}`,
  },
  {
    style: "double quotes after a byte order mark",
    config: (pin: string) => `\uFEFFtool: "${pin}"\n${SUBJECTS}`,
  },
  {
    style: "a block scalar",
    config: (pin: string) => `tool: |- # not ${OLD}\n    ${pin}\n${SUBJECTS}`,
  },
  {
    style: "a flow map",
    config: (pin: string) =>
      `{ tool: ${pin}, subjects: { maths: { en: Maths } } }\n`,
  },
])("changes only the version in $style", ({ config }) => {
  write(CONFIG, config(OLD));
  // Neither the temporary file's 0600 nor the usual 0644.
  chmodSync(path.join(dir, CONFIG), 0o640);
  const upgraded = { ...tree(), [CONFIG]: config(toolVersion) };

  expect(run()).toBe(0);
  expect(tree()).toEqual(upgraded);
  expect(statSync(path.join(dir, CONFIG)).mode & 0o777).toBe(0o640);
  expect(loadConfig(path.join(dir, "sheets")).ok).toBe(true);
  expect(stdout).toContain(`from ${OLD} to ${toolVersion}`);
  expect(stdout).toContain(" check --root sheets\n");
  expect(stdout).toContain(" build --png --root sheets\n");

  // The pin is current now.
  expect(run()).toBe(0);
  expect(tree()).toEqual(upgraded);
});

it("previews the change with --dry-run", () => {
  write(CONFIG, `tool: ${OLD}\n${SUBJECTS}`);
  const before = tree();
  expect(run("--dry-run")).toBe(0);
  expect(stdout).toContain(`from ${OLD} to ${toolVersion}`);
  expect(tree()).toEqual(before);
});

it.each([
  {
    name: "a broken link",
    code: "upgrade/linked-config",
    create: (file: string) => {
      symlinkSync("missing.yaml", file);
    },
  },
  {
    name: "a folder",
    code: "yaml/unreadable",
    create: (file: string) => {
      mkdirSync(file);
    },
  },
])(
  "refuses $name as the nearest config instead of changing the project above",
  ({ code, create }) => {
    const inner = path.join(dir, "other/inner");
    mkdirSync(inner);
    create(path.join(inner, "sheetsmith.config.yaml"));
    const before = tree();
    for (const args of [[], ["--dry-run"], ["--root", "."]]) {
      stdout = "";
      expect(upgrade(args, inner)).toBe(1);
      expect(stdout).toContain(` ${code} `);
      expect(tree()).toEqual(before);
    }
  },
);

it.each([
  {
    name: "a newer pin before judging fields this version does not know",
    config: `tool: 999.0.0-rc.1\nfuture_option: true\n${SUBJECTS}`,
    code: "upgrade/newer-pin",
  },
  {
    name: "an invalid config",
    config: `tool: ${OLD}\ncolour: red\n${SUBJECTS}`,
    code: "config/unknown-key",
  },
  {
    name: "a config that links to another project",
    config: undefined,
    code: "upgrade/linked-config",
  },
])("refuses $name and changes nothing", ({ config, code }) => {
  if (config !== undefined) write(CONFIG, config);
  else symlinkSync("../other/sheetsmith.config.yaml", path.join(dir, CONFIG));
  const before = tree();
  for (const args of [[], ["--dry-run"]]) {
    stdout = "";
    expect(run(...args)).toBe(1);
    expect(stdout).toContain(` ${code} `);
    expect(tree()).toEqual(before);
  }
});

// Root may write everywhere.
it.skipIf(process.getuid?.() === 0)(
  "changes nothing when the folder is write-protected",
  () => {
    write(CONFIG, `tool: ${OLD}\n${SUBJECTS}`);
    const before = tree();
    const folder = path.join(dir, "sheets");
    chmodSync(folder, 0o555);
    try {
      expect(run()).toBe(1);
      expect(stdout).toContain(" upgrade/write-failed ");
      expect(tree()).toEqual(before);
    } finally {
      chmodSync(folder, 0o755);
    }
  },
);
