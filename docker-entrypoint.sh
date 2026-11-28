#!/bin/sh
set -e

mkdir -p /app/data /app/uploads /app/docs /app/build /app/.docusaurus /app/node_modules/.cache /home/node/.config
chown node:node /app /app/site-branding.json /app/src/css /app/src/css/custom.css 2>/dev/null || chown node:node /app
chown -R node:node /app/data /app/uploads /app/docs /app/build /app/.docusaurus /app/node_modules/.cache /home/node

export HOME=/home/node
exec setpriv --reuid=node --regid=node --init-groups "$@"
