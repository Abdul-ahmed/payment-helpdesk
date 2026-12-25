#!/usr/bin/env bash
# Send the app from your computer to the server (Git Bash).
#     bash deploy/release.sh --setup     the first time: also uploads and runs server-setup.sh, which asks for sudo
#     bash deploy/release.sh             every later version
# Reads two environment variables:
#     DEPLOY_SERVER    the SSH login, as user@server
#     DEPLOY_HOST      the site's public host name (only for --setup)
set -euo pipefail
NAME=payment-helpdesk
SERVER=${DEPLOY_SERVER:?set DEPLOY_SERVER to user@server}
if [ "${1:-}" = --setup ]; then
    HOST=${DEPLOY_HOST:?set DEPLOY_HOST to the public host name of the site}
    [[ "$HOST" =~ ^[a-z0-9.-]+$ ]] || { echo "DEPLOY_HOST is not a host name"; exit 1; }
fi
cd "$(dirname "$0")/.."

npm run typecheck
npm test

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
# Only what the app needs to run. No .env, tests or node_modules.
tar -czf "$TMP/release.tar.gz" package.json package-lock.json tsconfig.json public src
scp -q "$TMP/release.tar.gz" "$SERVER:$NAME-release.tar.gz"

if [ "${1:-}" = --setup ]; then
    ssh "$SERVER" "mkdir -p $NAME-setup"
    scp -q deploy/server-setup.sh "deploy/$NAME-deploy" "deploy/$NAME.service" "$SERVER:$NAME-setup/"
    ssh -t "$SERVER" "sudo bash $NAME-setup/server-setup.sh $HOST"
else
    ssh "$SERVER" "sudo -n /usr/local/sbin/$NAME-deploy"
fi
ssh "$SERVER" "rm -f $NAME-release.tar.gz"
