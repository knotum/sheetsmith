/**
 * Contract: the pinned runner never uses another Typst (docs/testing.md). It refuses a tarball whose SHA-256
 * differs from the pin before extracting it, cached or downloaded, and runs the pinned binary even when another
 * `typst` comes first on the PATH. Every case runs on a temporary pin and cache with a stub release (a shell script
 * that prints a version) and a stub `fetch`: no network, no real Typst.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { afterAll, describe, expect, it, vi } from "vitest";

import type { Fetch } from "./download.ts";
import { RunnerError, targetTriple } from "./toolchain.ts";
import { ensureTypst, runTypst } from "./typst.ts";

const scratch = mkdtempSync(path.join(os.tmpdir(), "sheetsmith-runner-"));
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

const sha256 = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");
const target = targetTriple();

/** A release tarball laid out like Typst's, whose `typst` prints `typst 0.15.1 (stub)`. */
const release = (() => {
  const dir = path.join(scratch, "release");
  mkdirSync(path.join(dir, `typst-${target}`), { recursive: true });
  const script = path.join(dir, `typst-${target}`, "typst");
  writeFileSync(script, "#!/bin/sh\necho 'typst 0.15.1 (stub)'\n");
  chmodSync(script, 0o755);
  const archive = path.join(scratch, "release.tar.xz");
  const tar = spawnSync("tar", ["-cJf", archive, "-C", dir, `typst-${target}`]);
  if (tar.status !== 0) throw new Error(String(tar.stderr));
  return readFileSync(archive);
})();

/** A pin that expects `pinned` for this platform, and a cache that holds the stub release only when `cached`. */
function runner(name: string, pinned: string, cached: boolean) {
  const dir = path.join(scratch, name);
  const versionDir = path.join(dir, "cache", "typst-0.15.1");
  const tarball = path.join(versionDir, `typst-${target}.tar.xz`);
  mkdirSync(versionDir, { recursive: true });
  if (cached) writeFileSync(tarball, release);
  const toolchain = path.join(dir, "toolchain.json");
  writeFileSync(
    toolchain,
    JSON.stringify({
      typst: {
        version: "0.15.1",
        url: "https://example.test/v{version}/typst-{target}.tar.xz",
        sha256: { [target]: pinned },
      },
    }),
  );
  const fetch: Fetch = (url) =>
    Promise.resolve({
      ok: true,
      status: 200,
      url,
      body: Readable.toWeb(Readable.from([release])),
    });
  return {
    options: { toolchain, cacheDir: path.join(dir, "cache"), fetch },
    versionDir,
    tarball,
    binary: path.join(versionDir, target, "typst"),
  };
}

describe("the pinned Typst runner", () => {
  it.each([
    { source: "cached tarball", cached: true },
    { source: "download", cached: false },
  ])(
    "refuses a $source whose SHA-256 differs from the pin, before extracting it",
    async ({ source, cached }) => {
      const wrongPin = sha256(Buffer.from("another release"));
      const { options, versionDir, tarball, binary } = runner(
        source.replace(" ", "-"),
        wrongPin,
        cached,
      );

      const error: unknown = await ensureTypst(options).catch(
        (rejection: unknown) => rejection,
      );

      expect(error).toBeInstanceOf(RunnerError);
      expect(error).toHaveProperty("code", "runner/checksum");
      expect((error as RunnerError).message).toMatch(
        new RegExp(`pinned  ${wrongPin}[^]*actual  ${sha256(release)}`),
      );
      expect(existsSync(binary)).toBe(false);
      // A refused download leaves nothing behind, not even a partial file.
      if (!cached) expect(readdirSync(versionDir)).toEqual([]);
      else expect(existsSync(tarball)).toBe(true);
    },
  );

  it("reports a download that breaks off and keeps nothing of it", async () => {
    const { options, versionDir } = runner("broken", sha256(release), false);
    const fetch: Fetch = (url) => {
      const body = new ReadableStream<Uint8Array>({
        start: (controller) => {
          controller.enqueue(new Uint8Array(1000));
        },
        // As fetch does when the connection is lost.
        pull: (controller) => {
          const cause = new Error("other side closed");
          controller.error(new TypeError("terminated", { cause }));
        },
      });
      return Promise.resolve({ ok: true, status: 200, url, body });
    };
    await expect(ensureTypst({ ...options, fetch })).rejects.toMatchObject({
      code: "runner/download",
      message: expect.stringContaining("other side closed") as string,
    });
    expect(readdirSync(versionDir)).toEqual([]);
  });

  it("runs the pinned binary, not a typst that comes first on the PATH", async () => {
    const { options } = runner("path", sha256(release), true);
    const fakeBin = path.join(scratch, "fake-bin");
    const marker = path.join(scratch, "fake-typst-ran");
    mkdirSync(fakeBin, { recursive: true });
    writeFileSync(
      path.join(fakeBin, "typst"),
      `#!/bin/sh\ntouch '${marker}'\necho 'typst 0.0.0 (fake)'\n`,
    );
    chmodSync(path.join(fakeBin, "typst"), 0o755);
    vi.stubEnv("PATH", `${fakeBin}${path.delimiter}${process.env.PATH ?? ""}`);

    try {
      const result = await runTypst(["--version"], options);

      expect(result).toEqual({
        exitCode: 0,
        stdout: "typst 0.15.1 (stub)\n",
        stderr: "",
      });
      expect(existsSync(marker)).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
