#!/bin/sh
set -eu
umask 077
cd -- "$(dirname -- "$0")"
exec env -i PATH="$PATH" HOME="$HOME" TERM="${TERM:-dumb}" ./clinic serve
