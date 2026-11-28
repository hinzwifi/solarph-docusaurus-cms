#!/bin/sh
set -e

mkdir -p /app/data /app/uploads /app/docs /app/build /app/.docusaurus
chown -R node:node /app/data /app/uploads /app/docs /app/build /app/.docusaurus

exec setpriv --reuid=node --regid=node --init-groups "$@"
