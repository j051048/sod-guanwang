FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV ASTRO_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY astro.config.mjs tsconfig.json ./
COPY src ./src
COPY public ./public
COPY scripts/prepare-static.mjs ./scripts/prepare-static.mjs
ARG PUBLIC_SITE_URL
ARG PUBLIC_BUSINESS_PHONE
ARG PUBLIC_SUPPORT_PHONE
ARG PUBLIC_ICP_NUMBER
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:24-bookworm-slim AS app
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4321 ASTRO_TELEMETRY_DISABLED=1
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY server.mjs ./server.mjs
COPY licenses ./licenses
USER node
EXPOSE 4321
HEALTHCHECK --start-period=15s --interval=30s --timeout=5s --retries=3 CMD curl -fsS "http://127.0.0.1:${PORT}/healthz" || exit 1
CMD ["node", "server.mjs"]
