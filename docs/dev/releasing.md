# Releasing

A release is a version in `package.json`, a tag `v<version>` and a GitHub release with the changelog and six files:
an archive for each of the four systems, `SHA256SUMS` and `install.sh`.
Only the maintainer releases: a release exists once the maintainer merges the release pull request.
Nothing is published to npm. The files of the GitHub release are the only thing to install, and a checkout is for
development.

## What happens on its own

1. Every push to `main` runs the [release workflow](../../.github/workflows/release.yml). It opens one pull
   request, `chore(main): release <version>`, from the `feat:`, `fix:`, `perf:` and `revert:` commits and the
   breaking changes since the last release, and it rebuilds that pull request on every later push.
2. That pull request sets the version in `package.json`, in `.release-please-manifest.json` and on every marked
   line: in the fixture configs, in [install.sh](../../install.sh), in the example of the
   [first worksheet](../public/index.md) and in the example config of the [core spec](../specs/core.md). It adds the
   entries to `CHANGELOG.md`. CI runs `just check` on it, and the [bundle workflow](../../.github/workflows/bundle.yml)
   builds the archives and tests them on all four systems. Merge only when both are green, as a fault found later
   needs another version.
3. When the maintainer merges it, the next run of the release workflow creates the tag and the GitHub release.
4. The same run builds the archives from the tag and tests them on all four systems. It attaches them, then
   `SHA256SUMS` and last `install.sh`, and never replaces a file that is already there.
5. It installs the release on all four systems with [the one command](../specs/install.md#decisions) (I-10), as a user
   would, and builds a first worksheet.
6. Only if all of this succeeded, it tells the [documentation site](https://github.com/knotum/docs), which opens a
   pull request there that pins the release. The site shows the released guides once that pull request is merged and
   deployed.

The release has no files for about ten minutes after step 3, or longer if GitHub has no macOS runner free. During that
time the one command installs nothing, as the newest release has no `install.sh` yet. `curl` then reports the error 404.

Before the first release, the version is `0.0.0`. The first release is `0.1.0`.
The first release waits until Sheetsmith is usable: the pull request `chore(main): release 0.1.0` stays open until
then and collects the changes. Until the first release, the documentation site pins a commit without a version.

Before merging it, check that _immutable releases_ are off in the settings of the repository and of the organisation.
With them on, GitHub accepts no files for a published release, and this workflow attaches them only then. The way to
turn them on is in the [spec](../specs/install.md#decisions) (I-10).

## If a release was not finished

Open the failed run of the release workflow. If only the job _Notify the documentation site_ failed, the release is
complete and [only the notice is missing](#if-the-documentation-site-was-not-told). Otherwise take the first point that
applies:

1. **There is no release yet.** Choose _Re-run failed jobs_.
2. **The released code is at fault.** A tag never moves, so merge a `fix:` and release the next version.
3. **_Files of v… are not the ones built here_.** The release already holds files with other contents. A later build can
   differ, for example because a newer Node on the runner compresses differently. An upload that broke off can also
   leave an unusable file.
   - If the release has no `install.sh`, or one that cannot be downloaded, nobody was offered the other files. Delete
     those that the message names from the release on GitHub and [finish the release by hand](#finish-a-release-by-hand).
   - Otherwise users can have these files already. Leave them. If only the notice is missing,
     [send it by hand](#if-the-documentation-site-was-not-told). If more is missing, release a new version.
4. **A job after _Maintain release PR or create release_ failed by chance.** For example, a download broke off, or GitHub
   had no macOS runner free, which it reports as _The job was not acquired by Runner_. Choose _Re-run failed jobs_ within
   three days. GitHub keeps the archives of the run that long, so the same files are used again.
5. **Anything else**, such as a fault in the workflow, a run that is older, or a release that exists although _Maintain
   release PR or create release_ failed. Merge a correction of the workflow to `main` first, as a re-run uses the old
   workflow files. Then [finish the release by hand](#finish-a-release-by-hand).

Once the release exists, never choose _Re-run all jobs_. The job _Maintain release PR or create release_ then finds
nothing to release, skips everything else and still turns green.

Until the release is finished, the one command fails for new users, as there is no `install.sh`, or installs the
unfinished release. If this takes longer, mark the release before it as the latest on GitHub. If there is none, delete
`install.sh` from a faulty release. Mark the new release as the latest again before you finish it by hand, as otherwise
the documentation site is not told.

### Finish a release by hand

On GitHub, open _Actions_, _Release_, _Run workflow_, keep the branch `main` and enter the tag, such as `v0.1.0`. The run
does steps 4 to 6 for that release and attaches only what is missing. It never creates a release.

- The two workflow files come from the chosen branch, so a fix to them on `main` counts. Everything else comes from the
  tag: what goes into the archives, their tests and `install.sh`.
- It tells the documentation site too, but only if the release is the latest one. For an older release it uses the
  `install.sh` at the address of its tag, as the one command installs the latest.

## Release a change that opens no release pull request

Commits of the other types, such as `docs:`, `test:` and `chore:`, open no release pull request. A corrected guide
therefore reaches the documentation site only with the next release. To release it now, the maintainer ends the
message of the squash commit with a footer that names the next version:

```text
docs: correct the gap syntax in the authoring guide

Release-As: 0.1.1
```

The workflow then opens the release pull request for that version.

## Keep a version in step

A content repository pins the exact tool version. A release updates this checkout's marked examples.
Each content repository chooses when to [adopt the new pin](../public/commands.md#check-the-tool-version)
and rebuild its worksheets.
The release pull request only changes lines that carry a marker.

- A fixture config writes its pin as `tool: '0.0.0' # x-release-please-version`. The quotes are needed: a comment
  after unquoted text is the lint error `yaml/comment-after-text`. A new `sheetsmith.config.yaml` under `fixtures/`
  is found by its file name, and only its marked line changes.
- A Markdown page puts `<!-- x-release-please-start-version -->` before and `<!-- x-release-please-end -->` after
  the block that names the version. Add the page to `extra-files` in
  [release-please-config.json](../../release-please-config.json). The documentation site does not show these
  comments.
- [install.sh](../../install.sh) names the version it installs once, on the line
  `version=<version> # x-release-please-version`, and is in `extra-files` too. To try the script from a checkout, see
  [the archives](architecture.md#archives).
- The installer is also part of every new archive. Older copies of [`sheetsmith update`](../specs/install.md#rules)
  identify the latest stable version from the published script. Keep the first line `#!/bin/sh`, the marked
  version line with its two leading spaces, and the final line `{ main "$@" </dev/null; }`. The version must
  be three decimal numbers separated by dots. The updater rejects prereleases.
- Each older copy uses its own installer on the new archive. Keep the names and formats of
  `sheetsmith-<version>-<system>.tar.gz`, its top folder `sheetsmith-<version>/`, `SHA256SUMS` and
  `files.sha256`. Version selection checks the entries for `bin/sheetsmith` and `bin/sheetsmith.mjs`.
  The installer expects executable files at `bin/sheetsmith`, `runtime/node` and
  `.cache/typst-*/*/typst`. The command `bin/sheetsmith --version` must print only the version to stdout
  and exit with status 0. Check any change to this layout with an older installed copy first.
- `fixtures/invalid/config/tool-version/` pins another version on purpose and has no marker.

A fixture without the marker keeps the old version, and `just check` fails on the release pull request with
`config/tool-version`. A test checks the marked examples in the first worksheet guide and the core spec,
and the version in `install.sh`, against the same tool version.

## Move the pinned Node

The [archives](architecture.md#archives) ship the Node that [toolchain.json](../../toolchain.json) pins, so a security
fix in Node reaches installed copies only with a release that has a newer pin. `renovate.json` in this repository has no
rule for that file. Move the pin by hand after a security release of Node 26:

1. Open `https://nodejs.org/dist/v<version>/SHASUMS256.txt` for the new version. Copy the SHA-256 of
   `node-v<version>-<system>.tar.gz` for `darwin-arm64`, `darwin-x64`, `linux-arm64` and `linux-x64`.
2. Set `node.version` and all four values under `node.sha256` in `toolchain.json`. A value that does not match its
   download stops the build with `runner/checksum`. Look for the wrong version or line then, and never copy the value
   from the error.
3. Set `node-version` in [CI](../../.github/workflows/ci.yml) and both Node jobs in
   [Bundle](../../.github/workflows/bundle.yml) to the same version. This keeps the tests on the Node that ships.
4. Run `just bundle all` and [`just bundle-test`](../testing.md#commands) on the archive for your system. The pull
   request runs the test on all four.
5. Use `fix:` in the pull request title, so that a [release](#what-happens-on-its-own) follows.

For another major version, also measure the [limits](../specs/install.md#limits) of all four archives again and check
that this Node still runs TypeScript source without a flag. Use the same major version for development and CI. Update
the [requirements for users](../public/install.md#what-your-computer-needs) and the messages in `install.sh` that name
them. The Typst pin is also moved by hand. Its new version needs four new values in the same way and
then [`just math-support`](architecture.md#math-support-list).

## If the documentation site was not told

If an earlier job failed, [finish the release](#if-a-release-was-not-finished) first. The site must never offer a release
without its files. If only the job _Notify the documentation site_ failed, choose _Re-run failed jobs_, which repeats
only that job. If that does not help, start the workflow _Pin product release_ in knotum/docs by hand with the
repository, the version without `v` and the commit of the tag.
