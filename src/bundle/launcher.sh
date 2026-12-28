#!/bin/sh
# Starts Sheetsmith with the Node of its own folder. In the archive this file is bin/sheetsmith.
# It is often started through a link, also a relative one, and older macOS versions have no `readlink -f`.
self=$0
case $self in
  */*) ;;
  *) self=./$self ;;
esac
while [ -h "$self" ]; do
  # The caller's PATH can lack the system's folders.
  link=$(PATH=$PATH:/usr/bin:/bin; readlink "$self") || exit 1
  case $link in
    /*) self=$link ;;
    *) self=${self%/*}/$link ;;
  esac
done
home=$(CDPATH='' cd -P -- "${self%/*}/.." && pwd -P) || exit 1

# The user may have set these for a Node of their own. They can name options that this Node refuses, load other code,
# print warnings or write files. Only what is in this folder decides how Sheetsmith runs.
unset NODE_OPTIONS NODE_PATH NODE_EXTRA_CA_CERTS NODE_USE_ENV_PROXY NODE_USE_SYSTEM_CA NODE_ICU_DATA \
  NODE_COMPILE_CACHE NODE_V8_COVERAGE NODE_DEBUG NODE_DEBUG_NATIVE NODE_PENDING_DEPRECATION NODE_REDIRECT_WARNINGS \
  NODE_PRESERVE_SYMLINKS NODE_PRESERVE_SYMLINKS_MAIN OPENSSL_CONF

# Checked here, as an empty file can run as a script that ends with success.
node=$home/runtime/node
if [ ! -s "$node" ] || [ ! -x "$node" ]; then
  printf '%s\n' "sheetsmith cannot start: $node is missing or damaged" \
    "  hint: Run install.sh again: it checks this copy of Sheetsmith and replaces it if a file is missing or damaged." >&2
  exit 1
fi

# `exec` puts Node in the place of this shell, so signals and the exit status pass through.
exec "$node" --disable-warning=ExperimentalWarning "$home/bin/sheetsmith.mjs" "$@"
