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
    Darwin) default="$HOME/Library/Application Support/Easy HMS Local" ;;
    *) default="${XDG_DATA_HOME:-$HOME/.local/share}/easy-hms-local" ;;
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
lan_https=no
if [ -x "$bundle/caddy/caddy" ]; then
    printf 'Let staff devices on the clinic network connect over HTTPS? [Y/n] '
    read -r answer || answer=n
    case "$answer" in
        [nN]*) ;;
        *) lan_https=yes ;;
    esac
fi
staging=$(mktemp -d "$parent/.easy-hms-local-install.XXXXXXXX")
cp -R -- "$bundle/clinic" "$bundle/public" "$bundle/start.sh" "$bundle/LAN-DEPLOYMENT.md" "$staging/"
https_port=443
if [ "$lan_https" = yes ]; then
    cp -R -- "$bundle/caddy" "$staging/"
    unprivileged=$(cat /proc/sys/net/ipv4/ip_unprivileged_port_start 2>/dev/null || printf 1024)
    if [ "$unprivileged" -gt 443 ]; then
        https_port=8443
        if command -v setcap >/dev/null 2>&1 && command -v sudo >/dev/null 2>&1; then
            printf '\nServing on the standard HTTPS port 443 needs a one-time permission for the bundled Caddy:\n'
            printf '  sudo setcap cap_net_bind_service=+ep %s/caddy/caddy\n' "$destination"
            printf 'Grant it now? Otherwise staff use port 8443. [y/N] '
            read -r answer || answer=n
            case "$answer" in
                [yY]*)
                    if sudo setcap cap_net_bind_service=+ep "$staging/caddy/caddy"; then
                        https_port=443
                    else
                        printf 'Could not grant the permission; using port 8443.\n' >&2
                    fi
                    ;;
            esac
        fi
    fi
fi
cp -- "$bundle/install.env" "$staging/.env"
mkdir -- "$staging/storage"
(
    cd -- "$staging"
    env -i PATH="$PATH" HOME="$HOME" TERM="$terminal" ./clinic key:generate
    env -i PATH="$PATH" HOME="$HOME" TERM="$terminal" ./clinic migrate --force
    printf '\nCreate the first clinic administrator. The password is not echoed.\n'
    env -i PATH="$PATH" HOME="$HOME" TERM="$terminal" ./clinic staff:add-admin
    if [ "$lan_https" = yes ]; then
        printf '\nChoose the name staff devices will use to reach this host.\n'
        env -i PATH="$PATH" HOME="$HOME" TERM="$terminal" ./clinic lan:configure --port="$https_port"
    fi
)
if [ -e "$destination" ] || [ -L "$destination" ]; then
    printf 'Destination appeared during setup; it was not overwritten.\n' >&2
    exit 1
fi
mv -- "$staging" "$destination"
staging=''
printf '\nInstalled to: %s\nLaunch by running: "%s/start.sh"\n' "$destination" "$destination"
if [ "$lan_https" = yes ]; then
    origin=$(sed -n 's/^APP_URL=//p' "$destination/.env")
    printf 'Then sign in at %s/login and open Administration → Staff accounts.\n' "$origin"
    printf 'Before staff devices connect, install the clinic certificate on them; see "Trust the clinic certificate" in LAN-DEPLOYMENT.md.\n'
    printf 'Allow inbound TCP port %s from the clinic network in the host firewall.\n' "$https_port"
    case "$origin" in
        *.local | *.local:*)
            if command -v systemctl >/dev/null 2>&1 && ! systemctl is-active --quiet avahi-daemon 2>/dev/null; then
                printf 'Warning: avahi-daemon is not running, so other devices cannot resolve .local names for this host.\n' >&2
            fi
            ;;
    esac
else
    printf 'Then sign in at http://127.0.0.1:8000/login and open Administration → Staff accounts.\n'
fi
