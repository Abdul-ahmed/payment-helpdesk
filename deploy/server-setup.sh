#!/usr/bin/env bash
# Payment help desk: one-time setup on the shared server. Run by release.sh --setup, or on the server:
#     sudo bash ~/payment-helpdesk-setup/server-setup.sh <public host name>
# Safe to run again. Touches only its own things:
#   user payment-helpdesk, /var/www/payment-helpdesk, payment-helpdesk.service,
#   /usr/local/sbin/payment-helpdesk-deploy, /etc/sudoers.d/payment-helpdesk,
#   /var/log/caddy/payment-helpdesk.log and ONE Caddy site block added at the end of the Caddyfile.
# It installs and upgrades no system packages. Other apps are left alone.
set -euo pipefail

NAME=payment-helpdesk
HOST=${1:?usage: sudo bash server-setup.sh <public host name>}
OWNER=${SUDO_USER:?run this with sudo from your own account}
APP=/var/www/$NAME
ENV=$APP/shared/.env
SETUP=/home/$OWNER/$NAME-setup
CADDYFILE=/etc/caddy/Caddyfile

[ "$(id -u)" = 0 ] || { echo "run with sudo"; exit 1; }
[[ "$HOST" =~ ^[a-z0-9.-]+$ ]] || { echo "bad host name"; exit 1; }
cd /
step() { printf '\n== %s\n' "$*"; }

step "1. Node 20 or later, shared by the whole server"
NODE=$(readlink -f "$(command -v node)" || true)
[ -x "$NODE" ] && command -v npm >/dev/null || { echo "node or npm not found for root; nothing was changed"; exit 1; }
[[ "$NODE" != /home/* && "$NODE" != /root/* ]] || { echo "$NODE is in a home folder the service cannot read; nothing was changed"; exit 1; }
[ "$("$NODE" -p 'process.versions.node.split(".")[0]')" -ge 20 ] || { echo "Node $("$NODE" -v) is too old; nothing was changed"; exit 1; }
echo "$NODE $("$NODE" -v)"

step "2. Port and site key"
if [ -f "$ENV" ]; then
    PORT=$(sed -n 's/^PORT=//p' "$ENV")
    echo "keeping the settings in $ENV"
else
    PORT=
    for p in $(seq 8091 8099); do
        if [ -z "$(ss -Htln "sport = :$p")" ] && ! grep -q ":$p\b" "$CADDYFILE"; then PORT=$p; break; fi
    done
    [ -n "$PORT" ] || { echo "no free port from 8091 to 8099; nothing was changed"; exit 1; }
    read -rp "TensorPass site key (tpk_...): " KEY
    [[ "$KEY" =~ ^tpk_[A-Za-z0-9_-]+$ ]] || { echo "that is not a site key; nothing was changed"; exit 1; }
fi
[[ "$PORT" =~ ^[0-9]+$ ]] || { echo "no PORT in $ENV"; exit 1; }
echo "port $PORT"

step "3. System user, folders and settings"
id "$NAME" >/dev/null 2>&1 || adduser --system --group --shell /usr/sbin/nologin --home "$APP" --no-create-home "$NAME"
install -d -o "$NAME" -g "$NAME" -m 750 "$APP" "$APP/releases"
install -d -o "$NAME" -g "$NAME" -m 700 "$APP/data"
# Only root can change the settings. systemd reads them for the service.
install -d -o root -g root -m 700 "$APP/shared"
if [ ! -f "$ENV" ]; then
    (umask 077; printf 'PORT=%s\nALLOWED_HOSTS=%s\nTENSORPASS_SITE_KEY=%s\n' "$PORT" "$HOST" "$KEY" > "$ENV")
fi
ls -ld "$APP" "$APP/shared" "$ENV"

step "4. Service and installer"
install -o root -g root -m 755 "$SETUP/$NAME-deploy" "/usr/local/sbin/$NAME-deploy"
sed "s|@NODE@|$NODE|" "$SETUP/$NAME.service" > "/etc/systemd/system/$NAME.service"
chmod 644 "/etc/systemd/system/$NAME.service"
systemctl daemon-reload
systemctl enable "$NAME"

step "5. Let $OWNER install releases and read this app's logs without a password"
TMP=$(mktemp)
cat > "$TMP" <<SUDO
$OWNER ALL=(root) NOPASSWD: /usr/local/sbin/$NAME-deploy ""
$OWNER ALL=(root) NOPASSWD: /usr/bin/journalctl -u $NAME -n 200 --no-pager
SUDO
visudo -cf "$TMP"
install -o root -g root -m 440 "$TMP" "/etc/sudoers.d/$NAME"
rm -f "$TMP"

step "6. First release"
"/usr/local/sbin/$NAME-deploy"

step "7. Caddy site $HOST"
if grep -qF "$HOST {" "$CADDYFILE"; then
    echo "already in the Caddyfile; leaving it"
else
    BACKUP=$CADDYFILE.bak-$(date +%F-%H%M%S)
    cp -p "$CADDYFILE" "$BACKUP"
    echo "backup: $BACKUP"
    if [ ! -e "/var/log/caddy/$NAME.log" ]; then
        install -o caddy -g caddy -m 600 /dev/null "/var/log/caddy/$NAME.log"
    fi
    # The new version is checked as a copy, so the live file is never invalid.
    NEXT=$CADDYFILE.$NAME-next
    trap 'rm -f "$NEXT"' EXIT
    cp -p "$CADDYFILE" "$NEXT"
    cat >> "$NEXT" <<CADDY

$HOST {
    encode gzip zstd
    reverse_proxy 127.0.0.1:$PORT
    log {
        output file /var/log/caddy/$NAME.log
        format json
    }
}
CADDY
    if ! runuser -u caddy -- caddy validate --adapter caddyfile --config "$NEXT"; then
        echo "the new Caddyfile is not valid; the live one was not changed"; exit 1
    fi
    cat "$NEXT" > "$CADDYFILE"
    if ! systemctl reload caddy; then
        echo "Caddy refused the reload; putting the backup back"
        cat "$BACKUP" > "$CADDYFILE"
        systemctl reload caddy
        exit 1
    fi
fi
systemctl is-active caddy

step "8. Check through Caddy (the first request waits for the HTTPS certificate)"
check() { curl -fsS -m 5 --resolve "$HOST:443:127.0.0.1" "https://$HOST/health"; }
for _ in $(seq 1 30); do check >/dev/null 2>&1 && break; sleep 2; done
check && echo && echo "live at https://$HOST"
