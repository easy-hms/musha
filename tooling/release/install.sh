#!/bin/sh
set -eu
umask 077

if [ "$#" -gt 1 ]; then
    printf 'Usage: %s [new-installation-directory]\n' "$0" >&2
    exit 1
fi
if [ ! -t 0 ] || [ ! -t 1 ]; then
    printf 'Run this installer in a terminal to create the administrator interactively.\n' >&2
    exit 1
fi

bundle=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd -P)
terminal=${TERM:-vt100}
if [ "$terminal" = dumb ]; then
    terminal=vt100
fi
case "$(uname -s)" in
    Darwin) default="$HOME/Library/Application Support/Lara LAN" ;;
    *) default="${XDG_DATA_HOME:-$HOME/.local/share}/lara-lan" ;;
esac
destination=${1:-$default}
case "$destination" in
    /*) ;;
    *) destination="$PWD/$destination" ;;
esac
destination=${destination%/}
if [ -z "$destination" ] || [ -e "$destination" ] || [ -L "$destination" ]; then
    printf 'Installation directory already exists or is invalid. Existing installations are never overwritten.\n' >&2
    exit 1
fi
parent=$(dirname -- "$destination")
mkdir -p -- "$parent"
lock="$destination.install-lock"
if ! mkdir -- "$lock"; then
    printf 'Could not reserve the installation destination. Check for another installer.\n' >&2
    exit 1
fi
staging=''
cleanup() {
    if [ -n "$staging" ]; then
        rm -rf -- "$staging"
    fi
    rmdir -- "$lock"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
staging=$(mktemp -d "$parent/.lara-lan-install.XXXXXXXX")
cp -R -- "$bundle/clinic" "$bundle/public" "$bundle/start.sh" "$bundle/LAN-DEPLOYMENT.md" "$staging/"
cp -- "$bundle/install.env" "$staging/.env"
mkdir -- "$staging/storage"
(
    cd -- "$staging"
    env -i PATH="$PATH" HOME="$HOME" TERM="$terminal" ./clinic key:generate
    env -i PATH="$PATH" HOME="$HOME" TERM="$terminal" ./clinic migrate --force
    printf '\nCreate the first clinic administrator. The password is not echoed.\n'
    env -i PATH="$PATH" HOME="$HOME" TERM="$terminal" ./clinic staff:add-admin
)
if [ -e "$destination" ] || [ -L "$destination" ]; then
    printf 'Destination appeared during setup; it was not overwritten.\n' >&2
    exit 1
fi
mv -- "$staging" "$destination"
staging=''
printf '\nInstalled to: %s\nLaunch by running: "%s/start.sh"\n' "$destination" "$destination"
printf 'Then sign in at http://127.0.0.1:8000/login and open Administration → Staff accounts.\n'
