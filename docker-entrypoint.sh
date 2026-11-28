#!/bin/sh
set -e

mkdir -p /app/data /app/uploads /app/docs
chown -R node:node /app/data /app/uploads /app/docs

exec setpriv --reuid=node --regid=node --init-groups "$@"
