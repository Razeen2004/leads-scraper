FROM node:22-bookworm-slim
# Python runs the Harvest page's lead harvester (it only uses the standard library). openssl is needed by Prisma.
RUN apt-get update && apt-get install -y --no-install-recommends python3 openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --fetch-retries=6 --fetch-retry-mintimeout=15000 --fetch-timeout=120000
COPY backend/prisma ./prisma
RUN npx prisma generate
COPY backend/src ./src
COPY backend/docker-entrypoint.sh ./docker-entrypoint.sh
COPY harvester /app/harvester
RUN chmod +x docker-entrypoint.sh && mkdir -p /data && chown -R node:node /data /app
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3001 PYTHON_BIN=python3 HARVEST_DIR=/app/harvester HARVEST_OUT_DIR=/data/harvest
EXPOSE 3001
ENTRYPOINT ["./docker-entrypoint.sh"]
