# Install, update and remove

Paste this line into a terminal to install Sheetsmith on macOS or Linux:

```sh
curl -fsSL https://github.com/knotum/sheetsmith/releases/latest/download/install.sh | sh
```

If you have never used a terminal, [start with the first worksheet](index.md#install-sheetsmith). It shows each step.
This page has the details, also for the person who looks after a school's computers.

## What your computer needs

| System | Version |
| --- | --- |
| macOS, on an Apple or Intel processor | macOS 13.5 or newer |
| Linux with a 64-bit Intel, AMD or ARM processor | glibc 2.28 or newer, for example Ubuntu 20.04 or Debian 10 |

- Allow about 350 MB of free space for installation and 240 MB for each version you keep.
- Linux also needs `libstdc++`, `libgcc_s` and [`libatomic`](#a-library-is-missing). Alpine Linux does not work.
- You do not need to install Node or any other program for developers.

**Windows is not supported yet.**

A computer that a school or company manages can forbid the script or the new program. Then ask the person
who looks after it.

## What the command does

| It does this | Details |
| --- | --- |
| Downloads two files from the [releases](https://github.com/knotum/sheetsmith/releases) on GitHub | An archive of about 73 to 82 MB for your system and `SHA256SUMS`, a short list to check it. Both come over HTTPS |
| Checks the archive | An incomplete or damaged download is not installed. The check cannot show that a release itself is harmless, as both files come from the same place |
| Creates a folder for this version | `~/.local/share/sheetsmith/<version>/`, with everything Sheetsmith needs. That includes its own Node and Typst, which other programs do not see |
| Creates the `sheetsmith` command | `~/.local/bin/sheetsmith` links to the program in that folder. The script never replaces a file there that it did not make |
| Adds one line to the settings of your shell, if needed | It lets the terminal find the command. Only new terminals read it. The script names the file |

`~` is your home folder. The command needs no administrator rights and refuses to run with `sudo`. Each user of
a computer installs a copy.

The line goes to the end of `.zshrc` for zsh, the usual shell on macOS, or of `.bashrc` for bash on Linux. For bash on
macOS it goes to `.bash_profile`, or to `.bash_login` or `.profile` if you have one of those instead:

```text
export PATH="$HOME/.local/bin:$PATH" # added by the Sheetsmith installer
```

For another shell, such as fish, the script changes no file and prints the line for you to add.

**Your worksheets work offline.** Only [`sheetsmith update`](#update), including `--check`, uses the
network after installation. Sheetsmith needs no account and sends no worksheet anywhere.

## Read the script first

The line at the top runs the script at once. To read it before, save it to a file:

```sh
curl -fsSL https://github.com/knotum/sheetsmith/releases/latest/download/install.sh -o install.sh
less install.sh
```

Leave `less` with the key `q`. If you agree with the script, run it:

```sh
sh install.sh
```

## Options

Write an option after the name of the file, as in `sh install.sh --no-modify-path`. If you did not save the script,
write it after `sh -s --`:

```sh
curl -fsSL https://github.com/knotum/sheetsmith/releases/latest/download/install.sh | sh -s -- --no-modify-path
```

| Option | Effect |
| --- | --- |
| `--from <folder>` | Takes the archive and `SHA256SUMS` from this folder and downloads nothing |
| `--no-modify-path` | Leaves the settings of your shell alone and prints the line to add |
| `--uninstall` | [Removes Sheetsmith](#uninstall), but not your worksheets |
| `--help` | Lists the options |

If the variable `XDG_DATA_HOME` is set, the versions go to its folder `sheetsmith` and not to `~/.local/share`.

## Install without a network

For a computer without a connection, or for several computers, download three files once on another one.

1. Make a folder for them. Download the script and the list of archives:

   ```sh
   mkdir sheetsmith-files
   cd sheetsmith-files
   curl -fLO https://github.com/knotum/sheetsmith/releases/latest/download/install.sh
   curl -fLO https://github.com/knotum/sheetsmith/releases/latest/download/SHA256SUMS
   cat SHA256SUMS
   ```

2. In the list, find the archive for the other computer. `darwin-arm64` is a Mac with an Apple processor,
   `darwin-x64` one with an Intel processor. `linux-x64` is Linux with an Intel or AMD processor, `linux-arm64` with
   an ARM one. Put its name in place of `<archive>`:

   ```text
   curl -fLO https://github.com/knotum/sheetsmith/releases/latest/download/<archive>
   ```

3. Copy the folder to the other computer, for example on a USB stick. Open a terminal there, go into the folder and
   run:

   ```sh
   sh install.sh --from .
   ```

On a Mac, download the archive with `curl` as above. macOS marks files from a browser and can then block the program.

## If something goes wrong

A failed installation leaves an earlier version as it was. The last line of the message says what is installed now.

| Message | What to do |
| --- | --- |
| `curl: command not found` or `curl: not found` | Use [`wget`](#without-curl) |
| `curl: (22)` with the number 404 | A new version may have come out minutes ago, and its files are not there yet. Try again in half an hour |
| Another message from `curl`, or `The download did not work` | Check that [github.com](https://github.com) opens in a browser. A school network can block downloads. Then try another network |
| `Sheetsmith does not run on …` | [Your system is not supported](#what-your-computer-needs) |
| `Sheetsmith … does not start on this computer` | The system is [too old](#what-your-computer-needs) or [lacks a library](#a-library-is-missing), or the computer forbids new programs |
| `This runs with administrator rights (sudo)` | Run the same line without `sudo` |
| `This file is in the way` | Something else has the name `sheetsmith`. Rename it, or delete it if you do not need it, then start again |

### Without curl

Some Linux systems have `wget` in place of `curl`. The script works with both:

```sh
wget -nv -O- https://github.com/knotum/sheetsmith/releases/latest/download/install.sh | sh
```

### A library is missing

If Linux reports that `libatomic.so.1` is missing, ask the person who manages the computer to install
`libatomic1` on Debian or Ubuntu, or `libatomic` on Fedora. Then run the Sheetsmith installation again
without `sudo`.

### The command is not found

A terminal that was open during the installation does not know `sheetsmith`. Open a new one and try again.
If that does not help, type the full path:

```sh
~/.local/bin/sheetsmith --version
```

- **It prints a version.** Sheetsmith works, but your terminal does not look in `~/.local/bin`. You can always type the
  full path. Or run the installation again. Its last lines name the file that has the line for your terminal, or print
  the line for you to add. If a new terminal still does not find the command, it reads another file. Add
  [the line](#what-the-command-does) there.
- **There is no such file.** The installation did not finish. Run it again and read its last lines.

## Update

You can check for a newer stable release from any folder.

```sh
sheetsmith update --check
```

This reads the release version from GitHub and leaves your installation alone. There are no automatic checks.
Run `update` without `--check` to install the latest stable release.

```sh
sheetsmith update
```

Sheetsmith verifies the download and starts the new copy to check its version before making it the default.
It reports the previous and new versions. The earlier copy stays on the computer and the settings of your
shell stay as they are. If the update fails, you can keep working with the previous version.

**If your version does not know `update`**, as in 0.1.0, use the [installation command](index.md#install-sheetsmith)
once to get a version that does.

An update leaves every worksheet folder on its own version. The installed command
[selects it automatically](commands.md#check-the-tool-version). To move a folder to the new version, run
[`sheetsmith upgrade`](commands.md#upgrade-a-project) there.

When all your folders use the newest version, you can free the space of the older ones.
[Uninstall](#uninstall) and install again. Then only the newest version is there.

## Repair

If Sheetsmith says that one of its own files is missing or damaged, paste the line below that message into a terminal.
It replaces the damaged copy with the same version and leaves your worksheets alone. If the message has no such
line, run the [installation command](index.md#install-sheetsmith) again. Do that too after you repair an
earlier version, as `sheetsmith` then starts that one.

To compare every file of your copy with the list it came with, run:

```sh
sheetsmith setup
```

## Uninstall

```sh
curl -fsSL https://github.com/knotum/sheetsmith/releases/latest/download/install.sh | sh -s -- --uninstall
```

This removes every installed version and the `sheetsmith` command. It downloads only the script. If you still have
`install.sh`, `sh install.sh --uninstall` does the same without a network.

| What stays | Why |
| --- | --- |
| Your worksheets, PDFs and handouts | They are yours. The script does not touch them |
| The line in the settings of your shell | Other programs may use `~/.local/bin`. The script names the file, so you can delete the line |
| A version folder with files that are not part of Sheetsmith | They may be yours. The script names the folder and the command that deletes it |
