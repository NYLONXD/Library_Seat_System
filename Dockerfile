# One file for every image, because the apps share one package-lock.json.
# docker compose builds them all. One by hand: docker build --target api .
# Downloaded packages are kept in a cache, so a changed dependency does not download all of them again.

FROM node:22-alpine AS manifests
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/gate-agent/package.json apps/gate-agent/
COPY apps/web/package.json apps/web/

# Builds the apps. Also used to update the database and to run the simulator.
FROM manifests AS build
# Prisma needs OpenSSL to update the database.
RUN apk add --no-cache openssl
COPY apps/api/prisma/schema.prisma apps/api/prisma/
COPY apps/api/prisma.config.ts apps/api/
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM manifests AS api-packages
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund --omit=dev --omit=optional --ignore-scripts --workspace @library/api

FROM node:22-alpine AS api
ENV NODE_ENV=production
WORKDIR /app/apps/api
COPY --from=api-packages /app/node_modules /app/node_modules
COPY --from=api-packages /app/apps/api ./
COPY --from=build /app/apps/api/dist ./dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=3s --retries=12 CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "dist/main.js"]

FROM manifests AS agent-packages
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund --omit=dev --omit=optional --ignore-scripts --workspace @library/gate-agent

FROM node:22-alpine AS gate-agent
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4100 DATA_DIR=/data
WORKDIR /app/apps/gate-agent
COPY --from=agent-packages /app/node_modules /app/node_modules
COPY --from=agent-packages /app/apps/gate-agent ./
COPY --from=build /app/apps/gate-agent/dist ./dist
RUN mkdir /data && chown node /data
USER node
VOLUME /data
EXPOSE 4100
HEALTHCHECK --interval=10s --timeout=3s CMD wget -qO- http://127.0.0.1:4100/agent/status || exit 1
CMD ["node", "dist/main.js"]

FROM nginx:1.29-alpine AS web
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
HEALTHCHECK --interval=5s --timeout=3s --retries=12 CMD wget -qO /dev/null http://127.0.0.1/ || exit 1
