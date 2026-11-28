#!/bin/sh
set -e

mkdir -p /app/data /app/uploads /app/docs /app/build /app/.docusaurus /app/node_modules/.cache
chown -R node:node /app/data /app/uploads /app/docs /app/build /app/.docusaurus /app/node_modules/.cache

exec setpriv --reuid=node --regid=node --init-groups "$@"
