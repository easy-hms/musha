#!/bin/sh
set -eu
umask 077
cd -- "$(dirname -- "$0")"
if [ ! -f Caddyfile ]; then
    exec env -i PATH="$PATH" HOME="$HOME" TERM="${TERM:-dumb}" ./clinic serve
fi

env -i PATH="$PATH" HOME="$HOME" TERM="${TERM:-dumb}" ./clinic serve &
clinic=$!
env -i PATH="$PATH" HOME="$HOME" XDG_DATA_HOME="$PWD/storage" XDG_CONFIG_HOME="$PWD/storage" \
    ./caddy/caddy run --config Caddyfile --adapter caddyfile &
caddy=$!
stop() {
    kill "$clinic" "$caddy" 2>/dev/null || true
    wait "$clinic" 2>/dev/null || true
    wait "$caddy" 2>/dev/null || true
}
# Background jobs ignore SIGINT in a non-interactive shell, so forward it.
trap 'stop; exit 0' HUP INT TERM

origin=$(sed -n 's/^APP_URL=//p' .env)
printf 'Easy HMS Local is starting at %s\n' "$origin"
printf 'Staff devices must trust %s/storage/caddy/pki/authorities/local/root.crt\n' "$PWD"
while kill -0 "$clinic" 2>/dev/null && kill -0 "$caddy" 2>/dev/null; do
    sleep 1
done
if kill -0 "$clinic" 2>/dev/null; then
    printf 'The HTTPS proxy stopped. Check that port in %s is free and that Caddy may bind it.\n' "$origin" >&2
else
    printf 'The clinic server stopped.\n' >&2
fi
stop
exit 1
