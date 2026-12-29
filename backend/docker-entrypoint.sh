#!/bin/sh
set -e
# The login signing key (and the encryption key for the saved API key) is made once and kept on the data volume,
# so a fresh install needs no setup. Set JWT_SECRET yourself to override it.
if [ -z "$JWT_SECRET" ]; then
  if [ ! -s /data/jwt_secret ]; then
    node -e "process.stdout.write(require('crypto').randomBytes(48).toString('hex'))" > /data/jwt_secret
    chmod 600 /data/jwt_secret
  fi
  JWT_SECRET="$(cat /data/jwt_secret)"
  export JWT_SECRET
fi
mkdir -p /data/harvest
echo "Applying database migrations..."
node node_modules/prisma/build/index.js migrate deploy
exec node src/server.js
