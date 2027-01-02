#!/bin/sh
# Installs one version of Sheetsmith for the current user on macOS or Linux, repairs it or removes every version. It
# needs no administrator rights, never asks a question and never reads standard input. `install.sh --help` lists the
# options.
# Design and rules: https://github.com/knotum/sheetsmith/blob/main/docs/specs/install.md
#
# Runs in any POSIX shell. The last line starts everything, so a script that arrives cut off does nothing.

main() {
  version=0.2.0 # x-release-please-version

  # In its own mode, zsh leaves the EXIT trap at the end of a function.
  if [ -n "${ZSH_VERSION:-}" ]; then emulate sh; fi
  set -u
  # What a user can have set for themselves, and what would change how this script or its tools work.
  unset IFS CDPATH GREP_OPTIONS TAR_OPTIONS GZIP
  LC_ALL=C
  export LC_ALL
  # Everything the user's own umask allows, but always all rights for the user and never write access for others.
  umask u=rwx,go-w

  marker='# added by the Sheetsmith installer'
  state='Nothing was changed.'
  locked=
  moved=
  from=
  current=
  modify_path=yes
  action=install
  # Private entry points for the installed command, which verified this local script before starting it.
  if [ "$#" -eq 1 ]; then
    case $1 in
      --check-update | --update) update "$1"; return ;;
    esac
  fi
  while [ $# -gt 0 ]; do
    case $1 in
      --from)
        if [ -z "${2:-}" ]; then usage_error '--from needs a folder.'; fi
        from=$2
        shift
        ;;
      --no-modify-path) modify_path= ;;
      --uninstall) action=uninstall ;;
      -h | --help)
        usage
        exit 0
        ;;
      *) usage_error "Unknown option: $1" ;;
    esac
    shift
  done
  "$action"
}

usage() {
  newest='curl -fsSL https://github.com/knotum/sheetsmith/releases/latest/download/install.sh | sh'
  tell "Installs Sheetsmith $version for your user account. It needs no administrator rights." \
    'Run it again to repair this version. To update, run "sheetsmith update" or start the latest script.' \
    "  $newest" \
    '' \
    'Usage: install.sh [--from <folder>] [--no-modify-path] [--uninstall] [--help]' \
    '' \
    '  --from <folder>    take the archive and SHA256SUMS from this folder and download nothing' \
    '  --no-modify-path   do not add the command to the PATH in your shell profile' \
    '  --uninstall        remove Sheetsmith, but not your worksheets' \
    '  --help             show this text' \
    '' \
    'If you pipe the script into sh, put the options after "sh -s --". This removes Sheetsmith:' \
    "  $newest -s -- --uninstall" \
    '' \
    'It installs to ~/.local/share/sheetsmith, or to sheetsmith in XDG_DATA_HOME if that is set,' \
    'and puts the sheetsmith command in ~/.local/bin.'
}

tell() { printf '%s\n' "$@"; }

usage_error() {
  tell "$1" 'To see all options, use --help, or end the line with "| sh -s -- --help" if you pipe the script into sh.' >&2
  exit 2
}

# Ends the script with the cause, what to do about it, and what is installed now.
fail() {
  tell '' "Error: $1" >&2
  shift
  tell "$@" '' "$state" >&2
  exit 1
}

# A path as it can be pasted into a shell.
quoted() {
  case $1 in
    *[!A-Za-z0-9/._+@-]*) printf "'%s'\n" "$(tell "$1" | sed "s/'/'\\\\''/g")" ;;
    *) tell "$1" ;;
  esac
}

has() { command -v "$1" >/dev/null 2>&1; }

# --- Where everything is -------------------------------------------------------------------------------------------

# Sets `system` to the name of the archive that runs here.
find_system() {
  kernel=$(uname -s)
  machine=$(uname -m)
  # A 32-bit system can have a 64-bit kernel, which `uname` names, as on a Raspberry Pi.
  if [ "$(getconf LONG_BIT 2>/dev/null)" = 32 ]; then machine=32-bit; fi
  case $kernel in
    MINGW* | MSYS* | CYGWIN* | Windows*) fail 'Sheetsmith does not run on Windows yet.' ;;
  esac
  case $machine in
    x86_64 | amd64) machine=x64 ;;
    aarch64 | arm64) machine=arm64 ;;
    *) kernel="$kernel $machine" ;;
  esac
  case $kernel in
    Darwin)
      # A shell that macOS translates for an Intel program says x86_64 on an Apple processor too.
      if [ "$(sysctl -n sysctl.proc_translated 2>/dev/null)" = 1 ]; then machine=arm64; fi
      system=darwin-$machine
      ;;
    Linux)
      case $(ldd --version 2>&1) in
        *musl*) fail 'Sheetsmith does not run on Alpine Linux or another Linux with musl. It needs one with glibc.' ;;
      esac
      system=linux-$machine
      ;;
    *) fail "Sheetsmith does not run on this system ($kernel). It needs a 64-bit macOS or Linux on an Intel, AMD or ARM processor." ;;
  esac
}

# Sets the folders. Every path is absolute, as the script leaves the current folder.
find_folders() {
  home=${HOME:-}
  case $home in
    /*) ;;
    *) fail 'The variable HOME does not name your home folder, so there is no place to install to.' \
      'Open a new terminal and start again.' ;;
  esac
  if [ ! -d "$home" ]; then
    fail "Your home folder does not exist: $home" 'Check the variable HOME.'
  fi
  # Through sudo, everything would belong to root: in the user's own home folder on macOS, in root's on most Linux
  # systems. Without sudo, root is the user, as in a container, whoever owns the home folder there.
  if [ "$(id -u)" = 0 ] && [ "${SUDO_UID:-0}" != 0 ]; then
    fail 'This runs with administrator rights (sudo), but Sheetsmith belongs in your own user account.' \
      'Start it again without sudo.'
  fi
  home=$(without_slash "$home")
  # A relative XDG_DATA_HOME is invalid and ignored, as its specification says.
  case ${XDG_DATA_HOME:-} in
    /*) data=$(without_slash "$XDG_DATA_HOME")/sheetsmith ;;
    *) data=$home/.local/share/sheetsmith ;;
  esac
  bin=$home/.local/bin
  target=$data/$version
  lock=$data/.installing

  # A terminal inside another program can have an XDG_DATA_HOME of its own.
  if own_link "$bin/sheetsmith"; then return; fi
  other=$(readlink "$bin/sheetsmith" 2>/dev/null)
  case $other in
    /*/sheetsmith/[0-9]*/bin/sheetsmith)
      other=${other%/sheetsmith/*}
      if [ ! -e "$bin/sheetsmith" ]; then
        fail "The command $bin/sheetsmith belongs to a Sheetsmith that is not there now: $other/sheetsmith" \
          'If it is gone for good, type this and start again:' "  rm $(quoted "$bin/sheetsmith")"
      fi
      fail "The command $bin/sheetsmith belongs to a Sheetsmith in another folder: $other/sheetsmith" \
        'To update or remove that one, type this and start again:' "  export XDG_DATA_HOME=$(quoted "$other")"
      ;;
  esac
}

without_slash() {
  folder=$1
  while [ "$folder" != "${folder%/}" ]; do folder=${folder%/}; done
  tell "$folder"
}

# Whether $1 is a link that this script made: one to the launcher of a version in the data folder. Sets `linked` to
# that version. A link to a copy anywhere else belongs to the user.
own_link() {
  if [ ! -h "$1" ]; then return 1; fi
  linked=$(readlink "$1")
  case $linked in
    /*/bin/sheetsmith) linked=${linked%/bin/sheetsmith} ;;
    *) return 1 ;;
  esac
  if ! same_data "${linked%/*}"; then return 1; fi
  linked=${linked##*/}
}

# A home folder can have two names, such as /home and /var/home. Every usual `sh` knows `-ef`.
same_data() {
  # shellcheck disable=SC3013
  [ "$1" = "$data" ] || [ "$1" -ef "$data" ]
}

exists() { [ -e "$1" ] || [ -h "$1" ]; }

# The file $1, and where it leads if it is a link.
described() {
  if [ -h "$1" ]; then tell "$1 (a link to $(readlink "$1"))"; else tell "$1"; fi
}

is_foreign() { exists "$1" && ! own_link "$1"; }

# --- One at a time, and nothing left behind ------------------------------------------------------------------------

signals_off() { trap '' HUP INT QUIT PIPE TERM; }

signals_on() {
  trap 'stopped 129' HUP
  trap 'stopped 130' INT
  trap 'stopped 131' QUIT
  trap 'stopped 141' PIPE
  trap 'stopped 143' TERM
}

stopped() {
  signals_off
  tell '' "Stopped. $state" >&2
  exit "$1"
}

# Creates the lock folder. All unfinished work except the new link lies in it, so one `rm` removes it.
take_lock() {
  if ! error=$(mkdir -p "$data" 2>&1); then cannot_write "$data" "$error"; fi
  # No signal may come between creating the folder and noting that it has to be removed.
  signals_off
  if ! error=$(mkdir "$lock" 2>&1); then
    if [ ! -d "$lock" ]; then cannot_write "$data" "$error"; fi
    fail 'Another installation of Sheetsmith is running.' \
      'Wait until it has finished. If none is running, an earlier one was cut off. Then type this and start again:' \
      "  rm -r $(quoted "$lock")"
  fi
  locked=yes
  trap clean_up EXIT
  signals_on
}

cannot_write() {
  fail "The script cannot write to $1" "  $2" \
    'Check that this folder belongs to you and that the disk is not full.'
}

# Also runs on every way out.
clean_up() {
  if [ -z "$locked" ]; then return; fi
  signals_off
  if [ -n "$moved" ] && ! exists "$target" && ! mv "$lock/old" "$target"; then
    tell "The earlier copy is now in $lock/old." >&2
    return
  fi
  if ! rm -rf "$lock"; then tell "Delete this folder yourself: $lock" >&2; fi
  locked=
  # Only if nothing is in it.
  rmdir "$data" 2>/dev/null
}

# --- Checking a copy -----------------------------------------------------------------------------------------------

# Prints the SHA-256 of standard input, or checks a list with `-c`.
sha256() {
  if has sha256sum; then sha256sum "$@"; else shasum -a 256 "$@"; fi
}

# Whether the copy in $1 matches its own list of files, and its programs can be started.
is_complete() (
  cd "$1" 2>/dev/null || exit 1
  # `sha256sum -c` skips a line that it cannot read, for example a cut-off one.
  if [ ! -s files.sha256 ] || grep -Eqv '^[0-9a-f]{64}  .' files.sha256; then exit 1; fi
  for program in bin/sheetsmith runtime/node .cache/typst-*/*/typst; do
    if [ ! -f "$program" ] || [ ! -x "$program" ]; then exit 1; fi
  done
  sha256 -c files.sha256 >/dev/null 2>&1
)

# Whether the version folder $1 holds only files that Sheetsmith brought: those that its own list names, or the list $2
# of another copy. If not, sets `foreign` to the first other file. The Finder's notes on a folder do not count.
# The folder may be deleted only if this succeeds. So the search ends with a mark, and that mark alone has to be left.
only_own_files() {
  {
    tell files.sha256
    cat "$1/files.sha256" "$2" 2>/dev/null | sed -n 's/^[0-9a-f]\{64\}  \(.\)/\1/p'
  } >"$lock/names"
  others=$({ cd "$1" && find . ! -type d ! -name .DS_Store && tell ./.; } | sed 's|^\./||' | grep -vxF -f "$lock/names")
  if [ "$others" = . ]; then return; fi
  foreign=$(tell "$others" | sed -n 1p)
  foreign=${foreign:-unknown, as the script cannot read the whole folder}
  return 1
}

# Starts the copy in $1 once and compares the version that it prints.
check_start() {
  # Without what goes to standard error: the system or Node can print a warning there and work all the same.
  if printed=$("$1/bin/sheetsmith" --version 2>/dev/null) && [ "$printed" = "$version" ]; then return; fi
  printed=$("$1/bin/sheetsmith" --version 2>&1)
  case $system in
    linux-*) needs='It needs glibc 2.28 or newer and the libraries libstdc++, libgcc_s and libatomic.' ;;
    *) needs='It needs macOS 13.5 or newer.' ;;
  esac
  fail "Sheetsmith $version does not start on this computer. It says:" "  ${printed:-(nothing)}" "$needs" \
    'A computer that a school or company manages can also forbid new programs.'
}

# --- Installing ----------------------------------------------------------------------------------------------------

install() {
  find_system
  find_folders
  archive=sheetsmith-$version-$system.tar.gz
  check_tools
  if [ -n "$from" ]; then check_from; fi

  # Before anything changes.
  if is_foreign "$bin/sheetsmith"; then
    fail "This file is in the way, and this script did not make it: $(described "$bin/sheetsmith")" \
      'Rename or delete it if you do not need it. Then start again.'
  fi
  before=
  if own_link "$bin/sheetsmith" && [ -x "$bin/sheetsmith" ]; then
    before=$linked
    state="Sheetsmith $before is still installed, unchanged."
  fi
  if exists "$target" && { [ -h "$target" ] || [ ! -d "$target" ]; }; then
    fail "This is in the way, and this script did not make it: $target" 'Move it elsewhere. Then start again.'
  fi
  cd / || exit 1

  take_lock
  if [ -n "$current" ] && ! { own_link "$bin/sheetsmith" && [ "$linked" = "$current" ]; }; then
    state='This update changed nothing.'
    fail 'Another installation changed the command after this update started.' 'Start the update again.'
  fi
  if ! error=$(mkdir -p "$bin" 2>&1); then cannot_write "$bin" "$error"; fi
  if [ ! -w "$bin" ]; then cannot_write "$bin" 'Permission denied'; fi

  if [ -d "$target" ] && is_complete "$target"; then
    tell "Sheetsmith $version is already installed, and its files are complete."
    if [ "$before" = "$version" ]; then state='Nothing was changed.'; fi
    check_start "$target"
    signals_off
  else
    if [ -d "$target" ]; then
      tell "Sheetsmith $version is already installed, but files are missing or damaged. Installing it again."
      if [ "$before" = "$version" ]; then state='The damaged copy is still there, unchanged.'; fi
    else
      tell "Installing Sheetsmith $version for $system."
    fi
    unpack
    put_in_place
  fi

  if [ "$before" = "$version" ]; then
    state="Sheetsmith $version works."
  elif [ -z "$before" ]; then
    state="The program itself is installed in $target"
  fi
  if is_foreign "$bin/sheetsmith" || ! make_link; then
    fail "The script could not create the command $bin/sheetsmith" 'Check that this folder belongs to you. Then start again.'
  fi
  state="Sheetsmith $version is installed and works."
  clean_up
  # An update reports the change itself. Its caller already knows how to start Sheetsmith.
  if [ -z "$current" ]; then report; fi
}

check_tools() {
  for tool in tar gzip; do
    if ! has "$tool"; then missing_tool "$tool"; fi
  done
  if ! has sha256sum && ! has shasum; then missing_tool 'sha256sum or shasum'; fi
  if [ -z "$from" ]; then check_downloader; fi
}

check_downloader() {
  # The wget of BusyBox knows neither `--version` nor the options that keep a download on https.
  if ! has curl && ! wget --no-config --no-hsts --version >/dev/null 2>&1; then missing_tool 'curl or wget (from GNU)'; fi
}

missing_tool() {
  fail "This computer lacks a program that the installation needs: $1" \
    'Install it with the package manager of your system, or ask the person who looks after this computer.'
}

check_from() {
  if ! folder=$(cd -- "$from" 2>/dev/null && pwd); then fail "This folder does not exist or cannot be opened: $from"; fi
  from=$folder
  for file in "$archive" SHA256SUMS; do
    if [ ! -f "$from/$file" ]; then
      fail "This file is missing: $from/$file" "The folder after --from needs $archive and SHA256SUMS."
    fi
  done
}

# Puts a checked copy into the lock folder as `new`.
unpack() {
  if [ -z "$from" ]; then
    from=$lock
    address=https://github.com/knotum/sheetsmith/releases/download/v$version
    tell "Downloading $archive from github.com, about 80 MB."
    fetch SHA256SUMS
    fetch "$archive" progress
    again='Start again. If this comes back, your network may block or change downloads from github.com.'
  else
    tell "Using $from/$archive"
    again='Copy the archive and SHA256SUMS into the folder again.'
  fi

  tell 'Checking the archive.'
  expected=
  while read -r sum name; do
    if [ "$name" = "$archive" ]; then expected=$sum; fi
  done <"$from/SHA256SUMS"
  if [ -z "$expected" ]; then fail "SHA256SUMS does not list $archive, so the archive cannot be checked." "$again"; fi
  actual=$(sha256 <"$from/$archive")
  if [ "${actual%% *}" != "$expected" ]; then fail 'The archive is incomplete or damaged.' "$again"; fi

  tell 'Unpacking it.'
  if ! tar -xzf - -C "$lock" <"$from/$archive" || ! mv "$lock/sheetsmith-$version" "$lock/new" || ! is_complete "$lock/new"
  then
    fail 'The archive could not be unpacked completely.' \
      'Check that the disk is not full. The installation needs about 350 MB. Then start again.'
  fi
  check_start "$lock/new"
}

# Downloads the file $1 into the lock folder. With `progress` and a terminal, it shows how far it is.
fetch() {
  quiet=yes
  if [ "${2:-}" = progress ] && [ -t 2 ]; then quiet=; fi
  if has curl; then with=curl; else with=wget; fi
  if ! "with_$with" "$lock/$1" "$address/$1"; then cannot_download "$address/$1"; fi
}

cannot_download() {
  fail "The download did not work: $1" \
    'Check that this computer is online, that https://github.com opens in a browser and that the disk is not full.' \
    'A school network can block such downloads. Then try another network.'
}

# Both use https only, also after a redirect, and give up if nothing comes for a minute. The address comes last.
https_curl() {
  # -q must come first. A user's .curlrc could otherwise write install.sh into the current folder.
  curl -q --fail --location --proto '=https' --proto-redir '=https' --connect-timeout 30 --speed-time 60 \
    --write-out '' --show-error "$@"
}

https_wget() {
  # wget has no option that refuses a redirect to an address without https. A proxy that does not exist does it. These
  # options override the settings of the user.
  wget --no-config --no-hsts -T 60 -t 1 -e use_proxy=on -e http_proxy=http://127.0.0.1:9 \
    -e ftp_proxy=http://127.0.0.1:9 -e no_proxy= "$@"
}

# Both write to the file $1 what the address $2 holds.
with_curl() {
  bar=--progress-bar
  if [ -n "$quiet" ]; then bar=--silent; fi
  # The curl from Ubuntu's snap store may not write into a hidden folder, so `cat` does that. A pipe hides whether curl
  # succeeded, so the file `complete` says it.
  {
    https_curl "$bar" "$2" && : >"$lock/complete"
  } | cat >"$1" && rm "$lock/complete" 2>/dev/null
}

with_wget() {
  if [ -z "$quiet" ]; then
    # Older versions lack this option.
    case $(wget --no-config --help 2>&1) in
      *--show-progress*)
        https_wget -q --show-progress -O "$1" "$2"
        return
        ;;
    esac
  fi
  if ! error=$(https_wget -nv -O "$1" "$2" 2>&1); then
    tell "$error" >&2
    return 1
  fi
}

# Replaces the version folder by the new copy. Until the link is made, no signal stops the script.
put_in_place() {
  if [ -d "$target" ] && ! only_own_files "$target" "$lock/new/files.sha256"; then
    fail "The folder $target has to be replaced, but it holds a file that does not seem to be part of Sheetsmith: $foreign" \
      'Move your own files out of this folder. Then start again.'
  fi
  signals_off
  if [ -d "$target" ]; then
    moved=yes
    if ! mv "$target" "$lock/old"; then cannot_replace; fi
  fi
  if ! mv "$lock/new" "$target"; then cannot_replace; fi
}

cannot_replace() {
  fail "The script could not put the new copy into $target" 'Check that this folder belongs to you. Then start again.'
}

# Replaces the command by a rename, as only that takes one step. The data folder can be on another file system, from
# where `mv` would delete the old link before it copies the new one. So the new link starts in a folder beside the old.
# `mkdir` refuses a name that is taken, so this cleans up only what it made. The caller has turned signals off.
make_link() {
  stage=$bin/.sheetsmith-$$
  if ! mkdir "$stage"; then return 1; fi
  if ! ln -s "$target/bin/sheetsmith" "$stage/sheetsmith"; then rmdir "$stage"; return 1; fi
  mv -f "$stage/sheetsmith" "$bin/sheetsmith"
  made=$?
  if [ "$made" -ne 0 ]; then rm -f "$stage/sheetsmith"; fi
  rmdir "$stage"
  return "$made"
}

# --- What to do next -----------------------------------------------------------------------------------------------

report() {
  tell '' "Sheetsmith $version is ready." "  Program: $target" "  Command: $bin/sheetsmith"
  if [ -n "$before" ] && [ "$before" != "$version" ]; then
    tell "The command started version $before until now. That version stays in $data/$before"
  fi
  tell ''

  found=$(command -v sheetsmith)
  # shellcheck disable=SC3013
  if [ -n "$found" ] && [ "$found" -ef "$bin/sheetsmith" ]; then
    tell 'To see what it can do, type:' '  sheetsmith --help'
    return
  fi
  case ":${PATH:-}:" in
    *":$bin:"* | *":$bin/:"*)
      tell "Another program with the same name comes first on your PATH: $found" 'So start this one with its full path:'
      ;;
    *)
      if add_to_path; then
        tell 'Open a new terminal. There you can type:' '  sheetsmith --help' \
          'This terminal does not know the command yet. Here, type the full path:'
      else
        tell '' 'The full path always works:'
      fi
      ;;
  esac
  tell "  $(quoted "$bin/sheetsmith") --help"
}

# Whether new terminals will find the command. If not, it has said what to do.
# The lines for a profile are in single quotes, as the new terminal fills in $HOME.
# shellcheck disable=SC2016
add_to_path() {
  line='export PATH="$HOME/.local/bin:$PATH"'
  profile=
  case ${SHELL:-} in
    */zsh)
      profile=$home/.zshrc
      case ${ZDOTDIR:-} in /*) profile=$ZDOTDIR/.zshrc ;; esac
      ;;
    */bash)
      profile=$home/.bashrc
      if [ "${system%-*}" = darwin ]; then
        # Terminal on macOS starts a login shell, which reads only the first of these.
        for name in .bash_profile .bash_login .profile; do
          profile=$home/$name
          if exists "$profile"; then break; fi
        done
        if ! exists "$profile"; then profile=$home/.bash_profile; fi
      fi
      ;;
    */fish) line='fish_add_path "$HOME/.local/bin"' ;;
  esac

  tell "Your terminal does not look for commands in $bin yet."
  if [ -z "$modify_path" ]; then
    tell 'To change that, add this line to the settings of your shell:'
  elif [ -z "$profile" ]; then
    tell 'This script does not know the settings of your shell. Add this line to them:'
  elif grep -qsF "$marker" "$profile"; then
    tell "The line that changes this is already in $profile"
    return 0
  elif append_line; then
    tell "So this script added a line at the end of $profile"
    return 0
  else
    # A disk that is full can take the first half of the line.
    tell "The script cannot write to $profile. If an unfinished line is at its end now, delete that." \
      'Then add this line yourself:'
  fi
  tell "  $line"
  return 1
}

# Writes into the file in place, so a link stays a link. The empty line also ends a last line that has no line break.
append_line() (
  exec 2>/dev/null
  if [ -s "$profile" ]; then line="
$line"; fi
  tell "$line $marker" >>"$profile"
)

# --- Updating ------------------------------------------------------------------------------------------------------

update() {
  if ! find_update; then return 0; fi
  if [ "$1" = --check-update ]; then
    tell "Sheetsmith $newest is available. The default version is $current." 'Run this command to install it.' \
      '  sheetsmith update'
    return
  fi
  version=$newest
  modify_path=
  install
  tell '' "Updated Sheetsmith from $current to $version." \
    'Each project keeps its version. To preview a change to this version, run this in the project folder.' \
    '  sheetsmith upgrade --dry-run'
}

# Whether there is a release newer than the version that the command starts, whichever copy runs this. Sets `newest`
# and `current`, says so if there is none, and writes no file.
find_update() {
  find_folders
  # With another HOME or XDG_DATA_HOME, this would change a different installation or create a second one.
  if ! own_link "$bin/sheetsmith" || ! same_data "${0%/*}/.."; then
    fail "The command $bin/sheetsmith does not belong to the installation of this copy: ${0%/*}" \
      'Check that the variables HOME and XDG_DATA_HOME are as they were during the installation. Then start again.'
  fi
  current=$linked
  if ! tell "$current" | grep -Eq '^[0-9]{1,9}\.[0-9]{1,9}\.[0-9]{1,9}(-[0-9A-Za-z.-]+)?$'; then
    fail "The command $bin/sheetsmith does not point to a version of Sheetsmith."
  fi
  check_downloader

  # A release gets its install.sh last, so its other files are there too. Only the version is read from it.
  address=https://github.com/knotum/sheetsmith/releases/latest/download/install.sh
  if has curl; then
    text=$(https_curl --silent "$address")
  else
    text=$(https_wget -q -O - "$address")
  fi || fail "The download did not work: $address" \
    'A new release may still be getting its files. Try again in half an hour.' \
    'Otherwise check that https://github.com opens in a browser. A school network can block downloads.'
  # A release still being attached, a cut-off download or an unrelated response is not an update.
  case $text in
    '#!/bin/sh'*'{ main "$@" </dev/null; }') ;;
    *) fail "This address did not return a complete installer: $address" \
      'Try again later. If the problem persists, read the installation instructions for the latest release.' ;;
  esac
  # Match the release marker without marking this line for the next release.
  newest=$(tell "$text" | sed -n 's/^  version=\([0-9]\{1,9\}\.[0-9]\{1,9\}\.[0-9]\{1,9\}\) # x[-]release-please-version$/\1/p')
  case $newest in
    '' | *[!0-9.]*) fail "This address does not name a stable version: $address" \
      'Your network may block or change downloads from github.com. Then try another network.' ;;
  esac

  if is_newer "$newest" "$current"; then return 0; fi
  if [ "$newest" = "$current" ]; then
    tell "Sheetsmith $current is the newest version."
  else
    tell "Sheetsmith $current is installed. The newest release is $newest, so there is nothing to update."
  fi
  return 1
}

# Whether the release $1 is newer than the version $2, which can be a prerelease.
is_newer() {
  new=$1
  old=${2%%-*}
  for part in major minor patch; do
    if [ "${new%%.*}" -ne "${old%%.*}" ]; then
      [ "${new%%.*}" -gt "${old%%.*}" ]
      return
    fi
    if [ "$part" = patch ]; then break; fi
    new=${new#*.}
    old=${old#*.}
  done
  [ "$2" != "${2%%-*}" ]
}

# --- Removing ------------------------------------------------------------------------------------------------------

uninstall() {
  find_folders
  cd / || exit 1
  if [ -d "$data" ]; then take_lock; fi
  state='Sheetsmith is only partly removed. Start again to finish.'
  # From here on it takes only a moment.
  signals_off

  removed=
  if own_link "$bin/sheetsmith"; then
    if ! rm "$bin/sheetsmith"; then fail "The script could not remove $bin/sheetsmith"; fi
    removed=yes
    tell "Removed $bin/sheetsmith"
  elif exists "$bin/sheetsmith"; then
    tell "Kept $(described "$bin/sheetsmith"), as this script did not make it."
  fi

  kept=
  for folder in "$data"/[0-9]*; do
    if ! exists "$folder"; then continue; fi
    if [ -h "$folder" ] || [ ! -f "$folder/files.sha256" ]; then
      reason='The script cannot tell whether everything in it is part of Sheetsmith.'
    elif only_own_files "$folder" /dev/null; then
      # Out of the way first, so an interrupted run leaves no half of a copy.
      if ! mv "$folder" "$lock/"; then fail "The script could not remove $folder"; fi
      removed=yes
      tell "Removed $folder"
      continue
    else
      reason="It holds a file that does not seem to be part of Sheetsmith: $foreign"
    fi
    kept=yes
    tell "Kept $folder" "  $reason" '  If you need nothing in it, delete it yourself:' "  rm -r $(quoted "$folder")" >&2
  done
  clean_up

  if [ -n "$removed" ]; then
    tell '' 'Sheetsmith is removed. Your worksheets are still where you saved them.'
    for profile in "${ZDOTDIR:-$home}/.zshrc" "$home/.bashrc" "$home/.bash_profile" "$home/.bash_login" "$home/.profile"; do
      if grep -qsF "$marker" "$profile"; then
        tell "One line stays in $profile, as other programs may need it. It ends with: $marker"
      fi
    done
  elif [ -z "$kept" ]; then
    tell "Sheetsmith is not installed in $data. Nothing was changed."
  fi
  if [ -n "$kept" ]; then exit 1; fi
}

{ main "$@" </dev/null; }
