# Spec amendment: Installing without prerequisites

> This amendment extends [core](core.md). It is slice D5 of
> [phase D](core.md#phase-d---figure-tooling-publishing-authoring), from
> [issue #94](https://github.com/knotum/sheetsmith/issues/94).

Goal: a teacher who does not develop software, or their AI agent, installs Sheetsmith with one command and nothing to
set up first. [`just bundle`](../testing.md#commands) builds the
archives, [install.sh](../../install.sh) installs them and the [release workflow](../../.github/workflows/release.yml)
attaches both to a release. The guides for [a first worksheet](../public/index.md) and
[an AI agent](../public/agent-guide.md) start with the one command, and [one page](../public/install.md) explains
the installation itself. The [requirements](#requirements) show what is done.

## Decisions

| # | Decision | Reason and tradeoff | Way back |
| --- | --- | --- | --- |
| I-01 | Each GitHub release gets one `sheetsmith-<version>-<system>.tar.gz` for `linux-x64`, `linux-arm64`, `darwin-x64` and `darwin-arm64`, and one `SHA256SUMS`. | A user downloads only what their system runs, about 73 to 82 MB when built with the official Node 26.15.1. Gzip makes larger files than xz, but a fresh Linux system can lack xz. | Add an xz copy beside each archive. |
| I-02 | An archive holds one folder: a small POSIX shell launcher `bin/sheetsmith` that also starts [through a link](#rules), the Node 26 executable `runtime/node` without npm, `install.sh`, the tool's source and data, its runtime packages, the verified and extracted Typst where the runner looks for it, and every licence. The data includes themes, fonts, locales and schemas. Of KaTeX, only the module that checks formulas goes in: nothing uses the rest, and its web fonts and its mhchem extension have licences of their own, whose texts the package lacks. | Nothing else has to be installed or downloaded. Unpacked, the files take 209 to 225 MB. On Linux x64, Node and Typst make up 209 of 225 MB, and a fix in either reaches users only with a new release. | Leave a part out and fetch it during installation. |
| I-03 | The installed copy runs the same TypeScript source as a checkout, from a folder that is not below `node_modules`. | There is no compile step and no second form of the code to test. Node refuses to strip types below `node_modules` (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`, checked with Node 26.15.1). | Compile to JavaScript while building the archive. |
| I-04 | An archive with a runtime, not one program. A Rust rewrite with embedded Typst, npm, Homebrew and a Node single executable were considered. | A rewrite would redo the tested checks and the formula lint that uses KaTeX. npm needs Node, Homebrew needs Homebrew and a formula per release, and a single executable still needs the assets and Typst beside it. The price is a folder instead of one file. | Package the same folder in another format. |
| I-05 | [toolchain.json](../../toolchain.json) pins Node's version and a SHA-256 per system, as it does for Typst. | The build takes only downloads that match the pins. The maintainer allowed fetching Node while building an archive, a use of the network that [AGENTS.md](../../AGENTS.md#boundaries) names. Someone has to [move the pin](../dev/releasing.md#move-the-pinned-node) for Node's security fixes. | None needed. |
| I-06 | `install.sh` installs to `${XDG_DATA_HOME:-$HOME/.local/share}/sheetsmith/<version>/` without administrator rights. In `~/.local/bin` it creates only the [`sheetsmith` command](core.md#decisions). It replaces that link only if it leads to the launcher of a version in the data folder. Any other file at that path stops the installation before anything changes. | It works on an account that may not change the system. Each user of a computer installs a copy. For a copy made with another `XDG_DATA_HOME`, the script [stops and names its folder](#rules). | A later flag can choose other folders. |
| I-07 | If `~/.local/bin` is not on the `PATH`, the script adds it [once in the shell profile](#rules) and says so. `--no-modify-path` turns that off. | Otherwise the command is not found after a successful installation. It edits a file of the user's, and shells differ in which file they read. | Print the line to add instead. |
| I-08 | It needs `curl` or `wget`, `tar` with gzip and `sha256sum` or `shasum`. It verifies the checksum, unpacks beside the version folders, runs the new copy once, compares the version it prints and only then puts the copy in place and switches the link. The [installed updater](#rules) reuses these checks. The same script again [checks and repairs](#rules) its version. `--from <folder>` takes the archive and `SHA256SUMS` from a folder and downloads nothing, so it needs neither `curl` nor `wget`. | A failure leaves the previous version usable. Both versions need room on the disk. With `--from`, tests and a checkout run the script without a release. | None needed. |
| I-09 | `--uninstall` removes only the version folders and the `sheetsmith` link that the script made. A version folder with [a file of the user's](#rules) stays. It leaves worksheets alone. An installed copy refuses to create any in its own folder. The `PATH` line stays. | Other programs may use `~/.local/bin`. A line in the profile, and a folder that stays, are left to remove by hand. | Remove the marked line too. |
| I-10 | For a regular installation, `install.sh` names one fixed version, which release-please keeps in step. Each release carries the script both separately and inside the archive. The one command is `curl -fsSL https://github.com/knotum/sheetsmith/releases/latest/download/install.sh \| sh`. An installed copy that needs a [repair](#rules) names the file of its own version instead, at `releases/download/v<version>/install.sh`. The [release workflow](../dev/releasing.md#what-happens-on-its-own) builds and tests the archives, attaches them and then `install.sh`, installs the release and only then tells the documentation site. It never replaces an attached file. | The address always leads to the installer of the newest release and does not need the documentation site. As `install.sh` comes last, it never names missing archives there. The address leads nowhere for the minutes until a new release has its files. The updater reads the version from this file, so the [release format](../dev/releasing.md#keep-a-version-in-step) must remain readable by earlier copies. A copy taken from `main` can name a release without files, and an old copy installs an old version. | To close the gap, or to turn on GitHub's immutable releases, create the release as a draft and publish it with its files. |
| I-11 | The checksum protects against a damaged or incomplete download, not against a compromised release. | The archives and `SHA256SUMS` come from the same place, so whoever can change one can change both. | Sign releases or publish build attestations. |
| I-12 | Versions live side by side. The link chooses the default. For an existing worksheet project, the installed command selects the exact installed version in `tool`. Only [`upgrade`](core.md#upgrading-a-project) changes that pin. | Users can update the installation once and adopt it project by project. Each version takes disk space. Automatic selection needs a default that knows how to select a version. | Start a particular copy by its full path. |
| I-13 | Only an explicit `sheetsmith update` or `sheetsmith update --check` contacts GitHub after installation. No background checks. | Lessons and changes to a project pin work offline. No worksheet leaves the computer. People decide when to check for releases. | Run the [installation command](../public/install.md) again instead. |
| I-14 | Use Node 26 LTS for development, CI and the archives. | The first release gets a longer support window and the CLI runs TypeScript directly without suppressing warnings. The archives are larger. The [system requirements](#limits) rise to macOS 13.5 on Macs and include `libatomic` on Linux. | Pin another LTS line and measure its limits. |

## Rules

- **Launcher.** `~/.local/bin/sheetsmith` is a link, so the launcher follows links, also relative ones, to find its own
  folder. It does without `readlink -f`, which older macOS versions lack. It drops variables such as `NODE_OPTIONS` and
  `NODE_PATH`, which a user may have set for another Node. So nobody can pass options to the copy's Node this way.
  If Node is missing, empty or not executable, the launcher fails and prints the command for a repair. It takes the
  version from the name of its own folder, as any file in it can be missing.
- **Version selection.** For `build`, `check`, `watch`, `handout`, `list` and `new`, find the [content root](core.md#config)
  including an explicit `--root`. If one exists, parse its YAML and check the shape of the pin. The pinned
  version applies its own lint and schema rules. Only versions installed side by side are candidates.
  The chosen copy runs with its own Node, code, dependencies and Typst. It receives the original arguments,
  working directory, standard streams and signals. Its entry files `bin/sheetsmith` and `bin/sheetsmith.mjs`
  must first match its `files.sha256`, as an empty or cut-off one can end with success. `new` checks the
  original copy's folder before handing over, as the chosen copy protects only its own folder.
  A missing version or broken launcher fails with `config/tool-version` and a command to install the version
  before taking a build lock or cleaning any output. Installing an older release changes the link too, so the hint
  includes a second command to restore the default. A checkout and a standalone archive run their own code.
  Neither searches the folders next to it. Under the build lock, `check`, `build`, `handout` and every round
  of `watch` check the pin in the config they actually read. If it has changed, they leave earlier output in
  place and ask the user to restart the command.
- **Default version.** A new project takes the default version. `--version`, help, `inspect`, `setup`, `update` and
  `upgrade` ignore the project's pin. This keeps both maintenance commands available even when a pin is missing
  or predates the commands themselves. The first release, 0.1.0, can be selected. To replace it as the default,
  use the installation command once.
- **Updates.** A checkout refuses `update` with `update/checkout`. An installed copy first checks its own
  `install.sh` against `files.sha256`. It starts the local script with the private argument `--check-update` or
  `--update`. The script checks that the current command belongs to this installation. It reads the installer
  of GitHub's latest release **as data only**, over HTTPS using the same download rules as for an archive.
  It requires a complete response with a single stable version. This avoids running a downloaded script and
  lets the update follow the same checks, lock and signal handling as an installation.
- **Update result.** Compare against the version linked in `~/.local/bin`, including when the user explicitly
  starts an older copy. `--check` reports availability with status 0 and writes nothing. A failed check exits
  with 1. An equal or older release changes nothing. For a newer release, `update` takes the installation lock,
  confirms that the default has not changed and installs from the specific tag. The new copy must match its
  checksums and print the correct version with status 0 before the link moves. The previous version stays
  installed. The command reports both versions and leaves profiles, project pins and outputs alone.
- **Script.** `install.sh` runs in any POSIX shell, from a file or piped into `sh`. Its last line starts everything, so a
  script that arrives cut off does nothing. It asks no questions and does not read standard input, as an agent may run it
  without a terminal. A progress bar appears only in a terminal. The public options are `--from`, `--no-modify-path`,
  `--uninstall` and `--help`. It ends with status 0 on success, 2 for a wrong option, above 128 if a signal stops it and
  otherwise 1. An error says what went wrong, what to do where something helps, and what is installed now.
- **Account.** It refuses to run through `sudo`, as the copy would belong to root, in the user's home folder on macOS
  and in root's on most Linux systems. Root without `sudo` is allowed, also in a home folder that someone else owns, as
  in some CI containers. The price is that a root shell from `sudo -i` is refused too.
- **System.** `uname` chooses the archive. A shell that macOS translates for an Intel program on an Apple processor gets
  `darwin-arm64`. Windows, Linux with musl, other kernels and other processors are refused before anything changes. So is
  a 32-bit system with a 64-bit kernel, which only `getconf LONG_BIT` shows, as on some Raspberry Pis. An old version of
  macOS or glibc, or a missing library, shows only when the new copy starts after the download. Only its standard output
  counts then, as the system or Node can print a warning beside it.
- **Download.** The script downloads over HTTPS only, also after a redirect, and gives up if nothing comes for a minute.
  `wget` has no option that refuses a redirect to HTTP, so the script gives it a proxy for HTTP that does not exist, as
  options that override the user's settings. It also empties `no_proxy`, which could get around this. The price is
  that `wget` then uses a user's HTTPS proxy for GitHub too, even if `no_proxy` excludes it. The `wget` of BusyBox lacks
  these options and counts as missing. `curl` writes into a pipe, as the one from Ubuntu's snap store may not write into
  a hidden folder. The downloaders ignore personal settings files, as these could send the download to a
  file in the user's project. The command disables the `wget` HSTS cache to keep a check from writing to disk.
- **Folders and rights.** A relative `XDG_DATA_HOME` is ignored, as its specification says. What the script creates has
  the rights that the user's umask allows, but always all rights for its owner and no write access for others. If the
  command `sheetsmith` leads to a copy in another `XDG_DATA_HOME`, an install and `--uninstall` stop with status 1 before
  they change anything. The message names that folder and the line that selects it, as a terminal inside another program
  can have an `XDG_DATA_HOME` of its own. If that copy is not there any more, it names the line that deletes the command.
- **Contents.** The tool's own files are those that `files` in [package.json](../../package.json) names and git does not
  ignore, and `LICENSE`. `README.md` stays out, as it tells how to set up a checkout. The runtime packages must have the
  versions of `pnpm-lock.yaml`. Every file carries the date of the commit, so two builds of a commit on one system are
  identical. `just bundle` also packs changes that are not committed, for trying them, and says so. It does not notice
  a file edited in `node_modules/`. [CI](../../.github/workflows/bundle.yml) refuses changes and installs the packages
  afresh, so publish only its archives.
- **Same version again.** The archive holds a list of its files with their SHA-256. A version folder that matches its
  list is kept if its launcher, Node and Typst are executable, which the list does not show. Then nothing is downloaded,
  the copy is started once and the link is made again. A running `watch` reads from it. A list with a cut-off line
  counts as damage, as `sha256sum -c` only skips such a line. A damaged folder is moved aside, replaced by a rename and
  then deleted, or moved back if a step fails.
- **Files of the user's.** Before the script replaces or deletes a version folder, it looks for files that Sheetsmith did
  not bring: those that the folder's `files.sha256` does not name, nor, in a repair, the new copy's. The Finder's
  `.DS_Store` and folders without files do not count. A repair then stops and names one. `--uninstall` keeps the folder,
  prints the command that deletes it and ends with status 1. It does the same with a version folder that is a link or
  lacks the list. A cut-off list or a search that fails counts as such a file too: a folder goes only if the search
  reached its end and nothing else was left. A change to a listed file is damage, so a repair or `--uninstall` drops
  it. An install also stops, before the download, if a link or a file is where the version folder belongs.
- **One installer at a time.** The script creates the lock folder `.installing` beside the versions with `mkdir` and
  removes it at the end, also after Ctrl-C. It holds the download, the unpacked copy and a copy
  moved aside. A second installer or `--uninstall` stops. Its message names the command that deletes the folder, for
  after a killed run, as the script never removes an old lock itself. While it swaps the copy and the link, or removes
  them, it ignores Ctrl-C and other signals. The new link alone starts in `~/.local/bin`, in a new folder
  `.sheetsmith-<process ID>`, as the data folder can be on another file system and only a rename within one replaces the
  old link in one step. If that name is taken, the installation stops and leaves it alone. A killed run can leave it.
- **`PATH` line.** The script writes a marked line and adds none if the marked line is there. For zsh it writes to
  `.zshrc`, in `ZDOTDIR` if that is an absolute path, for bash to `.bashrc`, and on macOS to the first of
  `.bash_profile`, `.bash_login` and `.profile` that exists, or a new `.bash_profile`. It writes into the file, so a
  linked profile stays a link. For fish it prints a `fish_add_path` line and for any other shell an `export` line, and
  changes nothing. It also prints the line with `--no-modify-path` or if it cannot write the profile, and the
  installation still succeeds. A full disk can take half of the line, so the message then says to delete an unfinished
  one. The script does not do that itself, as it would have to cut the user's file.
- **Last lines.** A profile does not change a terminal that is already open. If the command is not on the `PATH` yet, or
  another `sheetsmith` comes before it, the script ends with its full path, which works at once. After the line is in the
  profile, it also says to open a new terminal.
- **Repair.** The list of files at the top of the archive, `files.sha256`, marks an installed copy, as a checkout has
  none. An installed copy never downloads Typst. Where a checkout says to run `setup` again, it prints a command to paste,
  alone on its line, as someone who pasted the one command never saw a file `install.sh`:
  `curl -fsSL https://github.com/knotum/sheetsmith/releases/download/v<version>/install.sh | sh`. It names the version
  of the copy, as the newest one would go beside the damaged copy and not repair it. A command that
  needs Typst first compares its SHA-256 with the list, once per run, as a system can run an emptied file without an
  error. In an installed copy, `setup` compares every listed file and starts Typst once. If the system does not run an intact Typst to the end, the message names no repair, as a new copy
  would fail too.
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
  Typst removed or damaged, the copy fails without a network request and prints the command that repairs it. The archive
  holds every licence, and [E-15](core.md#decisions) names those of Node, Typst and the runtime packages.
  [installed.archive.test.ts](../../test/installed.archive.test.ts) covers it.
- [x] **Archive on every system.** The same test passes on `linux-x64`, `linux-arm64`, `darwin-x64` and `darwin-arm64`.
  [CI](../../.github/workflows/bundle.yml) builds all four archives and runs each on its own system, on every pull
  request that touches what goes into them.
- [x] **Installer.** `install.sh` installs, updates and uninstalls as I-06 to I-09 and the [rules](#rules) say. Test in a
  temporary home folder, with local files in place of the download: an interrupted or damaged download leaves the old
  version in place, and so does a new copy that does not run. Installing the same version again keeps a complete folder,
  repairs a damaged one and leaves one `PATH` line. A second installer at the same time stops. In `~/.local/bin` the
  script manages only its own `sheetsmith` link. A foreign `sheetsmith` stays as it is. `--uninstall` leaves other
  files and worksheets alone.
  [installer.archive.test.ts](../../test/installer.archive.test.ts) covers it.
- [x] **Installer on every system.** The same test passes on `linux-x64`, `linux-arm64`, `darwin-x64` and `darwin-arm64`.
  [CI](../../.github/workflows/bundle.yml) runs it beside the archive test, on every pull request that touches the
  archives or `install.sh`.
- [x] **Release workflow.** [release.yml](../../.github/workflows/release.yml) does what I-10 says. It runs the archive
  and installer tests on all four systems before it attaches anything. It also stops if the archives do not match
  `SHA256SUMS` or were not built from the commit of the tag, if a name or `install.sh` has another version, or if an
  attached file differs from the one it built. A failed job stops those after it. That includes a release-please job
  that fails after it has created the release: the site would once have been told then, and now a
  [run by hand](../dev/releasing.md#finish-a-release-by-hand) with the tag finishes the release. Test:
  [version.test.ts](../../test/version.test.ts) holds the version in `install.sh` equal to the tool's. The scripts that
  attach and install were run by hand on Linux with a stand-in for GitHub, including interrupted and changed files.
- [ ] **First release.** Only a real release can show that the jobs follow each other as planned, also in a run by hand,
  that the workflow may attach files to the release, and that GitHub serves them at the address of the one command. The
  first release is also the first download from GitHub with the real `curl`, on all four systems. Tick this after the
  first release whose run is green to the end and has told the documentation site, and after a
  [run by hand](../dev/releasing.md#finish-a-release-by-hand) with the same tag is green too. That run should attach
  nothing. It tells the documentation site a second time.
- [x] **First-steps guide.** [The first page](../public/index.md) leads from the one command to a first handout, and the
  [agent guide](../public/agent-guide.md) does the same for a teacher's agent. An agent calls the full path, as its shell
  may never read the profile. Test: run the commands as printed with an installed copy, on Linux and on macOS, with the
  YAML that the pages give. The files, page counts and output that they promise have to come true. Only the download
  is replaced: `install.sh` takes the archive under test with `--from`.
  [guide.archive.test.ts](../../test/guide.archive.test.ts) covers both pages, the
  [first lesson](../public/first-lesson.md) and the [handout guide](../public/handout.md).
  [CI](../../.github/workflows/bundle.yml) runs it on all four systems, also when only one of these pages changes.

## Limits

- The pinned Node decides [which systems](../public/install.md#what-your-computer-needs) can run a copy. These are the
  minimums that the programs in the four archives declare, read from Node 26.15.1 and Typst 0.15.1. No run on a system
  as old as that has confirmed them.
  - macOS 13.5 on both processors: the `minos` of `runtime/node`, which `otool -l` shows. Typst needs no newer version.
  - glibc 2.28 on both Linux systems, and the shared libraries `libstdc++` (with `GLIBCXX_3.4.21` and
    `CXXABI_1.3.11`), `libgcc_s` (with `GCC_4.3.0` on x64 and `GCC_4.2.0` on ARM64) and `libatomic` (with
    `LIBATOMIC_1.0`): the versions and names that `readelf -V` and `readelf -d`, or `objdump -p`, show for
    `runtime/node`. Typst is static and needs none. Alpine is not covered. Some minimal systems lack
    [`libatomic`](../public/install.md#a-library-is-missing).
- Allow about 350 MB of free disk space for the download and the unpacked copy together. The files of one version
  take about 240 MB on disk, depending on the file system.
- Use `install.sh` for the first installation. The installed `update` command runs its own copy of this script.
  macOS marks an archive downloaded in a browser and can then block its programs. Node and Typst are shipped
  unmodified, as a change would break their signatures.
- Windows is not covered yet and comes next.
- There are no automatic updates.
- A managed school computer can forbid running the script or the programs it installs.
- macOS behaviour is checked in CI and by hand rather than locally. The check by hand uses a Mac without the developer
  tools, and also opens an archive downloaded in a browser.
- Git is not part of an archive. Without it, pages get no [revision stamp](core.md#revision-stamp) from commits.

## Left open

- A shorter address for `install.sh` on the documentation site. Its
  [download types](../dev/writing.md#publish-a-user-guide) do not include shell scripts. The command works without it.
