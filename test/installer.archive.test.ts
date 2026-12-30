/**
 * Contract (docs/specs/install.md, "Installer"): `install.sh` leaves a Sheetsmith that starts, or what was there before,
 * and never touches a file that is not its own. `just bundle-test <archive>` runs it, on the archive's own system.
 *
 * The finished archive is installed, updated and repaired once. The other cases use a copy of a few
 * small files with the real launcher, as the script only looks at the list of files and the programs.
 *
 * Every home folder lies in one new folder below `build/`, and `environment` refuses any other. The `PATH` holds only
 * the programs that the script may use, so a real `curl` or `wget` is out of reach.
 */
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import {
  appendFileSync,
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { fileList } from "../src/bundle/contents.ts";
import { type ArchiveFile, tar } from "../src/bundle/tar.ts";
import { toolDir } from "../src/paths.ts";
import { SYSTEMS } from "../src/render/toolchain.ts";
import {
  archive,
  findTool,
  linkRelease,
  linkTools,
  PROFILE,
  requireArchive,
  thisSystem,
  TOOLS,
  version as realVersion,
} from "./archive.ts";

const MARKER = "# added by the Sheetsmith installer";
const PATH_LINE = `export PATH="$HOME/.local/bin:$PATH" ${MARKER}`;
const installer = readFileSync(path.join(toolDir, "install.sh"), "utf8");

type Env = Record<string, string>;
interface Result {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

let base: string;
/** Starts what a fresh macOS or Linux brings, without curl and wget. */
let tools: string;
/** Releases of small copies: folders with an archive for every system and `SHA256SUMS`. */
let one: string;
let two: string;

const folder = (name: string) => mkdtempSync(path.join(base, `${name} `));

function write(file: string, text: string | Uint8Array, mode = 0o644): string {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  chmodSync(file, mode);
  return file;
}

/** A folder for the front of the `PATH` with one shell script for each entry. */
function fakes(scripts: Record<string, string>): string {
  const bin = folder("fakes");
  for (const [name, script] of Object.entries(scripts)) {
    write(path.join(bin, name), `#!/bin/sh\n${script}\n`, 0o755);
  }
  return bin;
}

/** The environment of every run. A home folder outside this test's own is an error, whoever asks for it. */
function environment(home: string, extra: Env = {}): Env {
  const env = { HOME: home, PATH: tools, SHELL: "/bin/bash", ...extra };
  for (const name of ["HOME", "XDG_DATA_HOME", "ZDOTDIR"] as const) {
    const value = (env as Env)[name];
    if (value === undefined) continue;
    const relative = path.relative(base, value);
    if (
      base === "" ||
      !path.isAbsolute(value) ||
      relative === "" ||
      relative.startsWith("..") ||
      path.isAbsolute(relative)
    ) {
      throw new Error(`${name} is not below the folder of this test: ${value}`);
    }
  }
  return env;
}

/** `install.sh` of the release `version`. */
function scriptOf(version: string): string {
  const file = path.join(base, `install-${version}.sh`);
  if (!existsSync(file)) {
    write(file, installer.replace(/^( *version=)\S+/m, `$1${version}`));
  }
  return file;
}

interface Run {
  readonly version?: string;
  readonly args?: readonly string[];
  readonly env?: Env;
  readonly shell?: readonly string[];
  readonly piped?: boolean;
}

function install(home: string, options: Run = {}): Result {
  const { version = "1.0.0", args = ["--from", one], env = {} } = options;
  const { shell = ["/bin/sh"], piped = false } = options;
  const [program = "", ...flags] = shell;
  const script = scriptOf(version);
  const { status, stdout, stderr } = spawnSync(
    program,
    [...flags, ...(piped ? ["-s", "--"] : [script]), ...args],
    {
      cwd: base,
      env: environment(home, env),
      encoding: "utf8",
      // The script must leave its standard input alone.
      input: piped ? readFileSync(script) : "no\n",
    },
  );
  return { status, stdout, stderr };
}
const update = (home: string, options: Run = {}) =>
  install(home, { version: "2.0.0", args: ["--from", two], ...options });

/** What a new terminal finds: runs `line` in a shell of its own. */
function type(home: string, line: string, env: Env = {}): Result {
  const { status, stdout, stderr } = spawnSync("/bin/sh", ["-c", line], {
    cwd: home,
    env: environment(home, env),
    encoding: "utf8",
  });
  return { status, stdout, stderr };
}

const command = (home: string) => path.join(home, ".local/bin/sheetsmith");
const data = (home: string) => path.join(home, ".local/share/sheetsmith");
const versionOf = (home: string) =>
  spawnSync(command(home), ["--version"], {
    env: environment(home),
    encoding: "utf8",
  }).stdout;
const lastLine = (text: string) => text.trimEnd().split("\n").at(-1) ?? "";

function newHome(files: Record<string, string> = {}): string {
  const home = path.join(folder("home"), "it's a home");
  mkdirSync(home);
  for (const [name, text] of Object.entries(files)) {
    write(path.join(home, name), text);
  }
  return home;
}

/** A home folder with version 1.0.0, and that it is in order. */
function homeWithOne(files: Record<string, string> = {}): string {
  const home = newHome(files);
  expect(install(home)).toMatchObject({ status: 0, stderr: "" });
  return home;
}

/** Everything in `home`: the type, the mode, and the bytes or where a link leads. */
function snapshot(home: string): Record<string, string> {
  return Object.fromEntries(
    readdirSync(home, { recursive: true, encoding: "utf8" })
      .sort()
      .map((name) => {
        const file = path.join(home, name);
        const found = lstatSync(file);
        if (found.isSymbolicLink()) return [name, `-> ${readlinkSync(file)}`];
        const mode = (found.mode & 0o777).toString(8);
        return [
          name,
          found.isDirectory()
            ? mode
            : `${mode} ${readFileSync(file).toString("base64")}`,
        ];
      }),
  );
}

/** Packs `files` as the archive of `version` for `system`, and lists it in the release folder's `SHA256SUMS`. */
function pack(
  release: string,
  version: string,
  system: string,
  files: readonly ArchiveFile[],
): void {
  const name = `sheetsmith-${version}-${system}.tar.gz`;
  const top = `sheetsmith-${version}/`;
  const inFolder = files.map((file) => ({ ...file, name: top + file.name }));
  const bytes = gzipSync(Buffer.concat([...tar(inFolder, 0)]), { level: 1 });
  writeFileSync(path.join(release, name), bytes);
  // The same line as in the list of files, which the archive test holds against the system's tools.
  const line = fileList([{ name, bytes, executable: false }]).bytes;
  appendFileSync(path.join(release, "SHA256SUMS"), line);
}

/** A release of a small copy whose `runtime/node` is the shell script `node`. */
function smallRelease(version: string, node = `echo ${version}`): string {
  const release = folder("release");
  const text = (name: string, content: string, executable = false) => ({
    name,
    bytes: Buffer.from(content),
    executable,
  });
  const files = [
    text(
      "bin/sheetsmith",
      readFileSync(path.join(toolDir, "src/bundle/launcher.sh"), "utf8"),
      true,
    ),
    text("runtime/node", `#!/bin/sh\n${node}\n`, true),
    text(".cache/typst-1.0.0/any/typst", "#!/bin/sh\n", true),
    text("package.json", JSON.stringify({ version })),
    text("themes/default/tokens.json", "{}"),
  ];
  for (const system of SYSTEMS) {
    pack(release, version, system, [fileList(files), ...files]);
  }
  return release;
}

/**
 * A `curl` and a `wget` that serve the files of the folder $RELEASE and record their arguments in $CALLS. $DAMAGE
 * says what goes wrong with the archive. This `curl` cannot write a file itself, as the one from Ubuntu's snap store
 * may not write into a hidden folder.
 */
const DOWNLOAD = String.raw`
PATH=/usr/bin:/bin
for option; do if [ "$option" = --version ]; then exit; fi; done
printf '%s\n' "$*" >>"$CALLS"
for argument; do
  if [ "$previous" = -O ] && [ "$argument" != - ]; then exec >"$argument"; fi
  previous=$argument
done
file=$RELEASE/${"$"}{argument##*/}
if [ ! -f "$file" ]; then echo 'error: 404' >&2; exit 22; fi
case $DAMAGE-$file in
  cut-*.sh) head -c 2000 "$file" ;;
  unmarked-*.sh) sed 's/# x-release-please-version/# local copy/' "$file" ;;
  switch-*.sh)
    cat "$file"
    ln -sfn "$HOME/.local/share/sheetsmith/98.0.0/bin/sheetsmith" "$HOME/.local/bin/sheetsmith" ;;
  hang-*.gz) head -c 100 "$file"; echo waiting >&2; exec sleep 60 ;;
  short-*.gz) head -c 100 "$file" ;;
  broken-*.gz) head -c 100 "$file"; echo 'error: closed' >&2; exit 18 ;;
  changed-*.gz) cat "$file"; echo x ;;
  page-*SUMS) echo '<html>Log in</html>' ;;
  *) cat "$file" ;;
esac`;

/** GitHub answers with a redirect. Without a time limit, a dead connection never ends. */
const HTTPS_ONLY = {
  curl: [
    "-q --fail",
    "--location",
    "--proto =https",
    "--proto-redir =https",
    "--speed-time 60",
    // Against text from the user's own settings, which would be added to the file.
    "--write-out  ",
  ],
  wget: [
    "--no-config",
    "--no-hsts",
    "-T 60 -t 1",
    "-e use_proxy=on",
    "-e http_proxy=http://127.0.0.1:9",
    "-e ftp_proxy=http://127.0.0.1:9",
    "-e no_proxy= ",
  ],
} as const;

function download(tool: "curl" | "wget", release: string, damage = "") {
  const calls = path.join(folder("calls"), "calls");
  const bin = fakes({ [tool]: DOWNLOAD });
  const env = {
    PATH: `${bin}:${tools}`,
    CALLS: calls,
    RELEASE: release,
    DAMAGE: damage,
  };
  return { calls, env };
}

beforeAll(() => {
  requireArchive();
  mkdirSync(path.join(toolDir, "build"), { recursive: true });
  base = mkdtempSync(path.join(toolDir, "build", "installer test "));
  tools = linkTools(folder("tools"), TOOLS);
  one = smallRelease("1.0.0");
  two = smallRelease("2.0.0");
});
afterAll(() => {
  if (base) rmSync(base, { recursive: true, force: true });
});

/** The shells of this system that a `sh` can be. */
const shells = [
  ["/bin/sh"],
  ["/bin/dash"],
  ["/bin/bash"],
  ["/bin/bash", "--posix"],
  ["/bin/zsh"],
  ["/bin/zsh", "--emulate", "sh"],
  ["/usr/bin/busybox", "sh"],
].filter(([program = ""]) => existsSync(program));

/** The finished archive is packed once and unpacked four times, which takes a slow machine minutes. */
const REAL = { timeout: 600_000 };

const isRoot = process.getuid?.() === 0;

describe.skipIf(!archive.endsWith(`-${thisSystem}.tar.gz`))(
  "on its own system",
  () => {
    it(
      "installs, updates below a running watch, repairs and removes the finished archive",
      REAL,
      async () => {
        const release = linkRelease(folder("release"));
        const home = newHome({ "notes.txt": "mine" });
        const installReal = () =>
          install(home, { version: realVersion, args: ["--from", release] });

        const first = install(home, {
          version: realVersion,
          args: ["--from", release],
          piped: true,
        });
        expect(first).toMatchObject({ status: 0, stderr: "" });
        // The last line works at once, as it is printed.
        expect(type(home, lastLine(first.stdout))).toMatchObject({
          status: 0,
          stderr: "",
          stdout: expect.stringContaining("Usage: sheetsmith") as string,
        });
        const sheets = path.join(home, "sheets");
        mkdirSync(sheets);
        const inSheets = (...args: string[]) =>
          spawnSync(command(home), args, {
            cwd: sheets,
            env: environment(home),
            encoding: "utf8",
          });
        expect(inSheets("new", "maths/trip").status).toBe(0);

        const next = secondRelease();
        const watch = spawn(command(home), ["watch", "trip"], {
          cwd: sheets,
          env: environment(home),
          stdio: ["ignore", "pipe", "inherit"],
        });
        const exited = once(watch, "exit");
        try {
          const waiting = waitFor(watch, "Waiting for changes");
          await waiting();
          const updated = install(home, {
            version: "99.0.0",
            args: ["--from", next],
          });
          expect(updated).toMatchObject({ status: 0, stderr: "" });
          expect(versionOf(home)).toBe("99.0.0\n");
          appendFileSync(
            path.join(sheets, "documents/maths/trip/document.yaml"),
            "\n",
          );
          await waiting();
          // A project upgrade must not let an old watch remove the new version's PDFs.
          const config = path.join(sheets, "sheetsmith.config.yaml");
          const original = readFileSync(config, "utf8");
          const pdf = path.join(sheets, "build/trip/trip.pdf");
          writeFileSync(pdf, "from the new version");
          writeFileSync(config, original.replace(realVersion, "99.0.0"));
          expect(await waiting()).toContain("config/tool-version");
          expect(readFileSync(pdf, "utf8")).toBe("from the new version");
          watch.kill("SIGINT");
          expect(await exited).toEqual([0, null]);
          writeFileSync(config, original);
        } finally {
          watch.kill("SIGKILL");
        }

        // The default is newer now, but the worksheets still build with the version they pin.
        expect(inSheets("build", "trip")).toMatchObject({
          status: 0,
          stderr: "",
        });
        expect(versionOf(home)).toBe("99.0.0\n");

        // The first version again: complete, so it is kept, and then with one changed file.
        const copy = path.join(data(home), realVersion);
        const node = statSync(path.join(copy, "runtime/node")).ino;
        expect(installReal()).toMatchObject({ status: 0, stderr: "" });
        expect(statSync(path.join(copy, "runtime/node")).ino).toBe(node);
        expect(versionOf(home)).toBe(`${realVersion}\n`);
        appendFileSync(path.join(copy, "locales/de.yaml"), "x");
        expect(inSheets("setup").status).toBe(1);
        expect(installReal()).toMatchObject({ status: 0, stderr: "" });
        expect(inSheets("setup").status).toBe(0);
        expect(inSheets("build", "trip")).toMatchObject({
          status: 0,
          stderr: "",
        });

        const own = snapshot(sheets);
        expect(install(home, { args: ["--uninstall"] })).toMatchObject({
          status: 0,
          stderr: "",
        });
        expect(readdirSync(home).sort()).toEqual([
          PROFILE,
          ".local",
          "notes.txt",
          "sheets",
        ]);
        expect(snapshot(path.join(home, ".local"))).toEqual({
          bin: expect.any(String) as string,
          share: expect.any(String) as string,
        });
        expect(snapshot(sheets)).toEqual(own);
      },
    );

    /** A second version of the finished archive: only its number differs. */
    function secondRelease(): string {
      const unpacked = folder("second");
      expect(
        spawnSync(findTool("tar") ?? "", ["-xzf", archive], { cwd: unpacked })
          .status,
      ).toBe(0);
      const copy = path.join(unpacked, `sheetsmith-${realVersion}`);
      const files = readdirSync(copy, { recursive: true, encoding: "utf8" })
        .filter((name) => name !== "files.sha256")
        .map((name) => ({ name, found: lstatSync(path.join(copy, name)) }))
        .filter(({ found }) => found.isFile())
        .map(({ name, found }) => {
          const bytes = readFileSync(path.join(copy, name));
          return {
            name,
            bytes:
              name === "package.json"
                ? Buffer.from(
                    bytes
                      .toString()
                      .replace(
                        `"version": "${realVersion}"`,
                        '"version": "99.0.0"',
                      ),
                  )
                : bytes,
            executable: (found.mode & 0o100) !== 0,
          };
        });
      rmSync(unpacked, { recursive: true });
      const release = folder("release");
      pack(release, "99.0.0", thisSystem, [fileList(files), ...files]);
      return release;
    }

    /** Returns a function that waits until `child` prints `text` once more. */
    function waitFor(child: ChildProcess, text: string) {
      let printed = "";
      let seen = 0;
      child.stdout?.setEncoding("utf8").on("data", (more: string) => {
        printed += more;
      });
      return async () => {
        seen += 1;
        while (printed.split(text).length <= seen) {
          if (child.stdout === null || child.exitCode !== null) {
            throw new Error(`ended before "${text}": ${printed}`);
          }
          await once(child.stdout, "data");
        }
        return printed;
      };
    }

    it.each(
      shells.flatMap((shell) =>
        [false, true].map((piped) => ({ shell, piped })),
      ),
    )("installs, updates and removes in $shell, piped: $piped", (how) => {
      const home = newHome({ ".local/bin/other": "mine" });
      const bin = path.join(home, ".local/bin");
      const first = install(home, how);
      expect(first).toMatchObject({ status: 0, stderr: "" });
      expect(readdirSync(bin).sort()).toEqual(["other", "sheetsmith"]);
      expect(type(home, lastLine(first.stdout)).stdout).toBe("1.0.0\n");
      expect(update(home, how)).toMatchObject({ status: 0, stderr: "" });
      expect(versionOf(home)).toBe("2.0.0\n");
      expect(readdirSync(data(home)).sort()).toEqual(["1.0.0", "2.0.0"]);
      const kept = snapshot(home);
      // Again, and the previous version again.
      expect(update(home, how)).toMatchObject({ status: 0, stderr: "" });
      expect(snapshot(home)).toEqual(kept);
      expect(readFileSync(path.join(home, PROFILE), "utf8")).toBe(
        `${PATH_LINE}\n`,
      );
      expect(readdirSync(bin).sort()).toEqual(["other", "sheetsmith"]);
      expect(install(home, { ...how, args: ["--uninstall"] })).toMatchObject({
        status: 0,
        stderr: "",
      });
      expect(existsSync(data(home))).toBe(false);
      expect(readdirSync(bin)).toEqual(["other"]);
    });

    it("does nothing when it arrives cut off", () => {
      const home = newHome();
      const script = readFileSync(scriptOf("1.0.0"), "utf8").trimEnd();
      const lines = [...script.matchAll(/\n/g)].map(({ index }) => index);
      const lastStart = lines.at(-1) ?? 0;
      const cuts = [
        ...lines.filter((_, line) => line % 10 === 0),
        ...Array.from(
          { length: script.length - lastStart },
          (_, at) => lastStart + at,
        ),
      ];
      expect(cuts.length).toBeGreaterThan(50);
      for (const cut of cuts) {
        spawnSync("/bin/sh", ["-s", "--", "--from", one], {
          env: environment(home),
          input: script.slice(0, cut),
        });
        expect(readdirSync(home), script.slice(cut - 20, cut)).toEqual([]);
      }
    });

    it.each(["curl", "wget"] as const)(
      "downloads with %s, over https only",
      (tool) => {
        const home = homeWithOne();
        const { calls, env } = download(tool, two);
        expect(update(home, { args: [], env })).toMatchObject({
          status: 0,
          stderr: "",
        });
        expect(versionOf(home)).toBe("2.0.0\n");
        const recorded = readFileSync(calls, "utf8").trimEnd().split("\n");
        const address =
          "https://github.com/knotum/sheetsmith/releases/download/v2.0.0/";
        expect(recorded.map((call) => call.split(" ").at(-1))).toEqual([
          `${address}SHA256SUMS`,
          `${address}sheetsmith-2.0.0-${thisSystem}.tar.gz`,
        ]);
        for (const call of recorded) {
          for (const option of HTTPS_ONLY[tool]) expect(call).toContain(option);
        }
      },
    );

    it.each([
      ["curl", "short", "incomplete or damaged"],
      ["curl", "changed", "incomplete or damaged"],
      ["curl", "broken", "download did not work"],
      ["curl", "page", "does not list"],
      ["wget", "short", "incomplete or damaged"],
      ["wget", "broken", "download did not work"],
    ] as const)(
      "a download with %s that is %s leaves the old version",
      (tool, damage, message) => {
        const home = homeWithOne();
        const before = snapshot(home);
        const { env } = download(tool, two, damage);
        const { status, stderr } = update(home, { args: [], env });
        expect([status, stderr]).toEqual([1, expect.stringContaining(message)]);
        expect(lastLine(stderr)).toBe(
          "Sheetsmith 1.0.0 is still installed, unchanged.",
        );
        expect(snapshot(home)).toEqual(before);
      },
    );

    it.each([
      {
        name: "a copy that does not start",
        node: "echo no library >&2; exit 1",
        message: "no library",
      },
      { name: "a copy that prints another version", node: "echo 3.0.0" },
      {
        name: "a copy that exits with an error after printing its version",
        node: "echo 2.0.0; exit 1",
        message: "does not start",
      },
      {
        name: "a full disk",
        fake: { tar: "echo 'tar: No space left' >&2; exit 2" },
        message: "No space left",
      },
      {
        name: "an unpacked file that is cut off",
        fake: {
          tar: `PATH=/usr/bin:/bin; tar "$@"; for last; do :; done; echo >"$last/sheetsmith-2.0.0/package.json"`,
        },
        message: "completely",
      },
    ])("$name leaves the old version", ({ node, fake = {}, message = "" }) => {
      const home = homeWithOne();
      const before = snapshot(home);
      const release = node === undefined ? two : smallRelease("2.0.0", node);
      const { status, stderr } = update(home, {
        args: ["--from", release],
        env: { PATH: `${fakes(fake)}:${tools}` },
      });
      expect([status, stderr]).toEqual([1, expect.stringContaining(message)]);
      expect(lastLine(stderr)).toBe(
        "Sheetsmith 1.0.0 is still installed, unchanged.",
      );
      expect(snapshot(home)).toEqual(before);
    });

    /** Starts an update that stops in the middle, and waits until it is there. */
    async function halfway(
      home: string,
      tool: "curl" | "tar",
      start: readonly string[] = ["/bin/sh", scriptOf("2.0.0")],
      release = two,
    ) {
      const { env } = download("curl", release, tool === "curl" ? "hang" : "");
      const tar = fakes({
        tar: 'PATH=/usr/bin:/bin; tar "$@"; echo waiting >&2; exec sleep 60',
      });
      const [program = "", ...args] = start;
      const child = spawn(program, args, {
        cwd: base,
        env: environment(home, {
          ...env,
          PATH: tool === "tar" ? `${tar}:${env.PATH}` : env.PATH,
        }),
        stdio: ["ignore", "ignore", "pipe"],
        // A group of its own, as Ctrl-C reaches every process of the terminal's group.
        detached: true,
      });
      let stderr = "";
      child.stderr.setEncoding("utf8").on("data", (more: string) => {
        stderr += more;
      });
      const closed = once(child, "close");
      while (!stderr.includes("waiting")) await once(child.stderr, "data");
      const stop = async (signal: NodeJS.Signals) => {
        process.kill(-(child.pid ?? NaN), signal);
        await closed;
        return { status: child.exitCode, stderr };
      };
      return stop;
    }

    it.each([
      ["curl", "SIGINT", 130],
      ["curl", "SIGHUP", 129],
      ["tar", "SIGINT", 130],
      ["tar", "SIGTERM", 143],
    ] as const)(
      "stopped during %s by %s, leaves the old version and nothing else",
      async (tool, signal, code) => {
        const home = homeWithOne();
        const before = snapshot(home);
        const stop = await halfway(home, tool);
        const { status, stderr } = await stop(signal);
        expect([status, lastLine(stderr)]).toEqual([
          code,
          "Stopped. Sheetsmith 1.0.0 is still installed, unchanged.",
        ]);
        expect(snapshot(home)).toEqual(before);
      },
    );

    it("stops beside another installer, and names what a killed one left", async () => {
      const home = homeWithOne();
      const stop = await halfway(home, "tar");
      const lock = path.join(data(home), ".installing");
      try {
        for (const args of [["--from", two], ["--uninstall"]]) {
          const { status, stderr } = update(home, { args });
          expect([status, stderr]).toEqual([
            1,
            expect.stringContaining("Another installation"),
          ]);
          expect(existsSync(lock)).toBe(true);
          expect(versionOf(home)).toBe("1.0.0\n");
        }
      } finally {
        await stop("SIGKILL");
      }
      const [line = ""] = / {2}rm -r .*/.exec(update(home).stderr) ?? [];
      expect(type(home, line)).toMatchObject({ status: 0, stderr: "" });
      expect(update(home)).toMatchObject({ status: 0, stderr: "" });
      expect(versionOf(home)).toBe("2.0.0\n");
    });

    it.each([
      {
        name: "a changed file",
        damage: (copy: string) => {
          appendFileSync(path.join(copy, "package.json"), "x");
        },
      },
      {
        name: "a missing program",
        damage: (copy: string) => {
          rmSync(path.join(copy, "bin/sheetsmith"));
        },
      },
      {
        name: "a program that is not executable",
        damage: (copy: string) => {
          chmodSync(path.join(copy, "runtime/node"), 0o644);
        },
      },
      {
        name: "a list of files that is cut off",
        damage: (copy: string) => {
          const list = path.join(copy, "files.sha256");
          writeFileSync(list, readFileSync(list).subarray(0, -30));
        },
      },
    ])("repairs a copy with $name", ({ damage }) => {
      const home = homeWithOne();
      const before = snapshot(home);
      damage(path.join(data(home), "1.0.0"));
      expect(install(home)).toMatchObject({ status: 0, stderr: "" });
      expect(snapshot(home)).toEqual(before);
    });

    it("installs a copy that prints a warning and works", () => {
      const home = newHome();
      const release = smallRelease("1.0.0", "echo warning >&2; echo 1.0.0");
      expect(install(home, { args: ["--from", release] })).toMatchObject({
        status: 0,
        stderr: "",
      });
      expect(existsSync(command(home))).toBe(true);
    });

    it("starts a complete copy once more before it says that it works", () => {
      const home = newHome();
      const release = smallRelease("1.0.0", 'echo "${MISSING_LIBRARY:-1.0.0}"');
      const args = ["--from", release];
      expect(install(home, { args }).status).toBe(0);
      const env = { MISSING_LIBRARY: "cannot load libatomic.so.1" };
      const { status, stderr } = install(home, { args, env });
      expect(status).toBe(1);
      expect(stderr).toContain(env.MISSING_LIBRARY);
      expect(stderr).toMatch(
        process.platform === "darwin"
          ? /macOS 13\.5/
          : /glibc 2\.28.*libatomic/,
      );
    });

    it("puts a damaged copy back if it cannot be replaced, and lets no signal in between", () => {
      const home = homeWithOne();
      const whole = snapshot(home);
      appendFileSync(path.join(data(home), "1.0.0/package.json"), "x");
      const damaged = snapshot(home);
      const fakeMv = (onNew: string) =>
        fakes({
          mv: `PATH=/usr/bin:/bin
case "$1 $2" in */1.0.0*/old) kill -INT $PPID ;; */.installing/new*/1.0.0) ${onNew} ;; esac
exec mv "$@"`,
        });
      const failed = install(home, {
        env: { PATH: `${fakeMv("exit 1")}:${tools}` },
      });
      expect([failed.status, lastLine(failed.stderr)]).toEqual([
        1,
        "The damaged copy is still there, unchanged.",
      ]);
      expect(snapshot(home)).toEqual(damaged);
      const stopped = install(home, {
        env: { PATH: `${fakeMv("kill -INT $PPID")}:${tools}` },
      });
      expect(stopped).toMatchObject({ status: 0, stderr: "" });
      expect(snapshot(home)).toEqual(whole);
    });

    it("keeps the command if its link cannot be replaced, also from another file system", () => {
      const home = homeWithOne();
      const bin = path.dirname(command(home));
      const before = snapshot(bin);
      // Between file systems, `mv` deletes the old link before it copies the new one. Here that copy fails.
      const mv = `PATH=/usr/bin:/bin
for to; do from=$previous; previous=$to; done
case $to in */.local/bin/sheetsmith) ;; *) exec mv "$@" ;; esac
case $from in */.local/bin/*) ;; *) rm "$to" ;; esac
exit 1`;
      const { status, stderr } = update(home, {
        env: { PATH: `${fakes({ mv })}:${tools}` },
      });
      expect([status, lastLine(stderr)]).toEqual([
        1,
        "Sheetsmith 1.0.0 is still installed, unchanged.",
      ]);
      expect(versionOf(home)).toBe("1.0.0\n");
      expect(snapshot(bin)).toEqual(before);
    });

    it.each([
      {
        name: "a file at the command's place",
        prepare: (home: string) => {
          write(command(home), "mine");
        },
      },
      {
        // For example on a drive that is not connected.
        name: "a link to a program elsewhere, which is not there now",
        prepare: (home: string) => {
          mkdirSync(path.dirname(command(home)), { recursive: true });
          symlinkSync(
            path.join(home, "tool/1.0.0/bin/sheetsmith"),
            command(home),
          );
        },
      },
      {
        name: "a version folder that is a link",
        prepare: (home: string) => {
          mkdirSync(data(home), { recursive: true });
          mkdirSync(path.join(home, "disk"));
          symlinkSync(path.join(home, "disk"), path.join(data(home), "1.0.0"));
        },
      },
      {
        name: "a file of the user's in a damaged copy",
        prepare: (home: string) => {
          expect(install(home).status).toBe(0);
          const copy = path.join(data(home), "1.0.0");
          write(path.join(copy, "my sheets/document.yaml"), "mine");
          rmSync(path.join(copy, "package.json"));
        },
      },
    ])("stops at $name and changes nothing", ({ prepare }) => {
      const home = newHome();
      prepare(home);
      const before = snapshot(home);
      const { status, stderr } = install(home);
      expect([status, stderr]).toEqual([
        1,
        expect.stringMatching(/in the way|does not seem to be part of/),
      ]);
      expect(snapshot(home)).toEqual(before);
    });

    it("names the folder of a copy that was installed with another XDG_DATA_HOME", () => {
      const home = newHome();
      const env = { XDG_DATA_HOME: path.join(home, "my data") };
      expect(install(home, { env }).status).toBe(0);
      const before = snapshot(home);
      let line = "";
      for (const args of [["--from", two], ["--uninstall"]]) {
        const { status, stderr } = update(home, { args });
        expect([status, stderr]).toEqual([
          1,
          expect.stringContaining(path.join(home, "my data/sheetsmith")),
        ]);
        expect(snapshot(home)).toEqual(before);
        [line = ""] = / {2}export .*/.exec(stderr) ?? [];
      }
      const again = `${line}; exec /bin/sh '${scriptOf("1.0.0")}' --uninstall`;
      expect(type(home, again)).toMatchObject({ status: 0, stderr: "" });
      expect(readdirSync(path.join(home, "my data"))).toEqual([]);
      expect(readdirSync(path.join(home, ".local/bin"))).toEqual([]);
    });

    it("helps with a command whose Sheetsmith in another XDG_DATA_HOME is gone", () => {
      const home = newHome();
      const elsewhere = path.join(home, "drive");
      expect(install(home, { env: { XDG_DATA_HOME: elsewhere } }).status).toBe(
        0,
      );
      rmSync(elsewhere, { recursive: true });
      const { status, stderr } = install(home);
      expect([status, stderr]).toEqual([
        1,
        expect.stringContaining("not there now"),
      ]);
      const [line = ""] = / {2}rm .*/.exec(stderr) ?? [];
      expect(type(home, line).status).toBe(0);
      expect(install(home).status).toBe(0);
    });

    it("leaves another program named smith alone without mentioning it", () => {
      const home = newHome({ ".local/bin/smith": "mine" });
      const file = path.join(home, ".local/bin/smith");
      for (const run of [
        () => install(home),
        () => update(home),
        () => install(home, { args: ["--uninstall"] }),
      ]) {
        const { status, stdout, stderr } = run();
        expect([status, stderr]).toEqual([0, ""]);
        expect(stdout).not.toContain(file);
        expect(readFileSync(file, "utf8")).toBe("mine");
      }
    });

    it("leaves a user's own link to an earlier version alone", () => {
      const home = homeWithOne();
      const link = path.join(home, ".local/bin/smith");
      const target = readlinkSync(command(home));
      symlinkSync(target, link);
      expect(update(home).status).toBe(0);
      expect(readlinkSync(link)).toBe(target);
      expect(install(home, { args: ["--uninstall"] }).status).toBe(0);
      expect(readlinkSync(link)).toBe(target);
    });

    it("--uninstall keeps every file that the script did not bring", () => {
      const home = homeWithOne();
      expect(update(home).status).toBe(0);
      write(path.join(data(home), "1.0.0/sheets/document.yaml"), "mine");
      // The Finder writes this into any folder that it shows.
      write(path.join(data(home), "2.0.0/.DS_Store"), "");
      write(path.join(data(home), "2026/document.yaml"), "mine");
      write(path.join(data(home), "notes.txt"), "mine");
      const { status, stderr } = install(home, { args: ["--uninstall"] });
      expect([status, stderr]).toEqual([
        1,
        expect.stringMatching(/Kept .*1\.0\.0\n[^]*Kept .*2026\n/),
      ]);
      expect(readdirSync(data(home)).sort()).toEqual([
        "1.0.0",
        "2026",
        "notes.txt",
      ]);
      expect(readdirSync(path.join(home, ".local/bin"))).toEqual([]);

      // The printed command deletes the folder.
      const [line = ""] = / {2}rm -r .*1\.0\.0.*/.exec(stderr) ?? [];
      expect(type(home, line)).toMatchObject({ status: 0, stderr: "" });
      expect(readdirSync(data(home)).sort()).toEqual(["2026", "notes.txt"]);

      const empty = newHome();
      expect(install(empty, { args: ["--uninstall"] })).toMatchObject({
        status: 0,
        stdout: expect.stringContaining("not installed") as string,
      });
      expect(readdirSync(empty)).toEqual([]);
    });

    const grep = findTool("grep") ?? "";
    it.each([
      { name: "grep fails", fake: { grep: "exit 2" } },
      { name: "sed fails", fake: { sed: "exit 4" } },
      {
        // Some versions of grep take an empty line in the list for a match with every file.
        name: "the list of files is cut off",
        fake: {
          grep: `for list; do :; done
if [ -f "$list" ] && ${grep} -q '^$' "$list"; then exit 1; fi
exec ${grep} "$@"`,
        },
        length: 100,
      },
    ])(
      "--uninstall keeps a file of the user's if $name",
      ({ fake, length }) => {
        const home = homeWithOne();
        const copy = path.join(data(home), "1.0.0");
        const list = path.join(copy, "files.sha256");
        writeFileSync(list, readFileSync(list).subarray(0, length));
        const own = write(path.join(copy, "sheets/document.yaml"), "mine");
        const env = { PATH: `${fakes(fake)}:${tools}` };
        expect(install(home, { args: ["--uninstall"], env })).toMatchObject({
          status: 1,
          stderr: expect.stringContaining("Kept") as string,
        });
        expect(readFileSync(own, "utf8")).toBe("mine");
      },
    );

    const on = (kernel: string, machine: string, more = {}) =>
      `${fakes({
        uname: `if [ "$1" = -s ]; then echo ${kernel}; else echo ${machine}; fi`,
        ldd: "echo 'ldd (GNU libc) 2.41'",
        sysctl: "exit 1",
        ...more,
      })}:${tools}`;

    it.each([
      ["Linux", "x86_64", {}, "linux-x64"],
      ["Linux", "aarch64", {}, "linux-arm64"],
      ["Darwin", "arm64", {}, "darwin-arm64"],
      ["Darwin", "x86_64", {}, "darwin-x64"],
      // A translated shell on an Apple processor.
      ["Darwin", "x86_64", { sysctl: "echo 1" }, "darwin-arm64"],
      ["Linux", "x86_64", { ldd: "echo musl libc >&2; exit 1" }, "musl"],
      ["Linux", "armv7l", {}, "does not run on this system"],
      // A 32-bit system with a 64-bit kernel.
      ["Linux", "aarch64", { getconf: "echo 32" }, "does not run on this"],
      ["FreeBSD", "amd64", {}, "does not run on this system"],
      ["MINGW64_NT-10.0", "x86_64", {}, "Windows"],
    ])("on %s %s %o, names %s", (kernel, machine, more, expected) => {
      const home = newHome();
      const args = ["--from", folder("empty")];
      const env = { PATH: on(kernel, machine, more) };
      const { status, stdout, stderr } = install(home, { args, env });
      expect([status, stdout, stderr]).toEqual([
        1,
        "",
        expect.stringContaining(expected),
      ]);
      expect(readdirSync(home)).toEqual([]);
    });

    it.each([
      ["zsh", "Linux", {}, ".zshrc"],
      ["zsh", "Darwin", {}, ".zshrc"],
      ["bash", "Linux", { ".profile": "" }, ".bashrc"],
      ["bash", "Darwin", { ".bashrc": "" }, ".bash_profile"],
      ["bash", "Darwin", { ".profile": "", ".bash_login": "" }, ".bash_login"],
      ["fish", "Linux", {}, undefined],
    ])(
      "adds the PATH line for %s on %s with %o",
      (shell, kernel, files, name) => {
        const home = newHome(files);
        const env = { SHELL: `/bin/${shell}`, PATH: on(kernel, "x86_64") };
        const { status, stdout } = install(home, { env });
        expect(status).toBe(0);
        const changed = readdirSync(home).filter(
          (file) =>
            file !== ".local" && readFileSync(path.join(home, file)).length > 0,
        );
        expect(changed).toEqual(name === undefined ? [] : [name]);
        expect(stdout).toContain(
          name === undefined ? "\n  fish_add_path " : "Open a new terminal",
        );
      },
    );

    it("follows ZDOTDIR, but no relative XDG_DATA_HOME", () => {
      const home = newHome({ "zsh/.zshrc": "" });
      const { status } = install(home, {
        env: { SHELL: "/bin/zsh", ZDOTDIR: path.join(home, "zsh") },
        // `environment` refuses a relative folder, so it is set here.
        shell: ["/bin/sh", "-c", 'XDG_DATA_HOME=data exec /bin/sh "$0" "$@"'],
      });
      expect(status).toBe(0);
      expect(readFileSync(path.join(home, "zsh/.zshrc"), "utf8")).toBe(
        `${PATH_LINE}\n`,
      );
      expect(readdirSync(data(home))).toEqual(["1.0.0"]);
    });

    it("keeps a profile that is a link, and a last line without its end", () => {
      const home = newHome({ "dotfiles/bashrc": "alias a=b" });
      symlinkSync("dotfiles/bashrc", path.join(home, PROFILE));
      expect(install(home).status).toBe(0);
      expect(readlinkSync(path.join(home, PROFILE))).toBe("dotfiles/bashrc");
      expect(readFileSync(path.join(home, PROFILE), "utf8")).toBe(
        `alias a=b\n${PATH_LINE}\n`,
      );
      // A new terminal finds the command.
      const terminal = spawnSync(
        "/bin/bash",
        ["--rcfile", path.join(home, PROFILE), "-ic", "sheetsmith"],
        { env: environment(home), encoding: "utf8" },
      );
      expect(terminal.stdout).toBe("1.0.0\n");
    });

    it.each([
      {
        name: "with --no-modify-path",
        args: ["--no-modify-path"],
        mode: 0o644,
      },
      { name: "if it is read-only", args: [], mode: 0o444 },
    ])(
      "prints the PATH line and leaves the profile $name",
      ({ args, mode }) => {
        if (isRoot && mode === 0o444) return;
        const home = newHome({ [PROFILE]: "mine\n" });
        chmodSync(path.join(home, PROFILE), mode);
        const { status, stdout, stderr } = install(home, {
          args: ["--from", one, ...args],
        });
        expect([status, stderr]).toEqual([0, ""]);
        expect(stdout).toContain('\n  export PATH="$HOME/.local/bin:$PATH"\n');
        expect(readFileSync(path.join(home, PROFILE), "utf8")).toBe("mine\n");
        expect(type(home, lastLine(stdout)).stdout).toBe("1.0.0\n");
      },
    );

    it("names the command that works in this terminal", () => {
      const home = newHome();
      const bin = path.join(home, ".local/bin");
      const other = fakes({ sheetsmith: "echo other" });
      const known = install(home, { env: { PATH: `${bin}:${tools}` } });
      expect(lastLine(known.stdout)).toBe("  sheetsmith --help");
      const hidden = install(home, {
        env: { PATH: `${other}:${bin}:${tools}` },
      });
      expect(hidden.stdout).toContain(path.join(other, "sheetsmith"));
      expect(type(home, lastLine(hidden.stdout)).stdout).toBe("1.0.0\n");
      expect(existsSync(path.join(home, PROFILE))).toBe(false);
    });

    it("installs below XDG_DATA_HOME, with slashes at the end", () => {
      const home = newHome();
      const xdg = path.join(home, "my data");
      const env = { XDG_DATA_HOME: `${xdg}//`, HOME: `${home}/` };
      expect(install(home, { env })).toMatchObject({ status: 0, stderr: "" });
      expect(readlinkSync(command(home))).toBe(
        path.join(xdg, "sheetsmith/1.0.0/bin/sheetsmith"),
      );
      expect(update(home, { env }).status).toBe(0);
      expect(install(home, { env, args: ["--uninstall"] }).status).toBe(0);
      expect(readdirSync(xdg)).toEqual([]);
    });

    it("works with an unusual umask and variables for other tools", () => {
      const home = newHome();
      const script = `umask 0777; exec /bin/sh "$0" "$@"`;
      const { status, stderr } = spawnSync(
        "/bin/sh",
        ["-c", script, scriptOf("1.0.0"), "--from", path.basename(one)],
        {
          cwd: base,
          env: environment(home, {
            CDPATH: base,
            IFS: "s/",
            GREP_OPTIONS: "-v",
            TAR_OPTIONS: "--strip-components=1",
            POSIXLY_CORRECT: "1",
          }),
          encoding: "utf8",
        },
      );
      expect([status, stderr]).toEqual([0, ""]);
      expect(versionOf(home)).toBe("1.0.0\n");
      const open = Object.entries(snapshot(home)).filter(([, entry]) =>
        /^\d?\d[2367]|^\d[2367]\d/.test(entry),
      );
      expect(open).toEqual([]);
    });

    it("refuses sudo, but not root itself", () => {
      const home = newHome();
      const PATH = `${fakes({ id: "echo 0" })}:${tools}`;
      const { status, stderr } = install(home, {
        env: { PATH, SUDO_UID: "1000" },
      });
      expect([status, stderr]).toEqual([
        1,
        expect.stringContaining("without sudo"),
      ]);
      expect(readdirSync(home)).toEqual([]);
      // Root in a container has no sudo above it.
      expect(install(home, { env: { PATH } }).status).toBe(0);
    });

    it.each([undefined, "", "sheets"])("refuses the home folder %o", (HOME) => {
      // A shell may fill in the real one. The folder without an archive then stops the script before it changes anything.
      const { status, stderr } = spawnSync(
        "/bin/sh",
        [scriptOf("1.0.0"), "--from", folder("empty")],
        {
          cwd: base,
          env: { PATH: tools, ...(HOME === undefined ? {} : { HOME }) },
          encoding: "utf8",
        },
      );
      expect([status, stderr]).toEqual([1, expect.stringContaining("HOME")]);
    });

    it.each([["curl", "wget"], ["tar"], ["gzip"], ["sha256sum", "shasum"]])(
      "names the missing program %s",
      (...missing) => {
        const home = newHome();
        const names = TOOLS.filter((name) => !missing.includes(name));
        // BusyBox's wget lacks the options that the script needs, and `--version` too.
        const loader = missing.includes("curl") ? "wget" : "curl";
        const { status, stderr } = install(home, {
          args: [],
          env: {
            PATH: `${fakes({ [loader]: "exit 1" })}:${linkTools(folder("tools"), names)}`,
          },
        });
        expect([status, stderr]).toEqual([
          1,
          expect.stringContaining(missing.join(" or ")),
        ]);
        expect(readdirSync(home)).toEqual([]);
      },
    );

    it.each(["sha256sum", "shasum"])("works with %s alone", (tool) => {
      if (findTool(tool) === undefined) return;
      const others = ["sha256sum", "shasum"].filter((name) => name !== tool);
      const PATH = linkTools(
        folder("tools"),
        TOOLS.filter((name) => !others.includes(name)),
      );
      const home = newHome();
      const env = { PATH };
      expect(install(home, { env })).toMatchObject({ status: 0, stderr: "" });
      expect(install(home, { env })).toMatchObject({
        status: 0,
        stdout: expect.stringContaining("complete") as string,
      });
    });

    describe("sheetsmith update, from the finished archive to a small release", () => {
      let home: string;
      let next: string;
      let project: string;
      const pin = "tool: 0.0.1\nsubjects: {}\n";

      const withInstaller = (version: string, release = folder("release")) => {
        // The script from GitHub is only data. Running it would exit before the version check.
        const script = readFileSync(scriptOf(version), "utf8");
        write(
          path.join(release, "install.sh"),
          script.replace("main() {", "exit 83\nmain() {"),
        );
        return release;
      };
      const run = (env: Env, ...args: string[]): Result => {
        const { status, stdout, stderr } = spawnSync(
          command(home),
          ["update", ...args],
          { cwd: project, env: environment(home, env), encoding: "utf8" },
        );
        return { status, stdout, stderr };
      };
      const expectUnchanged = () => {
        expect(versionOf(home)).toBe(`${realVersion}\n`);
        expect(readdirSync(data(home))).toEqual([realVersion]);
        expect(readdirSync(home)).toEqual([".local"]);
      };

      // Installed once, as it is large. Even a missing project version must allow updates.
      beforeAll(() => {
        home = newHome();
        project = folder("project");
        write(path.join(project, "sheetsmith.config.yaml"), pin);
        const release = linkRelease(folder("release"));
        const args = ["--from", release, "--no-modify-path"];
        expect(install(home, { version: realVersion, args })).toMatchObject({
          status: 0,
          stderr: "",
        });
        next = withInstaller("99.0.0", smallRelease("99.0.0"));
      }, REAL.timeout);

      it.each(["curl", "wget"] as const)(
        "--check with %s names the newer version and downloads only the script",
        (tool) => {
          const { calls, env } = download(tool, next);
          const { status, stdout, stderr } = run(env, "--check");
          expect([status, stderr]).toEqual([0, ""]);
          expect(stdout).toContain("99.0.0 is available");
          expect(stdout).toContain(realVersion);
          const recorded = readFileSync(calls, "utf8").trimEnd().split("\n");
          expect(recorded.map((call) => call.split(" ").at(-1))).toEqual([
            "https://github.com/knotum/sheetsmith/releases/latest/download/install.sh",
          ]);
          if (tool === "curl") expect(recorded[0]).toMatch(/^-q /);
          for (const option of HTTPS_ONLY[tool]) {
            expect(recorded[0]).toContain(option);
          }
          expectUnchanged();
        },
      );

      it.each([
        { newest: realVersion, printed: "is the newest version" },
        { newest: "0.0.1", printed: "nothing to update" },
      ])(
        "installs nothing if the release is $newest",
        ({ newest, printed }) => {
          const { env } = download("curl", withInstaller(newest));
          expect(run(env)).toMatchObject({
            status: 0,
            stdout: expect.stringContaining(printed) as string,
            stderr: "",
          });
          expectUnchanged();
        },
      );

      it.each([
        {
          name: "a release without files",
          release: () => folder("empty"),
          message: "error: 404",
        },
        {
          name: "a script that is cut off",
          damage: "cut",
          message: "did not return a complete installer",
        },
        {
          name: "a prerelease advertised as latest",
          release: () => withInstaller("99.0.0-rc.1"),
          message: "does not name a stable version",
        },
        {
          name: "a version without the release marker",
          damage: "unmarked",
          message: "does not name a stable version",
        },
        {
          name: "an archive that is cut off",
          damage: "short",
          message: "incomplete or damaged",
        },
      ])(
        "$name leaves the old version",
        ({ release = () => next, damage = "", message }) => {
          const { env } = download("curl", release(), damage);
          const { status, stderr } = run(env);
          expect([status, stderr]).toEqual([
            1,
            expect.stringContaining(message),
          ]);
          expectUnchanged();
        },
      );

      it("stopped by Ctrl-C, waits until the installer has cleaned up", async () => {
        const start = [command(home), "update"];
        const stop = await halfway(home, "curl", start, next);
        const { status, stderr } = await stop("SIGINT");
        expect([status, lastLine(stderr)]).toEqual([
          130,
          `Stopped. Sheetsmith ${realVersion} is still installed, unchanged.`,
        ]);
        expectUnchanged();
      });

      it.each([
        {
          name: "HOME",
          env: () => ({
            HOME: newHome(),
            XDG_DATA_HOME: path.join(home, ".local/share"),
          }),
          message: "does not belong to the installation",
        },
        {
          name: "XDG_DATA_HOME",
          env: () => ({ XDG_DATA_HOME: path.join(home, "elsewhere") }),
          message: "in another folder",
        },
      ])("with another $name, changes nothing", ({ env, message }) => {
        const changed: Env = env();
        const { status, stderr } = run({
          ...download("curl", next).env,
          ...changed,
        });
        expect([status, stderr]).toEqual([1, expect.stringContaining(message)]);
        if (changed.HOME) expect(readdirSync(changed.HOME)).toEqual([]);
        expectUnchanged();
      });

      it("stops if another installation changed the command meanwhile", () => {
        const before = readlinkSync(command(home));
        try {
          const { status, stderr } = run(download("curl", next, "switch").env);
          expect([status, stderr]).toEqual([
            1,
            expect.stringContaining("Another installation changed"),
          ]);
          expect(readlinkSync(command(home))).toContain("/98.0.0/");
        } finally {
          rmSync(command(home));
          symlinkSync(before, command(home));
        }
        expectUnchanged();
      });

      it("keeps the previous version, project pin and profile on update", ({
        onTestFinished,
      }) => {
        const before = readlinkSync(command(home));
        onTestFinished(() => {
          rmSync(command(home), { force: true });
          symlinkSync(before, command(home));
          rmSync(path.join(data(home), "99.0.0"), {
            recursive: true,
            force: true,
          });
        });
        const { env } = download("curl", next);
        const { status, stdout, stderr } = run(env);
        expect([status, stderr]).toEqual([0, ""]);
        expect(stdout).toContain(`from ${realVersion} to 99.0.0`);
        expect(versionOf(home)).toBe("99.0.0\n");
        const previous = path.join(data(home), realVersion, "bin/sheetsmith");
        const started = spawnSync(previous, ["--version"], {
          env: environment(home),
          encoding: "utf8",
        });
        expect(started.stdout).toBe(`${realVersion}\n`);
        const old = spawnSync(previous, ["update"], {
          env: environment(home, download("curl", withInstaller("98.0.0")).env),
          encoding: "utf8",
        });
        expect([old.status, old.stdout]).toEqual([
          0,
          expect.stringContaining("nothing to update"),
        ]);
        expect(versionOf(home)).toBe("99.0.0\n");
        expect(readdirSync(home)).toEqual([".local"]);
        expect(
          readFileSync(path.join(project, "sheetsmith.config.yaml"), "utf8"),
        ).toBe(pin);
      });
    });

    it("answers --help and a wrong option without a home folder", () => {
      const home = newHome();
      expect(install(home, { args: ["--help"] })).toMatchObject({
        status: 0,
        stdout: expect.stringContaining("--uninstall") as string,
      });
      for (const args of [["--froom"], ["--from"]]) {
        expect(install(home, { args }).status).toBe(2);
      }
      expect(readdirSync(home)).toEqual([]);
    });
  },
);
