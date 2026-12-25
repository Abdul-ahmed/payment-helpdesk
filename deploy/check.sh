#!/usr/bin/env bash
# Look at the server before setup. Reads only: no sudo, no changes.
#     ssh "$DEPLOY_SERVER" 'bash -s' < deploy/check.sh
set -uo pipefail
NAME=payment-helpdesk

echo "== Node (needs 20 or later, installed outside /home)"
echo "node: $(command -v node || echo missing) $(node -v 2>/dev/null)"
echo "npm:  $(command -v npm || echo missing) $(npm -v 2>/dev/null)"

echo "== Port"
USED=$(ss -Htln | awk '{print $4}' | sed 's/.*://' | sort -un)
echo "in use: $(echo $USED)"
for p in $(seq 8091 8099); do
    if ! grep -qx "$p" <<< "$USED" && ! grep -q ":$p\b" /etc/caddy/Caddyfile; then echo "setup would pick: $p"; break; fi
done

echo "== Name clashes (all should be free)"
id "$NAME" >/dev/null 2>&1 && echo "user $NAME exists" || echo "user: free"
[ -e "/var/www/$NAME" ] && echo "/var/www/$NAME exists" || echo "folder: free"
[ -e "/etc/systemd/system/$NAME.service" ] && echo "service exists" || echo "service: free"
grep -q "^$NAME\." /etc/caddy/Caddyfile && echo "Caddy site exists" || echo "Caddy site: free"

echo "== Caddy"
caddy version
systemctl is-active caddy
echo "trusted_proxies lines: $(grep -c trusted_proxies /etc/caddy/Caddyfile) (0 means Caddy ignores X-Forwarded-For from visitors)"

echo "== Room"
free -h | head -2
df -h / | tail -1
