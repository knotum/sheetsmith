# Spec amendment: Installing without prerequisites

> This amendment extends [core](core.md). It is slice D5 of
> [phase D](core.md#phase-d---figure-tooling-publishing-authoring), from
> [issue #94](https://github.com/knotum/sheetsmith/issues/94).

Goal: a teacher who does not develop software, or their AI agent, installs Sheetsmith with one command and nothing to
set up first. Nothing is installable yet. [`just bundle`](../testing.md#commands) builds the archives. `install.sh`, the
release steps and the guide are planned, and the [requirements](#requirements) show what is done.

## Decisions

| # | Decision | Reason and tradeoff | Way back |
| --- | --- | --- | --- |
| I-01 | Each GitHub release gets one `sheetsmith-<version>-<system>.tar.gz` for `linux-x64`, `linux-arm64`, `darwin-x64` and `darwin-arm64`, and one `SHA256SUMS`. | A user downloads only what their system runs, 65 to 75 MB. Gzip makes larger files than xz, but a fresh Linux system can lack xz. | Add an xz copy beside each archive. |
| I-02 | An archive holds one folder: a small POSIX shell launcher `bin/sheetsmith` that also starts [through a link](#rules), the Node 22 executable `runtime/node` without npm, the tool's source and data, its runtime packages, the verified and extracted Typst where the runner looks for it, and every licence. The data includes themes, fonts, locales and schemas. Of KaTeX, only the module that checks formulas goes in: nothing uses the rest, and its web fonts and its mhchem extension have licences of their own, whose texts the package lacks. | Nothing else has to be installed or downloaded. Unpacked, a copy takes 174 to 196 MB. On Linux x64, Node and Typst make up 180 of 196 MB, and a fix in either reaches users only with a new release. | Leave a part out and fetch it during installation. |
| I-03 | The installed copy runs the same TypeScript source as a checkout, from a folder that is not below `node_modules`. | There is no compile step and no second form of the code to test. Node refuses to strip types below `node_modules` (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`, checked with Node 22.24). | Compile to JavaScript while building the archive. |
| I-04 | An archive with a runtime, not one program. A Rust rewrite with embedded Typst, npm, Homebrew and a Node single executable were considered. | A rewrite would redo the tested checks and the formula lint that uses KaTeX. npm needs Node, Homebrew needs Homebrew and a formula per release, and a single executable still needs the assets and Typst beside it. The price is a folder instead of one file. | Package the same folder in another format. |
| I-05 | [toolchain.json](../../toolchain.json) pins Node's version and a SHA-256 per system, as it does for Typst. | The build takes only downloads that match the pins. The maintainer allowed fetching Node while building an archive, a use of the network that [AGENTS.md](../../AGENTS.md#boundaries) names. Someone has to [move the pin](../dev/releasing.md#move-the-pinned-node) for Node's security fixes. | None needed. |
| I-06 | `install.sh` installs to `${XDG_DATA_HOME:-$HOME/.local/share}/sheetsmith/<version>/` and links `sheetsmith` and `smith` in `~/.local/bin`, without administrator rights. It never replaces a file there that is not its own link: a foreign `sheetsmith` stops it before it changes anything, a foreign `smith` only costs the alias, and it says so. | It works on an account that may not change the system. Each user of a computer installs a copy. | A later flag can choose other folders. |
| I-07 | If `~/.local/bin` is not on the `PATH`, the script adds it [once in the shell profile](#rules) and says so. `--no-modify-path` turns that off. | Otherwise the command is not found after a successful installation. It edits a file of the user's, and shells differ in which file they read. | Print the line to add instead. |
| I-08 | It needs `curl` or `wget`, `tar` with gzip and `sha256sum` or `shasum`. It verifies the checksum, unpacks beside the target, runs the new copy once, compares the version it prints and only then switches the links. Running it again updates, or [checks and repairs](#rules) a version that is already there. | A failure leaves the previous version usable. Both versions need room on the disk. | None needed. |
| I-09 | `--uninstall` removes only the version folders and links that the script made. It never touches worksheets: an installed copy refuses to create any in its own folder. The `PATH` line stays. | Other programs may use `~/.local/bin`. A line in the profile is left to remove by hand. | Remove the marked line too. |
| I-10 | `install.sh` names one fixed version, which release-please keeps in step. The release workflow builds, tests and attaches the archives, and tells the documentation site only if that succeeded. | If the script is served from the documentation site, it never names a release whose files are missing. A copy taken from `main` can, and so can a GitHub release for the minutes until its archives are attached. An old copy installs an old version. | Ask GitHub for the latest release. |
| I-11 | The checksum protects against a damaged or incomplete download, not against a compromised release. | The archives and `SHA256SUMS` come from the same place, so whoever can change one can change both. | Sign releases or publish build attestations. |
| I-12 | Versions live side by side. Until the second release the command runs the last installed version. Choosing the version that a content repository pins follows with that release. | A content repository [pins the exact tool version](../dev/releasing.md#keep-a-version-in-step). Until then, another pin is an error, and old versions take disk space until `--uninstall`. | Keep only the newest version. |
| I-13 | After installation nothing uses the network. | Lessons can be prepared offline, and no worksheet leaves the computer. There are no update notices either. | None needed. |

## Rules

- **Launcher.** `~/.local/bin/sheetsmith` is a link, so the launcher follows links, also relative ones, to find its own
  folder. It does without `readlink -f`, which older macOS versions lack. It drops variables such as `NODE_OPTIONS` and
  `NODE_PATH`, which a user may have set for another Node. So nobody can pass options to the copy's Node this way.
  If Node is missing, empty or not executable, the launcher fails and names `install.sh`.
- **Contents.** The tool's own files are those that `files` in [package.json](../../package.json) names and git does not
  ignore, and `LICENSE`. `README.md` stays out, as it tells how to set up a checkout. The runtime packages must have the
  versions of `pnpm-lock.yaml`. Every file carries the date of the commit, so two builds of a commit on one system are
  identical. `just bundle` also packs changes that are not committed, for trying them, and says so. It does not notice
  a file edited in `node_modules/`. [CI](../../.github/workflows/bundle.yml) refuses changes and installs the packages
  afresh, so publish only its archives.
- **Same version again.** The archive holds a list of its files with their SHA-256. A version folder that matches its
  list is kept if its launcher, Node and Typst are executable, which the list does not show. A running `watch` reads
  from it. Any other is moved aside, replaced by a rename and then deleted, or moved back if a step fails.
- **One installer at a time.** The script creates a lock folder beside the versions with `mkdir` and removes it at the
  end, also after Ctrl-C. A second installer stops. Its message names the lock folder, to delete if a run was killed.
- **`PATH` line.** The script writes a marked line and adds none if the marked line is there. For zsh it writes to
  `.zshrc`, for bash to `.bashrc`, and on macOS to the first of `.bash_profile`, `.bash_login` and `.profile` that exists,
  or a new `.bash_profile`. For any other shell, such as fish, it prints what to add and changes nothing.
- **Last lines.** A profile does not change a terminal that is already open. If the command is not on the `PATH` yet, the
  script ends with its full path, which works at once, and says to open a new terminal.
- **Repair.** The list of files at the top of the archive, `files.sha256`, marks an installed copy, as a checkout has
  none. An installed copy never downloads Typst. Where a checkout says to run `setup` again, it says to run `install.sh`
  again. A command that needs Typst first compares its SHA-256 with the list, once per run, as a system can run an
  emptied file without an error. In an installed copy, `setup` compares every listed file and starts Typst once. If the
  system does not run an intact Typst to the end, the message does not name `install.sh`, as a new copy would fail too.
- **Git.** Sheetsmith starts `git` only if the document's folder or one above it holds `.git`. On a Mac without the
  developer tools, `git` is a placeholder that can open a dialog to install them. A repository known only through the
  variable `GIT_DIR` therefore gives no revision stamp, in a checkout too.

## Requirements

In the command line, before the archives:

- [x] [`sheetsmith inspect`](../public/commands.md#read-what-a-pdf-holds) replaces the checkout's script for reading a
  PDF, and `unpdf` is a runtime dependency. [inspect.test.ts](../../test/inspect.test.ts) covers it.
- [x] The `--help` examples run as printed in an empty folder, without files from a checkout
  ([N-25](authoring.md#command-help)). [help.test.ts](../../test/help.test.ts) and
  [help.render.test.ts](../../test/help.render.test.ts) run them.

Then, in this order:

- [x] **Archive.** The four archives and `SHA256SUMS` are built as I-01 to I-05 say. An installed copy prints
  `sheetsmith` in its help and suggested commands, not `node` and a path. Test: the unpacked archive runs from `new` to
  `handout`, and `inspect`, with an empty environment, no Node on the `PATH` and no network, also through a relative link
  from another folder and with a space in the path. With a `git` on the `PATH` that records its calls, a build outside a
  repository makes none. `new` refuses a `--root` below the copy's `build/`, which stays allowed in a checkout. With its
  Typst removed or damaged, the copy fails without a network request and names `install.sh`. The archive holds every
  licence, and [E-15](core.md#decisions) names those of Node, Typst and the runtime packages.
  [installed.archive.test.ts](../../test/installed.archive.test.ts) passes for `linux-x64`. For the other three, only
  its checks of the contents have run.
- [ ] **Archive on every system.** The same test passes on `linux-arm64`, `darwin-x64` and `darwin-arm64` too.
  [CI](../../.github/workflows/bundle.yml) builds all four archives and runs each on its own system, on every pull
  request that touches what goes into them. Tick this after the first run that passes on all four.
- [ ] **Installer.** `install.sh` installs, updates and uninstalls as I-06 to I-09 and the [rules](#rules) say. Test in a
  temporary home folder, with local files in place of the download: an interrupted or damaged download leaves the old
  version in place, and so does a new copy that does not run. Installing the same version again keeps a complete folder,
  repairs a damaged one and leaves one `PATH` line. A second installer at the same time stops. A foreign `sheetsmith` or
  `smith` stays as it is. `--uninstall` leaves other files and worksheets alone.
- [ ] **Release workflow.** It does what I-10 says and runs the archive test on all four systems before attaching the
  files. The job that tells the site needs the success of the archive job, as its present condition would start it after
  a failed one too. For a release that exists without archives, a run started by hand with its tag builds, tests and
  attaches them. The [releasing guide](../dev/releasing.md#if-the-documentation-site-was-not-told) asks for attached
  archives before the site is told by hand. `install.sh` is not offered before the first release, as no release has the
  version `0.0.0`. Test: a check holds the version in `install.sh` equal to the tool's.
- [ ] **First-steps guide.** It leads from the one command to a first handout, for a teacher or their agent. An agent
  calls the full path, as its shell may never read the profile. Test: run its commands as printed with an installed
  copy, on Linux and on macOS.

## Limits

- Linux needs what the pinned Node needs: glibc 2.28 or newer and the shared libraries `libstdc++` and `libgcc_s` (checked
  for x64 with Node 22.24). Alpine is not covered, and a minimal system can lack the two libraries. macOS needs at least the
  version that the pinned Node supports. The guide names the versions.
- `install.sh` is the only supported way to install. macOS marks an archive downloaded in a browser and can then block
  its programs. Node and Typst are shipped unmodified, as a change would break their signatures.
- Windows is not covered yet and comes next.
- There are no automatic updates.
- A managed school computer can forbid running the script or the programs it installs.
- macOS behaviour is checked in CI and by hand rather than locally. The check by hand uses a Mac without the developer
  tools, and also opens an archive downloaded in a browser.
- Git is not part of an archive. Without it, pages get no [revision stamp](core.md#revision-stamp) from commits.

## Left open

- Where the one command fetches `install.sh`. The documentation site's [download types](../dev/writing.md#publish-a-user-guide)
  do not include shell scripts.
